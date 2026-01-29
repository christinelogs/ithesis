# Deleted Theses Recovery Feature

## Overview

The deleted theses recovery feature allows librarians to view and recover accidentally deleted theses. The system is designed to work seamlessly **without requiring manual backend configuration** from end users.

## How It Works

### Automatic Backward Compatibility

The system automatically detects whether the soft delete feature is enabled:

- **If enabled**: Theses are soft-deleted (marked as deleted but kept in database) and can be recovered
- **If not enabled**: The system falls back to hard delete (permanent deletion) and continues working normally

### User Experience

1. **For Librarians**: 
   - Access "Deleted Theses" from the sidebar
   - View all recently deleted theses
   - Recover any deleted thesis with one click
   - If feature isn't enabled, a friendly message explains what's needed

2. **For System Administrators**:
   - One-time setup: Run `python manage.py migrate` to enable the feature
   - Or use: `python manage.py check_soft_delete --auto-migrate` for automatic setup
   - Check status: `python manage.py check_soft_delete`

## Technical Details

### Backend Architecture

1. **Utility Module** (`apps/soft_delete_utils.py`):
   - Automatically detects if `deleted_at` and `deleted_by` fields exist
   - Provides backward-compatible functions for all operations
   - Handles errors gracefully when fields don't exist

2. **API Endpoints**:
   - `GET /api/theses/deleted/status` - Check if feature is enabled
   - `GET /api/theses/deleted` - List deleted theses
   - `POST /api/theses/<id>/recover` - Recover a deleted thesis

3. **Automatic Fallback**:
   - All queries automatically exclude deleted theses (if feature enabled)
   - Deletion operations use soft delete (if enabled) or hard delete (if not)
   - No code changes needed - works automatically

### Database Schema

When migrations are run, two fields are added to the `Thesis` model:
- `deleted_at`: Timestamp when thesis was deleted
- `deleted_by`: User who deleted the thesis

### Migration

The migration file `0021_add_deleted_fields_to_thesis.py` is automatically created and can be run with:
```bash
python manage.py migrate
```

## Benefits

✅ **Zero Downtime**: System works even if feature isn't enabled  
✅ **User-Friendly**: Clear messages guide administrators  
✅ **Automatic**: No manual code changes required  
✅ **Safe**: Backward compatible with existing data  
✅ **Smart**: Automatically detects feature availability  

## Setup Instructions

### For System Administrators

**Option 1: Standard Migration**
```bash
cd backend
python manage.py migrate
```

**Option 2: Automatic Setup**
```bash
cd backend
python manage.py check_soft_delete --auto-migrate
```

**Option 3: Check Status**
```bash
cd backend
python manage.py check_soft_delete
```

### Verification

After running migrations, verify the feature is enabled:
1. Log in as a librarian
2. Navigate to "Deleted Theses" in the sidebar
3. If you see "No deleted theses found" (not an error message), the feature is enabled

## Notes

- Theses deleted **before** enabling this feature cannot be recovered (they were permanently deleted)
- Theses deleted **after** enabling this feature can be recovered
- Recovery restores the thesis to the repository and re-indexes it in Elasticsearch (if available)
- All recovery actions are logged in the ActivityLog

## Support

If you encounter any issues:
1. Check migration status: `python manage.py check_soft_delete`
2. Verify database connection
3. Check Django logs for errors
4. Ensure you have proper permissions to run migrations

