# Quick Start: Enhanced File Storage System

## What Was Fixed

✅ **Thesis files now persist permanently** - even after device shutdown/restart
✅ **Automatic backups** created for every upload
✅ **Smart file recovery** if paths get broken
✅ **Comprehensive error handling** with detailed logs

---

## How to Verify It's Working

### 1. Start the Server

```bash
cd ithesis/backend
python manage.py runserver
```

**You should see**:
```
✅ Created directory: theses
✅ Created directory: executive_summaries
✅ Created directory: backups
...
```

This means the system is automatically creating permanent storage directories.

### 2. Upload a Thesis

Upload a thesis through the web interface (as student, librarian, or admin).

**Check the console logs for**:
```
✅ File saved successfully: /full/path/to/file.pdf (123456 bytes)
✅ Backup created: /full/path/to/backup.pdf
```

### 3. Verify Files Exist

```bash
# Check main storage
ls -la media/theses/

# Check backups
ls -la media/backups/theses/
```

You should see your uploaded files in both locations.

### 4. Test After Restart

1. Stop the server (Ctrl+C)
2. Restart: `python manage.py runserver`
3. Open a thesis document in the web interface
4. **The document should load correctly**

---

## Verification Command

Run this anytime to check system health:

```bash
python manage.py verify_files
```

**Sample Output**:
```
==========================================
  iThesis File Integrity Verification
==========================================

📁 Ensuring directory structure...
  ✅ All directories exist

🔍 Verifying thesis files...

Total theses: 15
✅ Verified: 15
❌ Missing: 0
⚠️  Empty files: 0

==========================================
  Verification Complete
==========================================
```

---

## If Files Are Missing

### Quick Fix

```bash
python manage.py verify_files --fix
```

This will automatically:
1. Search for missing files
2. Update database paths
3. Report what was fixed

### Manual Recovery

1. Check backups:
   ```bash
   ls media/backups/theses/
   ```

2. Copy backup to main location:
   ```bash
   cp media/backups/theses/thesis_ID_*.pdf media/theses/YYYY/MM/DD/
   ```

3. Run verification:
   ```bash
   python manage.py verify_files --fix
   ```

---

## Key Improvements

### Before (Problematic)
- Files stored with relative paths
- No verification if file actually saved
- No backups
- Files disappeared after restart

### After (Fixed)
- **Absolute paths** - `/full/path/to/media/theses/...`
- **Immediate verification** - checks file exists and has content
- **Automatic backups** - every file backed up on upload
- **Smart recovery** - multiple strategies to find files
- **Detailed logging** - know exactly what's happening

---

## File Locations

All files are stored in:
```
ithesis/backend/media/
├── theses/              ← Main thesis storage (PERMANENT)
├── executive_summaries/ ← Executive summaries
└── backups/            ← Automatic backups
    └── theses/         ← Thesis backups
```

These directories are **permanent** and will survive:
- Server restarts
- Device shutdowns
- System reboots

---

## Maintenance Tips

### Weekly
```bash
# Check system health
python manage.py verify_files
```

### Monthly
```bash
# Create fresh backups
python manage.py verify_files --backup-all

# Check for orphaned files
python manage.py verify_files --cleanup-orphans
```

### After Issues
```bash
# Attempt automatic fix
python manage.py verify_files --fix
```

---

## What Happens on Upload

1. **File Validation** - Check PDF is valid, not empty
2. **Unique Naming** - Generate timestamp + hash to prevent overwrites
3. **Directory Creation** - Ensure upload directory exists
4. **Save File** - Write to permanent storage
5. **Verification** - Confirm file exists and has content
6. **Backup Creation** - Make automatic backup copy
7. **Database Update** - Store verified path
8. **Activity Log** - Record operation with details

All with comprehensive error handling at each step!

---

## Troubleshooting

### Problem: Still getting "File not found"

**Check 1**: Are directories created?
```bash
ls -la media/
```
Should show: theses, executive_summaries, backups

**Check 2**: Do files exist?
```bash
find media/theses -name "*.pdf"
```
Should list all uploaded PDFs

**Check 3**: Run verification
```bash
python manage.py verify_files --fix
```

**Check 4**: Check permissions
```bash
ls -la media/
```
Directories should be readable/writable

### Problem: Backups taking space

**Solution**: Keep last 3 months only
```bash
find media/backups/theses/ -type f -mtime +90 -delete
```

---

## Testing Checklist

- [ ] Server starts without errors
- [ ] Directories auto-created (check console)
- [ ] Upload thesis succeeds
- [ ] View uploaded thesis works
- [ ] Console shows backup creation log
- [ ] Files visible in `media/theses/`
- [ ] Backups visible in `media/backups/`
- [ ] Restart server - files still accessible
- [ ] `verify_files` command works
- [ ] All verifications pass

---

## Need Help?

1. **Check logs**: Server console shows detailed operations
2. **Run verification**: `python manage.py verify_files`
3. **Check documentation**: See `FILE_STORAGE_GUIDE.md`
4. **Review Activity Logs**: Admin panel → Activity Logs

---

## Summary

Your thesis file storage is now:
- **Permanent** ✅
- **Backed up** ✅
- **Verified** ✅
- **Recoverable** ✅
- **Monitored** ✅

**You can safely shutdown your device** - files will remain!

