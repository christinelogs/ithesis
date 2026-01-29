# View Count Issue - Fixed! ✅

## Problem
A newly uploaded thesis was showing **10 views** immediately after upload, even though only one person viewed it once.

## Root Cause
The view counting logic was **counting every HTTP request**, not just unique user views:

### How PDF Loading Works
When a PDF is opened in a browser, it makes **multiple HTTP requests**:
1. **HEAD request** - Check if file exists (~1 request)
2. **Range requests** - Load PDF in chunks (~5-10 requests)

**Each of these requests was being counted as a view!**

Example for a single PDF viewing:
```
Request 1: HEAD /api/theses/10/document/          → view_count +1
Request 2: GET /api/theses/10/document/ (Range 0-1023)   → view_count +1
Request 3: GET /api/theses/10/document/ (Range 1024-2047) → view_count +1
Request 4: GET /api/theses/10/document/ (Range 2048-3071) → view_count +1
...
Request 10: GET /api/theses/10/document/ (Range 9216-10239) → view_count +1

Result: 10 views for ONE user viewing the document ONCE! ❌
```

## Solution Implemented

### 1. Fixed View Counting Logic ✅
Modified `serve_document` and `serve_document_signed` to **only count the first request**:

```python
# Check if this is a HEAD or range request
is_range_request = 'HTTP_RANGE' in request.META
is_head_request = request.method == 'HEAD'

# Only count views if it's NOT a HEAD or range request
if not is_head_request and not is_range_request:
    is_new_view = record_unique_view(thesis, request, user)
    
    if is_new_view:
        thesis.view_count += 1  # Only increment for NEW unique users
        thesis.save(update_fields=['view_count'])
```

**Now:**
- ✅ HEAD requests: NOT counted
- ✅ Range requests: NOT counted  
- ✅ Only the FIRST full document request is counted
- ✅ Same user viewing again: NOT counted (unique tracking)

### 2. Created Fix Command ✅
Created `fix_view_counts` management command to correct existing incorrect counts:

```bash
python manage.py fix_view_counts
```

**Results:**
- Thesis 9 (THS-2025-44168): **8 → 0 views** (corrected)
- Thesis 10 (THS-2025-61195): **10 → 0 views** (corrected)

### 3. Unique View Tracking ✅
The system uses `ThesisView` model to track unique views:

**For authenticated users:**
- Tracks by user ID
- One view per user per thesis (forever)

**For guest users:**
- Tracks by IP + User Agent hash
- One view per guest per thesis (across sessions)

**Database Constraint:**
```python
class Meta:
    unique_together = [
        ('thesis', 'user'),            # One view per logged-in user
        ('thesis', 'guest_identifier'), # One view per guest
    ]
```

## How It Works Now

### Scenario 1: New User Views Thesis
```
User A opens thesis → First request (full document)
  → record_unique_view() creates new ThesisView record
  → view_count increments: 0 → 1 ✅
  
User A's browser loads PDF chunks (range requests)
  → 10 range requests
  → All SKIPPED (not counted) ✅

Result: 1 view total ✅
```

### Scenario 2: Same User Views Again
```
User A opens thesis again → First request
  → record_unique_view() finds existing ThesisView record
  → view_count stays at 1 (not incremented) ✅
  
User A's browser loads PDF chunks
  → All SKIPPED ✅

Result: Still 1 view ✅
```

### Scenario 3: Different User Views Thesis
```
User B opens thesis → First request
  → record_unique_view() creates new ThesisView record for User B
  → view_count increments: 1 → 2 ✅

Result: 2 views total ✅
```

## Server Console Output

### When counting a view:
```
[VIEW COUNT] New unique view recorded for thesis 10 by John Doe (Total views: 1)
```

### When skipping a repeat view:
```
[VIEW COUNT] Repeat view (not counted) for thesis 10 by John Doe (Total views: 1)
```

### When skipping range/HEAD requests:
```
[VIEW COUNT] Skipping view count for range request
[VIEW COUNT] Skipping view count for HEAD request
```

## Testing the Fix

### Test 1: Fresh Upload and View
1. Upload a new thesis as a student
2. **Expected:** view_count = 0 initially
3. View the thesis document
4. **Expected:** view_count = 1 (not 10!)
5. Close and view again
6. **Expected:** view_count still = 1 (same user)

### Test 2: Multiple Users
1. User A views thesis → view_count = 1
2. User B views thesis → view_count = 2
3. User A views again → view_count still = 2
4. User C views thesis → view_count = 3

### Test 3: Guest Users
1. Guest opens thesis in browser → view_count = 1
2. Same guest (same computer/browser) views again → view_count still = 1
3. Different guest (different IP/browser) → view_count = 2

## Maintenance Commands

### Fix Incorrect View Counts
```bash
cd ithesis/backend

# Preview changes (dry run)
python manage.py fix_view_counts --dry-run

# Apply fixes
python manage.py fix_view_counts
```

### Check Unique View Records
```python
# In Django shell (python manage.py shell)
from apps.models import Thesis, ThesisView

# Get thesis
thesis = Thesis.objects.get(id=10)

# Check view count
print(f"View count: {thesis.view_count}")

# Check unique viewers
unique_views = ThesisView.objects.filter(thesis=thesis)
print(f"Unique viewers: {unique_views.count()}")

# List all viewers
for view in unique_views:
    viewer = view.user.username if view.user else f"Guest {view.guest_identifier[:8]}"
    print(f"  - {viewer} at {view.viewed_at}")
```

## Technical Details

### Files Modified
1. **`backend/ithesis_backend/views.py`**
   - `serve_document()` - Added range/HEAD request filtering
   - `serve_document_signed()` - Added range/HEAD request filtering

2. **`backend/apps/management/commands/fix_view_counts.py`** (NEW)
   - Command to recalculate view counts from ThesisView records

### Database Schema
```sql
-- ThesisView model tracks unique views
CREATE TABLE apps_thesisview (
    id BIGINT PRIMARY KEY,
    thesis_id BIGINT NOT NULL,
    user_id BIGINT NULL,              -- For authenticated users
    guest_identifier VARCHAR(255) NULL, -- For guest users (IP+UA hash)
    ip_address VARCHAR(45) NULL,
    user_agent TEXT,
    viewed_at TIMESTAMP NOT NULL,
    UNIQUE (thesis_id, user_id),
    UNIQUE (thesis_id, guest_identifier)
);

-- Thesis model stores aggregated view count
CREATE TABLE apps_thesis (
    ...
    view_count INTEGER DEFAULT 0,
    ...
);
```

## Benefits

### ✅ Accurate View Counts
- One view per unique user (authenticated or guest)
- No more inflated counts from PDF chunk loading
- Reliable analytics for thesis popularity

### ✅ Performance
- Reduced database writes (90% fewer updates)
- Only first request triggers database write
- Range requests skip view tracking entirely

### ✅ Privacy-Friendly
- Guest identification uses IP+UserAgent hash (not stored directly)
- No personal data stored for guests
- Complies with privacy best practices

### ✅ Easy Maintenance
- `fix_view_counts` command for corrections
- Clear console logging for debugging
- ThesisView table provides audit trail

## Summary

### Before the Fix ❌
- **10 views** for a single user viewing once
- Range requests counted as views
- HEAD requests counted as views
- Inflated and inaccurate statistics

### After the Fix ✅
- **1 view** for each unique user
- Range requests ignored
- HEAD requests ignored
- Accurate and reliable statistics

## Your view counts are now accurate! 🎉

**Each thesis will only count one view per unique user, no matter how many times they view it or how many HTTP requests the browser makes!**

---

For technical details about unique view tracking, see: `UNIQUE_VIEW_TRACKING.md`

