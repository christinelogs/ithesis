# iThesis Windows One‑PC Setup (Install + Configure + Run)

This folder contains a one-click setup for deploying iThesis on **one Windows PC** with a **local PostgreSQL database**.

It will:
- Install **Python**, **Node.js**, and **PostgreSQL** (if missing)
- Install **Redis** from the copy already included in this repo (optional but recommended)
- Install project dependencies (backend + frontend)
- Run Django migrations (creates/updates tables)
- Start the app (backend + frontend)

> **Important**: This setup requires **internet access** and **Administrator** privileges.

---

## Quick Start (recommended)

1. Open `ithesis/`
2. Double-click:
   - `setup/windows/SETUP_HERE.bat`
3. Wait until it says **Setup Complete**.
4. Use `START_HERE.bat` to start the app anytime after.

---

## Configuration

Edit:
- `setup/windows/config.ps1`

Defaults are:
- PostgreSQL database: `ithesis_db`
- PostgreSQL user: `postgres`
- PostgreSQL password: `postgres`
- Backend port: `8000`
- Frontend port: `5173`

If this PC is used in production, change the PostgreSQL password and restrict access.

---

## What gets installed

- **Python** (used by Django backend)
- **Node.js** (used by Vite/React frontend)
- **PostgreSQL** (main database)
- **Redis** (cache; optional; included in repo)

---

## Troubleshooting

### Setup says PostgreSQL install failed
- The PostgreSQL Windows installer sometimes changes command-line flags between releases.
- Run the downloaded installer manually (it will be inside `setup/windows/.cache/`) and then re-run `SETUP_HERE.bat`.

### Ports already in use
- Backend uses `127.0.0.1:8000`
- Frontend uses `5173`
- PostgreSQL uses `5432`
- Redis uses `6379`

If any are occupied, stop the conflicting app or edit `config.ps1`.

### Antivirus/Windows SmartScreen blocks installers
- Allow the installer temporarily and re-run setup.


