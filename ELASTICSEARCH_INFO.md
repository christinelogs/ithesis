# Elasticsearch Configuration

## Overview

Elasticsearch is **optional** for the iThesis application. The system will work perfectly fine without it, but search features will be disabled.

## Current Status

By default, Elasticsearch is **disabled** in the development startup scripts to prevent connection errors during startup.

## Connection Errors (Fixed)

If you previously saw errors like:
```
urllib3.exceptions.NewConnectionError: Failed to establish a new connection
elastic_transport.ConnectionError: Connection error caused by: NewConnectionError
```

These have been fixed! The application now:
- ✅ Gracefully handles Elasticsearch being unavailable
- ✅ Suppresses connection warnings
- ✅ Continues working normally with search features disabled
- ✅ Uses shorter timeouts (5 seconds instead of 30)

## Enabling Elasticsearch

If you want to enable Elasticsearch search features:

### Option 1: Environment Variable
Set the environment variable before starting Django:
```bash
set ES_ENABLED=true
python manage.py runserver
```

### Option 2: Modify Startup Scripts
Edit the batch/PowerShell scripts and change:
```batch
set ES_ENABLED=false
```
to:
```batch
set ES_ENABLED=true
```

### Option 3: Start Elasticsearch Manually
1. Make sure Java is installed
2. Download Elasticsearch 8.11.1 from https://www.elastic.co/downloads/elasticsearch
3. Extract to `testing/elasticsearch-8.11.1/`
4. Run: `elasticsearch-8.11.1\bin\elasticsearch.bat`
5. Set `ES_ENABLED=true` when starting Django

## Configuration

Elasticsearch settings in `backend/ithesis_backend/settings.py`:

```python
ES_ENABLED = true/false    # Enable/disable Elasticsearch
ES_URL = http://127.0.0.1:9200    # Elasticsearch URL
ES_INDEX = ithesis         # Index name
```

## Features Affected

When Elasticsearch is **disabled**:
- ❌ Advanced full-text search
- ❌ Search suggestions/autocomplete
- ❌ Fuzzy matching
- ✅ Basic database filtering still works
- ✅ All other features work normally

When Elasticsearch is **enabled**:
- ✅ Fast full-text search
- ✅ Search across title, abstract, keywords, authors
- ✅ Autocomplete suggestions
- ✅ Fuzzy matching (typo tolerance)
- ✅ Relevance scoring

## Troubleshooting

### "Elasticsearch not available" message
This is **normal** if Elasticsearch is not installed or not running. The application will work fine without it.

### Want to enable search features?
1. Install Java 11+ 
2. Install Elasticsearch 8.11.1
3. Start Elasticsearch: `elasticsearch\bin\elasticsearch.bat`
4. Set `ES_ENABLED=true` in startup script
5. Restart Django backend

### Need help?
Check Django logs for detailed information about Elasticsearch connection status.

