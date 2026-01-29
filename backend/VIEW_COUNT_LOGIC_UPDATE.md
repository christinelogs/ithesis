# View Count Logic - Updated Implementation ✅

## New Requirement
View counts should increment when a user clicks the **"View Details"** button, NOT when viewing the PDF document.

## What Changed

### Before ❌
- View count incremented when PDF document was accessed
- Multiple HTTP requests (HEAD, range requests) could inflate count
- Counted at the wrong time (PDF loading, not details viewing)

### After ✅
- View count increments when **"View Details" button is clicked**
- Only counts **unique users** (one view per user per thesis)
- **Instant update** - view count updates immediately in the UI
- Same user clicking again: **NOT counted**

## Implementation

### 1. Frontend Changes

#### Main Interface (`BrowsePage.tsx`)
```typescript
const openDrawer = async (thesis: Thesis) => {
  setSelected(thesis)
  setOpen(true)
  
  // Record view count when "View Details" is clicked
  const response = await fetch(`/api/theses/${thesis.id}/record-view`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(guestSession && { 'X-Guest-Session': guestSession })
    }
  })
  
  if (response.ok) {
    const data = await response.json()
    // Update with actual view count from server
    setTheses(prev => prev.map(t => 
      t.id === thesis.id ? { ...t, viewCount: data.viewCount } : t
    ))
    setSelected(prev => prev ? { ...prev, viewCount: data.viewCount } : prev)
  }
}
```

#### Librarian Interface (`BrowseRepository.tsx`)
Same implementation with librarian authentication headers.

### 2. Backend Changes

#### New Endpoint: `/api/theses/<id>/record-view` (POST)
```python
@api_view(['POST'])
def record_thesis_view(request, pk):
    """
    Record a view when user clicks "View Details" button.
    Only counts unique views (one per user per thesis).
    Returns updated view count immediately.
    """
    thesis = Thesis.objects.get(pk=pk)
    
    # Record unique view (uses ThesisView model)
    is_new_view = record_unique_view(thesis, request, user)
    
    if is_new_view:
        thesis.view_count += 1
        thesis.save(update_fields=['view_count'])
        # Log the activity
        ActivityLog.objects.create(...)
    
    return Response({
        'success': True,
        'viewCount': thesis.view_count,
        'isNewView': is_new_view
    })
```

#### Removed View Counting from PDF Serving
- `serve_document()` - No longer counts views
- `serve_document_signed()` - No longer counts views

**Why:** PDF serving involves multiple HTTP requests (HEAD, range requests) which would inflate the count. View counting is now done ONCE when "View Details" is clicked.

### 3. Unique View Tracking

Uses `ThesisView` model with unique constraints:

```python
class ThesisView(models.Model):
    thesis = ForeignKey(Thesis)
    user = ForeignKey(User, null=True)  # For authenticated users
    guest_identifier = CharField(null=True)  # For guest users (IP+UA hash)
    viewed_at = DateTimeField(auto_now_add=True)
    
    class Meta:
        unique_together = [
            ('thesis', 'user'),            # One view per logged-in user
            ('thesis', 'guest_identifier'), # One view per guest
        ]
```

## How It Works Now

### Scenario 1: New User Clicks "View Details"
```
User A clicks "View Details" button
  → Frontend sends POST to /api/theses/10/record-view
  → Backend checks ThesisView table
  → No record found for User A + Thesis 10
  → Creates new ThesisView record
  → Increments view_count: 0 → 1
  → Returns { viewCount: 1, isNewView: true }
  → Frontend updates UI instantly ✅

Result: View count = 1 ✅
```

### Scenario 2: Same User Clicks Again
```
User A clicks "View Details" button again
  → Frontend sends POST to /api/theses/10/record-view
  → Backend checks ThesisView table
  → Record FOUND for User A + Thesis 10
  → Does NOT increment view_count
  → Returns { viewCount: 1, isNewView: false }
  → Frontend updates UI (stays at 1) ✅

Result: View count still = 1 ✅
```

### Scenario 3: Different User Clicks
```
User B clicks "View Details" button
  → Frontend sends POST to /api/theses/10/record-view
  → Backend checks ThesisView table
  → No record found for User B + Thesis 10
  → Creates new ThesisView record
  → Increments view_count: 1 → 2
  → Returns { viewCount: 2, isNewView: true }
  → Frontend updates UI instantly ✅

Result: View count = 2 ✅
```

### Scenario 4: Viewing the PDF
```
User opens PDF document
  → Multiple HTTP requests (HEAD + range requests)
  → NO view counting happens
  → PDF is served normally

Result: View count unchanged ✅
```

## Benefits

### ✅ Accurate Tracking
- Counts actual user interest (clicked to see details)
- Not inflated by PDF loading requests
- One view per unique user

### ✅ Instant Updates
- View count updates immediately when button is clicked
- No delay or page refresh needed
- Real-time feedback

### ✅ User Experience
- View count visible in the thesis list
- Updates automatically when viewing details
- Clear indication of thesis popularity

### ✅ Analytics Value
- More meaningful metric (user interest, not just PDF downloads)
- Can track which users viewed which theses
- Audit trail in ActivityLog

## Server Console Output

### When a new view is recorded:
```
[VIEW COUNT - DETAILS] New unique view for thesis 10 by John Doe (Total: 1)
```

### When a repeat view is attempted:
```
[VIEW COUNT - DETAILS] Repeat view (not counted) for thesis 10 by John Doe (Total: 1)
```

### When PDF is served:
```
(No view count messages - PDF serving doesn't count views anymore)
```

## Testing Instructions

### Test 1: First View
1. Go to Browse page (Main or Librarian interface)
2. Find a thesis with 0 views
3. Click "View Details" button
4. **Expected:** View count becomes 1 immediately
5. Check server console for: `[VIEW COUNT - DETAILS] New unique view`

### Test 2: Repeat View
1. Close the thesis details drawer
2. Click "View Details" again for the SAME thesis
3. **Expected:** View count STAYS at 1 (not incremented)
4. Check server console for: `[VIEW COUNT - DETAILS] Repeat view (not counted)`

### Test 3: Different User
1. Logout or open in a different browser/incognito
2. Click "View Details" for the same thesis
3. **Expected:** View count becomes 2
4. Check server console for: `[VIEW COUNT - DETAILS] New unique view`

### Test 4: Viewing PDF
1. Click "View Details"
2. Click "View Document" to open the PDF
3. **Expected:** View count does NOT increase
4. PDF opens normally without affecting view count

### Test 5: Multiple Theses
1. Click "View Details" on Thesis A → count = 1
2. Click "View Details" on Thesis B → count = 1
3. Click "View Details" on Thesis A again → count still = 1
4. **Expected:** Each thesis tracks views independently

## Database Schema

### ThesisView Records
```sql
SELECT * FROM apps_thesisview WHERE thesis_id = 10;

id | thesis_id | user_id | guest_identifier | ip_address  | viewed_at
---|-----------|---------|------------------|-------------|------------------
1  | 10        | 5       | NULL             | 127.0.0.1   | 2025-11-10 12:00
2  | 10        | NULL    | abc12345...      | 192.168.1.1 | 2025-11-10 12:05
```

### Thesis View Count
```sql
SELECT id, tracking_code, view_count FROM apps_thesis WHERE id = 10;

id | tracking_code  | view_count
---|----------------|------------
10 | THS-2025-61195 | 2
```

## API Endpoint Details

### Request
```http
POST /api/theses/10/record-view HTTP/1.1
Content-Type: application/json
X-User: Melo Jonnah
X-User-Role: librarian
```

### Response (New View)
```json
{
  "success": true,
  "viewCount": 1,
  "isNewView": true
}
```

### Response (Repeat View)
```json
{
  "success": true,
  "viewCount": 1,
  "isNewView": false
}
```

## Migration Notes

### Current State
- All existing theses have view_count = 0
- ThesisView table is empty
- Clean slate for the new logic

### No Data Loss
- Old activity logs are preserved
- Can reference historical view data if needed
- New tracking is more accurate going forward

## Maintenance

### Reset View Counts
If view counts get out of sync:

```bash
cd ithesis/backend
python manage.py fix_view_counts
```

This recalculates `view_count` from the `ThesisView` table.

### View Tracking Stats
```python
# In Django shell
from apps.models import Thesis, ThesisView

thesis = Thesis.objects.get(id=10)
print(f"View count: {thesis.view_count}")

# See all unique viewers
for view in thesis.unique_views.all():
    viewer = view.user.username if view.user else f"Guest {view.guest_identifier[:8]}"
    print(f"  {viewer} viewed at {view.viewed_at}")
```

## Summary

### What Triggers View Count Increment ✅
- Clicking "View Details" button (first time per user)

### What Does NOT Trigger View Count Increment ❌
- Viewing the PDF document
- HEAD requests
- Range requests
- Same user clicking "View Details" again
- Just browsing the thesis list

### Key Features
- ✅ One view per unique user per thesis
- ✅ Instant UI update when clicking "View Details"
- ✅ Works for authenticated and guest users
- ✅ Accurate, meaningful analytics
- ✅ No inflation from PDF loading

---

**Your view counts now accurately reflect user interest in viewing thesis details!** 🎉

Users who click "View Details" are tracked once, regardless of how many times they view the PDF or reload the page.

