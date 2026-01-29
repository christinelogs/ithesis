"""
Custom monitoring middleware for iThesis system
Tracks detailed metrics for requests, responses, and system performance
"""
import time
import logging
from django.utils.deprecation import MiddlewareMixin
from django.http import JsonResponse
from django.core.cache import cache
from .metrics import MetricsCollector

logger = logging.getLogger(__name__)


class IThesisMonitoringMiddleware(MiddlewareMixin):
    """
    Custom middleware for comprehensive system monitoring
    """
    
    def process_request(self, request):
        """Process incoming request"""
        request._start_time = time.time()
        request._request_id = f"{int(time.time() * 1000)}-{id(request)}"
        
        # Log request details
        logger.info(f"Request started: {request.method} {request.path} - ID: {request._request_id}")
        
        return None
    
    def process_response(self, request, response):
        """Process outgoing response"""
        if hasattr(request, '_start_time'):
            duration = time.time() - request._start_time
            
            # Record request metrics
            MetricsCollector.record_request(
                method=request.method,
                endpoint=request.path,
                status_code=response.status_code,
                duration=duration
            )
            
            # Record API response time
            if request.path.startswith('/api/'):
                MetricsCollector.record_api_response_time(
                    endpoint=request.path,
                    method=request.method,
                    duration=duration
                )
            
            # Log response details
            logger.info(f"Request completed: {request.method} {request.path} - "
                       f"Status: {response.status_code} - Duration: {duration:.3f}s - ID: {request._request_id}")
        
        return response
    
    def process_exception(self, request, exception):
        """Process exceptions"""
        if hasattr(request, '_start_time'):
            duration = time.time() - request._start_time
            
            # Record error metrics
            MetricsCollector.record_api_error(
                endpoint=request.path,
                error_type=type(exception).__name__,
                status_code=500
            )
            
            # Log error details
            logger.error(f"Request failed: {request.method} {request.path} - "
                        f"Error: {str(exception)} - Duration: {duration:.3f}s - ID: {request._request_id}")
        
        return None


class CacheMonitoringMiddleware(MiddlewareMixin):
    """
    Middleware to monitor cache performance
    """
    
    def process_request(self, request):
        """Monitor cache before request"""
        # Update system metrics
        MetricsCollector.update_system_metrics()
        return None
    
    def process_response(self, request, response):
        """Monitor cache after response"""
        # Check cache status if it's a cacheable endpoint
        if self._is_cacheable_endpoint(request.path):
            try:
                # Record cache metrics
                cache_key = f"cache_monitor_{request.path}"
                if cache.get(cache_key):
                    MetricsCollector.record_cache_hit('endpoint')
                else:
                    MetricsCollector.record_cache_miss('endpoint')
                    # Set a temporary cache entry for monitoring
                    cache.set(cache_key, 'monitored', 60)
            except Exception as e:
                logger.warning(f"Cache monitoring error: {e}")
        
        return response
    
    def _is_cacheable_endpoint(self, path):
        """Check if endpoint should be monitored for caching"""
        cacheable_paths = [
            '/api/browse-theses/',
            '/api/analytics/',
            '/api/departments/',
            '/api/theses/',
        ]
        return any(path.startswith(cp) for cp in cacheable_paths)


class BusinessMetricsMiddleware(MiddlewareMixin):
    """
    Middleware to track business-specific metrics
    """
    
    def process_request(self, request):
        """Track business metrics based on request"""
        # Track user activity
        if request.user.is_authenticated:
            user_type = self._get_user_type(request.user)
            if request.path == '/api/auth/login/':
                MetricsCollector.record_user_login(user_type, 'web')
        
        # Track thesis-related activities
        if '/api/theses/' in request.path:
            if request.method == 'POST' and 'submit' in request.path:
                # This would be handled in the view, but we can track the request
                pass
        
        return None
    
    def _get_user_type(self, user):
        """Determine user type for metrics"""
        if hasattr(user, 'is_superuser') and user.is_superuser:
            return 'admin'
        elif hasattr(user, 'is_staff') and user.is_staff:
            return 'librarian'
        else:
            return 'student'


class SystemHealthMiddleware(MiddlewareMixin):
    """
    Middleware to provide system health information
    """
    
    def process_request(self, request):
        """Check system health for health endpoints"""
        if request.path == '/api/health/':
            return self._get_health_response(request)
        return None
    
    def _get_health_response(self, request):
        """Generate system health response"""
        try:
            # Check database
            from django.db import connection
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                db_status = "healthy"
        except Exception:
            db_status = "unhealthy"
        
        # Check cache
        try:
            cache.set('health_check', 'ok', 10)
            cache_status = "healthy" if cache.get('health_check') == 'ok' else "unhealthy"
        except Exception:
            cache_status = "unhealthy"
        
        # Check system resources
        import psutil
        cpu_percent = psutil.cpu_percent()
        memory_percent = psutil.virtual_memory().percent
        
        health_data = {
            'status': 'healthy' if db_status == 'healthy' and cache_status == 'healthy' else 'degraded',
            'timestamp': time.time(),
            'services': {
                'database': db_status,
                'cache': cache_status,
            },
            'system': {
                'cpu_percent': cpu_percent,
                'memory_percent': memory_percent,
            }
        }
        
        return JsonResponse(health_data)
