# Database Connection Troubleshooting Guide

## 🔍 **Why Your Groupmate Needs to Keep PostgreSQL Open**

### **The Problem:**
- PostgreSQL is running in **manual mode** (only when application is open)
- When they close PostgreSQL → database service stops → Django can't connect → login fails

### **The Solution:**
PostgreSQL needs to run as a **Windows Service** (automatically in background)

---

## 🛠️ **Quick Fixes (Choose One)**

### **Option 1: Fix PostgreSQL Service (Recommended)**
```bash
# Run as Administrator
scripts\fix_postgresql_service.bat
```

**What this does:**
- Installs PostgreSQL as Windows Service
- Sets it to start automatically with Windows
- Your groupmate can close PostgreSQL application
- Database will still work

### **Option 2: Switch to SQLite (Easier)**
```bash
scripts\fix_database_connection.bat
```

**What this does:**
- Creates local SQLite database file
- No PostgreSQL needed at all
- Perfect for development
- Easy to backup (just copy the .db file)

---

## 🔧 **Manual Solutions**

### **Method 1: Enable PostgreSQL Service Manually**

1. **Open Services (Windows + R → services.msc)**
2. **Find "postgresql" service**
3. **Right-click → Properties**
4. **Set Startup Type to "Automatic"**
5. **Click "Start" if not running**
6. **Click "OK"**

### **Method 2: Start PostgreSQL Service via Command Line**

```bash
# Run as Administrator
net start postgresql
sc config postgresql start= auto
```

### **Method 3: Check PostgreSQL Installation**

```bash
# Check if PostgreSQL is installed
psql --version

# Check if service exists
sc query postgresql

# Start service manually
net start postgresql
```

---

## 🚨 **Common Issues & Solutions**

### **Issue 1: "Service not found"**
**Solution:** PostgreSQL not installed as service
- Run: `scripts\fix_postgresql_service.bat` (as Administrator)
- Or reinstall PostgreSQL with "Install as Service" option

### **Issue 2: "Connection refused"**
**Solution:** PostgreSQL not running
- Check Services.msc for "postgresql" service
- Start the service manually
- Check Windows Firewall settings

### **Issue 3: "Authentication failed"**
**Solution:** Wrong database credentials
- Check `backend\ithesis_backend\settings.py`
- Default: username=`postgres`, password=`postgres`
- Database: `ithesis_db`

### **Issue 4: "Database does not exist"**
**Solution:** Run migrations
```bash
cd backend
python manage.py migrate
python manage.py createsuperuser
```

---

## 📋 **Step-by-Step for Your Groupmate**

### **Quick Fix (5 minutes):**
1. **Download the project**
2. **Run:** `scripts\fix_database_connection.bat`
3. **Choose:** "Switch to SQLite" (y)
4. **Done!** No PostgreSQL needed

### **Proper Fix (10 minutes):**
1. **Download the project**
2. **Run as Administrator:** `scripts\fix_postgresql_service.bat`
3. **Restart computer**
4. **Run:** `run_dev.bat`
5. **Done!** PostgreSQL runs automatically

---

## 🎯 **Recommended Solution**

**For Development:** Use SQLite (Option 2)
- ✅ No PostgreSQL installation needed
- ✅ No service management required
- ✅ Easy to backup and share
- ✅ Perfect for development

**For Production:** Use PostgreSQL Service (Option 1)
- ✅ Better performance
- ✅ More features
- ✅ Production-ready

---

## 📞 **If Nothing Works**

### **Emergency Fallback:**
1. **Delete:** `backend\db.sqlite3` (if exists)
2. **Run:** `scripts\fix_database_connection.bat`
3. **Choose:** SQLite option
4. **Create superuser:** `python manage.py createsuperuser`

### **Contact Information:**
- Check `scripts\fix_everything.bat` for comprehensive setup
- All scripts are in the `scripts\` folder
- Run scripts as Administrator when needed

---

## ✅ **Verification**

### **Test if it's working:**
```bash
cd backend
python manage.py check
python manage.py runserver
```

**If you see:**
- ✅ "System check identified no issues"
- ✅ "Starting development server"
- ✅ Can access http://localhost:8000

**Then it's working!** 🎉
