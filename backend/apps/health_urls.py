"""
Health check URLs for system monitoring
"""
from django.urls import path
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
import psutil
import time

@require_http_methods(["GET"])
def health_check(request):
    """System health check endpoint"""
    try:
        # Get system metrics
        cpu_percent = psutil.cpu_percent(interval=1)
        memory = psutil.virtual_memory()
        disk = psutil.disk_usage('/')
        
        # Determine health status
        is_healthy = (
            cpu_percent < 90 and
            memory.percent < 90 and
            disk.percent < 90
        )
        
        status = "healthy" if is_healthy else "unhealthy"
        
        return JsonResponse({
            'status': status,
            'timestamp': time.time(),
            'metrics': {
                'cpu_percent': cpu_percent,
                'memory_percent': memory.percent,
                'disk_percent': disk.percent,
                'memory_available_gb': round(memory.available / (1024**3), 2),
                'disk_free_gb': round(disk.free / (1024**3), 2)
            }
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e),
            'timestamp': time.time()
        }, status=500)

urlpatterns = [
    path('', health_check, name='health_check'),
]
