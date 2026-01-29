# Scripts Directory

This directory contains development and setup scripts for the iThesis project.

## Available Scripts

### Setup Scripts
- `setup_all.bat` - Complete project setup
- `check_prerequisites.bat` - Check system requirements
- `download_prerequisites.bat` - Download required dependencies
- `prerequisites_guide.bat` - Guide for prerequisites

### Development Scripts
- `run_dev.bat` - Start development servers
- `run_network.bat` - Start servers for network access
- `test_network_access.bat` - Test network connectivity

### Maintenance Scripts
- `setup_inhouse_access.bat` - Configure in-house access
- `clear_security_logs.bat` - Clear security logs
- `start_monitoring.bat` - Start monitoring services

## Security Note

These batch files are legitimate development scripts and may trigger antivirus warnings as false positives. This is common with development tools and batch files.

**To avoid antivirus issues:**
1. Add the project folder to your antivirus exclusions
2. Use `git clone` instead of downloading ZIP files
3. Trust these scripts as they are part of the development workflow

## Usage

Run any script by double-clicking it or from command line:
```bash
cd scripts
.\script_name.bat
```
