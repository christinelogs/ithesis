# Database Information for Testing

## 🗄️ Current Database State

Your database is **ready for testing** with the following data:

### **Sample Data Available**
- **22 Theses** - Mix of approved, pending, and rejected
- **23 Authors** - Properly linked to theses using the new Author model
- **5 Departments** - Computer Science, IT, Engineering, etc.
- **3 Users** - Including admin accounts

### **Database Schema**
- ✅ **All migrations applied** (including new GeneratedDocument model)
- ✅ **Multiple authors support** - New Author model with many-to-many relationships
- ✅ **Certificate persistence** - GeneratedDocument model for storing certificates
- ✅ **File organization** - Local storage with organized folder structure

## 🔧 Database Setup Options

### **Option 1: Use Existing Data (Recommended)**
Your database already has sample data. Just run:
```bash
cd backend
python manage.py runserver 8001
```

### **Option 2: Fresh Database**
If you want to start fresh:
```bash
cd backend
python manage.py migrate
python manage.py createsuperuser
python manage.py populate_data
```

### **Option 3: Restore from Backup**
If you need to restore the current state:
```bash
cd backend
python manage.py loaddata database_backup.json
```

## 📊 What's in the Database

### **Sample Theses Include:**
- Various submission types (new, resubmission)
- Different departments and years
- Multiple authors per thesis
- Different statuses (approved, pending, rejected)

### **Test Scenarios Available:**
1. **Browse approved theses** - See how multiple authors display
2. **Submit new thesis** - Test the new multiple authors form
3. **Review submissions** - Librarian can approve/reject
4. **Generate certificates** - Test the new persistence feature
5. **Admin panel** - Full access to all data

## 🚨 Important Notes

### **Database File Location**
- **SQLite Database**: `backend/db.sqlite3` (no installation needed!)
- **Media Files**: `backend/theses/` (organized by status/year/department)
- **Generated Documents**: `backend/theses/generated/`

**Important**: The project uses SQLite (included with Python) - no PostgreSQL or MySQL installation required!

### **Backup Files**
- `database_backup.json` - Full database backup
- `database_setup.bat` - Automated database setup script

### **If You Encounter Issues:**
1. **Database locked**: Stop the server and try again
2. **Migration errors**: Run `python manage.py migrate --run-syncdb`
3. **Data missing**: Run `python manage.py populate_data`

## 🎯 Testing Focus Areas

### **Multiple Authors Feature**
- Submit thesis with 2-3 authors
- Verify all authors appear in browse pages
- Check librarian review shows all authors
- Test certificate generation with multiple authors

### **Certificate Persistence**
- Generate a certificate
- Refresh the page
- Verify button shows "View" not "Generate"
- Test viewing the generated certificate

### **Document Management**
- Test PDF upload and viewing
- Verify thumbnails generate correctly
- Test download functionality

## ✅ Database Status: READY FOR TESTING

Your database is properly configured with:
- ✅ All migrations applied
- ✅ Sample data loaded
- ✅ Multiple authors support working
- ✅ Certificate persistence enabled
- ✅ File organization working

**You can start testing immediately!** 🚀
