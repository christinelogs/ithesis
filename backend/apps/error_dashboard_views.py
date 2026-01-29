"""
Error dashboard API views for monitoring and management
"""
import logging
from datetime import datetime, timedelta
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import csrf_exempt
from django.utils import timezone
from django.db.models import Count, Q
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiExample
from drf_spectacular.types import OpenApiTypes
from .models import SystemNote, ActivityLog
from .logging_config import get_logger

logger = get_logger('error_dashboard')

@extend_schema(
    operation_id='error_dashboard_stats',
    summary='Get Error Dashboard Statistics',
    description='Retrieve comprehensive error dashboard statistics including error counts, security events, performance alerts, and activity logs for system monitoring.',
    parameters=[
        OpenApiParameter(
            name='hours',
            type=OpenApiTypes.INT,
            location=OpenApiParameter.QUERY,
            description='Time range in hours to fetch statistics (default: 24)',
            examples=[
                OpenApiExample('Last 24 hours', value=24),
                OpenApiExample('Last 7 days', value=168),
                OpenApiExample('Last 30 days', value=720),
            ]
        ),
    ],
    responses={
        200: {
            'description': 'Successfully retrieved error dashboard statistics',
            'examples': {
                'application/json': {
                    'error_stats': {
                        'total_errors': 15,
                        'critical_errors': 2,
                        'warning_errors': 8,
                        'info_errors': 5
                    },
                    'security_events': {
                        'total_events': 3,
                        'failed_logins': 2,
                        'suspicious_activity': 1
                    },
                    'performance_alerts': {
                        'total_alerts': 5,
                        'slow_queries': 3,
                        'high_memory_usage': 2
                    },
                    'activity_summary': {
                        'total_activities': 150,
                        'user_logins': 45,
                        'file_uploads': 12,
                        'searches': 93
                    }
                }
            }
        },
        403: {'description': 'Permission denied - Admin access required'},
        500: {'description': 'Internal server error'}
    },
    tags=['Error Dashboard']
)
@api_view(['GET'])
@permission_classes([IsAdminUser])
def error_dashboard_stats(request):
    """
    Get comprehensive error dashboard statistics for system monitoring.
    
    This endpoint provides administrators with detailed insights into system health,
    including error counts by severity, security events, performance alerts, and
    user activity summaries.
    
    **Authentication Required:** Admin users only
    
    **Query Parameters:**
    - `hours` (int, optional): Time range in hours (default: 24)
    
    **Response includes:**
    - Error statistics by severity level
    - Security event summaries
    - Performance alert counts
    - User activity breakdowns
    - Recent error details
    """
    try:
        # Get time range (default to last 24 hours)
        hours = int(request.GET.get('hours', 24))
        since = timezone.now() - timedelta(hours=hours)
        
        # Error statistics
        error_notes = SystemNote.objects.filter(
            category='error',
            created_at__gte=since
        )
        
        security_notes = SystemNote.objects.filter(
            category='security',
            created_at__gte=since
        )
        
        performance_notes = SystemNote.objects.filter(
            category='performance',
            created_at__gte=since
        )
        
        # Activity log statistics
        activities = ActivityLog.objects.filter(timestamp__gte=since)
        
        # Error counts by severity
        error_counts = error_notes.values('severity').annotate(count=Count('id'))
        
        # Recent errors
        recent_errors = error_notes.order_by('-created_at')[:10]
        
        # Security events
        security_events = security_notes.order_by('-created_at')[:10]
        
        # Performance alerts
        performance_alerts = performance_notes.order_by('-created_at')[:10]
        
        # Activity by type
        activity_counts = activities.values('action').annotate(count=Count('id'))
        
        stats = {
            'time_range_hours': hours,
            'error_stats': {
                'total_errors': error_notes.count(),
                'critical_errors': error_notes.filter(severity='critical').count(),
                'high_errors': error_notes.filter(severity='high').count(),
                'medium_errors': error_notes.filter(severity='medium').count(),
                'low_errors': error_notes.filter(severity='low').count(),
                'by_severity': list(error_counts),
            },
            'security_stats': {
                'total_events': security_notes.count(),
                'recent_events': [
                    {
                        'title': note.title,
                        'content': note.content[:200] + '...' if len(note.content) > 200 else note.content,
                        'created_at': note.created_at.isoformat(),
                        'severity': note.severity,
                    }
                    for note in security_events
                ],
            },
            'performance_stats': {
                'total_alerts': performance_notes.count(),
                'recent_alerts': [
                    {
                        'title': note.title,
                        'content': note.content[:200] + '...' if len(note.content) > 200 else note.content,
                        'created_at': note.created_at.isoformat(),
                        'severity': note.severity,
                    }
                    for note in performance_alerts
                ],
            },
            'activity_stats': {
                'total_activities': activities.count(),
                'by_type': list(activity_counts),
            },
            'recent_errors': [
                {
                    'title': note.title,
                    'content': note.content[:200] + '...' if len(note.content) > 200 else note.content,
                    'created_at': note.created_at.isoformat(),
                    'severity': note.severity,
                }
                for note in recent_errors
            ],
        }
        
        return Response(stats)
        
    except Exception as e:
        logger.error(f"Error getting dashboard stats: {e}")
        return Response({'error': 'Failed to get dashboard statistics'}, status=500)

@extend_schema(
    operation_id='error_logs',
    summary='Get Error Logs',
    description='Retrieve paginated error logs with filtering capabilities for system monitoring and debugging.',
    parameters=[
        OpenApiParameter(
            name='page',
            type=OpenApiTypes.INT,
            location=OpenApiParameter.QUERY,
            description='Page number for pagination (default: 1)',
            examples=[OpenApiExample('First page', value=1)]
        ),
        OpenApiParameter(
            name='page_size',
            type=OpenApiTypes.INT,
            location=OpenApiParameter.QUERY,
            description='Number of logs per page (default: 20)',
            examples=[OpenApiExample('20 logs per page', value=20)]
        ),
        OpenApiParameter(
            name='category',
            type=OpenApiTypes.STR,
            location=OpenApiParameter.QUERY,
            description='Filter by error category',
            examples=[
                OpenApiExample('Error category', value='error'),
                OpenApiExample('Security category', value='security'),
                OpenApiExample('Performance category', value='performance'),
            ]
        ),
        OpenApiParameter(
            name='severity',
            type=OpenApiTypes.STR,
            location=OpenApiParameter.QUERY,
            description='Filter by error severity level',
            examples=[
                OpenApiExample('Critical severity', value='critical'),
                OpenApiExample('Warning severity', value='warning'),
                OpenApiExample('Info severity', value='info'),
            ]
        ),
        OpenApiParameter(
            name='hours',
            type=OpenApiTypes.INT,
            location=OpenApiParameter.QUERY,
            description='Time range in hours (default: 24)',
            examples=[OpenApiExample('Last 24 hours', value=24)]
        ),
    ],
    responses={
        200: {
            'description': 'Successfully retrieved error logs',
            'examples': {
                'application/json': {
                    'logs': [
                        {
                            'id': 1,
                            'title': 'Database Connection Error',
                            'content': 'Failed to connect to PostgreSQL database',
                            'category': 'error',
                            'severity': 'critical',
                            'created_at': '2024-01-15T10:30:00Z'
                        }
                    ],
                    'pagination': {
                        'page': 1,
                        'page_size': 20,
                        'total': 45,
                        'has_next': True,
                        'has_previous': False
                    }
                }
            }
        },
        403: {'description': 'Permission denied - Admin access required'},
        500: {'description': 'Internal server error'}
    },
    tags=['Error Dashboard']
)
@api_view(['GET'])
@permission_classes([IsAdminUser])
def error_logs(request):
    """
    Get paginated error logs with advanced filtering capabilities.
    
    This endpoint allows administrators to retrieve and filter system error logs
    with pagination support for efficient monitoring and debugging.
    
    **Authentication Required:** Admin users only
    
    **Query Parameters:**
    - `page` (int, optional): Page number (default: 1)
    - `page_size` (int, optional): Logs per page (default: 20)
    - `category` (str, optional): Filter by category (error, security, performance)
    - `severity` (str, optional): Filter by severity (critical, warning, info)
    - `hours` (int, optional): Time range in hours (default: 24)
    
    **Response includes:**
    - Paginated list of error logs
    - Pagination metadata
    - Filtered results based on query parameters
    """
    try:
        # Get query parameters
        page = int(request.GET.get('page', 1))
        page_size = int(request.GET.get('page_size', 20))
        category = request.GET.get('category', '')
        severity = request.GET.get('severity', '')
        hours = int(request.GET.get('hours', 24))
        
        # Calculate time range
        since = timezone.now() - timedelta(hours=hours)
        
        # Build query
        query = Q(created_at__gte=since)
        
        if category:
            query &= Q(category=category)
        
        if severity:
            query &= Q(severity=severity)
        
        # Get logs
        logs = SystemNote.objects.filter(query).order_by('-created_at')
        
        # Pagination
        start = (page - 1) * page_size
        end = start + page_size
        paginated_logs = logs[start:end]
        
        # Format response
        logs_data = []
        for log in paginated_logs:
            logs_data.append({
                'id': log.id,
                'title': log.title,
                'content': log.content,
                'category': log.category,
                'severity': log.severity,
                'created_at': log.created_at.isoformat(),
            })
        
        return Response({
            'logs': logs_data,
            'pagination': {
                'page': page,
                'page_size': page_size,
                'total': logs.count(),
                'has_next': end < logs.count(),
                'has_previous': page > 1,
            }
        })
        
    except Exception as e:
        logger.error(f"Error getting error logs: {e}")
        return Response({'error': 'Failed to get error logs'}, status=500)

@api_view(['POST'])
@permission_classes([IsAdminUser])
def clear_error_logs(request):
    """Clear error logs older than specified days"""
    try:
        days = int(request.data.get('days', 30))
        cutoff_date = timezone.now() - timedelta(days=days)
        
        # Delete old logs
        deleted_count = SystemNote.objects.filter(
            created_at__lt=cutoff_date
        ).delete()[0]
        
        logger.info(f"Cleared {deleted_count} error logs older than {days} days")
        
        return Response({
            'message': f'Cleared {deleted_count} error logs older than {days} days',
            'deleted_count': deleted_count,
        })
        
    except Exception as e:
        logger.error(f"Error clearing error logs: {e}")
        return Response({'error': 'Failed to clear error logs'}, status=500)

@api_view(['GET'])
@permission_classes([IsAdminUser])
def system_health_summary(request):
    """Get system health summary"""
    try:
        # Get recent errors (last hour)
        recent_errors = SystemNote.objects.filter(
            category='error',
            created_at__gte=timezone.now() - timedelta(hours=1)
        )
        
        # Get recent security events (last hour)
        recent_security = SystemNote.objects.filter(
            category='security',
            created_at__gte=timezone.now() - timedelta(hours=1)
        )
        
        # Get recent performance alerts (last hour)
        recent_performance = SystemNote.objects.filter(
            category='performance',
            created_at__gte=timezone.now() - timedelta(hours=1)
        )
        
        # Determine overall health
        critical_errors = recent_errors.filter(severity='critical').count()
        high_errors = recent_errors.filter(severity='high').count()
        
        if critical_errors > 0:
            health_status = 'critical'
        elif high_errors > 0:
            health_status = 'warning'
        else:
            health_status = 'healthy'
        
        summary = {
            'health_status': health_status,
            'last_updated': timezone.now().isoformat(),
            'recent_issues': {
                'errors': recent_errors.count(),
                'security_events': recent_security.count(),
                'performance_alerts': recent_performance.count(),
            },
            'critical_errors': critical_errors,
            'high_errors': high_errors,
        }
        
        return Response(summary)
        
    except Exception as e:
        logger.error(f"Error getting system health summary: {e}")
        return Response({'error': 'Failed to get system health summary'}, status=500)

@api_view(['GET'])
@permission_classes([IsAdminUser])
def error_trends(request):
    """Get error trends over time"""
    try:
        # Get time range (default to last 7 days)
        days = int(request.GET.get('days', 7))
        since = timezone.now() - timedelta(days=days)
        
        # Get error trends by day
        error_trends = []
        for i in range(days):
            date = since + timedelta(days=i)
            next_date = date + timedelta(days=1)
            
            day_errors = SystemNote.objects.filter(
                category='error',
                created_at__gte=date,
                created_at__lt=next_date
            )
            
            error_trends.append({
                'date': date.strftime('%Y-%m-%d'),
                'total_errors': day_errors.count(),
                'critical_errors': day_errors.filter(severity='critical').count(),
                'high_errors': day_errors.filter(severity='high').count(),
                'medium_errors': day_errors.filter(severity='medium').count(),
                'low_errors': day_errors.filter(severity='low').count(),
            })
        
        return Response({
            'trends': error_trends,
            'period_days': days,
        })
        
    except Exception as e:
        logger.error(f"Error getting error trends: {e}")
        return Response({'error': 'Failed to get error trends'}, status=500)
