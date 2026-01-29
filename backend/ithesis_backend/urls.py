from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from ithesis_backend.views import cache_stats, clear_cache
from apps.error_handlers import handle_404, handle_500, handle_403, handle_400
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

# Try to import Prometheus exports
try:
    from django_prometheus import exports
    PROMETHEUS_AVAILABLE = True
except ImportError:
    PROMETHEUS_AVAILABLE = False

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # API Versioning
    path('api/v1/', include('ithesis_backend.urls_v1')),  # Current version
    path('api/', include('ithesis_backend.urls_v1')),     # Default to v1 for backward compatibility
    
    # Legacy endpoints (deprecated - will be removed in v2)
 
    path('api/legacy/access-codes/', include('apps.access_code_urls')),
    path('api/legacy/search/', include('apps.search_urls')),
    path('api/legacy/exports/', include('apps.export_urls')),
    path('api/legacy/cache/stats/', cache_stats, name='legacy_cache_stats'),
    path('api/legacy/cache/clear/', clear_cache, name='legacy_clear_cache'),
    path('api/legacy/rate-limit/', include('apps.rate_limit_urls')),
    path('api/legacy/db/', include('apps.db_management_urls')),
    path('api/legacy/health/', include('apps.health_urls')),
    path('api/legacy/errors/', include('apps.error_dashboard_urls')),
    
    # API Documentation endpoints (versioned)
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
]

# Add Prometheus metrics endpoint if available
if PROMETHEUS_AVAILABLE:
    urlpatterns.append(path('metrics/', exports.ExportToDjangoView, name='prometheus_metrics'))

# Error handlers
handler404 = handle_404
handler500 = handle_500
handler403 = handle_403
handler400 = handle_400

# Serve media files in development
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
