# Deep Analysis and Fix for Data Loading Issues

## Current Situation

**Problem:** Usage Analytics and Access Codes pages fail to load data
**Key Symptom:** NO debug messages appear in Django backend window

This means the API requests are **NOT reaching the backend at all**.

---

## Root Cause Analysis

### What We Know:
1. ✅ Backend endpoints exist and are properly defined
2. ✅ Database tables (AccessCode, Thesis, ActivityLog) exist
3. ✅ Frontend components are rendering
4. ❌ API calls are not reaching the backend

### Possible Causes (in order of likelihood):

1. **JavaScript Error** - Preventing API call from being made
2. **Authentication Issue** - Not logged in or invalid auth data
3. **Wrong API URL** - Frontend calling wrong endpoint
4. **CORS Issue** - Browser blocking the request
5. **Backend Port Issue** - Backend not on expected port 8000

---

## Changes Made for Deep Debugging

### 1. Enhanced API Logging (`src/utils/api.ts`)

Added console logging to **every API call**:

```typescript
export const authenticatedFetch = async (url: string, options: RequestInit = {}) => {
  console.log(`[API] ${options.method || 'GET'} ${finalUrl}`);
  const response = await fetch(finalUrl, ...);
  console.log(`[API] Response: ${response.status} ${response.statusText}`);
  return response;
}
```

**What this does:**
- Logs the exact URL being called
- Logs the response status
- Logs any network errors

### 2. Enhanced Page Logging

**AccessCodes.tsx:**
```typescript
console.log('[AccessCodes] Loading data...', { page, statusFilter });
console.log('[AccessCodes] API URL:', `/librarian/access-codes?${params}`);
```

**UsageAnalytics.tsx:**
```typescript
console.log('[UsageAnalytics] Fetching analytics data...');
console.log('[UsageAnalytics] API responses:', { summaryStatus, activityStatus });
```

**What this does:**
- Shows when pages attempt to load data
- Shows exact parameters being used
- Shows response status codes

### 3. Created Diagnostic Page

**New file:** `src/pages/librarian/DiagnosticPage.tsx`

A complete diagnostic tool that tests:
- ✓ Authentication status
- ✓ API configuration
- ✓ URL building
- ✓ Each API endpoint individually
- ✓ Backend server connectivity

---

## How to Use the New Debugging Tools

### Step 1: Clear Browser Cache
```
Press: Ctrl + Shift + R (hard refresh)
Or: Clear cache in browser settings
```

### Step 2: Open Browser Console
```
1. Press F12
2. Go to Console tab
3. Keep it open
```

### Step 3: Navigate to Pages

**Try Access Codes page:**
1. Click "Access Codes" in menu
2. Watch Console for [AccessCodes] and [API] messages

**Expected Console Output (if working):**
```
[AccessCodes] Loading data... {page: 1, statusFilter: "all"}
[AccessCodes] API URL: /librarian/access-codes?page=1&page_size=10
[API] GET http://127.0.0.1:8000/api/librarian/access-codes?page=1&page_size=10
[API] Response: 200 OK
```

**If you see errors instead:**
```
[API] Error calling ...: TypeError: Failed to fetch
```
This tells us exactly what's wrong!

### Step 4: Use Diagnostic Page

**To access the diagnostic page:**

Option A: Directly navigate to:
```
http://localhost:5173/librarian/diagnostic
```

Option B: Add to the librarian menu (temporary)

This page will:
- ✓ Show your authentication status
- ✓ Test each API endpoint
- ✓ Show exact error messages
- ✓ Verify backend connectivity

---

## Expected Django Backend Output

**When API calls are received, you should see:**

```
[DEBUG] access_codes_list called - Method: GET, Path: /api/librarian/access-codes
INFO "GET /api/librarian/access-codes?page=1&page_size=10 HTTP/1.1" 200 123

[DEBUG] analytics_summary called - Method: GET, Path: /api/analytics/summary
INFO "GET /api/analytics/summary HTTP/1.1" 200 456
```

**If you see NOTHING:**
- The requests are not reaching the backend
- Check browser console for the reason

---

## Troubleshooting Guide

### Scenario 1: Console shows "[API] Error: Failed to fetch"

**Cause:** Backend is not reachable

**Check:**
1. Is Django backend window open?
2. Does it say "Starting development server at http://127.0.0.1:8000/"?
3. Try accessing http://127.0.0.1:8000/api/v1/health/ directly

**Fix:** Restart Django backend using START_HERE.bat

---

### Scenario 2: Console shows "TypeError: Cannot read property 'id' of null"

**Cause:** Not logged in or auth data is invalid

**Check:**
In browser console, run:
```javascript
localStorage.getItem('auth')
```

Should return:
```json
{"id":1,"username":"...","role":"librarian",...}
```

**Fix:** 
1. Clear localStorage: `localStorage.clear()`
2. Login again from login page

---

### Scenario 3: Console shows "404 Not Found"

**Cause:** Wrong URL being called

**Check:**
Look at the exact URL in the [API] log message

**Expected:**
```
[API] GET http://127.0.0.1:8000/api/librarian/access-codes
```

**If different, this tells us what's wrong with the URL construction**

**Fix:** Check API_BASE in src/utils/api.ts

---

### Scenario 4: Console shows CORS error

**Full error:**
```
Access to fetch at 'http://127.0.0.1:8000/...' from origin 'http://localhost:5173'
has been blocked by CORS policy
```

**Cause:** Django CORS settings not allowing frontend origin

**Fix:**
Edit `backend/ithesis_backend/settings.py`:

```python
CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
```

Restart Django backend.

---

### Scenario 5: No console messages at all

**Cause:** JavaScript error before API call

**Check:** Console for ANY red error messages

**Common errors:**
- `Uncaught ReferenceError: apiGet is not defined`
- `TypeError: Cannot access 'API_BASE' before initialization`

**Fix:** Check imports in the page component

---

### Scenario 6: Everything looks fine but still no data

**Console shows:**
```
[API] GET http://127.0.0.1:8000/api/librarian/access-codes
[API] Response: 200 OK
```

**Django shows:**
```
INFO "GET /api/librarian/access-codes HTTP/1.1" 200
```

**But page shows "No data" or "Failed to load"**

**Cause:** This is actually NORMAL! Empty database.

**Fix:** The pages ARE working, they just have no data to show:
```bash
cd backend
python manage.py fix_analytics_and_codes --create-sample-data
```

Then refresh the pages.

---

## Testing Checklist

Run through this checklist:

### ☐ Step 1: Check Authentication
```javascript
// In browser console:
localStorage.getItem('auth')
```
- [ ] Returns valid JSON with id, role, etc.

### ☐ Step 2: Check API Configuration
```javascript
// Open src/utils/api.ts and verify:
```
- [ ] API_BASE = 'http://127.0.0.1:8000/api' in dev mode

### ☐ Step 3: Check Django Backend
- [ ] Django window is open
- [ ] Shows "Starting development server at http://127.0.0.1:8000/"
- [ ] No red errors in the window

### ☐ Step 4: Test with Browser Console
1. Open Console (F12)
2. Navigate to Access Codes page
3. Look for [API] messages

**Expected:**
- [ ] See "[AccessCodes] Loading data..."
- [ ] See "[API] GET http://127.0.0.1:8000/api/..."
- [ ] See "[API] Response: 200 OK"

### ☐ Step 5: Check Django Logs
After navigating to the pages:

- [ ] Django window shows "[DEBUG] access_codes_list called"
- [ ] Django window shows "INFO ... 200"

### ☐ Step 6: Use Diagnostic Page
1. Navigate to http://localhost:5173/librarian/diagnostic
2. Click "Run Tests Again"
3. Review results

**Expected:**
- [ ] All tests show ✓ (success)
- [ ] API endpoints return 200 status

---

## Next Steps

1. **Refresh your browser** (Ctrl + Shift + R) to load the new debugging code

2. **Open Browser Console** (F12) and keep it visible

3. **Navigate to Access Codes page** and look for:
   - [AccessCodes] messages
   - [API] messages
   - Any error messages in red

4. **Copy the exact console output** and tell me:
   - What [API] URLs are being called?
   - What are the response statuses?
   - Are there any error messages?
   - What do you see in the Network tab?

5. **Check Django backend window**:
   - Do you see [DEBUG] messages?
   - Do you see INFO messages with status 200?
   - Are there any error messages?

6. **Try the Diagnostic Page** at:
   ```
   http://localhost:5173/librarian/diagnostic
   ```
   This will give us a complete report of what's working and what's not.

---

## Files Modified

1. ✅ `src/utils/api.ts` - Added comprehensive logging
2. ✅ `src/pages/librarian/AccessCodes.tsx` - Added page-level logging
3. ✅ `src/pages/librarian/UsageAnalytics.tsx` - Added page-level logging
4. ✅ `src/pages/librarian/DiagnosticPage.tsx` - NEW! Complete diagnostic tool

---

## Summary

**The new debugging features will tell us EXACTLY what's wrong.**

With the console logs, we'll see:
- ✓ If the API calls are being made
- ✓ What URLs are being called
- ✓ What responses are being received
- ✓ Any errors that occur

**Please refresh your browser and report back what you see in the console!**

This will give us the precise information needed to fix the issue once and for all.

