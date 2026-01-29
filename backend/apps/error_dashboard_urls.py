"""
URL patterns for error dashboard
"""
from django.urls import path
from . import error_dashboard_views

urlpatterns = [
    path('stats/', error_dashboard_views.error_dashboard_stats, name='error_dashboard_stats'),
    path('logs/', error_dashboard_views.error_logs, name='error_logs'),
    path('clear/', error_dashboard_views.clear_error_logs, name='clear_error_logs'),
    path('health/', error_dashboard_views.system_health_summary, name='system_health_summary'),
    path('trends/', error_dashboard_views.error_trends, name='error_trends'),
]
