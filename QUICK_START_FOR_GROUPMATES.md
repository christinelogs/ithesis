# Quick Start for Groupmates

## 🚀 **Super Simple Setup (4 Steps)**

### **Step 0: Check Prerequisites (NEW!)**
```bash
# Double-click this file to check if you have all required software:
check_prerequisites.bat
```

### **Step 1: Install Required Software**
If you're missing any software, use these batch files:
```bash
# Option A: Download everything automatically
download_prerequisites.bat

# Option B: Get download links and instructions
prerequisites_guide.bat
```

**Required Software:**
- **Python 3.8+** - For backend
- **Node.js LTS** - For frontend  
- **PostgreSQL** - For database
- **Java 11+** - For Elasticsearch (optional)

### **Step 2: Create PostgreSQL Database**
1. Open PostgreSQL (pgAdmin or command line)
2. Create a new database named: `ithesis_db`
3. That's it! (No other configuration needed)

### **Step 3: Setup Development Environment**
```bash
# Double-click this file:
setup_all.bat
```

### **Step 4: Start the Application**
```bash
# Double-click this file:
run_dev.bat
```

## 🎯 **That's It!**

- **Frontend**: http://localhost:5173
- **Backend**: http://localhost:8001
- **Admin**: http://localhost:8001/admin (username: admin, password: admin123)

## 📋 **What the Scripts Do**

### **check_prerequisites.bat** (NEW!)
- Checks if Python, Node.js, PostgreSQL, Java are installed
- Shows download links for missing software
- Automatically starts setup if everything is ready

### **download_prerequisites.bat** (NEW!)
- Downloads Python, Node.js, PostgreSQL, Java installers
- Provides installation instructions
- Creates downloads folder with all installers

### **prerequisites_guide.bat** (NEW!)
- Opens download pages in browser
- Provides step-by-step installation instructions
- Interactive guide for each software

### **setup_all.bat**
- Installs all Python dependencies
- Sets up virtual environment
- Prepares the development environment

### **run_dev.bat**
- Starts backend server on port 8000
- Starts frontend server on port 5173
- Opens browser automatically

## 🔧 **If Something Goes Wrong**

### **Database Connection Issues**
- Make sure PostgreSQL is running
- Verify database `ithesis_db` exists
- Check credentials in `backend/ithesis_backend/settings.py`

### **Port Already in Use**
- Close other applications using ports 8001 or 5173
- Or change ports in the scripts

### **Python/Node Issues**
- Make sure Python 3.8+ and Node.js 16+ are installed
- Run scripts as Administrator if needed

## ✅ **Success Indicators**

You'll know it's working when:
- ✅ Both terminal windows open (backend + frontend)
- ✅ Browser opens to http://localhost:5173
- ✅ You can see the iThesis homepage
- ✅ You can login with admin/admin123

## 🎉 **Ready to Test!**

Once everything is running, you can test:
- Submit thesis with multiple authors
- Browse approved theses
- Librarian review functionality
- Certificate generation
- Document viewing

**Happy Testing!** 🚀
