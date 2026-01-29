# How to Start iThesis Development Environment

## Quick Start

**Double-click: `START_HERE.bat`**

That's it! This will automatically start all services.

---

## What Happens

When you run `START_HERE.bat`, it will open **5 windows total**:

### Window 1: Main Control Window (stays open)
- Shows startup progress
- Displays service URLs
- Keeps running as a reference

### Window 2: Redis Server (GREEN)
- Redis cache server
- Runs on port 6379
- Improves performance

### Window 3: Elasticsearch Server (CYAN)
- Search engine server
- Runs on port 9200
- Powers advanced search features
- **Note**: May skip if Elasticsearch is not installed (that's OK!)

### Window 4: Django Backend (YELLOW) ⭐
- Python/Django backend API
- Runs on port 8000
- Main application server

### Window 5: React Frontend (RED)
- React/TypeScript frontend
- Runs on port 5173
- User interface

---

## Access the Application

After all services start, your browser will automatically open to:

**Frontend**: http://localhost:5173

**Other URLs**:
- Backend API: http://localhost:8000
- Django Admin: http://localhost:8000/admin
- Elasticsearch: http://localhost:9200 (if installed)

---

## Troubleshooting

### Only 3 or 4 windows appear?

**Missing Elasticsearch?**
- This is **normal** if you haven't installed Elasticsearch
- The app works fine without it
- Search features will be limited but functional

**Missing Django Backend?**
- Check the window for error messages
- Common issue: Unicode encoding error (now fixed!)
- Try running `test_django_only.bat` to test Django separately

### Backend window shows errors?

Look for these common errors:

1. **"ES_ENABLED" error**: Fixed - restart the services
2. **Unicode encoding error**: Fixed - restart the services
3. **Port 8000 already in use**: Close any existing Django servers

### Elasticsearch errors in Django window?

These are now suppressed! You should see:
```
INFO - Elasticsearch disabled by configuration
```

This is normal and expected when ES is not running.

---

## Stopping the Services

1. Close the **Main Control Window** first
2. Then close each service window:
   - Close Redis Server window (or press Ctrl+C)
   - Close Elasticsearch window (or press Ctrl+C)
   - Close Django Backend window (or press Ctrl+C)
   - Close React Frontend window (or press Ctrl+C)

---

## Alternative Startup Methods

### Method 1: Run individual services
- `test_django_only.bat` - Test Django backend alone
- Manually start each service in separate terminals

### Method 2: Old startup scripts
- `run_dev.bat` - Original startup script
- `start_dev.bat` - Simplified startup script
- `start_dev.ps1` - PowerShell version

---

## Prerequisites

Make sure you have installed:
- ✅ Python 3.8+ (required)
- ✅ Node.js 16+ (required)
- ⚠️ Java 11+ (optional - only needed for Elasticsearch)
- ⚠️ Redis (optional - included in project folder)
- ⚠️ Elasticsearch 8.11+ (optional - for advanced search)

---

## File Structure

```
ithesis/
├── START_HERE.bat              ⭐ Main launcher (USE THIS)
├── start_all_services.bat      Main startup script
├── test_django_only.bat        Test Django separately
├── run_dev.bat                 Alternative startup
├── start_dev.bat               Alternative startup
├── start_dev.ps1               PowerShell version
├── backend/                    Django backend
├── src/                        React frontend
├── Redis-8.2.2-.../           Redis server (optional)
└── ../elasticsearch-8.11.1/   Elasticsearch (optional)
```

---

## Need Help?

1. Check each service window for error messages
2. Make sure all prerequisites are installed
3. Try restarting all services
4. Check `ELASTICSEARCH_INFO.md` for Elasticsearch-specific help

---

## Summary

**To start everything:**
```
Double-click: START_HERE.bat
```

**You should see:**
- 5 windows total
- Browser opens automatically
- App accessible at http://localhost:5173

**To stop:**
- Close all windows
- Start with Main Control Window

That's it! 🎉

