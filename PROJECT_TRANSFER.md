# iThesis Project Transfer Guide

## 📦 What's Included

This package contains a complete thesis management system with the following features:

### 🎯 Core Features
- **Student Thesis Submission** - Upload PDF theses with metadata
- **Librarian Management** - Review, approve, and manage submissions
- **Admin Panel** - User management and system configuration
- **Certificate Generation** - Automated thesis completion certificates
- **Consent Form Generation** - Automated consent forms for thesis publicity
- **Repository Browsing** - Public access to approved theses
- **Search & Filter** - Find theses by department, type, keywords
- **PDF Thumbnails** - Automatic thumbnail generation for better UX

### 🛠️ Technical Stack
- **Frontend**: React + TypeScript + Tailwind CSS + Vite
- **Backend**: Django + Django REST Framework
- **Database**: SQLite (development) / PostgreSQL (production)
- **PDF Processing**: Poppler, Pillow, ReportLab
- **File Storage**: Local filesystem

## 🚀 Quick Setup (5 minutes)

### 1. Prerequisites
- **Python 3.8+** - [Download](https://python.org)
- **Node.js LTS** - [Download](https://nodejs.org)
- **Java 11+** (optional) - [Download](https://adoptium.net)

### 2. One-Click Setup
```bash
# Windows
setup_for_testing.bat

# Manual setup
npm install --legacy-peer-deps
cd backend && pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py populate_data
```

### 3. Run the System
```bash
# Windows
run_dev.bat

# Manual
# Terminal 1: Backend
cd backend && python manage.py runserver 127.0.0.1:8001

# Terminal 2: Frontend
npm run dev
```

### 4. Access the System
- **Frontend**: http://localhost:5173
- **Admin Panel**: http://localhost:5173/admin
- **API**: http://localhost:8001

## 👥 User Roles & Testing

### 🔑 Admin Account
- **Access**: `/admin`
- **Features**: User management, system settings, analytics
- **Setup**: Created during setup script

### 🔑 Librarian Account
- **Access**: `/librarian`
- **Features**: Thesis management, certificate generation, repository access
- **Setup**: Create via admin panel

### 🔑 Student Account
- **Access**: `/`
- **Features**: Thesis submission, tracking, repository browsing
- **Setup**: Register via public interface

## 🎯 Testing Workflow

### 1. Basic System Test
- [ ] System starts without errors
- [ ] All pages load correctly
- [ ] Database migrations applied
- [ ] Sample data populated

### 2. User Registration Test
- [ ] Student can register new account
- [ ] Student can login successfully
- [ ] Admin can access admin panel
- [ ] Librarian can access dashboard

### 3. Thesis Submission Test
- [ ] Student can upload PDF thesis
- [ ] Upload shows in admin review queue
- [ ] Admin can approve/reject thesis
- [ ] Approved thesis appears in repository

### 4. Certificate & Form Test
- [ ] Librarian can generate certificates
- [ ] Librarian can generate consent forms
- [ ] Generated PDFs download correctly
- [ ] PDF content is properly formatted

### 5. Repository Test
- [ ] Public can browse approved theses
- [ ] Search functionality works
- [ ] Filter by department/type works
- [ ] PDF viewer works for guests

## 🔧 Troubleshooting

### Common Issues & Solutions

#### ❌ Frontend Won't Start
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm cache clean --force
npm install --legacy-peer-deps --force
```

#### ❌ Backend Won't Start
```bash
# Update pip and reinstall
pip install --upgrade pip
pip install -r requirements.txt --no-cache-dir
```

#### ❌ Database Errors
```bash
# Reset database
rm db.sqlite3
python manage.py migrate
python manage.py createsuperuser
python manage.py populate_data
```

#### ❌ Thumbnail Generation Fails
1. Download Poppler from [here](https://github.com/oschwartz10612/poppler-windows)
2. Extract to `C:\poppler`
3. Add `C:\poppler\bin` to system PATH
4. Restart command prompt
5. Run `python manage.py generate_thumbnails`

#### ❌ Permission Errors
- Run as Administrator
- Check file permissions in project folder
- Ensure write access to `theses/` directory

## 📁 Project Structure

```
ithesis/
├── backend/                 # Django backend
│   ├── apps/               # Django apps (models, views, etc.)
│   ├── ithesis_backend/    # Main Django settings
│   ├── theses/             # Uploaded thesis files
│   ├── requirements.txt    # Python dependencies
│   └── manage.py           # Django management script
├── src/                    # React frontend
│   ├── pages/             # Page components
│   │   ├── admin/         # Admin pages
│   │   ├── librarian/     # Librarian pages
│   │   ├── Main/          # Public pages
│   │   └── components/    # Reusable components
│   ├── App.tsx            # Main app component
│   └── main.tsx           # Entry point
├── public/                # Static assets (logos, etc.)
├── dist/                  # Built frontend (generated)
├── setup_for_testing.bat  # Setup script
├── run_dev.bat           # Development runner
└── README.md             # Project documentation
```

## 🎯 Key Features to Test

### 1. Thesis Submission Flow
- Student uploads PDF thesis
- System validates file type and size
- Admin reviews and approves/rejects
- Approved thesis appears in repository

### 2. Certificate Generation
- Librarian selects thesis
- System generates completion certificate
- PDF downloads with proper formatting
- Certificate includes university header and details

### 3. Consent Form Generation
- Librarian selects thesis
- System generates consent form
- PDF includes university header and content
- Form auto-fills with author names

### 4. Repository Browsing
- Public can browse approved theses
- Search by title, author, department
- Filter by submission type, department
- PDF viewer for thesis content

### 5. User Management
- Admin can create librarian accounts
- System handles user roles and permissions
- Librarians can manage thesis submissions
- Students can track submission status

## 🔐 Security Considerations

- **File Uploads**: Only PDF files allowed, size limits enforced
- **User Authentication**: Role-based access control
- **Database**: SQLite for development, PostgreSQL for production
- **API Security**: CORS enabled for localhost development
- **File Storage**: Local filesystem with proper permissions

## 📊 System Requirements

### Minimum Requirements
- **RAM**: 4GB
- **Storage**: 2GB free space
- **OS**: Windows 10+, macOS 10.14+, Ubuntu 18.04+
- **Python**: 3.8+
- **Node.js**: 16+

### Recommended Requirements
- **RAM**: 8GB
- **Storage**: 5GB free space
- **OS**: Windows 11, macOS 12+, Ubuntu 20.04+
- **Python**: 3.9+
- **Node.js**: 18+

## 🆘 Getting Help

### Documentation
- **Setup Guide**: `SETUP_GUIDE.md`
- **README**: `README.md`
- **Project Structure**: See above

### Common Solutions
1. **Port conflicts**: Change ports in `vite.config.ts` and `settings.py`
2. **Module not found**: Check Python/Node.js installation
3. **Database locked**: Close other database connections
4. **Permission errors**: Run as Administrator

### Support
- Check the troubleshooting section above
- Review the setup guide
- Contact the development team

## 🎉 Success Indicators

The system is working correctly when:
- ✅ All services start without errors
- ✅ You can create and login with accounts
- ✅ File uploads work (PDFs)
- ✅ Generated certificates download properly
- ✅ Repository browsing works
- ✅ All user roles function as expected

## 🚀 Next Steps

1. **Test the system** using the checklist above
2. **Customize settings** via the admin panel
3. **Add sample data** using the populate_data command
4. **Configure production** settings for deployment
5. **Set up monitoring** and logging

---

**Ready to test! 🎯**

For any issues or questions, refer to the troubleshooting section or contact the development team.
