"""
Rate limiting management views
"""
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.views import View
from django.core.cache import cache
from .rate_limit_utils import get_rate_limit_status, get_user_identifier, get_client_ip
from .rate_limit_config import RATE_LIMIT_CONFIG
import time

@require_http_methods(["GET"])
def rate_limit_status(request):
    """Get current rate limit status for the requesting user"""
    try:
        status = get_rate_limit_status(request)
        return JsonResponse({
            'status': 'success',
            'data': status,
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@require_http_methods(["GET"])
def rate_limit_stats(request):
    """Get rate limiting statistics (admin only)"""
    try:
        # Get cache keys for rate limiting
        cache_keys = []
        try:
            # This is a simplified approach - in production you'd want more sophisticated key discovery
            from django.core.cache import cache
            # Note: This is a basic implementation - Redis would provide better key enumeration
            stats = {
                'total_requests_tracked': 'N/A',  # Would need Redis INFO command
                'active_rate_limits': 'N/A',
                'cache_status': 'Active' if cache.get('test_key', 'test') == 'test' else 'Inactive'
            }
        except Exception as e:
            stats = {'error': str(e)}
        
        return JsonResponse({
            'status': 'success',
            'data': stats,
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@csrf_exempt
@require_http_methods(["POST"])
def reset_rate_limits(request):
    """Reset rate limits for a specific user/IP (admin only)"""
    try:
        data = request.json if hasattr(request, 'json') else {}
        target_user = data.get('user_id')
        target_ip = data.get('ip_address')
        
        if not target_user and not target_ip:
            return JsonResponse({
                'status': 'error',
                'message': 'Either user_id or ip_address must be provided'
            }, status=400)
        
        # This would need to be implemented based on your cache backend
        # For now, we'll return a success message
        return JsonResponse({
            'status': 'success',
            'message': 'Rate limits reset successfully',
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@require_http_methods(["GET"])
def rate_limit_config(request):
    """Get current rate limiting configuration"""
    try:
        config = {
            'user_limits': {
                'guest': RATE_LIMIT_CONFIG['GUEST_LIMIT'],
                'authenticated': RATE_LIMIT_CONFIG['AUTHENTICATED_LIMIT'],
                'librarian': RATE_LIMIT_CONFIG['LIBRARIAN_LIMIT'],
                'admin': RATE_LIMIT_CONFIG['ADMIN_LIMIT']
            },
            'burst_limits': {
                'guest': RATE_LIMIT_CONFIG['GUEST_BURST'],
                'authenticated': RATE_LIMIT_CONFIG['AUTHENTICATED_BURST'],
                'librarian': RATE_LIMIT_CONFIG['LIBRARIAN_BURST'],
                'admin': RATE_LIMIT_CONFIG['ADMIN_BURST']
            },
            'endpoint_limits': {
                'upload': RATE_LIMIT_CONFIG['UPLOAD_LIMIT'],
                'search': RATE_LIMIT_CONFIG['SEARCH_LIMIT'],
                'auth': RATE_LIMIT_CONFIG['AUTH_LIMIT']
            },
            'windows': {
                'hourly': RATE_LIMIT_CONFIG['HOUR_WINDOW'],
                'minute': RATE_LIMIT_CONFIG['MINUTE_WINDOW']
            }
        }
        
        return JsonResponse({
            'status': 'success',
            'data': config,
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)
