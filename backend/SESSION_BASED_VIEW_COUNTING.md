# Session-Based View Counting - IMPLEMENTED ✅

## Requirement
**Each different "user session" (even on the same device/browser) should count as +1 view.**

When User 1 ends their session and User 2 starts a new session on the same device, it should count as a new view.

## Solution: SessionStorage-Based Unique IDs

### What Changed

#### Before ❌
- Used `localStorage` for guest_session (persisted across browser sessions)
- Same device/browser = same identifier = no new count for different users
- User 1 ends session → User 2 starts → Still counted as same user

#### After ✅
- Generate **new unique session ID** on each app load
- Stored in `sessionStorage` (cleared when browser tab/window closes)
- Different browser session = different identifier = +1 view
- User 1 ends session → User 2 starts → Counted as different users ✅

## Implementation

### 1. Generate Unique Session ID on App Load

**File:** `ithesis/src/App.tsx`

```typescript
useEffect(() => {
  // Check if we already have a session_id for this app session
  const existingSessionId = sessionStorage.getItem('unique_session_id')
  if (!existingSessionId) {
    // Generate new unique session ID for this app session
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
    sessionStorage.setItem('unique_session_id', sessionId)
    console.log('[SESSION] New unique session ID generated:', sessionId)
  } else {
    console.log('[SESSION] Using existing session ID:', existingSessionId)
  }
}, [])
```

**Key Points:**
- Runs once on app mount
- Stored in `sessionStorage` (NOT `localStorage`)
- Cleared automatically when browser tab/window closes
- Format: `session_1731234567890_abc123xyz`

### 2. Send Session ID with View Recording

**Files:** `BrowsePage.tsx`, `BrowseRepository.tsx`

```typescript
const openDrawer = async (thesis: Thesis) => {
  // Get unique session ID (generated on app load)
  const uniqueSessionId = sessionStorage.getItem('unique_session_id')
  const response = await fetch(`/api/theses/${thesis.id}/record-view`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(uniqueSessionId && { 'X-Guest-Session': uniqueSessionId })
    }
  })
  // ...
}
```

### 3. Backend Uses Session ID for Tracking

**File:** `ithesis/backend/ithesis_backend/views.py`

```python
def get_viewer_identifier(request, user=None):
    # For guest users, prioritize guest_session from frontend
    guest_session = request.META.get('HTTP_X_GUEST_SESSION', '')
    
    if guest_session:
        # Use the session ID as the identifier
        return None, guest_session, ip_address
    # ...
```

## How It Works Now

### Scenario 1: User 1 Opens App and Views Thesis
```
1. User 1 opens app (new browser tab)
   → SessionStorage is empty
   → Generate new session ID: session_1731234567890_abc123
   → Store in sessionStorage

2. User 1 clicks "View Details" on Thesis A
   → Send session_1731234567890_abc123 to backend
   → Backend creates ThesisView record with this identifier
   → view_count: 0 → 1 ✅
```

### Scenario 2: User 1 Closes App, User 2 Opens App
```
1. User 1 closes browser tab/window
   → SessionStorage is cleared automatically
   
2. User 2 opens app (new browser tab)
   → SessionStorage is empty
   → Generate NEW session ID: session_1731234678901_xyz789
   → Store in sessionStorage

3. User 2 clicks "View Details" on Thesis A
   → Send session_1731234678901_xyz789 to backend
   → Backend checks: different identifier from User 1
   → Creates new ThesisView record
   → view_count: 1 → 2 ✅
```

### Scenario 3: Same User, Same Browser Session
```
1. User 1 clicks "View Details" on Thesis A
   → Session ID: session_1731234567890_abc123
   → view_count: 0 → 1

2. User 1 navigates to other pages, comes back
   → SAME session ID: session_1731234567890_abc123
   
3. User 1 clicks "View Details" on Thesis A again
   → Send same session ID
   → Backend finds existing ThesisView record
   → view_count STAYS 1 ✅ (not incremented)
```

## SessionStorage vs LocalStorage

### SessionStorage ✅
- **Cleared when:** Browser tab/window closes
- **Scope:** Single browser tab/window
- **Perfect for:** Tracking individual "user sessions"
- **Behavior:** New tab = new session = new identifier

### LocalStorage ❌
- **Cleared when:** User manually clears or after expiration
- **Scope:** All tabs/windows of same browser
- **Not ideal for:** Different users on same device
- **Behavior:** New tab = SAME data = same identifier

## Testing Instructions

### Test 1: Different Users, Same Device ✅

1. **User 1:**
   - Open browser
   - Go to main interface
   - Click "View Details" on a thesis
   - **Expected:** View count = 1
   - **Console:** `[SESSION] New unique session ID generated: session_...`

2. **Close Browser Tab/Window** (End User 1's Session)

3. **User 2:**
   - Open browser again
   - Go to main interface
   - Click "View Details" on SAME thesis
   - **Expected:** View count = 2 ✅
   - **Console:** `[SESSION] New unique session ID generated: session_...` (different ID)

### Test 2: Same User, Multiple Clicks

1. User clicks "View Details" → count = 1
2. User clicks again → count STAYS 1
3. User refreshes page
4. User clicks again → count STAYS 1
   *(Same browser session, same session ID)*

### Test 3: Same User, New Browser Tab

1. User opens Tab 1 → clicks "View Details" → count = 1
2. User opens Tab 2 (new tab) → different session ID generated
3. User clicks "View Details" in Tab 2 → count = 2
   *(Different tabs = different sessionStorage = different sessions)*

## Server Console Output

### New Browser Session (New User):
```
[SESSION] New unique session ID generated: session_1731234567890_abc123xyz
[VIEW IDENTIFIER] Using guest session: session_173123456...
[RECORD VIEW] Checking guest identifier: session_173123456... for thesis 10
[RECORD VIEW] Result: NEW VIEW
[VIEW COUNT - DETAILS] New unique view for thesis 10 by Guest (Total: 1)
```

### Same Browser Session (Same User):
```
[SESSION] Using existing session ID: session_1731234567890_abc123xyz
[VIEW IDENTIFIER] Using guest session: session_173123456...
[RECORD VIEW] Checking guest identifier: session_173123456... for thesis 10
[RECORD VIEW] Result: ALREADY VIEWED
[VIEW COUNT - DETAILS] Repeat view (not counted) for thesis 10 by Guest (Total: 1)
```

## Key Behaviors

### ✅ Counts as NEW View:
- New browser tab/window (new session)
- Different browser
- Different device
- Browser closed and reopened
- Different authenticated user account

### ❌ Does NOT Count as New View:
- Same user clicks again (same session)
- Same user navigates away and comes back (same session)
- Same user refreshes page (same session)
- Same authenticated user views again

## Database Records

### Example ThesisView Records:
```sql
id | thesis_id | user_id | guest_identifier                      | viewed_at
---|-----------|---------|---------------------------------------|------------------
1  | 10        | NULL    | session_1731234567890_abc123xyz      | 2025-11-10 12:00
2  | 10        | NULL    | session_1731234678901_def456uvw      | 2025-11-10 12:05
3  | 10        | 5       | NULL                                  | 2025-11-10 12:10
```

**Record 1:** User 1's session (guest)
**Record 2:** User 2's session (guest, different device or closed/reopened browser)
**Record 3:** Authenticated librarian viewing

## Benefits

### ✅ Accurate Per-User Tracking
- Each "user session" counted once
- Different users on same device = different counts
- No need to manually clear storage

### ✅ Automatic Session Management
- SessionStorage cleared automatically on browser close
- No manual cleanup needed
- Fresh start for each user

### ✅ Real-World Behavior
- Matches actual usage patterns
- User closes browser = session ends
- New user opens browser = new session

### ✅ Works for All User Types
- Students
- Faculty
- Outside researchers
- Authenticated users (by user ID)
- Guest users (by session ID)

## Summary

**Problem Solved:** ✅
- User 1 views thesis → count = 1
- User 1 closes browser (ends session)
- User 2 opens browser (new session) → count = 2 ✅

**Key Change:**
- `sessionStorage` instead of `localStorage`
- New unique ID generated on each app load
- Cleared when browser tab/window closes

**Result:**
- Each browser session = unique user
- Same device, different sessions = different users
- Accurate view counting per actual usage

---

**Your view counting now works exactly as requested: +1 view for each unique user session, even on the same device!** 🎉

