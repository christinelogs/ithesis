# Fix for Thesis File Persistence Issue

## Problem
Thesis PDF files were disappearing after device shutdown or system restart, showing "HTTP 404: Not Found" errors.

## Root Cause
The `document_file` FileField was storing relative paths (e.g., `theses/2025/01/10/file.pdf`), which could break when:
- Django's storage backend changed
- MEDIA_ROOT configuration changed
- File system structure changed
- System restarted with different environment

## Solution
Added **absolute path** fields to the Thesis model to ensure permanent, reliable file access:

### 1. New Database Fields
- `document_file_absolute_path`: Stores the full absolute path to the thesis PDF
- `executive_summary_absolute_path`: Stores the full absolute path to the executive summary

### 2. Enhanced File Saving
When a thesis is uploaded, the system now:
- Saves the file with Django's FileField (relative path)
- Stores the **absolute path** in the new field
- Verifies the file exists at that location
- Logs the paths for debugging

### 3. Robust File Serving
When serving files, the system now:
1. **FIRST** tries the stored absolute path (highest priority)
2. Falls back to Django's file.path
3. Falls back to MEDIA_ROOT + relative path
4. Falls back to filename search
5. Logs all attempts if file not found

## Setup Instructions

### Step 1: Run Database Migrations
```bash
cd backend
python manage.py makemigrations
python manage.py migrate
```

### Step 2: Fix Existing Theses
Run the management command to populate absolute paths for existing theses:

```bash
# Preview changes (dry run)
python manage.py fix_thesis_paths --dry-run

# Apply fixes
python manage.py fix_thesis_paths
```

This command will:
- Scan all theses in the database
- Find the actual file location for each thesis
- Populate the `document_file_absolute_path` field
- Report any missing files

### Step 3: Verify File Structure
Ensure your media directory structure is intact:

```
backend/media/
├── theses/
│   ├── 2024/
│   │   └── 12/
│   │       └── 31/
│   │           └── [thesis files]
│   └── 2025/
│       └── 01/
│           └── [thesis files]
├── executive_summaries/
│   └── [summary files]
├── thumbnails/
└── backups/
```

### Step 4: Test File Access
1. Start the Django server
2. Browse to a thesis in the interface
3. Click "View Document"
4. Check the server console for file path messages:
   - `✅ Found via stored absolute path: ...` (BEST)
   - `✅ Found via Django .path: ...` (OK)
   - `❌ File not found after trying X strategies` (ERROR)

## How It Works Now

### File Upload Flow
```python
# When a thesis is submitted:
1. File is saved via default_storage
   → relative_path = "theses/2025/01/10/thesis.pdf"

2. Absolute path is computed
   → absolute_path = "/full/path/to/backend/media/theses/2025/01/10/thesis.pdf"

3. Both paths are stored in database
   thesis.document_file = relative_path
   thesis.document_file_absolute_path = absolute_path

4. File existence is verified
   → os.path.exists(absolute_path) == True
```

### File Serving Flow
```python
# When a thesis is viewed:
1. Try stored absolute path
   if thesis.document_file_absolute_path and os.path.exists(path):
       return serve_file(path)  # ✅ FAST & RELIABLE

2. Try Django's file.path (fallback)
   if thesis.document_file.path and os.path.exists(path):
       return serve_file(path)

3. Try MEDIA_ROOT + relative path (fallback)
   path = MEDIA_ROOT + thesis.document_file
   if os.path.exists(path):
       return serve_file(path)

4. Search by filename (last resort)
   search entire theses directory for filename

5. Return 404 if not found
   Log all attempted paths for debugging
```

## Benefits

### ✅ Permanent Storage
- Files won't disappear after system restart
- Paths are absolute and independent of environment
- Direct file system access for maximum reliability

### ✅ Multiple Fallbacks
- 4 strategies to locate files
- Graceful degradation if paths change
- Detailed logging for troubleshooting

### ✅ Easy Recovery
- `fix_thesis_paths` command can repair broken paths
- Automatic file search if absolute path fails
- System notes created for missing files

## Troubleshooting

### If files are still missing after migration:

1. **Check MEDIA_ROOT configuration**
   ```python
   # In settings.py
   MEDIA_ROOT = os.path.abspath(os.path.join(BASE_DIR, 'media'))
   ```

2. **Run the fix command**
   ```bash
   python manage.py fix_thesis_paths
   ```

3. **Check file permissions**
   ```bash
   # Files should be readable (644)
   chmod 644 media/theses/**/*.pdf
   
   # Directories should be accessible (755)
   chmod 755 media/theses/
   ```

4. **Check for orphaned database entries**
   ```bash
   python manage.py verify_files --missing
   ```

5. **Look at server logs**
   - Check console output when viewing thesis
   - Look for "❌ File not found" messages
   - Check "tried_paths" list in error messages

### If new uploads still disappear:

1. **Verify MEDIA_ROOT is absolute**
   ```python
   print(f"MEDIA_ROOT: {settings.MEDIA_ROOT}")
   print(f"Is absolute: {os.path.isabs(settings.MEDIA_ROOT)}")
   ```

2. **Check disk space**
   ```bash
   df -h
   ```

3. **Check file write permissions**
   ```bash
   ls -la backend/media/theses/
   ```

4. **Enable debug logging**
   - Look for "✅ File saved successfully" messages
   - Check the absolute path printed

## Maintenance

### Regular Checks
Run this monthly to ensure file integrity:

```bash
# Check all thesis files
python manage.py verify_files

# Fix any broken paths
python manage.py fix_thesis_paths
```

### Backup Strategy
The system automatically creates backups in `media/backups/` when files are uploaded. Keep these safe!

```bash
# Backup the entire media directory
tar -czf media_backup_$(date +%Y%m%d).tar.gz backend/media/

# Backup just thesis files
tar -czf theses_backup_$(date +%Y%m%d).tar.gz backend/media/theses/
```

## Technical Details

### Database Schema Changes
```sql
-- New fields added to apps_thesis table:
ALTER TABLE apps_thesis ADD COLUMN document_file_absolute_path VARCHAR(1000);
ALTER TABLE apps_thesis ADD COLUMN executive_summary_absolute_path VARCHAR(1000);
```

### File Path Example
```
Relative Path:  theses/2025/01/10/20250110_123456_abc12345_thesis.pdf
Absolute Path:  C:\Users\Acer\Downloads\testing\ithesis\backend\media\theses\2025\01\10\20250110_123456_abc12345_thesis.pdf

In database:
- document_file: "theses/2025/01/10/20250110_123456_abc12345_thesis.pdf"
- document_file_absolute_path: "C:\Users\Acer\Downloads\testing\ithesis\backend\media\theses\2025\01\10\20250110_123456_abc12345_thesis.pdf"
```

## Summary

This fix ensures **permanent, reliable file storage** by:
1. Storing absolute file paths in the database
2. Prioritizing absolute paths when serving files
3. Providing multiple fallback strategies
4. Including tools to fix existing theses
5. Adding comprehensive logging for debugging

**Your thesis files will now persist across system restarts! 🎉**

