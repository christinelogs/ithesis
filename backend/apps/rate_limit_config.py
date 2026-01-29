"""
Rate limiting configuration for iThesis API
"""
from django.conf import settings

# Rate limiting configuration
RATE_LIMIT_CONFIG = {
    # User tier limits (requests per hour) - Increased for development
    'GUEST_LIMIT': 1000,
    'AUTHENTICATED_LIMIT': 2000,
    'LIBRARIAN_LIMIT': 5000,
    'ADMIN_LIMIT': 50000,  # Effectively unlimited
    
    # Burst limits (requests per minute) - Increased for development
    'GUEST_BURST': 200,        # Increased for development
    'AUTHENTICATED_BURST': 500,  # Increased for development
    'LIBRARIAN_BURST': 1000,   # Increased for development
    'ADMIN_BURST': 2000,      # Increased for development
    
    # Endpoint-specific limits - Increased for development
    'UPLOAD_LIMIT': 50,  # per hour (increased for development)
    'SEARCH_LIMIT': 2000,  # per hour (increased for development)
    'AUTH_LIMIT': 20,  # per minute (increased for development)
    
    # Time windows (in seconds)
    'HOUR_WINDOW': 3600,
    'MINUTE_WINDOW': 60,
    'BURST_WINDOW': 60,
    
    # Cache settings
    'CACHE_PREFIX': 'rate_limit',
    'CACHE_TIMEOUT': 3600,  # 1 hour
    
    # Error settings
    'ERROR_MESSAGE': 'Rate limit exceeded. Please try again later.',
    'RETRY_AFTER_HEADER': True,
}

# User role mapping
USER_ROLES = {
    'guest': 'GUEST',
    'authenticated': 'AUTHENTICATED', 
    'librarian': 'LIBRARIAN',
    'admin': 'ADMIN',
}

# Endpoint patterns for rate limiting
ENDPOINT_PATTERNS = {
    'upload': ['/api/upload/', '/api/submit/'],
    'search': ['/api/search/', '/api/browse/'],
    'auth': ['/api/login/', '/api/register/'],
    'api': ['/api/'],
}

def get_rate_limit_for_user(user_role, endpoint_type='api'):
    """Get rate limit configuration for user role and endpoint"""
    if user_role == 'admin':
        return {
            'hourly_limit': RATE_LIMIT_CONFIG['ADMIN_LIMIT'],
            'burst_limit': RATE_LIMIT_CONFIG['ADMIN_BURST'],
            'window': RATE_LIMIT_CONFIG['HOUR_WINDOW']
        }
    elif user_role == 'librarian':
        return {
            'hourly_limit': RATE_LIMIT_CONFIG['LIBRARIAN_LIMIT'],
            'burst_limit': RATE_LIMIT_CONFIG['LIBRARIAN_BURST'],
            'window': RATE_LIMIT_CONFIG['HOUR_WINDOW']
        }
    elif user_role == 'authenticated':
        return {
            'hourly_limit': RATE_LIMIT_CONFIG['AUTHENTICATED_LIMIT'],
            'burst_limit': RATE_LIMIT_CONFIG['AUTHENTICATED_BURST'],
            'window': RATE_LIMIT_CONFIG['HOUR_WINDOW']
        }
    else:  # guest
        return {
            'hourly_limit': RATE_LIMIT_CONFIG['GUEST_LIMIT'],
            'burst_limit': RATE_LIMIT_CONFIG['GUEST_BURST'],
            'window': RATE_LIMIT_CONFIG['HOUR_WINDOW']
        }

def get_endpoint_specific_limit(endpoint_type):
    """Get endpoint-specific rate limits"""
    if endpoint_type == 'upload':
        return RATE_LIMIT_CONFIG['UPLOAD_LIMIT']
    elif endpoint_type == 'search':
        return RATE_LIMIT_CONFIG['SEARCH_LIMIT']
    elif endpoint_type == 'auth':
        return RATE_LIMIT_CONFIG['AUTH_LIMIT']
    else:
        return None
