# iThesis Setup Guide

## 🎯 Quick Start

### Prerequisites
- **Python 3.8+** - [Download here](https://python.org)
- **Node.js LTS** - [Download here](https://nodejs.org)
- **Java 11+** (optional) - [Download here](https://adoptium.net) for Elasticsearch

### One-Click Setup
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

## 🚀 Running the System

### Recommended Method
```bash
# Windows
run_dev.bat

# Manual
# Terminal 1: Backend
cd backend && python manage.py runserver 127.0.0.1:8001

# Terminal 2: Frontend
npm run dev
```

### Access Points
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:8001
- **Admin Panel**: http://localhost:5173/admin

## 👥 User Roles & Testing

### 1. Admin Account
- **Access**: Admin panel at `/admin`
- **Features**: User management, system settings, analytics
- **Setup**: Created during `setup_for_testing.bat`

### 2. Librarian Account
- **Access**: Librarian dashboard at `/librarian`
- **Features**: Thesis management, certificate generation, repository access
- **Setup**: Create via admin panel or use existing

### 3. Student Account
- **Access**: Public interface at `/`
- **Features**: Thesis submission, tracking, repository browsing
- **Setup**: Register via public interface

## 🔧 Troubleshooting

### Common Issues

#### Frontend Issues
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm cache clean --force
npm install --legacy-peer-deps --force
```

#### Backend Issues
```bash
# Update pip and reinstall
pip install --upgrade pip
pip install -r requirements.txt --no-cache-dir
```

#### Database Issues
```bash
# Reset database
rm db.sqlite3
python manage.py migrate
python manage.py createsuperuser
python manage.py populate_data
```

#### Thumbnail Issues
1. Download Poppler from [here](https://github.com/oschwartz10612/poppler-windows)
2. Extract to `C:\poppler`
3. Add `C:\poppler\bin` to system PATH
4. Restart command prompt
5. Run `python manage.py generate_thumbnails`

## 📁 Project Structure

```
ithesis/
├── backend/                 # Django backend
│   ├── apps/               # Django apps
│   ├── ithesis_backend/    # Main settings
│   ├── theses/             # Uploaded files
│   └── manage.py
├── src/                    # React frontend
│   ├── pages/             # Page components
│   ├── components/        # Reusable components
│   └── main.tsx
├── public/                # Static assets
├── dist/                  # Built frontend
└── setup_for_testing.bat  # Setup script
```

## 🎯 Testing Checklist

### Basic Functionality
- [ ] System starts without errors
- [ ] Frontend loads at http://localhost:5173
- [ ] Backend API responds at http://localhost:8001
- [ ] Database migrations applied successfully

### User Registration & Login
- [ ] Student can register new account
- [ ] Student can login with credentials
- [ ] Admin can access admin panel
- [ ] Librarian can access librarian dashboard

### Thesis Management
- [ ] Student can upload thesis (PDF)
- [ ] Admin can approve/reject thesis
- [ ] Approved thesis appears in repository
- [ ] PDF thumbnails display correctly

### Certificate & Form Generation
- [ ] Librarian can generate certificates
- [ ] Librarian can generate consent forms
- [ ] Generated PDFs download correctly
- [ ] PDF content matches expected format

### Repository Features
- [ ] Public can browse approved theses
- [ ] Search functionality works
- [ ] Filter by department/type works
- [ ] PDF viewer works for guests

## 🔐 Security Notes

- **Default Admin**: Change password after first login
- **File Uploads**: PDF files only, size limits enforced
- **Database**: SQLite for development, use PostgreSQL for production
- **API**: CORS enabled for localhost development

## 📊 System Requirements

### Minimum
- **RAM**: 4GB
- **Storage**: 2GB free space
- **OS**: Windows 10+, macOS 10.14+, Ubuntu 18.04+

### Recommended
- **RAM**: 8GB
- **Storage**: 5GB free space
- **OS**: Windows 11, macOS 12+, Ubuntu 20.04+

## 🆘 Getting Help

### Common Solutions
1. **Port conflicts**: Change ports in `vite.config.ts` and `settings.py`
2. **Permission errors**: Run as Administrator
3. **Module not found**: Check Python/Node.js installation
4. **Database locked**: Close other database connections

### Support Channels
- **Documentation**: README.md
- **Issues**: GitHub Issues
- **Contact**: [Your contact information]

## 🎉 Success Indicators

You'll know the system is working correctly when:
- ✅ All services start without errors
- ✅ You can create and login with accounts
- ✅ File uploads work (PDFs)
- ✅ Generated certificates download properly
- ✅ Repository browsing works
- ✅ All user roles function as expected

---

**Happy Testing! 🚀**
