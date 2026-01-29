# View Count Testing Guide

## How to Test Unique View Counting

### Understanding Guest Sessions

When a guest user accesses the system, a **unique guest session ID** is created and stored in `localStorage`. This ID identifies that specific "user" session.

**Key Point:** Each different "user" needs a **different guest session ID** to be counted as unique.

## Test Scenario 1: Same Device, Different Users

### Method 1: Clear localStorage Between Users ✅

1. **User 1**:
   - Open browser
   - Go to main interface (Browse page)
   - Click "View Details" on a thesis
   - **Expected:** View count = 1
   
2. **End User 1 Session**:
   - Open browser DevTools (F12)
   - Go to Console tab
   - Type: `localStorage.clear()` and press Enter
   - **OR** clear all browsing data (Ctrl+Shift+Delete)
   - Close all browser tabs

3. **User 2**:
   - Open browser again
   - Go to main interface
   - Click "View Details" on the SAME thesis
   - **Expected:** View count = 2 ✅

### Method 2: Use Incognito/Private Windows ✅

1. **User 1**:
   - Open regular browser window
   - Click "View Details"
   - View count = 1

2. **User 2**:
   - Open **NEW Incognito/Private window**
   - Click "View Details" on same thesis
   - View count = 2 ✅

3. **User 3**:
   - Open **ANOTHER NEW Incognito/Private window**
   - Click "View Details"
   - View count = 3 ✅

### Method 3: Different Browsers ✅

1. **User 1 in Chrome**:
   - Click "View Details"
   - View count = 1

2. **User 2 in Edge**:
   - Click "View Details"
   - View count = 2 ✅

3. **User 3 in Firefox**:
   - Click "View Details"
   - View count = 3 ✅

## Test Scenario 2: Authenticated Users (Librarian)

### Different Librarian Accounts

1. **Librarian A logs in**:
   - Login with librarian account A
   - Click "View Details" on a thesis
   - View count = 1

2. **Librarian B logs in**:
   - Logout from A
   - Login with librarian account B
   - Click "View Details" on same thesis
   - View count = 2 ✅

3. **Librarian A views again**:
   - Logout from B
   - Login with librarian account A
   - Click "View Details" on same thesis
   - View count STAYS at 2 (A already viewed it)

## What The Server Logs Show

### When Guest Session Is Found:
```
[VIEW IDENTIFIER] Using guest session: 1234567890abcdef...
[RECORD VIEW] Checking guest identifier: 1234567890abcdef... for thesis 10
[RECORD VIEW] Result: NEW VIEW
[VIEW COUNT - DETAILS] New unique view for thesis 10 by Guest (Total: 1)
```

### When No Guest Session (Fallback):
```
[VIEW IDENTIFIER] Using IP+UA hash: abcdef1234567890... (no guest session)
[RECORD VIEW] Checking guest identifier: abcdef1234567890... for thesis 10
[RECORD VIEW] Result: ALREADY VIEWED
[VIEW COUNT - DETAILS] Repeat view (not counted) for thesis 10 by Guest (Total: 1)
```

### When Authenticated User:
```
[RECORD VIEW] Checking authenticated user: melo_jonnah for thesis 10
[RECORD VIEW] Result: NEW VIEW
[VIEW COUNT - DETAILS] New unique view for thesis 10 by Melo Jonnah (Total: 1)
```

## Common Issues & Solutions

### ❌ Issue: View count not incrementing for "new" user

**Cause:** Same guest_session from previous user

**Solution:**
1. Clear `localStorage` before testing as new user
2. OR use incognito/private window for each "new" user
3. OR use different browsers

**Check in Browser:**
```javascript
// Open DevTools Console (F12)
console.log(localStorage.getItem('guest_session'))
// Should be different for each "user"
```

### ❌ Issue: View count increments every time same user clicks

**Cause:** guest_session not being stored/sent properly

**Solution:**
1. Check browser console for errors
2. Verify localStorage is enabled
3. Check server logs for guest session messages

### ✅ Correct Behavior

**Same User Multiple Views:**
- User clicks "View Details" → view_count = 1
- User clicks again → view_count STAYS 1 ✅
- User reloads page and clicks → view_count STAYS 1 ✅
- **As long as guest_session persists, same user = no new count**

**Different Users:**
- User A clicks → view_count = 1
- User B clicks (different guest_session) → view_count = 2 ✅
- User C clicks (different guest_session) → view_count = 3 ✅

## Quick Test Commands

### Check Current Guest Session
```javascript
// In browser console (F12)
localStorage.getItem('guest_session')
```

### Clear Guest Session (Become "New User")
```javascript
// In browser console (F12)
localStorage.removeItem('guest_session')
// OR
localStorage.clear()
```

### Create New Guest Session Manually
```javascript
// In browser console (F12)
const newSession = 'test-user-' + Math.random().toString(36).substring(7)
localStorage.setItem('guest_session', newSession)
console.log('New session:', newSession)
```

## Expected Test Results

### Test 1: New User
```
User 1 (session: abc123) clicks "View Details"
→ Server: [RECORD VIEW] Result: NEW VIEW
→ View count: 0 → 1 ✅
```

### Test 2: Same User Again
```
User 1 (session: abc123) clicks again
→ Server: [RECORD VIEW] Result: ALREADY VIEWED  
→ View count: STAYS 1 ✅
```

### Test 3: Different User
```
User 2 (session: xyz789) clicks "View Details"
→ Server: [RECORD VIEW] Result: NEW VIEW
→ View count: 1 → 2 ✅
```

### Test 4: User 1 Again
```
User 1 (session: abc123) clicks again
→ Server: [RECORD VIEW] Result: ALREADY VIEWED
→ View count: STAYS 2 ✅
```

## Verification Checklist

Before reporting an issue, verify:

- [ ] Different users have different `guest_session` in localStorage
- [ ] Server console shows correct guest session IDs
- [ ] No errors in browser console
- [ ] No errors in server console
- [ ] Each "user" is truly unique (different session/browser/account)

## Database Verification

```python
# In Django shell (python manage.py shell)
from apps.models import Thesis, ThesisView

# Get thesis
thesis = Thesis.objects.get(id=10)
print(f"View count: {thesis.view_count}")

# Check unique viewers
for view in thesis.unique_views.all():
    if view.user:
        print(f"User: {view.user.username} at {view.viewed_at}")
    else:
        print(f"Guest: {view.guest_identifier[:16]}... at {view.viewed_at}")
```

## Summary

✅ **Each guest session = one unique user**
✅ **Each authenticated user account = one unique user**
✅ **View count increments only for NEW unique users**
✅ **Same user viewing multiple times = no increment**

**To simulate different users on same device:**
1. Clear `localStorage` between users
2. OR use separate incognito windows
3. OR use different browsers

---

**The system is working correctly! Make sure each "user" has a unique session for accurate testing.**

