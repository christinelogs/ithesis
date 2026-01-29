"""
Caching utilities for iThesis system
Provides decorators and functions for efficient caching of search results, analytics, and metadata
"""
import hashlib
import json
from functools import wraps
from typing import Any, Dict, List, Optional, Union
from django.core.cache import cache
from django.core.cache.utils import make_template_fragment_key
from django.utils.encoding import force_str


def cache_key_generator(*args, **kwargs) -> str:
    """
    Generate a cache key from function arguments
    """
    key_data = {
        'args': args,
        'kwargs': kwargs
    }
    key_string = json.dumps(key_data, sort_keys=True, default=str)
    return hashlib.md5(force_str(key_string).encode()).hexdigest()


def cache_search_results(timeout: int = 1800):
    """
    Decorator to cache search results for 30 minutes
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Generate cache key from function name and arguments
            cache_key = f"search_{func.__name__}_{cache_key_generator(*args, **kwargs)}"
            
            # Try to get from cache
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                return cached_result
            
            # Execute function and cache result
            result = func(*args, **kwargs)
            cache.set(cache_key, result, timeout)
            return result
        return wrapper
    return decorator


def cache_analytics_data(timeout: int = 600):
    """
    Decorator to cache analytics data for 10 minutes
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            cache_key = f"analytics_{func.__name__}_{cache_key_generator(*args, **kwargs)}"
            
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                return cached_result
            
            result = func(*args, **kwargs)
            cache.set(cache_key, result, timeout)
            return result
        return wrapper
    return decorator


def cache_thesis_metadata(timeout: int = 300):
    """
    Decorator to cache thesis metadata for 5 minutes
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            cache_key = f"thesis_meta_{func.__name__}_{cache_key_generator(*args, **kwargs)}"
            
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                return cached_result
            
            result = func(*args, **kwargs)
            cache.set(cache_key, result, timeout)
            return result
        return wrapper
    return decorator


class CacheManager:
    """
    Centralized cache management for iThesis system
    """
    
    @staticmethod
    def invalidate_search_cache():
        """Invalidate all search-related cache"""
        cache.delete_many([key for key in cache._cache.get_client().keys('ithesis_search:*')])
    
    @staticmethod
    def invalidate_analytics_cache():
        """Invalidate all analytics-related cache"""
        cache.delete_many([key for key in cache._cache.get_client().keys('ithesis_analytics:*')])
    
    @staticmethod
    def invalidate_thesis_cache(thesis_id: int):
        """Invalidate cache for specific thesis"""
        cache.delete(f"thesis_meta_{thesis_id}")
        cache.delete(f"thesis_details_{thesis_id}")
    
    @staticmethod
    def invalidate_all_cache():
        """Invalidate all cache (use with caution)"""
        cache.clear()
    
    @staticmethod
    def get_cache_stats() -> Dict[str, Any]:
        """Get cache statistics"""
        try:
            # Check if using Redis
            if hasattr(cache._cache, 'get_client'):
                client = cache._cache.get_client()
                info = client.info()
                return {
                    'cache_type': 'Redis',
                    'connected_clients': info.get('connected_clients', 0),
                    'used_memory': info.get('used_memory_human', '0B'),
                    'keyspace_hits': info.get('keyspace_hits', 0),
                    'keyspace_misses': info.get('keyspace_misses', 0),
                    'total_commands_processed': info.get('total_commands_processed', 0),
                }
            else:
                # Local memory cache
                return {
                    'cache_type': 'Local Memory',
                    'status': 'Active',
                    'note': 'Using in-memory cache (Redis not available)'
                }
        except Exception as e:
            return {
                'cache_type': 'Unknown',
                'error': f'Unable to get cache statistics: {str(e)}'
            }


def cache_user_sessions(timeout: int = 3600):
    """
    Decorator to cache user session data for 1 hour
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            cache_key = f"user_session_{func.__name__}_{cache_key_generator(*args, **kwargs)}"
            
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                return cached_result
            
            result = func(*args, **kwargs)
            cache.set(cache_key, result, timeout)
            return result
        return wrapper
    return decorator


def smart_cache(timeout: int = 300, key_prefix: str = ''):
    """
    Smart caching decorator that automatically handles cache invalidation
    """
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Generate cache key
            cache_key = f"{key_prefix}_{func.__name__}_{cache_key_generator(*args, **kwargs)}"
            
            # Try to get from cache
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                return cached_result
            
            # Execute function
            result = func(*args, **kwargs)
            
            # Cache result with timeout
            cache.set(cache_key, result, timeout)
            return result
        return wrapper
    return decorator


# Cache key constants
class CacheKeys:
    """Constants for cache keys"""
    SEARCH_RESULTS = "search_results"
    THESIS_METADATA = "thesis_metadata"
    ANALYTICS_SUMMARY = "analytics_summary"
    USER_SESSIONS = "user_sessions"
    DEPARTMENT_LIST = "department_list"
    RECENT_ACTIVITY = "recent_activity"
    TOP_THESES = "top_theses"
    SYSTEM_STATS = "system_stats"
