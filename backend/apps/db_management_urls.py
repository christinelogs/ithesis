"""
Database management URL patterns
"""
from django.urls import path
from .db_management_views import (
    db_performance_stats,
    db_index_stats,
    slow_queries,
    optimize_database,
    query_optimization_tips,
    clear_query_cache,
    reset_connection_pool
)

urlpatterns = [
    path('performance/', db_performance_stats, name='db_performance_stats'),
    path('indexes/', db_index_stats, name='db_index_stats'),
    path('slow-queries/', slow_queries, name='slow_queries'),
    path('optimize/', optimize_database, name='optimize_database'),
    path('tips/', query_optimization_tips, name='query_optimization_tips'),
    path('clear-cache/', clear_query_cache, name='clear_query_cache'),
    path('reset-pool/', reset_connection_pool, name='reset_connection_pool'),
]
