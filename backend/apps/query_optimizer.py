"""
Query optimization utilities for iThesis
"""
from django.db import models
from django.core.cache import cache
from django.db.models import Q, Prefetch, Count, Avg, Max, Min
from django.db.models.functions import TruncDate, TruncMonth
from .db_optimization_config import get_optimization_config
import logging
import time

logger = logging.getLogger(__name__)

class QueryOptimizer:
    """Optimize database queries for better performance"""
    
    def __init__(self):
        self.config = get_optimization_config()
        self.cache_ttl = self.config['QUERY_CACHE']['ttl']
    
    def optimize_thesis_queryset(self, queryset):
        """Optimize thesis queryset with proper select_related and prefetch_related"""
        return queryset.select_related('department').prefetch_related(
            'authors',
            'generated_documents'
        )
    
    def optimize_search_queryset(self, queryset, search_term=None):
        """Optimize search queryset with full-text search"""
        if search_term:
            # Use full-text search if available
            if hasattr(queryset, 'search'):
                return queryset.search(search_term)
            else:
                # Fallback to icontains search with proper indexing
                return queryset.filter(
                    Q(title__icontains=search_term) |
                    Q(keywords__icontains=search_term) |
                    Q(abstract__icontains=search_term)
                )
        return queryset
    
    def get_optimized_thesis_list(self, filters=None, ordering=None, limit=None):
        """Get optimized thesis list with caching"""
        from .models import Thesis
        
        # Create cache key
        cache_key = f"thesis_list_{hash(str(filters))}_{ordering}_{limit}"
        
        # Try to get from cache
        if self.config['QUERY_CACHE']['enabled']:
            cached_result = cache.get(cache_key)
            if cached_result:
                logger.info(f"Cache hit for thesis list: {cache_key}")
                return cached_result
        
        # Build optimized queryset
        queryset = Thesis.objects.all()
        
        # Apply filters
        if filters:
            if 'status' in filters:
                queryset = queryset.filter(status=filters['status'])
            if 'department' in filters:
                queryset = queryset.filter(department=filters['department'])
            if 'year' in filters:
                queryset = queryset.filter(submitted_at__year=filters['year'])
            if 'search' in filters:
                queryset = self.optimize_search_queryset(queryset, filters['search'])
        
        # Apply ordering
        if ordering:
            queryset = queryset.order_by(ordering)
        else:
            queryset = queryset.order_by('-submitted_at')
        
        # Apply limit
        if limit:
            queryset = queryset[:limit]
        
        # Optimize queryset
        queryset = self.optimize_thesis_queryset(queryset)
        
        # Execute query
        start_time = time.time()
        results = list(queryset)
        query_time = time.time() - start_time
        
        logger.info(f"Thesis query executed in {query_time:.3f}s")
        
        # Cache results (convert to serializable format)
        if self.config['QUERY_CACHE']['enabled']:
            # Convert to serializable format for caching
            serializable_results = []
            for thesis in results:
                serializable_results.append({
                    'id': thesis.id,
                    'title': thesis.title,
                    'status': thesis.status,
                    'submitted_at': thesis.submitted_at.isoformat() if thesis.submitted_at else None,
                    'department_id': thesis.department.id if thesis.department else None,
                    'tracking_code': thesis.tracking_code,
                })
            cache.set(cache_key, serializable_results, self.cache_ttl)
            logger.info(f"Cached thesis list: {cache_key}")
        
        return results
    
    def get_analytics_data(self):
        """Get optimized analytics data"""
        from .models import Thesis, ActivityLog, AccessCode
        
        cache_key = "analytics_data"
        
        # Try cache first
        if self.config['QUERY_CACHE']['enabled']:
            cached_result = cache.get(cache_key)
            if cached_result:
                return cached_result
        
        start_time = time.time()
        
        # Optimize analytics queries
        thesis_stats = Thesis.objects.aggregate(
            total=Count('id'),
            approved=Count('id', filter=Q(status='approved')),
            pending=Count('id', filter=Q(status='pending')),
            rejected=Count('id', filter=Q(status='rejected')),
            avg_views=Avg('view_count'),
            max_views=Max('view_count'),
            total_downloads=Count('download_count')
        )
        
        # Department statistics
        dept_stats = Thesis.objects.values('department__name').annotate(
            count=Count('id'),
            approved_count=Count('id', filter=Q(status='approved'))
        ).order_by('-count')
        
        # Monthly submission trends
        monthly_stats = Thesis.objects.annotate(
            month=TruncMonth('submitted_at')
        ).values('month').annotate(
            count=Count('id')
        ).order_by('month')
        
        # Activity statistics
        activity_stats = ActivityLog.objects.aggregate(
            total_actions=Count('id'),
            unique_users=Count('user', distinct=True)
        )
        
        # Access code statistics
        access_code_stats = AccessCode.objects.aggregate(
            total_codes=Count('id'),
            used_codes=Count('id', filter=Q(status='used')),
            unused_codes=Count('id', filter=Q(status='unused'))
        )
        
        analytics_data = {
            'thesis_stats': thesis_stats,
            'department_stats': list(dept_stats),
            'monthly_stats': list(monthly_stats),
            'activity_stats': activity_stats,
            'access_code_stats': access_code_stats,
            'generated_at': time.time()
        }
        
        query_time = time.time() - start_time
        logger.info(f"Analytics query executed in {query_time:.3f}s")
        
        # Cache results
        if self.config['QUERY_CACHE']['enabled']:
            cache.set(cache_key, analytics_data, self.cache_ttl)
        
        return analytics_data
    
    def optimize_bulk_operations(self, model_class, operations):
        """Optimize bulk database operations"""
        with transaction.atomic():
            if operations['type'] == 'bulk_create':
                return model_class.objects.bulk_create(
                    operations['objects'],
                    batch_size=1000
                )
            elif operations['type'] == 'bulk_update':
                return model_class.objects.bulk_update(
                    operations['objects'],
                    operations['fields'],
                    batch_size=1000
                )
            elif operations['type'] == 'bulk_delete':
                return model_class.objects.filter(
                    **operations['filters']
                ).delete()
    
    def get_connection_pool_stats(self):
        """Get database connection pool statistics"""
        from django.db import connections
        
        stats = {}
        for alias in connections:
            connection = connections[alias]
            if hasattr(connection, 'get_connection_params'):
                params = connection.get_connection_params()
                stats[alias] = {
                    'max_connections': params.get('max_connections', 'N/A'),
                    'current_connections': len(connection.queries) if hasattr(connection, 'queries') else 'N/A',
                    'vendor': connection.vendor,
                }
        
        return stats
    
    def monitor_slow_queries(self):
        """Monitor and log slow queries"""
        from django.db import connection
        
        if hasattr(connection, 'queries'):
            slow_queries = []
            for query in connection.queries:
                if float(query['time']) > self.config['PERFORMANCE_MONITORING']['slow_query_threshold']:
                    slow_queries.append({
                        'sql': query['sql'],
                        'time': query['time'],
                        'timestamp': time.time()
                    })
            
            if slow_queries:
                logger.warning(f"Found {len(slow_queries)} slow queries")
                for query in slow_queries:
                    logger.warning(f"Slow query ({query['time']}s): {query['sql'][:100]}...")
            
            return slow_queries
        
        return []

class DatabasePerformanceMonitor:
    """Monitor database performance"""
    
    def __init__(self):
        self.config = get_optimization_config()
    
    def get_performance_metrics(self):
        """Get database performance metrics"""
        from django.db import connection
        
        metrics = {
            'connection_info': {
                'vendor': connection.vendor,
                'version': connection.get_server_version() if hasattr(connection, 'get_server_version') else 'Unknown',
            },
            'query_count': len(connection.queries) if hasattr(connection, 'queries') else 0,
            'total_query_time': sum(float(q['time']) for q in connection.queries) if hasattr(connection, 'queries') else 0,
        }
        
        # Add slow query monitoring
        optimizer = QueryOptimizer()
        slow_queries = optimizer.monitor_slow_queries()
        metrics['slow_queries'] = len(slow_queries)
        
        return metrics
    
    def clear_query_cache(self):
        """Clear database query cache"""
        from django.db import connection
        
        if hasattr(connection, 'queries'):
            connection.queries.clear()
            logger.info("Database query cache cleared")
    
    def reset_connection_pool(self):
        """Reset database connection pool"""
        from django.db import connections
        
        for alias in connections:
            connections[alias].close()
        
        logger.info("Database connection pool reset")
