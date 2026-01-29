"""
URL patterns for search functionality
"""
from django.urls import path
from . import search_views

urlpatterns = [
    # Search endpoints
    path('', search_views.advanced_search, name='advanced_search'),
    path('suggestions/', search_views.search_suggestions, name='search_suggestions'),
    path('rebuild-index/', search_views.rebuild_search_index, name='rebuild_search_index'),
    path('status/', search_views.search_status, name='search_status'),
    path('analytics/', search_views.search_analytics, name='search_analytics'),
]
