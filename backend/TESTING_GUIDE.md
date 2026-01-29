# Email Testing Guide for iThesis

This guide will help you test all email functionality step by step.

## Step 1: Test Email Domain Validation ✅

**Status: PASSED** - All validation tests passed!

Run this to verify email domain restrictions:
```powershell
cd ithesis/backend
python test_email_validation.py
```

**Expected Result:** All 11 tests should pass, confirming only `@g.batstate-u.edu.ph` emails are accepted.

## Step 2: Check Current Email Configuration

Run the email configuration test:
```powershell
python test_email.py
```

**Current Status:** Email is NOT configured (using console backend)

**What you'll see:**
- Backend: `console.EmailBackend` (emails print to console, not sent)
- Has User: No
- Has Password: No

## Step 3: Configure School SMTP Server

You need to get SMTP settings from your IT department. Common options:

### Option A: Microsoft Exchange/Office 365
```powershell
$env:EMAIL_HOST = "smtp.office365.com"
$env:EMAIL_PORT = "587"
$env:EMAIL_USE_TLS = "True"
$env:EMAIL_HOST_USER = "your-email@g.batstate-u.edu.ph"
$env:EMAIL_HOST_PASSWORD = "your-password"
$env:DEFAULT_FROM_EMAIL = "noreply@ithesis.batstate-u.edu.ph"
$env:FRONTEND_URL = "http://localhost:5173"
```

### Option B: Google Workspace for Education
```powershell
$env:EMAIL_HOST = "smtp.gmail.com"
$env:EMAIL_PORT = "587"
$env:EMAIL_USE_TLS = "True"
$env:EMAIL_HOST_USER = "your-email@g.batstate-u.edu.ph"
$env:EMAIL_HOST_PASSWORD = "your-app-password"  # Need to generate app password
$env:DEFAULT_FROM_EMAIL = "noreply@ithesis.batstate-u.edu.ph"
$env:FRONTEND_URL = "http://localhost:5173"
```

### Option C: Custom University SMTP
```powershell
# Ask IT department for these values
$env:EMAIL_HOST = "mail.batstate-u.edu.ph"  # Or smtp.batstate-u.edu.ph
$env:EMAIL_PORT = "587"  # Or 465 for SSL
$env:EMAIL_USE_TLS = "True"
$env:EMAIL_HOST_USER = "your-email@g.batstate-u.edu.ph"
$env:EMAIL_HOST_PASSWORD = "your-password"
$env:DEFAULT_FROM_EMAIL = "noreply@ithesis.batstate-u.edu.ph"
$env:FRONTEND_URL = "http://localhost:5173"
```

## Step 4: Test SMTP Connection

After setting environment variables, test the connection:
```powershell
python test_email.py
```

**Expected Output:**
- Backend should change to `smtp.EmailBackend`
- Connection test should succeed
- You can then send a test email

## Step 5: Send Test Email

When prompted by `test_email.py`, enter a school email:
```
Enter email address to send test email to: test@g.batstate-u.edu.ph
```

**Note:** Must be a `@g.batstate-u.edu.ph` email (domain restriction enforced)

## Step 6: Test Password Reset Flow

1. **Start Django server:**
   ```powershell
   python manage.py runserver
   ```

2. **Open browser:** http://localhost:5173/#/forgot-password

3. **Test Cases:**
   - ✅ Enter valid school email: `student@g.batstate-u.edu.ph` → Should work
   - ❌ Enter Gmail: `test@gmail.com` → Should show error
   - ❌ Enter invalid format: `not-an-email` → Should show error

4. **Check email inbox** (if SMTP configured) or console output (if using console backend)

## Step 7: Test Admin Account Creation

1. **Login as admin**
2. **Go to:** Manage Librarians → Add Librarian
3. **Test Cases:**
   - ✅ Valid: `librarian@g.batstate-u.edu.ph` → Should work
   - ❌ Invalid: `librarian@gmail.com` → Should show error
   - ❌ Invalid: `librarian@batstate-u.edu.ph` → Should show error

## Step 8: Test Email Notifications

1. **Submit a new thesis** (as guest/student)
2. **Check librarian emails** - All librarians with `@g.batstate-u.edu.ph` emails should receive notification
3. **Check console/logs** if SMTP not configured

## Testing Checklist

- [x] Email domain validation works (only @g.batstate-u.edu.ph accepted)
- [ ] SMTP server configured
- [ ] SMTP connection test passes
- [ ] Test email sent successfully
- [ ] Password reset email works
- [ ] Admin account creation validates email domain
- [ ] Librarian notification emails work

## Troubleshooting

### "Email not configured"
- Set `EMAIL_HOST_USER` and `EMAIL_HOST_PASSWORD` environment variables
- Restart Django server after setting variables

### "Authentication failed"
- Verify username/password are correct
- For Gmail: Use App Password, not regular password
- Contact IT if using school SMTP

### "Connection refused"
- Check firewall settings
- Verify SMTP host and port are correct
- Try different port (587 vs 465)

### "Only school email addresses allowed"
- This is expected! Only `@g.batstate-u.edu.ph` emails work
- Use a school email address for testing

## Quick Test Commands

```powershell
# Test validation
python test_email_validation.py

# Test configuration
python test_email.py

# Test via API (after starting server)
Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/admin/test-email" -Method GET
```

## Need Help?

1. Check `SCHOOL_EMAIL_CONFIG.md` for SMTP configuration details
2. Contact IT department for school SMTP server settings
3. Review Django logs for detailed error messages
4. Test email domain validation is working (Step 1)

