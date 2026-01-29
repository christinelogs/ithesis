# Debug API Calls - Step by Step Investigation

## The Problem
- Usage Analytics and Access Codes pages fail to load data
- **NO debug messages appear in Django backend window**
- This means the API requests are NOT reaching the backend at all

---

## Investigation Steps

### Step 1: Open Browser Developer Tools

1. Open your browser to the librarian interface
2. Press **F12** to open Developer Tools
3. Go to the **Console** tab
4. Go to the **Network** tab
5. **Keep both tabs visible**

### Step 2: Navigate to Access Codes Page

1. Click on "Access Codes" in the librarian menu
2. **Watch the Console tab** for any errors (red text)
3. **Watch the Network tab** for API calls

### What to Look For:

#### Console Tab - Look for:
```
❌ TypeError: Cannot read property...
❌ Uncaught ReferenceError...
❌ Failed to fetch
❌ CORS error
❌ Network request failed
```

#### Network Tab - Look for:
```
❌ Status: (failed) - Network error
❌ Status: 404 - Wrong URL
❌ Status: 500 - Server error
❌ Status: 403 - Authentication error
✅ Status: 200 - Success (this is what we want!)
```

### Step 3: Check the Exact URL Being Called

In the Network tab:
1. Find the request to `access-codes` or `librarian/access-codes`
2. Click on it
3. Look at the **Request URL**

**It should be:**
```
http://127.0.0.1:8000/api/librarian/access-codes?page=1&page_size=10
```

**If it's different, note the exact URL**

---

## Common Issues and Solutions

### Issue 1: No Requests in Network Tab

**Symptom:** Network tab is empty, no API calls shown

**Cause:** JavaScript error preventing the API call

**Solution:** Check Console tab for errors

**Possible errors:**
- `localStorage is not defined` - Browser storage issue
- `auth is null` - Not logged in
- `apiGet is not defined` - Import issue

### Issue 2: Request to Wrong URL

**Symptom:** Request goes to wrong port or path

**Examples of wrong URLs:**
```
❌ http://localhost:5173/api/librarian/access-codes  (wrong - goes to frontend)
❌ http://localhost:8000/librarian/access-codes      (wrong - missing /api)
❌ http://127.0.0.1:8001/api/librarian/access-codes  (wrong - wrong port)
```

**Correct URL:**
```
✅ http://127.0.0.1:8000/api/librarian/access-codes
```

**Solution:** Check `src/utils/api.ts` API_BASE configuration

### Issue 3: CORS Error

**Symptom:** Console shows:
```
Access to fetch at 'http://127.0.0.1:8000/...' from origin 'http://localhost:5173' 
has been blocked by CORS policy
```

**Solution:** Check Django CORS settings in `backend/ithesis_backend/settings.py`

Should have:
```python
CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
```

### Issue 4: Backend Not Running on Port 8000

**Symptom:** Network error, connection refused

**Solution:** 
1. Check Django backend window
2. Should say: "Starting development server at http://127.0.0.1:8000/"
3. If different port, update `src/utils/api.ts`

### Issue 5: Not Authenticated

**Symptom:** No auth headers in request

**Check in Console:**
```javascript
localStorage.getItem('auth')
```

**Should return:**
```json
{"id":1,"username":"...","role":"librarian",...}
```

**If null or undefined:**
- You're not logged in
- Login again from the login page

---

## Debug Script

Run this in the **Browser Console** (F12 → Console tab):

```javascript
// Test 1: Check authentication
const auth = localStorage.getItem('auth');
console.log('Auth data:', auth ? JSON.parse(auth) : 'NOT LOGGED IN');

// Test 2: Check API base URL
console.log('API_BASE from api.ts should be:', 'http://127.0.0.1:8000/api');

// Test 3: Manually test API call
fetch('http://127.0.0.1:8000/api/librarian/access-codes?page=1&page_size=10', {
  headers: {
    'Content-Type': 'application/json',
    'X-User': JSON.parse(localStorage.getItem('auth')).fullName,
    'X-User-Role': JSON.parse(localStorage.getItem('auth')).role,
    'X-User-ID': JSON.parse(localStorage.getItem('auth')).id.toString()
  }
})
.then(r => {
  console.log('Status:', r.status);
  return r.json();
})
.then(data => console.log('Data:', data))
.catch(err => console.error('Error:', err));

// Test 4: Check analytics endpoint
fetch('http://127.0.0.1:8000/api/analytics/summary', {
  headers: {
    'Content-Type': 'application/json',
    'X-User': JSON.parse(localStorage.getItem('auth')).fullName,
    'X-User-Role': JSON.parse(localStorage.getItem('auth')).role,
    'X-User-ID': JSON.parse(localStorage.getItem('auth')).id.toString()
  }
})
.then(r => {
  console.log('Analytics Status:', r.status);
  return r.json();
})
.then(data => console.log('Analytics Data:', data))
.catch(err => console.error('Analytics Error:', err));
```

---

## Expected Results

### If Everything Works:

**Console output:**
```
Auth data: {id: 1, username: "librarian1", role: "librarian", ...}
Status: 200
Data: {results: Array(0), count: 0, num_pages: 1, ...}
Analytics Status: 200
Analytics Data: {totalViews: 0, uniqueUsers: 0, ...}
```

**Django backend window:**
```
[DEBUG] access_codes_list called - Method: GET
INFO "GET /api/librarian/access-codes?page=1&page_size=10 HTTP/1.1" 200

[DEBUG] analytics_summary called - Method: GET
INFO "GET /api/analytics/summary HTTP/1.1" 200
```

### If Something is Wrong:

You'll see specific error messages that tell us exactly what's broken.

---

## Next Steps

1. **Run the debug script** in browser console
2. **Copy the exact error messages** you see
3. **Copy the exact URLs** being called from Network tab
4. **Take a screenshot** of Console and Network tabs

Then we can create a targeted fix based on the actual error!

---

## Quick Fixes Based on Common Errors

### Error: "Cannot read property 'id' of null"
```
Fix: Not logged in. Go to login page and login as librarian.
```

### Error: "Failed to fetch"
```
Fix: Backend not running. Check if Django window is open and showing port 8000.
```

### Error: "404 Not Found"
```
Fix: Wrong URL. Check the Request URL in Network tab and compare with expected URL.
```

### Error: "CORS policy"
```
Fix: Add CORS settings to Django settings.py
```

### No errors, but no data:
```
This is normal! Empty database. Run: fix_analytics_and_access_codes.bat
```

---

## Report Back

Please run the debug script and tell me:
1. What does Console tab show?
2. What does Network tab show?
3. What URLs are being called?
4. What are the exact error messages?

This will tell us EXACTLY what's wrong!

