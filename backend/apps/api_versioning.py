"""
API Versioning utilities for iThesis
"""
from django.conf import settings
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from drf_spectacular.utils import extend_schema, OpenApiExample
from django.views.decorators.csrf import ensure_csrf_cookie
import platform
import django
from datetime import datetime


class APIVersion:
    """API Version management"""
    
    CURRENT_VERSION = '1.0.0'
    SUPPORTED_VERSIONS = ['1.0.0']
    DEPRECATED_VERSIONS = []

    @classmethod
    def get_version_info(cls):
        """Get detailed version information"""
        return {
            'current_version': cls.CURRENT_VERSION,
            'supported_versions': cls.SUPPORTED_VERSIONS,
            'deprecated_versions': cls.DEPRECATED_VERSIONS,
            'versioning_strategy': 'URL-based',
            'base_url': '/api/v1/',
            'legacy_url': '/api/legacy/',
            'django_version': django.get_version(),
            'drf_version': '3.14.0', # Placeholder, replace with actual DRF version if needed
            'python_version': platform.python_version(),
            'os_info': platform.platform(),
            'status': 'active',
            'message': f'iThesis API v{cls.CURRENT_VERSION} is running smoothly.'
        }

    @classmethod
    def is_version_deprecated(cls, version):
        """Check if a version is deprecated"""
        return version in cls.DEPRECATED_VERSIONS


@extend_schema(
    operation_id='api_version_info',
    summary='Get API Version Information',
    description='Retrieve detailed version information about the iThesis API and its underlying components.',
    responses={
        200: {
            'description': 'Successfully retrieved API version information',
            'examples': {
                'application/json': {
                    'current_version': '1.0.0',
                    'supported_versions': ['1.0.0'],
                    'deprecated_versions': [],
                    'versioning_strategy': 'URL-based',
                    'base_url': '/api/v1/',
                    'legacy_url': '/api/legacy/',
                    'django_version': '4.2.7',
                    'drf_version': '3.14.0',
                    'python_version': '3.11.9',
                    'os_info': 'Windows-10-10.0.22631-SP0',
                    'status': 'active',
                    'message': 'iThesis API v1.0.0 is running smoothly.'
                }
            }
        }
    },
    tags=['API Information']
)
@api_view(['GET'])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def api_version_info(request):
    """
    Returns the current API version and other system information.
    """
    response = Response(APIVersion.get_version_info())
    return add_version_header(response)


@extend_schema(
    operation_id='api_health_check',
    summary='API Health Check',
    description='Perform a basic health check to ensure the API is operational and retrieve version information.',
    responses={
        200: {
            'description': 'API is healthy',
            'examples': {
                'application/json': {
                    'status': 'healthy',
                    'version': '1.0.0',
                    'timestamp': '2024-01-15T10:30:00Z',
                    'endpoints_available': True,
                    'database_connected': True,
                    'version_info': {
                        'current_version': '1.0.0',
                        'supported_versions': ['1.0.0'],
                        'deprecated_versions': [],
                        'versioning_strategy': 'URL-based',
                        'base_url': '/api/v1/',
                        'legacy_url': '/api/legacy/',
                        'django_version': '4.2.7',
                        'drf_version': '3.14.0',
                        'python_version': '3.11.9',
                        'os_info': 'Windows-10-10.0.22631-SP0',
                        'status': 'active',
                        'message': 'iThesis API v1.0.0 is running smoothly.'
                    }
                }
            }
        }
    },
    tags=['API Information']
)
@api_view(['GET', 'HEAD'])
@permission_classes([AllowAny])
def api_health_check(request):
    """
    Returns a simple health check status and version information.
    Supports both GET and HEAD requests for health checks.
    """
    try:
        from django.db import connection
        connection.ensure_connection()
        db_status = True
    except Exception:
        db_status = False
    
    response = Response({
        'status': 'healthy',
        'version': APIVersion.CURRENT_VERSION,
        'timestamp': datetime.now().isoformat(),
        'endpoints_available': True,
        'database_connected': db_status,
        'version_info': APIVersion.get_version_info()
    })
    
    # For HEAD requests, return empty body but with headers
    if request.method == 'HEAD':
        response = Response(status=200)
    
    return add_version_header(response)


def add_version_header(response, version=None):
    """Add version header to response"""
    if version is None:
        version = APIVersion.CURRENT_VERSION
    
    response['X-API-Version'] = version
    response['X-API-Supported-Versions'] = ','.join(APIVersion.SUPPORTED_VERSIONS)
    
    if APIVersion.is_version_deprecated(version):
        response['X-API-Deprecated'] = 'true'
        response['X-API-Deprecation-Date'] = '2024-12-31'  # Example deprecation date
    
    return response
