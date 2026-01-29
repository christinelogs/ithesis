# iThesis Setup Guide for Groupmates

## 🚨 Common Issues & Solutions

### Issue 1: `AttributeError: 'Settings' object has no attribute 'ROOT_URLCONF'`

**This error occurs when Django dependencies are missing or not properly installed.**

#### Solution:
1. **Make sure you're in the backend directory:**
   ```bash
   cd backend
   ```

2. **Create and activate virtual environment:**
   ```bash
   python -m venv .venv
   .venv\Scripts\activate  # Windows
   # or
   source .venv/bin/activate  # Mac/Linux
   ```

3. **Install ALL required dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **If requirements.txt is missing, install manually:**
   ```bash
   pip install django djangorestframework django-cors-headers drf-spectacular
   pip install django-redis redis psycopg2-binary
   pip install requests pillow python-decouple
   ```

5. **Run migrations:**
   ```bash
   python manage.py migrate
   ```

6. **Create superuser (optional):**
   ```bash
   python manage.py createsuperuser
   ```

7. **Start the server:**
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```

## 📋 Complete Setup Instructions

### Prerequisites
- Python 3.8+ 
- Node.js 16+
- Git
- PostgreSQL (optional, can use SQLite)

### Step 1: Clone the Repository
```bash
git clone https://github.com/YOUR_USERNAME/ithesis.git
cd ithesis
```

### Step 2: Backend Setup (Django)
```bash
cd backend

# Create virtual environment
python -m venv .venv
.venv\Scripts\activate  # Windows
# source .venv/bin/activate  # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Run migrations
python manage.py migrate

# Start backend server
python manage.py runserver 0.0.0.0:8000
```

### Step 3: Frontend Setup (React)
Open a new terminal:
```bash
cd ithesis  # (root directory)

# Install dependencies
npm install

# Start frontend server
npm run dev
```

### Step 4: Access the Application
- Frontend: http://localhost:5173
- Backend API: http://localhost:8000/api
- API Documentation: http://localhost:8000/api/docs

## 🔧 Troubleshooting

### Database Issues
If you get database errors:
```bash
# Use SQLite instead of PostgreSQL
# Edit backend/ithesis_backend/settings.py
# Change DATABASES to use SQLite:
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}
```

### Port Already in Use
If ports 8000 or 5173 are busy:
```bash
# Backend on different port
python manage.py runserver 0.0.0.0:8001

# Frontend on different port
npm run dev -- --port 5174
```

### Missing Dependencies
If you get import errors:
```bash
# Install missing packages
pip install django djangorestframework django-cors-headers
pip install drf-spectacular django-redis redis
pip install psycopg2-binary pillow requests
```

## 🚀 Quick Start Scripts

Use the scripts in the `scripts/` folder:
- `scripts/setup_all.bat` - Complete setup
- `scripts/run_dev.bat` - Start development servers
- `scripts/check_prerequisites.bat` - Check system requirements

## 📞 Need Help?

If you encounter issues:
1. Check the error logs in `backend/logs/`
2. Make sure all dependencies are installed
3. Verify Python and Node.js versions
4. Try using SQLite instead of PostgreSQL

## 🔒 Security Note

The batch files in the `scripts/` folder are legitimate development tools. If your antivirus flags them:
1. Add the project folder to antivirus exclusions
2. Use `git clone` instead of downloading ZIP files
3. Trust these scripts as they are part of the development workflow
