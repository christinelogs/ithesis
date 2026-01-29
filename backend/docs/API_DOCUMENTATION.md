# iThesis API Documentation

## Overview

The iThesis API provides comprehensive endpoints for thesis management, system monitoring, and administrative functions. This documentation covers all available endpoints with detailed examples and usage instructions.

## Base URL

```
http://localhost:8000/api/
```

## Authentication

Most endpoints require authentication. The API supports:
- Session-based authentication
- Token-based authentication (for API clients)

### Admin Endpoints
Endpoints marked with 🔒 require admin privileges.

## API Versioning

The API uses URL-based versioning:
- Current version: `/api/v1/` (default)
- Future versions: `/api/v2/`, `/api/v3/`, etc.

## Rate Limiting

The API implements rate limiting based on user roles:
- **Guest**: 1000 requests/hour, 200 requests/minute
- **Authenticated**: 2000 requests/hour, 500 requests/minute  
- **Librarian**: 5000 requests/hour, 1000 requests/minute
- **Admin**: 50000 requests/hour, 2000 requests/minute

## Error Handling

All endpoints return consistent error responses:

```json
{
    "error": true,
    "error_type": "ValidationError",
    "error_code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "user_message": "Please check your input and try again.",
    "timestamp": "2024-01-15T10:30:00Z"
}
```

## Endpoints

### Error Dashboard 🔒

#### GET `/api/errors/stats/`
Get comprehensive error dashboard statistics.

**Query Parameters:**
- `hours` (int, optional): Time range in hours (default: 24)

**Response:**
```json
{
    "error_stats": {
        "total_errors": 15,
        "critical_errors": 2,
        "warning_errors": 8,
        "info_errors": 5
    },
    "security_events": {
        "total_events": 3,
        "failed_logins": 2,
        "suspicious_activity": 1
    },
    "performance_alerts": {
        "total_alerts": 5,
        "slow_queries": 3,
        "high_memory_usage": 2
    },
    "activity_summary": {
        "total_activities": 150,
        "user_logins": 45,
        "file_uploads": 12,
        "searches": 93
    }
}
```

#### GET `/api/errors/logs/`
Get paginated error logs with filtering.

**Query Parameters:**
- `page` (int, optional): Page number (default: 1)
- `page_size` (int, optional): Logs per page (default: 20)
- `category` (str, optional): Filter by category (error, security, performance)
- `severity` (str, optional): Filter by severity (critical, warning, info)
- `hours` (int, optional): Time range in hours (default: 24)

**Response:**
```json
{
    "logs": [
        {
            "id": 1,
            "title": "Database Connection Error",
            "content": "Failed to connect to PostgreSQL database",
            "category": "error",
            "severity": "critical",
            "created_at": "2024-01-15T10:30:00Z"
        }
    ],
    "pagination": {
        "page": 1,
        "page_size": 20,
        "total": 45,
        "has_next": true,
        "has_previous": false
    }
}
```

#### POST `/api/errors/clear/`
Clear error logs older than specified days.

**Request Body:**
```json
{
    "days": 30
}
```

**Response:**
```json
{
    "message": "Successfully cleared 150 error logs older than 30 days",
    "cleared_count": 150
}
```

### Health Monitoring

#### GET `/api/health/`
Get system health status.

**Response:**
```json
{
    "status": "healthy",
    "timestamp": "2024-01-15T10:30:00Z",
    "services": {
        "database": "healthy",
        "redis": "healthy",
        "elasticsearch": "unavailable"
    },
    "metrics": {
        "response_time": 45,
        "memory_usage": 65.2,
        "cpu_usage": 23.1
    }
}
```

### Cache Management

#### GET `/api/cache/stats/`
Get cache statistics.

**Response:**
```json
{
    "cache_stats": {
        "hits": 1250,
        "misses": 89,
        "hit_rate": 93.4
    },
    "memory_usage": {
        "used": "45.2MB",
        "available": "2.1GB"
    }
}
```

#### POST `/api/cache/clear/`
Clear all cache entries.

**Response:**
```json
{
    "message": "Cache cleared successfully",
    "cleared_entries": 1250
}
```

### Rate Limiting

#### GET `/api/rate-limit/status/`
Get current rate limit status for the user.

**Response:**
```json
{
    "user_role": "authenticated",
    "limits": {
        "hourly": {
            "limit": 2000,
            "used": 45,
            "remaining": 1955
        },
        "minute": {
            "limit": 500,
            "used": 12,
            "remaining": 488
        }
    },
    "reset_times": {
        "hourly_reset": "2024-01-15T11:00:00Z",
        "minute_reset": "2024-01-15T10:31:00Z"
    }
}
```

### Database Management 🔒

#### GET `/api/db/stats/`
Get database statistics and performance metrics.

**Response:**
```json
{
    "database_stats": {
        "total_connections": 15,
        "active_connections": 8,
        "idle_connections": 7
    },
    "performance_metrics": {
        "avg_query_time": 12.5,
        "slow_queries": 3,
        "index_usage": 89.2
    }
}
```

### Export Services

#### GET `/api/exports/analytics/`
Export analytics data in various formats.

**Query Parameters:**
- `format` (str, required): Export format (csv, xlsx, pdf)
- `date_range` (str, optional): Date range filter

**Response:** File download

#### GET `/api/exports/logs/`
Export system logs.

**Query Parameters:**
- `format` (str, required): Export format (csv, xlsx, pdf)
- `category` (str, optional): Log category filter

**Response:** File download

## Usage Examples

### Python Example

```python
import requests

# Get error dashboard stats
response = requests.get(
    'http://localhost:8000/api/errors/stats/',
    params={'hours': 24},
    headers={'Authorization': 'Bearer your-token'}
)

if response.status_code == 200:
    data = response.json()
    print(f"Total errors: {data['error_stats']['total_errors']}")
```

### JavaScript Example

```javascript
// Get error logs with filtering
const response = await fetch('/api/errors/logs/?category=error&severity=critical&page=1', {
    method: 'GET',
    headers: {
        'Authorization': 'Bearer your-token',
        'Content-Type': 'application/json'
    }
});

const data = await response.json();
console.log('Error logs:', data.logs);
```

### cURL Example

```bash
# Get system health
curl -X GET "http://localhost:8000/api/health/" \
     -H "Authorization: Bearer your-token"

# Clear error logs
curl -X POST "http://localhost:8000/api/errors/clear/" \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer your-token" \
     -d '{"days": 30}'
```

## Interactive Documentation

For interactive API testing and exploration, visit:
- **Swagger UI**: `http://localhost:8000/api/docs/`
- **ReDoc**: `http://localhost:8000/api/redoc/`
- **OpenAPI Schema**: `http://localhost:8000/api/schema/`

## Support

For API support and questions:
- Email: admin@ithesis.batstate-u.edu.ph
- Documentation: [Internal Wiki]
- Issues: [GitHub Issues]

---

*Last updated: January 2024*
*API Version: 1.0.0*
