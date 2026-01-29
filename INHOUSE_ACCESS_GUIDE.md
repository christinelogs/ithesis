# 🏠 iThesis In-House Access Setup Guide

This guide will help you set up iThesis for local network access so your groupmates can access the system from their devices.

## 🚀 Quick Setup (Automated)

### Option 1: Use the Setup Script
1. **Run the setup script:**
   ```bash
   setup_inhouse_access.bat
   ```
2. **Follow the prompts** - it will configure everything automatically
3. **Start the servers:**
   ```bash
   run_network.bat
   ```

### Option 2: Manual Setup

## 📋 Manual Configuration Steps

### Step 1: Configure Django Backend

1. **Edit `backend/ithesis_backend/settings.py`:**
   ```python
   # Find this line:
   ALLOWED_HOSTS = ['localhost', '127.0.0.1']
   
   # Replace with:
   ALLOWED_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0', 'YOUR_LOCAL_IP']
   ```

2. **Start Django with network access:**
   ```bash
   cd backend
   python manage.py runserver 0.0.0.0:8000
   ```

### Step 2: Configure Vite Frontend

1. **Edit `vite.config.ts`:**
   ```typescript
   import { defineConfig } from 'vite'
   import react from '@vitejs/plugin-react'

   export default defineConfig({
     plugins: [react()],
     server: {
       host: true,        // Allow network access
       port: 5173,
       strictPort: true,
     },
   })
   ```

2. **Start Vite with network access:**
   ```bash
   npm run dev -- --host
   ```

### Step 3: Find Your Local IP Address

**Windows:**
```bash
ipconfig
```
Look for "IPv4 Address" under your WiFi adapter.

**Alternative method:**
```bash
# In PowerShell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.IPAddress -like "192.168.*" -or $_.IPAddress -like "10.*" -or $_.IPAddress -like "172.*"}
```

## 🌐 Access URLs

Once configured, your system will be accessible at:

- **Frontend (Main App):** `http://YOUR_LOCAL_IP:5173`
- **Backend API:** `http://YOUR_LOCAL_IP:8000`
- **Admin Panel:** `http://YOUR_LOCAL_IP:8000/admin/`

## 👥 For Your Groupmates

### What They Need to Do:

1. **Connect to the same WiFi network** as your computer
2. **Open their browser** and go to: `http://YOUR_LOCAL_IP:5173`
3. **Use the system normally** - it should work just like on your computer

### Example Access:
If your IP is `192.168.1.100`, they would access:
- `http://192.168.1.100:5173` (Main application)
- `http://192.168.1.100:8000` (API endpoints)

## 🔧 Troubleshooting

### Common Issues:

#### 1. "Connection Refused" Error
- **Check Windows Firewall:**
  - Go to Windows Security → Firewall & network protection
  - Allow Python and Node.js through the firewall
  - Or temporarily disable firewall for testing

#### 2. "Site Can't Be Reached"
- **Verify IP address:** Make sure you're using the correct local IP
- **Check network:** Ensure all devices are on the same WiFi
- **Test locally first:** Try accessing from your own computer using the IP

#### 3. Backend Not Accessible
- **Check Django server:** Make sure it's running on `0.0.0.0:8000`
- **Check ALLOWED_HOSTS:** Ensure your IP is in the list
- **Check port:** Make sure port 8000 isn't blocked

#### 4. Frontend Not Loading
- **Check Vite server:** Make sure it's running with `--host` flag
- **Check port:** Ensure port 5173 isn't blocked
- **Check vite.config.ts:** Verify host configuration

### Windows Firewall Configuration:

1. **Open Windows Security**
2. **Go to Firewall & network protection**
3. **Click "Allow an app through firewall"**
4. **Add Python and Node.js** to the allowed list
5. **Or temporarily disable firewall** for testing

## 🔒 Security Considerations

### For Development (Current Setup):
- ✅ **Local network only** - devices must be on same WiFi
- ✅ **No external access** - not accessible from internet
- ✅ **Temporary access** - stops when you turn off your computer

### For Production (Future):
- 🔒 **Use HTTPS** for secure connections
- 🔒 **Implement proper authentication**
- 🔒 **Use VPN** for remote access
- 🔒 **Configure reverse proxy** (nginx/Apache)

## 📱 Mobile Access

Your groupmates can also access from mobile devices:

1. **Connect to the same WiFi**
2. **Open mobile browser**
3. **Go to:** `http://YOUR_LOCAL_IP:5173`
4. **Use the responsive interface**

## 🎯 Testing Checklist

### Before Sharing:
- [ ] Test access from your own computer using the IP address
- [ ] Verify both frontend and backend are accessible
- [ ] Check that all features work (login, browsing, etc.)
- [ ] Test on a different device if possible

### For Groupmates:
- [ ] They can access the main URL
- [ ] Login works properly
- [ ] All features are functional
- [ ] No connection errors

## 🚀 Quick Start Commands

### Start Everything (Network Mode):
```bash
# Terminal 1 - Backend
cd backend
python manage.py runserver 0.0.0.0:8000

# Terminal 2 - Frontend  
npm run dev -- --host
```

### Or use the automated script:
```bash
run_network.bat
```

## 📞 Support

If you encounter issues:

1. **Check the troubleshooting section above**
2. **Verify all devices are on the same network**
3. **Test with Windows Firewall temporarily disabled**
4. **Ensure your computer's IP address hasn't changed**

---

**Your iThesis system is now ready for in-house access!** 🎉
