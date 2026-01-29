"""
Security configuration for iThesis
"""
import os
from django.conf import settings

# Helpers
def _env_truthy(name: str, default: str = 'false') -> bool:
    return os.environ.get(name, default).lower() in ['true', '1', 'yes']

def _env_list(name: str):
    raw = (os.environ.get(name) or '').strip()
    if not raw:
        return []
    return [item.strip() for item in raw.split(',') if item.strip()]

# Security configuration
SECURITY_CONFIG = {
    # Content Security Policy
    'CSP_DEFAULT_SRC': ["'self'"],
    'CSP_SCRIPT_SRC': [
        "'self'",
        "'unsafe-inline'",  # Required for React
        "'unsafe-eval'",    # Required for PDF.js
        "cdn.jsdelivr.net",
        "cdnjs.cloudflare.com",
        "cdn.jsdelivr.net",
    ],
    # Allow Web Workers used by ReDoc/Swagger UI (blob workers)
    'CSP_WORKER_SRC': [
        "'self'",
        "blob:",
        "cdn.jsdelivr.net",
        "cdnjs.cloudflare.com",
    ],
    'CSP_STYLE_SRC': [
        "'self'",
        "'unsafe-inline'",  # Required for Tailwind CSS
        "fonts.googleapis.com",
        "cdn.jsdelivr.net",  # Swagger UI CSS
    ],
    'CSP_IMG_SRC': [
        "'self'",
        "data:",
        "blob:",
        "http://127.0.0.1:8001",  # Backend API (alt dev port)
        "https://127.0.0.1:8001",
        "http://127.0.0.1:8000",  # Backend API (default dev port)
        "https://127.0.0.1:8000",
        "http://localhost:8000",  # Backend API (localhost)
        "https://localhost:8000",
        "cdn.jsdelivr.net",  # Swagger UI favicon
    ],
    'CSP_FONT_SRC': [
        "'self'",
        "fonts.gstatic.com",
    ],
    'CSP_CONNECT_SRC': [
        "'self'",
        "http://127.0.0.1:8001",  # Backend API (alt dev port)
        "https://127.0.0.1:8001",
        "ws://127.0.0.1:8001",    # WebSocket support
        "wss://127.0.0.1:8001",
        "http://127.0.0.1:8000",  # Backend API (default dev port)
        "https://127.0.0.1:8000",
        "ws://127.0.0.1:8000",
        "wss://127.0.0.1:8000",
        "http://localhost:8000",
        "https://localhost:8000",
        "ws://localhost:8000",
        "wss://localhost:8000",
    ],
    'CSP_FRAME_SRC': [
        "'self'",
        "data:",
        "blob:",
    ],
    'CSP_FRAME_ANCESTORS': [
        "'self'",
        "http://127.0.0.1:5173",  # Frontend dev server
        "https://127.0.0.1:5173",
        "http://localhost:5173",
        "https://localhost:5173",
    ],
    'CSP_OBJECT_SRC': ["'none'"],
    'CSP_BASE_URI': ["'self'"],
    'CSP_FORM_ACTION': ["'self'"],
    'CSP_UPGRADE_INSECURE_REQUESTS': False,  # Set to True in production with HTTPS
    
    # Security Headers
    'SECURE_HEADERS': {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',  # Changed from ALLOWALL for security
        'X-XSS-Protection': '1; mode=block',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
        'Cross-Origin-Embedder-Policy': 'unsafe-none',  # Required for PDF.js
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
    
    # HTTPS Settings (for production)
    'HTTPS_SETTINGS': {
        'SECURE_SSL_REDIRECT': False,  # Set to True in production
        'SECURE_HSTS_SECONDS': 0,      # Set to 31536000 in production (1 year)
        'SECURE_HSTS_INCLUDE_SUBDOMAINS': False,
        'SECURE_HSTS_PRELOAD': False,
        'SECURE_CONTENT_TYPE_NOSNIFF': True,
        'SECURE_BROWSER_XSS_FILTER': True,
        'SECURE_REFERRER_POLICY': 'strict-origin-when-cross-origin',
    },
    
    # CORS Settings
    'CORS_SETTINGS': {
        'CORS_ALLOWED_ORIGINS': [
            'http://127.0.0.1:5173',
            'https://127.0.0.1:5173',
            'http://localhost:5173',
            'https://localhost:5173',
        ],
        'CORS_ALLOW_CREDENTIALS': True,
        'CORS_ALLOW_HEADERS': [
            'accept',
            'accept-encoding',
            'authorization',
            'content-type',
            'dnt',
            'origin',
            'user-agent',
            'x-csrftoken',
            'x-requested-with',
            'x-user',
            'x-user-role',
            'x-user-id',
            'x-guest-session',  # Required for guest session-based view counting
        ],
        'CORS_ALLOW_METHODS': [
            'DELETE',
            'GET',
            'OPTIONS',
            'PATCH',
            'POST',
            'PUT',
        ],
    },
    
    # Allowed Hosts
    'ALLOWED_HOSTS': [
        '127.0.0.1',
        'localhost',
        '0.0.0.0',  # Allow network access
        '127.0.0.1:8001',
        'localhost:8001',
    ],
}

def get_security_config():
    """Get security configuration based on environment"""
    config = SECURITY_CONFIG.copy()
    django_env = (os.environ.get('DJANGO_ENV', os.environ.get('ENVIRONMENT', 'development')) or 'development').lower()
    https_enabled = _env_truthy('HTTPS_ENABLED', 'false')
    
    # Environment-driven overrides (safe for both dev and production)
    #
    # For internet deployment, set:
    # - DJANGO_ALLOWED_HOSTS="yourdomain.com,www.yourdomain.com,123.123.123.123"
    # - CORS_ALLOWED_ORIGINS="https://yourdomain.com"
    # Optionally:
    # - SECURE_SSL_REDIRECT=true (only when running behind HTTPS)
    # - CSP_UPGRADE_INSECURE_REQUESTS=true (only when running behind HTTPS)

    allowed_hosts = _env_list('DJANGO_ALLOWED_HOSTS') or _env_list('ALLOWED_HOSTS')
    if allowed_hosts:
        config['ALLOWED_HOSTS'] = allowed_hosts

    cors_origins = _env_list('CORS_ALLOWED_ORIGINS')
    if cors_origins:
        config['CORS_SETTINGS']['CORS_ALLOWED_ORIGINS'] = cors_origins

    # HTTPS settings are opt-in to avoid redirect loops when using plain HTTP.
    # When HTTPS_ENABLED=true in production, apply safer defaults unless explicitly overridden.
    if https_enabled:
        config['HTTPS_SETTINGS']['SECURE_SSL_REDIRECT'] = _env_truthy('SECURE_SSL_REDIRECT', 'true')
        default_hsts = '31536000' if django_env == 'production' else '0'
        config['HTTPS_SETTINGS']['SECURE_HSTS_SECONDS'] = int(os.environ.get('SECURE_HSTS_SECONDS', default_hsts) or default_hsts)
        config['HTTPS_SETTINGS']['SECURE_HSTS_INCLUDE_SUBDOMAINS'] = _env_truthy('SECURE_HSTS_INCLUDE_SUBDOMAINS', 'true')
        config['HTTPS_SETTINGS']['SECURE_HSTS_PRELOAD'] = _env_truthy('SECURE_HSTS_PRELOAD', 'false')
    else:
        config['HTTPS_SETTINGS']['SECURE_SSL_REDIRECT'] = _env_truthy('SECURE_SSL_REDIRECT', 'false')
        config['HTTPS_SETTINGS']['SECURE_HSTS_SECONDS'] = int(os.environ.get('SECURE_HSTS_SECONDS', '0') or '0')
        config['HTTPS_SETTINGS']['SECURE_HSTS_INCLUDE_SUBDOMAINS'] = _env_truthy('SECURE_HSTS_INCLUDE_SUBDOMAINS', 'false')
        config['HTTPS_SETTINGS']['SECURE_HSTS_PRELOAD'] = _env_truthy('SECURE_HSTS_PRELOAD', 'false')
    config['CSP_UPGRADE_INSECURE_REQUESTS'] = _env_truthy('CSP_UPGRADE_INSECURE_REQUESTS', 'false')
    
    return config
