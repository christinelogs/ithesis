"""
Rate limiting URL patterns
"""
from django.urls import path
from .rate_limit_views import (
    rate_limit_status,
    rate_limit_stats,
    reset_rate_limits,
    rate_limit_config
)

urlpatterns = [
    path('status/', rate_limit_status, name='rate_limit_status'),
    path('stats/', rate_limit_stats, name='rate_limit_stats'),
    path('reset/', reset_rate_limits, name='reset_rate_limits'),
    path('config/', rate_limit_config, name='rate_limit_config'),
]
