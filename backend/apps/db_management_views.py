"""
Database management views for optimization
"""
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.views import View
from django.core.cache import cache
from .db_index_manager import DatabaseIndexManager
from .query_optimizer import QueryOptimizer, DatabasePerformanceMonitor
import time

@require_http_methods(["GET"])
def db_performance_stats(request):
    """Get database performance statistics"""
    try:
        monitor = DatabasePerformanceMonitor()
        metrics = monitor.get_performance_metrics()
        
        return JsonResponse({
            'status': 'success',
            'data': metrics,
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@require_http_methods(["GET"])
def db_index_stats(request):
    """Get database index usage statistics"""
    try:
        manager = DatabaseIndexManager()
        stats = manager.get_index_usage_stats()
        
        return JsonResponse({
            'status': 'success',
            'data': {
                'index_usage': stats,
                'total_indexes': len(stats)
            },
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@require_http_methods(["GET"])
def slow_queries(request):
    """Get slow query statistics"""
    try:
        manager = DatabaseIndexManager()
        slow_queries = manager.get_slow_queries()
        
        return JsonResponse({
            'status': 'success',
            'data': {
                'slow_queries': slow_queries,
                'count': len(slow_queries)
            },
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@csrf_exempt
@require_http_methods(["POST"])
def optimize_database(request):
    """Optimize database settings and indexes"""
    try:
        manager = DatabaseIndexManager()
        optimizer = QueryOptimizer()
        
        # Get optimization type from request
        data = request.json if hasattr(request, 'json') else {}
        optimization_type = data.get('type', 'all')
        
        results = []
        
        if optimization_type in ['all', 'indexes']:
            # Create indexes
            indexes = manager.create_indexes()
            results.append(f"Created {len(indexes)} indexes")
        
        if optimization_type in ['all', 'analyze']:
            # Analyze tables
            manager.analyze_tables()
            results.append("Tables analyzed")
        
        if optimization_type in ['all', 'settings']:
            # Optimize database settings
            optimizations = manager.optimize_queries()
            results.extend(optimizations)
        
        if optimization_type in ['all', 'cache']:
            # Clear query cache
            monitor = DatabasePerformanceMonitor()
            monitor.clear_query_cache()
            results.append("Query cache cleared")
        
        return JsonResponse({
            'status': 'success',
            'message': 'Database optimization completed',
            'results': results,
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@require_http_methods(["GET"])
def query_optimization_tips(request):
    """Get query optimization tips and recommendations"""
    try:
        optimizer = QueryOptimizer()
        monitor = DatabasePerformanceMonitor()
        
        # Get current performance metrics
        metrics = monitor.get_performance_metrics()
        
        # Generate optimization tips
        tips = []
        
        if metrics['slow_queries'] > 0:
            tips.append({
                'type': 'warning',
                'message': f"Found {metrics['slow_queries']} slow queries. Consider adding indexes or optimizing queries.",
                'action': 'Check slow queries endpoint for details'
            })
        
        if metrics['total_query_time'] > 10:
            tips.append({
                'type': 'info',
                'message': f"Total query time is {metrics['total_query_time']:.2f}s. Consider query optimization.",
                'action': 'Review and optimize frequently used queries'
            })
        
        if metrics['query_count'] > 100:
            tips.append({
                'type': 'info',
                'message': f"High query count: {metrics['query_count']}. Consider caching strategies.",
                'action': 'Implement query caching for frequently accessed data'
            })
        
        # Add general optimization tips
        tips.extend([
            {
                'type': 'tip',
                'message': 'Use select_related() for foreign key relationships',
                'action': 'Add select_related() to reduce database queries'
            },
            {
                'type': 'tip',
                'message': 'Use prefetch_related() for many-to-many relationships',
                'action': 'Add prefetch_related() for related objects'
            },
            {
                'type': 'tip',
                'message': 'Use database indexes for frequently queried fields',
                'action': 'Create indexes on search and filter fields'
            },
            {
                'type': 'tip',
                'message': 'Use query caching for expensive operations',
                'action': 'Implement Redis caching for complex queries'
            }
        ])
        
        return JsonResponse({
            'status': 'success',
            'data': {
                'tips': tips,
                'metrics': metrics
            },
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@csrf_exempt
@require_http_methods(["POST"])
def clear_query_cache(request):
    """Clear database query cache"""
    try:
        monitor = DatabasePerformanceMonitor()
        monitor.clear_query_cache()
        
        return JsonResponse({
            'status': 'success',
            'message': 'Query cache cleared successfully',
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)

@csrf_exempt
@require_http_methods(["POST"])
def reset_connection_pool(request):
    """Reset database connection pool"""
    try:
        monitor = DatabasePerformanceMonitor()
        monitor.reset_connection_pool()
        
        return JsonResponse({
            'status': 'success',
            'message': 'Connection pool reset successfully',
            'timestamp': int(time.time())
        })
    except Exception as e:
        return JsonResponse({
            'status': 'error',
            'message': str(e)
        }, status=500)
