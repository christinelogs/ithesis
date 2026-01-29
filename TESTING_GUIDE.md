# iThesis Testing Guide

## 🚀 Quick Start for Testers

### Prerequisites
- **Node.js** (v16 or higher) - [Download here](https://nodejs.org/)
- **Python** (v3.8 or higher) - [Download here](https://python.org/)
- **Git** - [Download here](https://git-scm.com/)

**Note**: The project uses PostgreSQL. Make sure PostgreSQL is installed and running on your system.

### 1. Clone and Setup
```bash
# Clone the repository
git clone [YOUR_REPO_URL]
cd ithesis

# Install frontend dependencies
npm install

# Install backend dependencies
cd backend
pip install -r requirements.txt
```

### 2. Database Setup
```bash
# Navigate to backend directory
cd backend

# Make sure PostgreSQL is running on your system
# Database: ithesis_db
# User: postgres
# Password: postgres
# Host: localhost
# Port: 5432

# Option A: Use existing database (recommended)
# The database already has sample data - just start the server!

# Option B: Fresh setup (if needed)
python manage.py makemigrations
python manage.py migrate
python manage.py createsuperuser
python manage.py populate_data

# Option C: Restore from backup
python manage.py loaddata database_backup.json
```

**Note**: Your PostgreSQL database already contains 22 theses, 23 authors, and 5 departments ready for testing!

### 3. Start the Application
```bash
# Terminal 1 - Start Backend (Port 8001)
cd backend
python manage.py runserver 8001

# Terminal 2 - Start Frontend (Port 5173)
cd ..  # Go back to project root
npm run dev
```

### 4. Access the Application
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:8001
- **Admin Panel**: http://localhost:8001/admin

---

## 🧪 Testing Scenarios

### **Student/Guest Testing**

#### 1. Browse Theses
- [ ] Visit homepage
- [ ] Browse approved theses
- [ ] Use search functionality
- [ ] Filter by department/year
- [ ] View thesis details
- [ ] Test "View Document" button
- [ ] Test "Download" button

#### 2. Submit New Thesis
- [ ] Click "Submit Thesis"
- [ ] Fill out form with **multiple authors** (test 1-3 authors)
- [ ] Upload PDF file
- [ ] Submit and verify tracking code
- [ ] Check submission appears in "My Submissions"

#### 3. Document Viewer
- [ ] Click "View Document" on any thesis
- [ ] Verify PDF loads in viewer
- [ ] Test "Open in new tab" button
- [ ] Test "Close" button

### **Librarian Testing**

#### 1. Librarian Login
- [ ] Use admin credentials to login
- [ ] Navigate to Librarian Dashboard
- [ ] Verify dashboard loads with statistics

#### 2. Review Submissions
- [ ] Go to "Review Submissions"
- [ ] View pending submissions
- [ ] Click on submission to see details
- [ ] Verify **multiple authors** display correctly
- [ ] Test "Approve" and "Reject" actions
- [ ] Test "View Document" for submissions

#### 3. Browse Repository
- [ ] Go to "Browse Repository"
- [ ] View approved theses
- [ ] Test search and filters
- [ ] Verify author display shows all authors

#### 4. Generate Certificates/Forms
- [ ] Go to "Certificates & Forms"
- [ ] Select an approved thesis
- [ ] Test "Generate Certificate" button
- [ ] Verify student names auto-fill from authors
- [ ] Generate certificate and verify it saves
- [ ] Refresh page and verify button shows "View" instead of "Generate"
- [ ] Test "View Certificate" functionality

#### 5. Usage Analytics
- [ ] Go to "Usage Analytics"
- [ ] View submission statistics
- [ ] Check department/year breakdowns

### **Admin Testing**

#### 1. Admin Panel
- [ ] Go to http://localhost:8001/admin
- [ ] Login with superuser credentials
- [ ] Navigate through all sections:
  - Users
  - Departments
  - Theses
  - Authors
  - Generated Documents
  - Activity Logs

#### 2. User Management
- [ ] Create new librarian accounts
- [ ] Test access control
- [ ] Verify librarian permissions

---

## 🐛 Common Issues & Solutions

### **"View Document" Not Working**
- **Issue**: White/black screen or error
- **Solution**: Check if backend is running on port 8001
- **Check**: Visit http://localhost:8001/api/theses/ directly

### **Authors Not Showing**
- **Issue**: Only 1-2 authors displayed despite submitting 3
- **Solution**: This should be fixed - verify multiple authors display in all views

### **Certificate Button Reverts to "Generate"**
- **Issue**: Button shows "Generate" after page refresh
- **Solution**: Run database migrations:
  ```bash
  cd backend
  python manage.py makemigrations
  python manage.py migrate
  ```

### **Frontend Not Loading**
- **Issue**: Blank page or connection errors
- **Solution**: 
  - Check if both servers are running
  - Verify ports 5173 (frontend) and 8001 (backend)
  - Check browser console for errors

### **Database Errors**
- **Issue**: Migration or database errors
- **Solution**:
  ```bash
  cd backend
  python manage.py migrate --run-syncdb
  ```

---

## 📋 Test Data

### **Sample Departments**
- Computer Science (CS)
- Information Technology (IT)
- Engineering (ENG)
- Business Administration (BA)

### **Sample Users**
- **Admin**: Use the superuser account you created
- **Librarian**: Create via admin panel or use existing accounts

### **Sample Theses**
- The system includes sample data if you run `python manage.py populate_data`
- Or submit new theses through the frontend

---

## 🔍 What to Test Specifically

### **New Multiple Authors Feature**
1. **Submit thesis with 3 authors**
2. **Verify all 3 authors appear in:**
   - Librarian review page
   - Browse pages (main and librarian)
   - Certificate generation (auto-fill)
   - Admin panel

### **Certificate Persistence**
1. **Generate a certificate**
2. **Refresh the page**
3. **Verify button shows "View" not "Generate"**
4. **Test viewing the generated certificate**

### **Document Viewing**
1. **Test both main browse and librarian browse**
2. **Verify PDFs load properly**
3. **Test both iframe viewer and "open in new tab"**

---

## 📞 Support

If you encounter issues:
1. Check the browser console (F12) for errors
2. Check the terminal running the backend for errors
3. Verify both servers are running on correct ports
4. Try refreshing the page or restarting servers

---

## 🎯 Success Criteria

The system should work smoothly with:
- ✅ Multiple authors support throughout
- ✅ Document viewing working properly
- ✅ Certificate generation and persistence
- ✅ All user roles functioning correctly
- ✅ No major errors or crashes

**Happy Testing! 🚀**
