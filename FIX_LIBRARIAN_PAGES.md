# Fix for Usage Analytics & Access Codes Pages

## Problem

The "Usage Analytics" and "Access Codes" pages in the librarian interface are failing to load data.

## Common Causes

1. **Empty Database** - No data exists yet (most common for new installations)
2. **Missing Tables** - Database migrations haven't been run
3. **API Connection Issues** - Frontend can't reach backend endpoints
4. **Authentication Issues** - Not properly logged in as librarian

---

## Quick Fix (Recommended)

**Run this batch file:**

```bash
double-click: fix_analytics_and_access_codes.bat
```

This will:
1. ✅ Check if database tables exist
2. ✅ Verify API endpoints are working
3. ✅ Optionally create sample data for testing
4. ✅ Show you exactly what's wrong

---

## Manual Fix Steps

### Step 1: Check Database Migrations

Open Command Prompt in the `backend` folder:

```bash
cd backend
python manage.py makemigrations
python manage.py migrate
```

### Step 2: Test the Endpoints

```bash
python test_endpoints.py
```

This will show you if the database tables are accessible.

### Step 3: Create Sample Data (Optional)

If you have an empty database and want to test the pages:

```bash
python manage.py fix_analytics_and_codes --create-sample-data
```

This creates:
- 5 sample access codes
- 5 sample theses
- 20 sample activity logs

### Step 4: Restart Django Backend

After running the fixes:
1. Close the Django backend window (from `START_HERE.bat`)
2. Restart `START_HERE.bat`
3. Refresh the librarian pages in your browser

---

## What Each Page Needs

### Usage Analytics Page

**Requires:**
- ✅ Thesis records in database
- ✅ ActivityLog records for tracking views
- ✅ Department records

**Empty State:** If no data exists, it will show zeros (0) but should still load without errors.

### Access Codes Page

**Requires:**
- ✅ AccessCode table exists in database

**Empty State:** Shows "No access codes found" - this is normal if you haven't generated any codes yet.

---

## Verification Steps

After running the fixes, verify each page:

### 1. Access Codes Page

- ✅ Page loads without errors
- ✅ Can click "Generate New Codes" button
- ✅ Can filter by status (Unused/Used/Expired)
- ✅ Pagination works

**Expected behavior with no data:**
```
No access codes found
```

### 2. Usage Analytics Page

- ✅ Page loads without errors
- ✅ Stats show numbers (even if zeros)
- ✅ Charts render (may be empty)
- ✅ Recent Activity table shows (may say "No recent activity")

**Expected behavior with no data:**
```
Total Views: 0
Unique Users: 0
Avg. Reads: 0
Top Dept: N/A
```

---

## Troubleshooting

### Error: "Failed to load access codes"

**Cause:** AccessCode table doesn't exist in database

**Fix:**
```bash
cd backend
python manage.py migrate
```

### Error: "Failed to load analytics data"

**Cause:** Thesis or ActivityLog table issues

**Fix:**
```bash
cd backend
python manage.py migrate
python manage.py fix_analytics_and_codes --create-sample-data
```

### Error: 404 Not Found for API calls

**Cause:** Backend not running or wrong port

**Fix:**
1. Make sure Django backend is running (check `START_HERE.bat`)
2. Django should be on port 8000
3. Check browser console for the exact URL being called

### Error: 403 Forbidden

**Cause:** Not authenticated as librarian

**Fix:**
1. Make sure you're logged in
2. Make sure your account has librarian role
3. Check `localStorage.getItem('auth')` in browser console

### Page loads but shows "No data"

**This is normal!** If your database is empty:
- Usage Analytics will show zeros
- Access Codes will show "No access codes found"

**To add test data:**
```bash
cd backend
python manage.py fix_analytics_and_codes --create-sample-data
```

---

## Backend API Endpoints Being Called

### Access Codes Page:
- `GET /api/v1/librarian/access-codes` - List codes
- `POST /api/v1/librarian/access-codes/generate` - Generate new codes
- `DELETE /api/v1/librarian/access-codes/clear` - Clear all codes

### Usage Analytics Page:
- `GET /api/v1/analytics/summary` - Get analytics summary
- `GET /api/v1/analytics/recent-activity` - Get recent activity
- `GET /api/v1/analytics/export-csv` - Export CSV
- `GET /api/v1/analytics/export-report` - Export report

**Check Django backend window** - you should see these API calls logged when you load the pages.

---

## Expected Django Backend Output

When the pages load successfully, you should see in the Django window:

```
[DEBUG] access_codes_list called - Method: GET, Path: /api/v1/librarian/access-codes
INFO "GET /api/v1/librarian/access-codes?page=1&page_size=10 HTTP/1.1" 200 XX

[DEBUG] analytics_summary called - Method: GET, Path: /api/v1/analytics/summary
INFO "GET /api/v1/analytics/summary HTTP/1.1" 200 XX

[DEBUG] analytics_recent_activity called - Method: GET, Path: /api/v1/analytics/recent-activity
INFO "GET /api/v1/analytics/recent-activity HTTP/1.1" 200 XX
```

All should return **200** status (success).

---

## Still Having Issues?

### Check Django Backend Logs

Look at the Django backend window for error messages. Common errors:
- `DatabaseError` - Run migrations
- `DoesNotExist` - Tables missing, run migrations
- `500 Internal Server Error` - Check the traceback in Django window

### Check Browser Console

Press `F12` in browser and check the Console tab:
- Red errors show API failures
- Check the Network tab to see which API call failed
- Look for 404, 500, or network errors

### Run Full Diagnostic

```bash
cd backend
python test_endpoints.py
```

This tests everything and shows exactly what's broken.

---

## Summary

**Quick Fix:**
```
1. Double-click: fix_analytics_and_access_codes.bat
2. Follow the prompts
3. Refresh browser pages
```

**Manual Fix:**
```
1. cd backend
2. python manage.py migrate
3. python manage.py fix_analytics_and_codes --create-sample-data
4. Restart Django backend
5. Refresh browser
```

**Still broken?** Check Django window for specific error messages and refer to the Troubleshooting section above.

---

## Files Created

- `fix_analytics_and_access_codes.bat` - Quick fix batch file
- `backend/test_endpoints.py` - Diagnostic script
- `backend/apps/management/commands/fix_analytics_and_codes.py` - Fix command
- This guide - `FIX_LIBRARIAN_PAGES.md`

