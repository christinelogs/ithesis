# iThesis API Usage Examples

This document provides comprehensive examples of how to use the iThesis API in various programming languages and scenarios.

## Table of Contents
1. [Authentication](#authentication)
2. [Python Examples](#python-examples)
3. [JavaScript/Node.js Examples](#javascriptnodejs-examples)
4. [cURL Examples](#curl-examples)
5. [Postman Collection](#postman-collection)
6. [Error Handling](#error-handling)
7. [Rate Limiting](#rate-limiting)
8. [Best Practices](#best-practices)

## Authentication

### Session-based Authentication
```python
import requests

session = requests.Session()
# Login to get session cookie
login_response = session.post('http://localhost:8000/api/v1/auth/login/', {
    'username': 'your_username',
    'password': 'your_password'
})

# Now use session for authenticated requests
response = session.get('http://localhost:8000/api/v1/errors/stats/')
```

### Token-based Authentication
```python
import requests

headers = {
    'Authorization': 'Token your_token_here',
    'Content-Type': 'application/json'
}

response = requests.get('http://localhost:8000/api/v1/errors/stats/', headers=headers)
```

## Python Examples

### Complete Error Dashboard Workflow
```python
import requests
import json
from datetime import datetime, timedelta

class IThesisAPI:
    def __init__(self, base_url='http://localhost:8000/api/v1/', token=None):
        self.base_url = base_url
        self.session = requests.Session()
        if token:
            self.session.headers.update({'Authorization': f'Token {token}'})
    
    def get_error_stats(self, hours=24):
        """Get error dashboard statistics"""
        response = self.session.get(f'{self.base_url}errors/stats/', params={'hours': hours})
        response.raise_for_status()
        return response.json()
    
    def get_error_logs(self, page=1, page_size=20, category=None, severity=None):
        """Get paginated error logs with filtering"""
        params = {
            'page': page,
            'page_size': page_size
        }
        if category:
            params['category'] = category
        if severity:
            params['severity'] = severity
        
        response = self.session.get(f'{self.base_url}errors/logs/', params=params)
        response.raise_for_status()
        return response.json()
    
    def clear_error_logs(self, days=30):
        """Clear error logs older than specified days"""
        response = self.session.post(f'{self.base_url}errors/clear/', 
                                   json={'days': days})
        response.raise_for_status()
        return response.json()
    
    def get_cache_stats(self):
        """Get cache statistics"""
        response = self.session.get(f'{self.base_url}cache/stats/')
        response.raise_for_status()
        return response.json()
    
    def clear_cache(self):
        """Clear all cache entries"""
        response = self.session.post(f'{self.base_url}cache/clear/')
        response.raise_for_status()
        return response.json()
    
    def get_system_health(self):
        """Get system health status"""
        response = self.session.get(f'{self.base_url}system-health/')
        response.raise_for_status()
        return response.json()

# Usage example
api = IThesisAPI(token='your_token_here')

# Get error statistics
stats = api.get_error_stats(hours=48)
print(f"Total errors: {stats['error_stats']['total_errors']}")

# Get critical errors only
critical_logs = api.get_error_logs(severity='critical', page_size=10)
print(f"Critical errors: {len(critical_logs['logs'])}")

# Clear old logs
result = api.clear_error_logs(days=7)
print(f"Cleared {result['cleared_count']} logs")
```

### Advanced Error Analysis
```python
import pandas as pd
from collections import Counter

def analyze_error_patterns(api, hours=24):
    """Analyze error patterns and generate insights"""
    # Get error logs
    logs = api.get_error_logs(page_size=100)
    
    # Convert to DataFrame for analysis
    df = pd.DataFrame(logs['logs'])
    
    # Analyze patterns
    severity_counts = df['severity'].value_counts()
    category_counts = df['category'].value_counts()
    
    # Find most common error titles
    common_errors = df['title'].value_counts().head(10)
    
    return {
        'severity_distribution': severity_counts.to_dict(),
        'category_distribution': category_counts.to_dict(),
        'common_errors': common_errors.to_dict(),
        'total_errors': len(df)
    }

# Usage
api = IThesisAPI(token='your_token_here')
analysis = analyze_error_patterns(api, hours=168)  # Last week
print("Error Analysis:", analysis)
```

## JavaScript/Node.js Examples

### Node.js with Axios
```javascript
const axios = require('axios');

class IThesisAPI {
    constructor(baseURL = 'http://localhost:8000/api/v1/', token = null) {
        this.baseURL = baseURL;
        this.client = axios.create({
            baseURL: this.baseURL,
            headers: {
                'Content-Type': 'application/json',
                ...(token && { 'Authorization': `Token ${token}` })
            }
        });
    }
    
    async getErrorStats(hours = 24) {
        try {
            const response = await this.client.get('errors/stats/', {
                params: { hours }
            });
            return response.data;
        } catch (error) {
            console.error('Error fetching stats:', error.response?.data || error.message);
            throw error;
        }
    }
    
    async getErrorLogs(page = 1, pageSize = 20, category = null, severity = null) {
        try {
            const params = { page, page_size: pageSize };
            if (category) params.category = category;
            if (severity) params.severity = severity;
            
            const response = await this.client.get('errors/logs/', { params });
            return response.data;
        } catch (error) {
            console.error('Error fetching logs:', error.response?.data || error.message);
            throw error;
        }
    }
    
    async clearErrorLogs(days = 30) {
        try {
            const response = await this.client.post('errors/clear/', { days });
            return response.data;
        } catch (error) {
            console.error('Error clearing logs:', error.response?.data || error.message);
            throw error;
        }
    }
    
    async getCacheStats() {
        try {
            const response = await this.client.get('cache/stats/');
            return response.data;
        } catch (error) {
            console.error('Error fetching cache stats:', error.response?.data || error.message);
            throw error;
        }
    }
    
    async clearCache() {
        try {
            const response = await this.client.post('cache/clear/');
            return response.data;
        } catch (error) {
            console.error('Error clearing cache:', error.response?.data || error.message);
            throw error;
        }
    }
}

// Usage example
const api = new IThesisAPI('http://localhost:8000/api/v1/', 'your_token_here');

async function monitorSystem() {
    try {
        // Get system health
        const health = await api.getSystemHealth();
        console.log('System Status:', health.status);
        
        // Get error statistics
        const stats = await api.getErrorStats(24);
        console.log('Error Stats:', stats.error_stats);
        
        // Get critical errors
        const criticalLogs = await api.getErrorLogs(1, 10, null, 'critical');
        console.log('Critical Errors:', criticalLogs.logs.length);
        
        // Clear old logs if too many
        if (stats.error_stats.total_errors > 100) {
            const result = await api.clearErrorLogs(7);
            console.log(`Cleared ${result.cleared_count} old logs`);
        }
    } catch (error) {
        console.error('Monitoring failed:', error.message);
    }
}

monitorSystem();
```

### Browser JavaScript (Frontend)
```javascript
// Frontend API client for browser
class IThesisAPIClient {
    constructor(baseURL = '/api/v1/', csrfToken = null) {
        this.baseURL = baseURL;
        this.csrfToken = csrfToken;
    }
    
    async request(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const config = {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': this.csrfToken,
                ...options.headers
            },
            ...options
        };
        
        try {
            const response = await fetch(url, config);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            return await response.json();
        } catch (error) {
            console.error('API Request failed:', error);
            throw error;
        }
    }
    
    async getErrorStats(hours = 24) {
        return this.request(`errors/stats/?hours=${hours}`);
    }
    
    async getErrorLogs(page = 1, pageSize = 20, filters = {}) {
        const params = new URLSearchParams({
            page: page,
            page_size: pageSize,
            ...filters
        });
        return this.request(`errors/logs/?${params}`);
    }
    
    async clearErrorLogs(days = 30) {
        return this.request('errors/clear/', {
            method: 'POST',
            body: JSON.stringify({ days })
        });
    }
}

// Usage in React component
function ErrorDashboard() {
    const [stats, setStats] = useState(null);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(false);
    
    const api = new IThesisAPIClient();
    
    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const [statsData, logsData] = await Promise.all([
                    api.getErrorStats(24),
                    api.getErrorLogs(1, 20)
                ]);
                setStats(statsData);
                setLogs(logsData.logs);
            } catch (error) {
                console.error('Failed to fetch data:', error);
            } finally {
                setLoading(false);
            }
        };
        
        fetchData();
    }, []);
    
    if (loading) return <div>Loading...</div>;
    
    return (
        <div>
            <h2>Error Dashboard</h2>
            {stats && (
                <div>
                    <p>Total Errors: {stats.error_stats.total_errors}</p>
                    <p>Critical: {stats.error_stats.critical_errors}</p>
                </div>
            )}
            <div>
                {logs.map(log => (
                    <div key={log.id}>
                        <h3>{log.title}</h3>
                        <p>Severity: {log.severity}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
```

## cURL Examples

### Basic API Operations
```bash
# Get API version information
curl -X GET "http://localhost:8000/api/v1/version/" \
     -H "Content-Type: application/json"

# Get system health
curl -X GET "http://localhost:8000/api/v1/health/" \
     -H "Content-Type: application/json"

# Get error dashboard stats (requires authentication)
curl -X GET "http://localhost:8000/api/v1/errors/stats/?hours=24" \
     -H "Authorization: Token your_token_here" \
     -H "Content-Type: application/json"

# Get error logs with filtering
curl -X GET "http://localhost:8000/api/v1/errors/logs/?page=1&page_size=20&severity=critical" \
     -H "Authorization: Token your_token_here" \
     -H "Content-Type: application/json"

# Clear error logs
curl -X POST "http://localhost:8000/api/v1/errors/clear/" \
     -H "Authorization: Token your_token_here" \
     -H "Content-Type: application/json" \
     -d '{"days": 30}'

# Get cache statistics
curl -X GET "http://localhost:8000/api/v1/cache/stats/" \
     -H "Authorization: Token your_token_here" \
     -H "Content-Type: application/json"

# Clear cache
curl -X POST "http://localhost:8000/api/v1/cache/clear/" \
     -H "Authorization: Token your_token_here" \
     -H "Content-Type: application/json"
```

### Advanced cURL Scripts
```bash
#!/bin/bash
# Comprehensive API monitoring script

API_BASE="http://localhost:8000/api/v1/"
TOKEN="your_token_here"

echo "=== iThesis API Health Check ==="

# Check API version
echo "1. Checking API version..."
curl -s -X GET "${API_BASE}version/" | jq '.'

# Check system health
echo "2. Checking system health..."
curl -s -X GET "${API_BASE}health/" | jq '.'

# Get error statistics
echo "3. Getting error statistics..."
curl -s -X GET "${API_BASE}errors/stats/?hours=24" \
     -H "Authorization: Token ${TOKEN}" | jq '.'

# Get critical errors
echo "4. Getting critical errors..."
curl -s -X GET "${API_BASE}errors/logs/?severity=critical&page_size=5" \
     -H "Authorization: Token ${TOKEN}" | jq '.'

# Get cache statistics
echo "5. Getting cache statistics..."
curl -s -X GET "${API_BASE}cache/stats/" \
     -H "Authorization: Token ${TOKEN}" | jq '.'

echo "=== Health Check Complete ==="
```

## Postman Collection

### Environment Variables
```json
{
    "base_url": "http://localhost:8000/api/v1/",
    "token": "your_token_here",
    "admin_token": "admin_token_here"
}
```

### Sample Requests

#### 1. Get API Version
- **Method**: GET
- **URL**: `{{base_url}}version/`
- **Headers**: None required

#### 2. Get System Health
- **Method**: GET
- **URL**: `{{base_url}}health/`
- **Headers**: None required

#### 3. Get Error Dashboard Stats
- **Method**: GET
- **URL**: `{{base_url}}errors/stats/`
- **Headers**: 
  - `Authorization: Token {{admin_token}}`
- **Query Params**:
  - `hours`: 24

#### 4. Get Error Logs
- **Method**: GET
- **URL**: `{{base_url}}errors/logs/`
- **Headers**: 
  - `Authorization: Token {{admin_token}}`
- **Query Params**:
  - `page`: 1
  - `page_size`: 20
  - `severity`: critical

#### 5. Clear Error Logs
- **Method**: POST
- **URL**: `{{base_url}}errors/clear/`
- **Headers**: 
  - `Authorization: Token {{admin_token}}`
  - `Content-Type: application/json`
- **Body** (JSON):
  ```json
  {
      "days": 30
  }
  ```

## Error Handling

### Python Error Handling
```python
import requests
from requests.exceptions import RequestException

def safe_api_call(api_func, *args, **kwargs):
    """Safely call API function with error handling"""
    try:
        return api_func(*args, **kwargs)
    except requests.exceptions.HTTPError as e:
        if e.response.status_code == 403:
            print("Error: Authentication required")
        elif e.response.status_code == 429:
            print("Error: Rate limit exceeded")
        elif e.response.status_code >= 500:
            print("Error: Server error")
        else:
            print(f"Error: HTTP {e.response.status_code}")
        return None
    except requests.exceptions.ConnectionError:
        print("Error: Cannot connect to API server")
        return None
    except RequestException as e:
        print(f"Error: {e}")
        return None

# Usage
api = IThesisAPI(token='your_token_here')
stats = safe_api_call(api.get_error_stats, hours=24)
if stats:
    print(f"Total errors: {stats['error_stats']['total_errors']}")
```

### JavaScript Error Handling
```javascript
async function safeApiCall(apiFunction, ...args) {
    try {
        return await apiFunction(...args);
    } catch (error) {
        if (error.response) {
            const status = error.response.status;
            if (status === 403) {
                console.error('Authentication required');
            } else if (status === 429) {
                console.error('Rate limit exceeded');
            } else if (status >= 500) {
                console.error('Server error');
            } else {
                console.error(`HTTP ${status}: ${error.response.statusText}`);
            }
        } else if (error.request) {
            console.error('Cannot connect to API server');
        } else {
            console.error(`Error: ${error.message}`);
        }
        return null;
    }
}

// Usage
const api = new IThesisAPI('http://localhost:8000/api/v1/', 'your_token_here');
const stats = await safeApiCall(api.getErrorStats.bind(api), 24);
if (stats) {
    console.log(`Total errors: ${stats.error_stats.total_errors}`);
}
```

## Rate Limiting

### Python Rate Limiting Handling
```python
import time
import requests

class RateLimitedAPI:
    def __init__(self, api, max_requests_per_minute=60):
        self.api = api
        self.max_requests = max_requests_per_minute
        self.requests = []
    
    def _wait_if_needed(self):
        now = time.time()
        # Remove requests older than 1 minute
        self.requests = [req_time for req_time in self.requests if now - req_time < 60]
        
        if len(self.requests) >= self.max_requests:
            sleep_time = 60 - (now - self.requests[0])
            if sleep_time > 0:
                time.sleep(sleep_time)
                self._wait_if_needed()
    
    def request(self, method, *args, **kwargs):
        self._wait_if_needed()
        self.requests.append(time.time())
        return method(*args, **kwargs)

# Usage
api = IThesisAPI(token='your_token_here')
rate_limited_api = RateLimitedAPI(api, max_requests_per_minute=30)

# Make multiple requests safely
for i in range(50):
    stats = rate_limited_api.request(api.get_error_stats, hours=24)
    print(f"Request {i+1}: {stats['error_stats']['total_errors']} errors")
```

## Best Practices

### 1. Authentication
- Always use HTTPS in production
- Store tokens securely
- Implement token refresh mechanisms
- Use environment variables for sensitive data

### 2. Error Handling
- Always check response status codes
- Implement retry logic for transient errors
- Log errors for debugging
- Provide user-friendly error messages

### 3. Performance
- Use pagination for large datasets
- Implement caching where appropriate
- Monitor rate limits
- Use connection pooling

### 4. Security
- Validate all input data
- Use HTTPS for all communications
- Implement proper access controls
- Monitor for suspicious activity

### 5. Monitoring
- Implement health checks
- Monitor API response times
- Track error rates
- Set up alerts for critical issues

---

*For more examples and detailed documentation, visit the interactive API documentation at `/api/docs/`*
