from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.http import JsonResponse
from django.db.models import Q
from datetime import datetime, timedelta
from apps.models import Thesis, ActivityLog
from apps.export_service import export_service
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def export_theses(request):
    """Export theses with filtering options"""
    try:
        # Get filter parameters
        format_type = request.GET.get('format', 'csv').lower()
        status = request.GET.get('status', '')
        department = request.GET.get('department', '')
        date_from = request.GET.get('date_from', '')
        date_to = request.GET.get('date_to', '')
        
        # Build queryset
        queryset = Thesis.objects.all().select_related('department').prefetch_related('authors')
        
        # Apply filters
        if status:
            queryset = queryset.filter(status=status)
        
        if department:
            queryset = queryset.filter(department__code=department)
        
        if date_from:
            try:
                date_from_obj = datetime.strptime(date_from, '%Y-%m-%d').date()
                queryset = queryset.filter(submitted_at__date__gte=date_from_obj)
            except ValueError:
                pass
        
        if date_to:
            try:
                date_to_obj = datetime.strptime(date_to, '%Y-%m-%d').date()
                queryset = queryset.filter(submitted_at__date__lte=date_to_obj)
            except ValueError:
                pass
        
        # Order by submission date
        queryset = queryset.order_by('-submitted_at')
        
        # Generate filename
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"theses_export_{timestamp}.{format_type}"
        
        # Export based on format
        if format_type == 'csv':
            return export_service.export_theses_csv(queryset, filename)
        elif format_type == 'excel':
            return export_service.export_theses_excel(queryset, filename)
        elif format_type == 'pdf':
            return export_service.export_theses_pdf(queryset, filename)
        else:
            return JsonResponse({'error': 'Invalid format. Use csv, excel, or pdf.'}, status=400)
            
    except Exception as e:
        return JsonResponse({'error': f'Export failed: {str(e)}'}, status=500)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def export_activity_logs(request):
    """Export activity logs with filtering options"""
    try:
        # Get filter parameters
        format_type = request.GET.get('format', 'csv').lower()
        action = request.GET.get('action', '')
        user_id = request.GET.get('user_id', '')
        date_from = request.GET.get('date_from', '')
        date_to = request.GET.get('date_to', '')
        
        # Build queryset
        queryset = ActivityLog.objects.all().select_related('user')
        
        # Apply filters
        if action:
            queryset = queryset.filter(action__icontains=action)
        
        if user_id:
            queryset = queryset.filter(user_id=user_id)
        
        if date_from:
            try:
                date_from_obj = datetime.strptime(date_from, '%Y-%m-%d').date()
                queryset = queryset.filter(timestamp__date__gte=date_from_obj)
            except ValueError:
                pass
        
        if date_to:
            try:
                date_to_obj = datetime.strptime(date_to, '%Y-%m-%d').date()
                queryset = queryset.filter(timestamp__date__lte=date_to_obj)
            except ValueError:
                pass
        
        # Order by timestamp
        queryset = queryset.order_by('-timestamp')
        
        # Generate filename
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"activity_logs_export_{timestamp}.{format_type}"
        
        # Export based on format
        if format_type == 'csv':
            return export_service.export_activity_logs_csv(queryset, filename)
        elif format_type == 'excel':
            return export_service.export_activity_logs_excel(queryset, filename)
        elif format_type == 'pdf':
            return export_service.export_activity_logs_pdf(queryset, filename)
        else:
            return JsonResponse({'error': 'Invalid format. Use csv, excel, or pdf.'}, status=400)
            
    except Exception as e:
        return JsonResponse({'error': f'Export failed: {str(e)}'}, status=500)


@api_view(['GET'])
@csrf_exempt
def export_statistics(request):
    """Get export statistics and available filters"""
    try:
        # Debug authentication (avoid print(); do not log full headers to protect secrets)
        logger.debug("export_statistics auth=%s user=%s", getattr(request.user, 'is_authenticated', False), getattr(request.user, 'id', None))
        # Thesis statistics
        total_theses = Thesis.objects.count()
        status_counts = {}
        for status in ['submitted', 'approved', 'rejected', 'archived']:
            status_counts[status] = Thesis.objects.filter(status=status).count()
        
        # Department statistics
        from apps.models import Department
        department_stats = []
        for dept in Department.objects.all():
            count = Thesis.objects.filter(department=dept).count()
            if count > 0:
                department_stats.append({
                    'name': dept.name,
                    'code': dept.code,
                    'count': count
                })
        
        # Activity log statistics
        total_logs = ActivityLog.objects.count()
        recent_logs = ActivityLog.objects.filter(
            timestamp__gte=datetime.now() - timedelta(days=7)
        ).count()
        
        # Action statistics
        action_counts = {}
        for action in ActivityLog.objects.values_list('action', flat=True).distinct():
            action_counts[action] = ActivityLog.objects.filter(action=action).count()
        
        response = JsonResponse({
            'theses': {
                'total': total_theses,
                'by_status': status_counts,
                'by_department': department_stats
            },
            'activity_logs': {
                'total': total_logs,
                'recent_7_days': recent_logs,
                'by_action': action_counts
            }
        })
        response['Access-Control-Allow-Origin'] = '*'
        response['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
        response['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        return response
        
    except Exception as e:
        return JsonResponse({'error': f'Statistics failed: {str(e)}'}, status=500)


@api_view(['GET'])
@csrf_exempt
def export_formats(request):
    """Get available export formats and their descriptions"""
    response = JsonResponse({
        'formats': [
            {
                'type': 'csv',
                'name': 'CSV (Comma Separated Values)',
                'description': 'Simple text format, compatible with Excel and Google Sheets',
                'mime_type': 'text/csv'
            },
            {
                'type': 'excel',
                'name': 'Excel Spreadsheet',
                'description': 'Microsoft Excel format with formatting and multiple sheets',
                'mime_type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            },
            {
                'type': 'pdf',
                'name': 'PDF Document',
                'description': 'Portable Document Format for reports and printing',
                'mime_type': 'application/pdf'
            }
        ]
    })
    response['Access-Control-Allow-Origin'] = '*'
    response['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    response['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
    return response
