"""
Rate limiting middleware for iThesis
"""
import logging
from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin
from .rate_limit_utils import (
    check_rate_limit, 
    increment_rate_limit, 
    create_rate_limit_response,
    get_user_role,
    get_endpoint_type
)

logger = logging.getLogger(__name__)

class RateLimitMiddleware(MiddlewareMixin):
    """
    Middleware to enforce rate limiting on API requests
    """
    
    def __init__(self, get_response):
        self.get_response = get_response
        super().__init__(get_response)
    
    def process_request(self, request):
        """Process incoming request for rate limiting"""
        # Skip rate limiting for certain paths
        if self._should_skip_rate_limit(request):
            return None
        
        # Check rate limit
        is_allowed, limit_info = check_rate_limit(request)
        
        if not is_allowed:
            # Log rate limit violation
            logger.warning(
                f"Rate limit exceeded for {request.META.get('REMOTE_ADDR')} "
                f"on {request.path} - {limit_info}"
            )
            return create_rate_limit_response(limit_info)
        
        # Increment counters if request is allowed
        increment_rate_limit(request)
        
        return None
    
    def _should_skip_rate_limit(self, request):
        """Determine if rate limiting should be skipped for this request"""
        # Skip for static files
        if request.path.startswith('/static/') or request.path.startswith('/media/'):
            return True
        
        # Skip for admin interface (if needed)
        if request.path.startswith('/admin/'):
            return True
        
        # Skip for health checks
        if request.path.startswith('/api/health/'):
            return True
        
        # Skip for metrics endpoint
        if request.path.startswith('/metrics'):
            return True
        
        # Skip rate limiting for localhost in development
        client_ip = request.META.get('REMOTE_ADDR', '')
        if client_ip in ('127.0.0.1', 'localhost', '::1') or client_ip.startswith('127.'):
            from django.conf import settings
            if settings.DEBUG:
                return True
        
        # Skip for read-only endpoints that are frequently accessed
        read_only_endpoints = [
            '/api/departments',
            '/api/dashboard/summary',
            '/api/dashboard/recent-submissions',
        ]
        if any(request.path == endpoint or request.path.startswith(endpoint + '/') for endpoint in read_only_endpoints):
            return True
        
        # Only apply to API endpoints
        if not request.path.startswith('/api/'):
            return True
        
        return False
    
    def process_response(self, request, response):
        """Add rate limit headers to response"""
        # Add rate limit headers for API requests
        if request.path.startswith('/api/'):
            try:
                from .rate_limit_utils import get_rate_limit_status
                status = get_rate_limit_status(request)
                
                response['X-RateLimit-Limit'] = str(status['hourly_limit'])
                response['X-RateLimit-Remaining'] = str(status['hourly_remaining'])
                response['X-RateLimit-Reset'] = str(status['reset_time'])
                response['X-RateLimit-Burst-Limit'] = str(status['burst_limit'])
                response['X-RateLimit-Burst-Remaining'] = str(status['burst_remaining'])
                
            except Exception as e:
                logger.error(f"Error adding rate limit headers: {e}")
        
        return response

class RateLimitLoggingMiddleware(MiddlewareMixin):
    """
    Middleware to log rate limiting events
    """
    
    def __init__(self, get_response):
        self.get_response = get_response
        super().__init__(get_response)
    
    def process_response(self, request, response):
        """Log rate limiting events"""
        if response.status_code == 429:  # Rate limit exceeded
            logger.warning(
                f"Rate limit exceeded: {request.META.get('REMOTE_ADDR')} "
                f"on {request.path} - User: {get_user_role(request)} "
                f"Endpoint: {get_endpoint_type(request)}"
            )
        
        return response
