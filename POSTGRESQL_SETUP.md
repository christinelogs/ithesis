# PostgreSQL Setup for iThesis

## 🐘 **Yes, You're Right - We Use PostgreSQL!**

The project uses **PostgreSQL** as the database, not SQLite. Here's what your groupmates need to know:

## 📋 **Prerequisites for Your Groupmates**

### **Required Software:**
1. **PostgreSQL** - [Download here](https://www.postgresql.org/download/)
2. **Python** (v3.8 or higher) - [Download here](https://python.org/)
3. **Node.js** (v16 or higher) - [Download here](https://nodejs.org/)

### **Database Configuration:**
- **Database Name**: `ithesis_db`
- **Username**: `postgres`
- **Password**: `postgres`
- **Host**: `localhost`
- **Port**: `5432`

## 🚀 **Setup Instructions for Your Groupmates**

### **Step 1: Install PostgreSQL**
1. Download PostgreSQL from [postgresql.org](https://www.postgresql.org/download/)
2. Install with default settings
3. Remember the password you set for the `postgres` user
4. Make sure PostgreSQL service is running

### **Step 2: Create Database**
```sql
-- Connect to PostgreSQL as postgres user
-- Create the database
CREATE DATABASE ithesis_db;

-- Grant permissions (if needed)
GRANT ALL PRIVILEGES ON DATABASE ithesis_db TO postgres;
```

### **Step 3: Install Python Dependencies**
```bash
cd backend
pip install -r requirements.txt
```

### **Step 4: Run Migrations**
```bash
cd backend
python manage.py makemigrations
python manage.py migrate
```

### **Step 5: Create Admin User**
```bash
python manage.py createsuperuser
```

### **Step 6: Load Sample Data**
```bash
python manage.py populate_data
```

## 🔧 **Database Connection Details**

### **Current Configuration:**
```python
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'ithesis_db',
        'USER': 'postgres',
        'PASSWORD': 'postgres',
        'HOST': 'localhost',
        'PORT': '5432',
    }
}
```

### **If Your Groupmates Have Different Credentials:**
They can update `backend/ithesis_backend/settings.py` with their PostgreSQL credentials.

## 📊 **Current Database State**

Your PostgreSQL database contains:
- ✅ **22 Theses** with multiple authors
- ✅ **23 Authors** properly linked
- ✅ **5 Departments** 
- ✅ **3 Users** (including admin)
- ✅ **All migrations applied**

## 🚨 **Troubleshooting**

### **"Database does not exist"**
```sql
CREATE DATABASE ithesis_db;
```

### **"Connection refused"**
- Make sure PostgreSQL service is running
- Check if port 5432 is available
- Verify credentials in settings.py

### **"Permission denied"**
```sql
GRANT ALL PRIVILEGES ON DATABASE ithesis_db TO postgres;
```

### **"Module not found: psycopg2"**
```bash
pip install psycopg2-binary
```

## 🎯 **Quick Start for Your Groupmates**

### **If PostgreSQL is Already Set Up:**
1. Make sure PostgreSQL is running
2. Run `setup_for_testing.bat`
3. Run `start_testing.bat`
4. Open http://localhost:5173

### **If Fresh Setup:**
1. Install PostgreSQL
2. Create `ithesis_db` database
3. Follow the setup steps above
4. Start testing!

## ✅ **Verification**

Your groupmates can verify the setup works by running:
```bash
cd backend
python manage.py check
python manage.py shell -c "from apps.models import Thesis; print(f'Theses: {Thesis.objects.count()}')"
```

**Expected output**: No errors and thesis count > 0

---

**Summary**: Yes, you're absolutely right - we use PostgreSQL! Your groupmates need to install PostgreSQL and create the `ithesis_db` database before they can test the application.
