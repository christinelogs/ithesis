"""
Rate limiting utility functions
"""
import time
import hashlib
from django.core.cache import cache
from django.http import JsonResponse
from .rate_limit_config import RATE_LIMIT_CONFIG, get_rate_limit_for_user, get_endpoint_specific_limit

def get_client_ip(request):
    """Extract client IP address from request"""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0]
    else:
        ip = request.META.get('REMOTE_ADDR')
    return ip

def get_user_identifier(request):
    """Get unique identifier for rate limiting"""
    # Try to get user ID if authenticated
    if hasattr(request, 'user') and request.user.is_authenticated:
        return f"user_{request.user.id}"
    
    # Fallback to IP address
    return f"ip_{get_client_ip(request)}"

def get_user_role(request):
    """Determine user role for rate limiting"""
    if not hasattr(request, 'user') or not request.user.is_authenticated:
        return 'guest'
    
    # Check user roles based on headers or user attributes
    if hasattr(request.user, 'is_staff') and request.user.is_staff:
        return 'admin'
    elif hasattr(request.user, 'is_librarian'):
        return 'librarian'
    else:
        return 'authenticated'

def get_endpoint_type(request):
    """Determine endpoint type for specific rate limiting"""
    path = request.path
    
    if any(pattern in path for pattern in ['/api/upload/', '/api/submit/']):
        return 'upload'
    elif any(pattern in path for pattern in ['/api/search/', '/api/browse/']):
        return 'search'
    elif any(pattern in path for pattern in ['/api/login/', '/api/register/']):
        return 'auth'
    else:
        return 'api'

def generate_cache_key(request, limit_type='hourly'):
    """Generate cache key for rate limiting"""
    user_id = get_user_identifier(request)
    endpoint_type = get_endpoint_type(request)
    
    # Create time-based key
    current_time = int(time.time())
    if limit_type == 'hourly':
        time_key = current_time // 3600  # Hour-based
    elif limit_type == 'minute':
        time_key = current_time // 60    # Minute-based
    else:
        time_key = current_time
    
    # Generate hash for consistent key length
    key_string = f"{user_id}:{endpoint_type}:{time_key}:{limit_type}"
    key_hash = hashlib.md5(key_string.encode()).hexdigest()
    
    return f"{RATE_LIMIT_CONFIG['CACHE_PREFIX']}:{key_hash}"

def check_rate_limit(request):
    """Check if request should be rate limited"""
    user_role = get_user_role(request)
    endpoint_type = get_endpoint_type(request)
    
    # Get rate limits for user role
    limits = get_rate_limit_for_user(user_role, endpoint_type)
    
    # Check hourly limit
    hourly_key = generate_cache_key(request, 'hourly')
    hourly_count = cache.get(hourly_key, 0)
    
    # Check burst limit (minute-based)
    burst_key = generate_cache_key(request, 'minute')
    burst_count = cache.get(burst_key, 0)
    
    # Check endpoint-specific limit
    endpoint_limit = get_endpoint_specific_limit(endpoint_type)
    if endpoint_limit:
        endpoint_key = generate_cache_key(request, 'endpoint')
        endpoint_count = cache.get(endpoint_key, 0)
        if endpoint_count >= endpoint_limit:
            return False, {
                'limit_type': 'endpoint',
                'limit': endpoint_limit,
                'current': endpoint_count,
                'retry_after': 3600
            }
    
    # Check if limits exceeded
    if hourly_count >= limits['hourly_limit']:
        return False, {
            'limit_type': 'hourly',
            'limit': limits['hourly_limit'],
            'current': hourly_count,
            'retry_after': 3600
        }
    
    if burst_count >= limits['burst_limit']:
        return False, {
            'limit_type': 'burst',
            'limit': limits['burst_limit'],
            'current': burst_count,
            'retry_after': 60
        }
    
    return True, {
        'hourly_remaining': limits['hourly_limit'] - hourly_count,
        'burst_remaining': limits['burst_limit'] - burst_count,
        'reset_time': int(time.time()) + limits['window']
    }

def increment_rate_limit(request):
    """Increment rate limit counters"""
    # Increment hourly counter
    hourly_key = generate_cache_key(request, 'hourly')
    cache.set(hourly_key, cache.get(hourly_key, 0) + 1, RATE_LIMIT_CONFIG['CACHE_TIMEOUT'])
    
    # Increment burst counter
    burst_key = generate_cache_key(request, 'minute')
    cache.set(burst_key, cache.get(burst_key, 0) + 1, 60)  # 1 minute TTL
    
    # Increment endpoint-specific counter
    endpoint_type = get_endpoint_type(request)
    endpoint_limit = get_endpoint_specific_limit(endpoint_type)
    if endpoint_limit:
        endpoint_key = generate_cache_key(request, 'endpoint')
        cache.set(endpoint_key, cache.get(endpoint_key, 0) + 1, 3600)  # 1 hour TTL

def create_rate_limit_response(limit_info):
    """Create rate limit exceeded response"""
    response_data = {
        'error': 'Rate limit exceeded',
        'message': RATE_LIMIT_CONFIG['ERROR_MESSAGE'],
        'limit_type': limit_info['limit_type'],
        'limit': limit_info['limit'],
        'current': limit_info['current'],
        'retry_after': limit_info['retry_after']
    }
    
    response = JsonResponse(response_data, status=429)
    
    if RATE_LIMIT_CONFIG['RETRY_AFTER_HEADER']:
        response['Retry-After'] = str(limit_info['retry_after'])
    
    return response

def get_rate_limit_status(request):
    """Get current rate limit status for user"""
    user_role = get_user_role(request)
    endpoint_type = get_endpoint_type(request)
    limits = get_rate_limit_for_user(user_role, endpoint_type)
    
    # Get current counts
    hourly_key = generate_cache_key(request, 'hourly')
    burst_key = generate_cache_key(request, 'minute')
    
    hourly_count = cache.get(hourly_key, 0)
    burst_count = cache.get(burst_key, 0)
    
    return {
        'user_role': user_role,
        'endpoint_type': endpoint_type,
        'hourly_limit': limits['hourly_limit'],
        'hourly_used': hourly_count,
        'hourly_remaining': limits['hourly_limit'] - hourly_count,
        'burst_limit': limits['burst_limit'],
        'burst_used': burst_count,
        'burst_remaining': limits['burst_limit'] - burst_count,
        'reset_time': int(time.time()) + limits['window']
    }
