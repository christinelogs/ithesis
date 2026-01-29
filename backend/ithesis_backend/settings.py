import os
import secrets
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent.parent

# Secret key
# - Prefer env var DJANGO_SECRET_KEY
# - Otherwise, use a persistent per-installation key stored in backend/.secret_key
#   (prevents sessions/signatures from breaking across restarts on single-PC deployments)
_env_secret = (os.environ.get('DJANGO_SECRET_KEY') or '').strip()
_secret_file = BASE_DIR / '.secret_key'
if _env_secret:
    SECRET_KEY = _env_secret
else:
    try:
        if _secret_file.exists():
            SECRET_KEY = (_secret_file.read_text(encoding='utf-8') or '').strip()
        else:
            SECRET_KEY = ''
    except Exception:
        SECRET_KEY = ''

    # If missing/weak, generate a strong one and persist best-effort
    if not SECRET_KEY or SECRET_KEY.startswith('django-insecure-') or len(SECRET_KEY) < 50:
        SECRET_KEY = secrets.token_urlsafe(64)
        try:
            _secret_file.write_text(SECRET_KEY, encoding='utf-8')
        except Exception:
            # Best-effort only; still run with in-memory key (sessions reset on restart)
            pass
# Safer environment handling:
# - default to development unless explicitly set to production
DJANGO_ENV = os.environ.get('DJANGO_ENV', os.environ.get('ENVIRONMENT', 'development')).lower()
DEBUG = os.environ.get('DEBUG', 'True' if DJANGO_ENV != 'production' else 'False').lower() == 'true'

# AI Features Control Flag
# Set ENABLE_AI=false in environment to disable all AI-powered features (NLP enrichment, tag generation, etc.)
ENABLE_AI = os.environ.get('ENABLE_AI', 'True').lower() in ['true', '1', 'yes']

# Security configuration
from apps.security_config import get_security_config
SECURITY_CONFIG = get_security_config()

# Allowed hosts - more secure than '*'
ALLOWED_HOSTS = SECURITY_CONFIG['ALLOWED_HOSTS']

# Frame options - will be handled by security middleware
X_FRAME_OPTIONS = 'SAMEORIGIN'

# Try to import django_prometheus, fallback if not available
try:
    import django_prometheus
    PROMETHEUS_AVAILABLE = True
except ImportError:
    PROMETHEUS_AVAILABLE = False

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'rest_framework.authtoken',
    'corsheaders',
    'drf_spectacular',  # API documentation
    # 'django_elasticsearch_dsl',  # temporarily disabled
    'apps',
]

# Add Prometheus if available
if PROMETHEUS_AVAILABLE:
    INSTALLED_APPS.append('django_prometheus')

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    # Security middleware (must be early)
    'apps.security_middleware.SecurityHeadersMiddleware',
    'apps.security_middleware.SecurityLoggingMiddleware',
    # Gracefully handle client disconnects (avoid BrokenPipe noise)
    'apps.disconnect_middleware.ClientDisconnectMiddleware',
    # Error handling middleware
    'apps.notifications.ErrorNotificationMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'apps.security_middleware.CSRFProtectionMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    # Rate limiting middleware
    'apps.middleware.RateLimitMiddleware',
    'apps.middleware.RateLimitLoggingMiddleware',
]

# Add Prometheus middleware if available
if PROMETHEUS_AVAILABLE:
    MIDDLEWARE.insert(0, 'django_prometheus.middleware.PrometheusBeforeMiddleware')
    MIDDLEWARE.append('django_prometheus.middleware.PrometheusAfterMiddleware')

# CORS Configuration - More secure than allowing all origins
CORS_ALLOWED_ORIGINS = SECURITY_CONFIG['CORS_SETTINGS']['CORS_ALLOWED_ORIGINS']
CORS_ALLOW_CREDENTIALS = SECURITY_CONFIG['CORS_SETTINGS']['CORS_ALLOW_CREDENTIALS']
CORS_ALLOW_HEADERS = SECURITY_CONFIG['CORS_SETTINGS']['CORS_ALLOW_HEADERS']
CORS_ALLOW_METHODS = SECURITY_CONFIG['CORS_SETTINGS']['CORS_ALLOW_METHODS']

# HTTPS Settings
SECURE_SSL_REDIRECT = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_SSL_REDIRECT']
SECURE_HSTS_SECONDS = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_HSTS_SECONDS']
SECURE_HSTS_INCLUDE_SUBDOMAINS = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_HSTS_INCLUDE_SUBDOMAINS']
SECURE_HSTS_PRELOAD = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_HSTS_PRELOAD']
SECURE_CONTENT_TYPE_NOSNIFF = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_CONTENT_TYPE_NOSNIFF']
SECURE_BROWSER_XSS_FILTER = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_BROWSER_XSS_FILTER']
SECURE_REFERRER_POLICY = SECURITY_CONFIG['HTTPS_SETTINGS']['SECURE_REFERRER_POLICY']

# Optional HTTPS hardening (won't break HTTP deployments)
# Set HTTPS_ENABLED=true ONLY if you serve the site via HTTPS (or behind an HTTPS reverse proxy).
HTTPS_ENABLED = os.environ.get('HTTPS_ENABLED', 'false').lower() in ['true', '1', 'yes']
if HTTPS_ENABLED:
    # Redirect to HTTPS (avoid redirect loops unless actually behind HTTPS)
    SECURE_SSL_REDIRECT = os.environ.get('SECURE_SSL_REDIRECT', 'true').lower() in ['true', '1', 'yes']

    # HSTS defaults (safe only when you are confident HTTPS is always on)
    SECURE_HSTS_SECONDS = int(os.environ.get('SECURE_HSTS_SECONDS', '31536000') or '31536000')
    SECURE_HSTS_INCLUDE_SUBDOMAINS = os.environ.get('SECURE_HSTS_INCLUDE_SUBDOMAINS', 'true').lower() in ['true', '1', 'yes']
    SECURE_HSTS_PRELOAD = os.environ.get('SECURE_HSTS_PRELOAD', 'false').lower() in ['true', '1', 'yes']

    # Secure cookies over HTTPS
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True

    # If you run behind a reverse proxy that terminates TLS, set USE_X_FORWARDED_PROTO=true
    if os.environ.get('USE_X_FORWARDED_PROTO', 'false').lower() in ['true', '1', 'yes']:
        SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
else:
    # Plain HTTP: do NOT set secure-only cookies (would break auth/session)
    SESSION_COOKIE_SECURE = False
    CSRF_COOKIE_SECURE = False

# Clickjacking protection.
# Default to SAMEORIGIN for PDF embedding inside the app; set DENY in hardened prod if you don't need iframes.
if DJANGO_ENV == 'production' and os.environ.get('ALLOW_IFRAMES', 'true').lower() not in ['true', '1', 'yes']:
    X_FRAME_OPTIONS = 'DENY'

# Logging Configuration
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {process:d} {thread:d} {message}',
            'style': '{',
        },
        'simple': {
            'format': '{levelname} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'level': 'INFO',
            'class': 'logging.StreamHandler',
            'formatter': 'simple',
            'stream': 'ext://sys.stdout',
        },
        'file': {
            'level': 'INFO',
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': os.path.join(BASE_DIR, 'logs', 'django.log'),
            'maxBytes': 1024*1024*15,  # 15MB
            'backupCount': 10,
            'formatter': 'verbose',
            'encoding': 'utf-8',  # Ensure UTF-8 encoding for log files
        },
    },
    'root': {
        'handlers': ['console', 'file'],
        'level': 'INFO',
    },
    'loggers': {
        'django': {
            'handlers': ['console', 'file'],
            'level': 'INFO',
            'propagate': False,
        },
        'ithesis': {
            'handlers': ['console', 'file'],
            'level': 'DEBUG',
            'propagate': False,
        },
        # Reduce noisy connection stack traces when optional services are down (ES/urllib3)
        'elastic_transport': {
            'handlers': ['console', 'file'],
            'level': 'ERROR',
            'propagate': False,
        },
        'urllib3': {
            'handlers': ['console', 'file'],
            'level': 'ERROR',
            'propagate': False,
        },
        'elasticsearch': {
            'handlers': ['console', 'file'],
            'level': 'ERROR',
            'propagate': False,
        },
    },
}

# Error Handling & DRF Configuration (single source of truth)
REST_FRAMEWORK = {
    'EXCEPTION_HANDLER': 'apps.error_handlers.custom_exception_handler',
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.TokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
    # Ensure drf-spectacular AutoSchema is used everywhere
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
}

# Swagger/OpenAPI Configuration
SPECTACULAR_SETTINGS = {
    'TITLE': 'iThesis API Documentation',
    'DESCRIPTION': 'Comprehensive API documentation for iThesis - Thesis Management System',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'SCHEMA_PATH_PREFIX': '/api/',
    'COMPONENT_SPLIT_REQUEST': True,
    'SORT_OPERATIONS': False,
    # Remove invalid ENUM_NAME_OVERRIDES to avoid TypeError during schema build
    'SWAGGER_UI_SETTINGS': {
        'deepLinking': True,
        'persistAuthorization': True,
        'displayOperationId': True,
        'filter': True,
        'tryItOutEnabled': True,
    },
    'REDOC_UI_SETTINGS': {
        'hideDownloadButton': False,
        'expandResponses': '200,201',
        'pathInMiddlePanel': True,
    },
}

# Email Configuration for Notifications
# Automatically use SMTP backend if credentials are provided, otherwise use console backend
EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', '')

# Use SMTP backend if credentials are provided, otherwise use console backend for development
if EMAIL_HOST_USER and EMAIL_HOST_PASSWORD:
    EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
    EMAIL_HOST = os.environ.get('EMAIL_HOST', 'smtp.gmail.com')
    EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
    EMAIL_USE_TLS = os.environ.get('EMAIL_USE_TLS', 'True').lower() == 'true'
    EMAIL_USE_SSL = os.environ.get('EMAIL_USE_SSL', 'False').lower() == 'true'
    EMAIL_TIMEOUT = int(os.environ.get('EMAIL_TIMEOUT', '10'))
else:
    # Development mode - emails will be printed to console
    EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
    EMAIL_HOST = os.environ.get('EMAIL_HOST', 'localhost')
    EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
    EMAIL_USE_TLS = os.environ.get('EMAIL_USE_TLS', 'True').lower() == 'true'
    EMAIL_USE_SSL = False
    EMAIL_TIMEOUT = 10

DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'noreply@ithesis.batstate-u.edu.ph')

# Admin email configuration
ADMINS = [
    ('iThesis Admin', 'admin@ithesis.batstate-u.edu.ph'),
]

# Error reporting
MANAGERS = ADMINS

ROOT_URLCONF = 'ithesis_backend.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [os.path.join(BASE_DIR, 'templates')],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'ithesis_backend.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.environ.get('POSTGRES_DB', os.environ.get('DB_NAME', 'ithesis_db')),
        'USER': os.environ.get('POSTGRES_USER', os.environ.get('DB_USER', 'postgres')),
        'PASSWORD': os.environ.get('POSTGRES_PASSWORD', os.environ.get('DB_PASSWORD', 'postgres')),
        'HOST': os.environ.get('POSTGRES_HOST', os.environ.get('DB_HOST', 'localhost')),
        'PORT': os.environ.get('POSTGRES_PORT', os.environ.get('DB_PORT', '5432')),
        'OPTIONS': {
            'connect_timeout': 5,
        },
        'CONN_MAX_AGE': 60,  # Connection pooling for better performance
        'CONN_HEALTH_CHECKS': True,  # Proactively recycle stale/broken connections
    }
}

# Elasticsearch Configuration (DISABLED)
# ELASTICSEARCH_DSL = {
#     'default': {
#         'hosts': os.environ.get('ELASTICSEARCH_URL', 'localhost:9200'),
#     },
# }
# ELASTICSEARCH_DSL_AUTOSYNC = False
# ELASTICSEARCH_DSL_SIGNAL_PROCESSOR = 'django_elasticsearch_dsl.signals.RealTimeSignalProcessor'

# Elasticsearch Configuration (Optional - gracefully disabled if not available)
ES_ENABLED = os.environ.get('ES_ENABLED', 'true').lower() in ['true', '1', 'yes']
ES_URL = os.environ.get('ES_URL', 'http://127.0.0.1:9200')
ES_INDEX = os.environ.get('ES_INDEX', 'ithesis')

# Local File Storage Configuration
DEFAULT_FILE_STORAGE = 'django.core.files.storage.FileSystemStorage'

# Email Templates
TEMPLATES[0]['DIRS'].append(os.path.join(BASE_DIR, 'templates'))

AUTH_PASSWORD_VALIDATORS = []

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'

# Media files configuration - Using absolute paths for permanent storage
MEDIA_ROOT = os.path.abspath(os.path.join(BASE_DIR, 'media'))
MEDIA_URL = '/media/'

# Ensure media directories exist
import os
os.makedirs(os.path.join(MEDIA_ROOT, 'theses'), exist_ok=True)
os.makedirs(os.path.join(MEDIA_ROOT, 'executive_summaries'), exist_ok=True)
os.makedirs(os.path.join(MEDIA_ROOT, 'theses', 'generated'), exist_ok=True)
os.makedirs(os.path.join(MEDIA_ROOT, 'thumbnails'), exist_ok=True)
os.makedirs(os.path.join(MEDIA_ROOT, 'backups'), exist_ok=True)

# File upload settings for stability and security
FILE_UPLOAD_MAX_MEMORY_SIZE = 50 * 1024 * 1024  # 50MB
DATA_UPLOAD_MAX_MEMORY_SIZE = 50 * 1024 * 1024  # 50MB
FILE_UPLOAD_PERMISSIONS = 0o644  # Read/write for owner, read for others
FILE_UPLOAD_DIRECTORY_PERMISSIONS = 0o755  # Full access for owner, read/execute for others

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Note: Do not redefine REST_FRAMEWORK below; keep the configuration above so
# drf-spectacular remains the active schema generator.

# Cache Configuration with Redis fallback
import redis
import importlib.util

def _redis_host_port_from_url(url: str):
    try:
        parsed = urlparse(url)
        host = parsed.hostname or '127.0.0.1'
        port = parsed.port or 6379
        return host, port
    except Exception:
        return '127.0.0.1', 6379

try:
    # Test Redis connection
    redis_url = os.environ.get('REDIS_URL', 'redis://127.0.0.1:6379/1')
    host, port = _redis_host_port_from_url(redis_url)
    r = redis.Redis(host=host, port=port, db=1, socket_connect_timeout=1)
    r.ping()
    REDIS_AVAILABLE = True
except:
    REDIS_AVAILABLE = False

if REDIS_AVAILABLE:
    # Redis Configuration for Caching
    CACHES = {
        'default': {
            'BACKEND': 'django_redis.cache.RedisCache',
            'LOCATION': os.environ.get('REDIS_URL', 'redis://127.0.0.1:6379/1'),
            'OPTIONS': {
                'CLIENT_CLASS': 'django_redis.client.DefaultClient',
                'CONNECTION_POOL_KWARGS': {
                    'max_connections': 50,
                    'retry_on_timeout': True,
                },
                'COMPRESSOR': 'django_redis.compressors.zlib.ZlibCompressor',
                'SERIALIZER': 'django_redis.serializers.json.JSONSerializer',
            },
            'KEY_PREFIX': 'ithesis',
            'TIMEOUT': 300,  # 5 minutes default timeout
        },
        'search': {
            'BACKEND': 'django_redis.cache.RedisCache',
            'LOCATION': os.environ.get('REDIS_URL', 'redis://127.0.0.1:6379/2'),
            'OPTIONS': {
                'CLIENT_CLASS': 'django_redis.client.DefaultClient',
                'CONNECTION_POOL_KWARGS': {
                    'max_connections': 50,
                    'retry_on_timeout': True,
                },
                'COMPRESSOR': 'django_redis.compressors.zlib.ZlibCompressor',
                'SERIALIZER': 'django_redis.serializers.json.JSONSerializer',
            },
            'KEY_PREFIX': 'ithesis_search',
            'TIMEOUT': 1800,  # 30 minutes for search results
        },
        'analytics': {
            'BACKEND': 'django_redis.cache.RedisCache',
            'LOCATION': os.environ.get('REDIS_URL', 'redis://127.0.0.1:6379/3'),
            'OPTIONS': {
                'CLIENT_CLASS': 'django_redis.client.DefaultClient',
                'CONNECTION_POOL_KWARGS': {
                    'max_connections': 50,
                    'retry_on_timeout': True,
                },
                'COMPRESSOR': 'django_redis.compressors.zlib.ZlibCompressor',
                'SERIALIZER': 'django_redis.serializers.json.JSONSerializer',
            },
            'KEY_PREFIX': 'ithesis_analytics',
            'TIMEOUT': 600,  # 10 minutes for analytics data
        }
    }
    
    # Session Configuration (using Redis for sessions)
    SESSION_ENGINE = 'django.contrib.sessions.backends.cache'
    SESSION_CACHE_ALIAS = 'default'
    SESSION_COOKIE_AGE = 3600  # 1 hour
else:
    # Fallback to local memory cache when Redis is not available
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'unique-snowflake',
            'TIMEOUT': 300,
            'OPTIONS': {
                'MAX_ENTRIES': 1000,
            }
        },
        'search': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'search-cache',
            'TIMEOUT': 1800,
            'OPTIONS': {
                'MAX_ENTRIES': 500,
            }
        },
        'analytics': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'analytics-cache',
            'TIMEOUT': 600,
            'OPTIONS': {
                'MAX_ENTRIES': 200,
            }
        }
    }
    
    # Session Configuration (using database for sessions when Redis unavailable)
    SESSION_ENGINE = 'django.contrib.sessions.backends.db'
    SESSION_COOKIE_AGE = 3600  # 1 hour


# -------- Optional Celery configuration (graceful if not installed) --------
CELERY_AVAILABLE = importlib.util.find_spec("celery") is not None
ASYNC_NLP_ENABLED = bool(int(os.environ.get('ASYNC_NLP_ENABLED', '1'))) and REDIS_AVAILABLE and CELERY_AVAILABLE

if ASYNC_NLP_ENABLED:
    # Broker/Result backends use dedicated DBs to avoid contention with cache
    CELERY_BROKER_URL = os.environ.get('CELERY_BROKER_URL', 'redis://127.0.0.1:6379/5')
    CELERY_RESULT_BACKEND = os.environ.get('CELERY_RESULT_BACKEND', 'redis://127.0.0.1:6379/6')
    CELERY_TASK_TRACK_STARTED = True
    CELERY_TASK_TIME_LIMIT = int(os.environ.get('CELERY_TASK_TIME_LIMIT', '60'))
    CELERY_ACCEPT_CONTENT = ['json']
    CELERY_TASK_SERIALIZER = 'json'
    CELERY_RESULT_SERIALIZER = 'json'
else:
    # No Celery – API will fall back to synchronous or thread-based background
    CELERY_BROKER_URL = None
    CELERY_RESULT_BACKEND = None

