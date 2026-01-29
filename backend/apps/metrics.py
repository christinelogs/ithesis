"""
Custom metrics collection for iThesis system
Provides detailed monitoring of system performance, user activity, and business metrics
"""
import time
import psutil
from prometheus_client import Counter, Histogram, Gauge, Summary, Info
from django.core.cache import cache
from django.db import connection
from django.conf import settings
import logging

logger = logging.getLogger(__name__)

# Request metrics
REQUEST_COUNT = Counter(
    'django_http_requests_total',
    'Total HTTP requests',
    ['method', 'endpoint', 'status_code']
)

REQUEST_DURATION = Histogram(
    'django_http_request_duration_seconds',
    'HTTP request duration in seconds',
    ['method', 'endpoint']
)

# Business metrics
THESIS_SUBMISSIONS = Counter(
    'ithesis_thesis_submissions_total',
    'Total thesis submissions',
    ['department', 'submission_type']
)

THESIS_APPROVALS = Counter(
    'ithesis_thesis_approvals_total',
    'Total thesis approvals',
    ['department', 'approval_type']
)

THESIS_VIEWS = Counter(
    'ithesis_thesis_views_total',
    'Total thesis views',
    ['thesis_id', 'user_type']
)

SEARCH_QUERIES = Counter(
    'ithesis_search_queries_total',
    'Total search queries',
    ['query_type', 'result_count']
)

# System metrics
SYSTEM_CPU_USAGE = Gauge(
    'ithesis_system_cpu_usage_percent',
    'System CPU usage percentage'
)

SYSTEM_MEMORY_USAGE = Gauge(
    'ithesis_system_memory_usage_bytes',
    'System memory usage in bytes'
)

SYSTEM_DISK_USAGE = Gauge(
    'ithesis_system_disk_usage_bytes',
    'System disk usage in bytes'
)

# Database metrics
DATABASE_CONNECTIONS = Gauge(
    'ithesis_database_connections_active',
    'Active database connections'
)

DATABASE_QUERY_DURATION = Histogram(
    'ithesis_database_query_duration_seconds',
    'Database query duration in seconds',
    ['query_type']
)

# Cache metrics
CACHE_HITS = Counter(
    'ithesis_cache_hits_total',
    'Total cache hits',
    ['cache_type']
)

CACHE_MISSES = Counter(
    'ithesis_cache_misses_total',
    'Total cache misses',
    ['cache_type']
)

CACHE_SIZE = Gauge(
    'ithesis_cache_size_bytes',
    'Cache size in bytes',
    ['cache_type']
)

# User activity metrics
USER_LOGINS = Counter(
    'ithesis_user_logins_total',
    'Total user logins',
    ['user_type', 'login_method']
)

USER_SESSIONS = Gauge(
    'ithesis_user_sessions_active',
    'Active user sessions'
)

# File upload metrics
FILE_UPLOADS = Counter(
    'ithesis_file_uploads_total',
    'Total file uploads',
    ['file_type', 'file_size_range']
)

FILE_UPLOAD_SIZE = Histogram(
    'ithesis_file_upload_size_bytes',
    'File upload size in bytes',
    ['file_type']
)

# API endpoint metrics
API_RESPONSE_TIME = Histogram(
    'ithesis_api_response_time_seconds',
    'API response time in seconds',
    ['endpoint', 'method']
)

API_ERROR_RATE = Counter(
    'ithesis_api_errors_total',
    'Total API errors',
    ['endpoint', 'error_type', 'status_code']
)

# Certificate and form generation metrics
CERTIFICATE_GENERATIONS = Counter(
    'ithesis_certificate_generations_total',
    'Total certificate generations',
    ['certificate_type']
)

FORM_GENERATIONS = Counter(
    'ithesis_form_generations_total',
    'Total form generations',
    ['form_type']
)

# System information
SYSTEM_INFO = Info(
    'ithesis_system_info',
    'iThesis system information'
)

# Initialize system info
SYSTEM_INFO.info({
    'version': '1.0.0',
    'django_version': getattr(settings, 'DJANGO_VERSION', 'Unknown'),
    'python_version': f"{psutil.sys.version_info.major}.{psutil.sys.version_info.minor}.{psutil.sys.version_info.micro}",
    'platform': psutil.sys.platform
})


class MetricsCollector:
    """
    Centralized metrics collection for iThesis system
    """
    
    @staticmethod
    def record_request(method: str, endpoint: str, status_code: int, duration: float):
        """Record HTTP request metrics"""
        REQUEST_COUNT.labels(
            method=method,
            endpoint=endpoint,
            status_code=str(status_code)
        ).inc()
        
        REQUEST_DURATION.labels(
            method=method,
            endpoint=endpoint
        ).observe(duration)
    
    @staticmethod
    def record_thesis_submission(department: str, submission_type: str):
        """Record thesis submission"""
        THESIS_SUBMISSIONS.labels(
            department=department,
            submission_type=submission_type
        ).inc()
    
    @staticmethod
    def record_thesis_approval(department: str, approval_type: str):
        """Record thesis approval"""
        THESIS_APPROVALS.labels(
            department=department,
            approval_type=approval_type
        ).inc()
    
    @staticmethod
    def record_thesis_view(thesis_id: str, user_type: str):
        """Record thesis view"""
        THESIS_VIEWS.labels(
            thesis_id=thesis_id,
            user_type=user_type
        ).inc()
    
    @staticmethod
    def record_search_query(query_type: str, result_count: int):
        """Record search query"""
        SEARCH_QUERIES.labels(
            query_type=query_type,
            result_count=str(result_count)
        ).inc()
    
    @staticmethod
    def record_user_login(user_type: str, login_method: str):
        """Record user login"""
        USER_LOGINS.labels(
            user_type=user_type,
            login_method=login_method
        ).inc()
    
    @staticmethod
    def record_file_upload(file_type: str, file_size: int):
        """Record file upload"""
        size_range = MetricsCollector._get_size_range(file_size)
        FILE_UPLOADS.labels(
            file_type=file_type,
            file_size_range=size_range
        ).inc()
        
        FILE_UPLOAD_SIZE.labels(
            file_type=file_type
        ).observe(file_size)
    
    @staticmethod
    def record_api_error(endpoint: str, error_type: str, status_code: int):
        """Record API error"""
        API_ERROR_RATE.labels(
            endpoint=endpoint,
            error_type=error_type,
            status_code=str(status_code)
        ).inc()
    
    @staticmethod
    def record_certificate_generation(certificate_type: str):
        """Record certificate generation"""
        CERTIFICATE_GENERATIONS.labels(
            certificate_type=certificate_type
        ).inc()
    
    @staticmethod
    def record_form_generation(form_type: str):
        """Record form generation"""
        FORM_GENERATIONS.labels(
            form_type=form_type
        ).inc()
    
    @staticmethod
    def update_system_metrics():
        """Update system resource metrics"""
        try:
            # CPU usage
            cpu_percent = psutil.cpu_percent(interval=1)
            SYSTEM_CPU_USAGE.set(cpu_percent)
            
            # Memory usage
            memory = psutil.virtual_memory()
            SYSTEM_MEMORY_USAGE.set(memory.used)
            
            # Disk usage
            disk = psutil.disk_usage('/')
            SYSTEM_DISK_USAGE.set(disk.used)
            
            # Database connections
            if hasattr(connection, 'connection'):
                DATABASE_CONNECTIONS.set(1)
            else:
                DATABASE_CONNECTIONS.set(0)
            
            # Cache metrics
            try:
                cache_stats = cache._cache.get_client().info() if hasattr(cache._cache, 'get_client') else {}
                CACHE_SIZE.labels(cache_type='redis').set(cache_stats.get('used_memory', 0))
            except:
                CACHE_SIZE.labels(cache_type='local').set(0)
                
        except Exception as e:
            logger.error(f"Error updating system metrics: {e}")
    
    @staticmethod
    def record_cache_hit(cache_type: str):
        """Record cache hit"""
        CACHE_HITS.labels(cache_type=cache_type).inc()
    
    @staticmethod
    def record_cache_miss(cache_type: str):
        """Record cache miss"""
        CACHE_MISSES.labels(cache_type=cache_type).inc()
    
    @staticmethod
    def _get_size_range(size: int) -> str:
        """Get size range for file size metrics"""
        if size < 1024 * 1024:  # < 1MB
            return 'small'
        elif size < 10 * 1024 * 1024:  # < 10MB
            return 'medium'
        elif size < 100 * 1024 * 1024:  # < 100MB
            return 'large'
        else:
            return 'xlarge'


# Decorator for automatic metrics collection
def track_request_metrics(func):
    """Decorator to automatically track request metrics"""
    def wrapper(*args, **kwargs):
        start_time = time.time()
        try:
            result = func(*args, **kwargs)
            duration = time.time() - start_time
            
            # Extract request info if available
            request = args[0] if args and hasattr(args[0], 'method') else None
            if request:
                method = request.method
                endpoint = request.path
                status_code = getattr(result, 'status_code', 200) if hasattr(result, 'status_code') else 200
                
                MetricsCollector.record_request(method, endpoint, status_code, duration)
            
            return result
        except Exception as e:
            duration = time.time() - start_time
            logger.error(f"Error in tracked function: {e}")
            raise e
    return wrapper
