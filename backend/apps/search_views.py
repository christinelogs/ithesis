"""
Search API views for Elasticsearch integration
"""
import logging
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status
from django.http import JsonResponse
from .search import es_service

logger = logging.getLogger(__name__)


@api_view(['GET'])
@permission_classes([AllowAny])
def advanced_search(request):
    """
    Advanced search endpoint using Elasticsearch
    
    Query parameters:
    - q: Search query string
    - department: Filter by department code
    - status: Filter by thesis status
    - year_from: Filter by year (from)
    - year_to: Filter by year (to)
    - page: Page number (default: 1)
    - size: Page size (default: 10)
    """
    try:
        # Get search parameters
        query = request.GET.get('q', '').strip()
        department = request.GET.get('department', '')
        status_filter = request.GET.get('status', '')
        year_from = request.GET.get('year_from', '')
        year_to = request.GET.get('year_to', '')
        page = int(request.GET.get('page', 1))
        size = int(request.GET.get('size', 10))
        
        # Validate parameters
        if page < 1:
            page = 1
        if size < 1 or size > 100:
            size = 10
        
        # Build filters
        filters = {}
        if department:
            filters['department'] = department
        if status_filter:
            filters['status'] = status_filter
        if year_from:
            try:
                filters['year_from'] = int(year_from)
            except ValueError:
                pass
        if year_to:
            try:
                filters['year_to'] = int(year_to)
            except ValueError:
                pass
        
        # Check if Elasticsearch is available
        if not es_service.is_available():
            return Response({
                'error': 'Search service is currently unavailable',
                'message': 'Elasticsearch is not running or not configured'
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        
        # Perform search
        search_result = es_service.search_theses(
            query=query,
            filters=filters,
            page=page,
            page_size=size
        )
        
        if 'error' in search_result:
            return Response({
                'error': 'Search failed',
                'message': search_result['error']
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
        # Return results
        return Response({
            'success': True,
            'query': query,
            'results': search_result['results'],
            'pagination': {
                'page': search_result['page'],
                'size': search_result['page_size'],
                'total': search_result['total'],
                'total_pages': (search_result['total'] + size - 1) // size
            },
            'filters': filters,
            'max_score': search_result.get('max_score', 0)
        })
        
    except Exception as e:
        logger.error(f"Search error: {e}")
        return Response({
            'error': 'Internal server error',
            'message': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([AllowAny])
def search_suggestions(request):
    """
    Get search suggestions for autocomplete
    
    Query parameters:
    - q: Query string for suggestions
    - size: Number of suggestions (default: 5)
    """
    try:
        query = request.GET.get('q', '').strip()
        size = int(request.GET.get('size', 5))
        
        if not query or len(query) < 2:
            return Response({
                'suggestions': [],
                'query': query
            })
        
        if size < 1 or size > 20:
            size = 5
        
        # Check if Elasticsearch is available
        if not es_service.is_available():
            return Response({
                'suggestions': [],
                'query': query,
                'message': 'Search service unavailable'
            })
        
        # Get suggestions
        suggestions = es_service.get_suggestions(query, size)
        
        return Response({
            'suggestions': suggestions,
            'query': query
        })
        
    except Exception as e:
        logger.error(f"Suggestions error: {e}")
        return Response({
            'suggestions': [],
            'query': request.GET.get('q', ''),
            'error': str(e)
        })


@api_view(['POST'])
@permission_classes([AllowAny])
def rebuild_search_index(request):
    """
    Rebuild the search index from database
    """
    try:
        if not es_service.is_available():
            return Response({
                'error': 'Search service is not available',
                'message': 'Elasticsearch is not running'
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        
        # Rebuild index
        success, error_msg = es_service.rebuild_index()
        
        if success:
            return Response({
                'success': True,
                'message': 'Search index rebuilt successfully'
            })
        else:
            return Response({
                'error': 'Failed to rebuild index',
                'message': error_msg or 'Check Elasticsearch logs for details'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            
    except Exception as e:
        logger.error(f"Index rebuild error: {e}")
        return Response({
            'error': 'Internal server error',
            'message': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([AllowAny])
def search_status(request):
    """
    Get search service status
    """
    try:
        is_available = es_service.is_available()
        
        return Response({
            'available': is_available,
            'service': 'Elasticsearch',
            'url': es_service.es_url,
            'index': es_service.index_name
        })
        
    except Exception as e:
        logger.error(f"Status check error: {e}")
        return Response({
            'available': False,
            'error': str(e)
        })


@api_view(['GET'])
@permission_classes([AllowAny])
def search_analytics(request):
    """
    Get search analytics and statistics
    """
    try:
        if not es_service.is_available():
            return Response({
                'error': 'Search service is not available'
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        
        # Get index stats
        try:
            stats = es_service.client.indices.stats(index=es_service.index_name)
            index_stats = stats['indices'][es_service.index_name]
            
            return Response({
                'index_stats': {
                    'total_documents': index_stats['total']['docs']['count'],
                    'index_size': index_stats['total']['store']['size_in_bytes'],
                    'created_at': index_stats['primaries']['store']['size_in_bytes']
                },
                'service_status': 'available'
            })
        except Exception as e:
            return Response({
                'error': 'Failed to get analytics',
                'message': str(e)
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            
    except Exception as e:
        logger.error(f"Analytics error: {e}")
        return Response({
            'error': 'Internal server error',
            'message': str(e)
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
