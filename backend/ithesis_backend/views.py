from django.urls import path
from rest_framework.decorators import api_view, permission_classes, parser_classes
from django.views.decorators.csrf import csrf_exempt
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.parsers import MultiPartParser, FormParser
from django.http import HttpResponse, FileResponse
from django.db.models import Count, Q
from django.utils import timezone
from datetime import datetime, timedelta
from django.contrib.auth import authenticate, login, logout
import random
import os
import requests
from apps.models import Thesis, UserProfile, SystemNote, ActivityLog, Department, AccessCode, Author, GeneratedDocument, ThesisView, GuestSessionInfo, CertificateRequest, ThesisReviewLog
from apps.soft_delete_utils import (
    has_deleted_fields, 
    get_thesis_queryset, 
    soft_delete_thesis, 
    recover_thesis as recover_thesis_util, 
    is_thesis_deleted,
    get_deleted_thesis_info
)
from apps.signed_urls import signed_url_service
from django.core.paginator import Paginator, EmptyPage, PageNotAnInteger
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
from django.core.exceptions import ValidationError
from functools import wraps
import logging
import hashlib
import sys
import time
import uuid
import threading
import json
from django.core.cache import cache
from django.conf import settings

# Configure logging to handle Unicode properly on Windows
# Wrap stdout/stderr to handle encoding errors gracefully
if sys.platform == 'win32':
    # Create a safe wrapper for stdout that handles Unicode
    class SafeUnicodeStream:
        def __init__(self, stream):
            self.stream = stream
            self.encoding = 'utf-8'
        
        def write(self, s):
            try:
                # Try to write as-is
                self.stream.write(s)
            except UnicodeEncodeError:
                # If encoding fails, replace problematic characters
                safe_s = s.encode('utf-8', errors='replace').decode('utf-8', errors='replace')
                # Replace common Unicode characters with ASCII equivalents
                safe_s = safe_s.replace('→', '->').replace('←', '<-').replace('—', '-').replace('…', '...')
                try:
                    self.stream.write(safe_s)
                except:
                    # Last resort: write as bytes
                    try:
                        self.stream.buffer.write(safe_s.encode('utf-8', errors='replace'))
                    except:
                        pass  # Silently fail if all else fails
        
        def flush(self):
            self.stream.flush()
    
    # Only wrap if not already wrapped
    if not isinstance(sys.stdout, SafeUnicodeStream):
        sys.stdout = SafeUnicodeStream(sys.stdout)
    if not isinstance(sys.stderr, SafeUnicodeStream):
        sys.stderr = SafeUnicodeStream(sys.stderr)

logger = logging.getLogger(__name__)


def get_viewer_identifier(request, user=None):
    """
    Get a unique identifier for the viewer (user or guest).
    
    View Count Logic:
    - Each unique guest user session = +1 view per thesis
    - Same guest session viewing same thesis multiple times = still +1 (not counted again)
    - When User 1 ends session and User 2 (new unique guest) views same thesis = +1 again
    
    Returns: (user_obj or None, guest_identifier or None, ip_address)
    """
    ip_address = request.META.get('REMOTE_ADDR', '')
    user_agent = request.META.get('HTTP_USER_AGENT', '')
    
    # If authenticated user, use user object
    if user and user.is_authenticated:
        logger.info(f"[VIEW IDENTIFIER] Authenticated user: {user.username}")
        return user, None, ip_address
    
    # For guest users, prioritize guest_session from frontend
    # This ensures each "user" session (even on same device) counts as unique
    # The frontend sends this as X-Guest-Session header with format: guest_TIMESTAMP_RANDOM
    guest_session = request.META.get('HTTP_X_GUEST_SESSION', '').strip()
    
    if guest_session:
        # Validate guest session format (should start with 'guest_')
        if guest_session.startswith('guest_'):
            # Use the guest session ID as the identifier (most accurate)
            # This ensures each unique guest session counts as one unique viewer
            logger.debug(f"[VIEW IDENTIFIER] Using guest session ID (length: {len(guest_session)})")
            return None, guest_session, ip_address
        else:
            logger.warning(f"[VIEW IDENTIFIER] Invalid guest session format: {guest_session[:30]}... (expected 'guest_' prefix)")
    
    # Fallback: create a hash of IP + User Agent
    # This is less accurate but ensures we still track views if guest session is missing
    # Same device/browser = same identifier (prevents multiple counts from same person)
    # NOTE: This fallback should rarely be used if frontend properly sends X-Guest-Session header
    guest_string = f"{ip_address}:{user_agent}"
    guest_hash = hashlib.md5(guest_string.encode()).hexdigest()
    logger.warning(f"[VIEW IDENTIFIER] No guest session header found, using IP+UA hash fallback: {guest_hash[:16]}...")
    
    return None, guest_hash, ip_address


def record_unique_view(thesis, request, user=None, gender=None, category=None, course=None):
    """
    Record a unique view for a thesis.
    
    View Count Logic:
    - Each unique guest user session = +1 view per thesis
    - Same guest session viewing same thesis multiple times = still +1 (not counted again)
    - When User 1 ends session and User 2 (new unique guest) views same thesis = +1 again
    
    Uses ThesisView model with unique constraints:
    - (thesis, user) for authenticated users
    - (thesis, guest_identifier) for guest users
    
    Returns True if this is a new unique view, False if user already viewed it.
    """
    from apps.models import GuestSessionInfo
    
    user_obj, guest_identifier, ip_address = get_viewer_identifier(request, user)
    user_agent = request.META.get('HTTP_USER_AGENT', '')
    
    # Try to get guest session info if not provided
    if not user_obj and guest_identifier:
        try:
            guest_session = GuestSessionInfo.objects.filter(session_id=guest_identifier).first()
            if guest_session:
                gender = gender or guest_session.gender
                category = category or guest_session.category
                course = course or guest_session.course
        except Exception:
            pass
    
    # Determine viewer department (for analytics)
    viewer_department = None
    if category == 'Student' and course:
        # Try to map course to department
        # This is a simple mapping - can be enhanced
        course_upper = course.upper()
        if 'IT' in course_upper or 'CS' in course_upper or 'INFORMATICS' in course_upper:
            viewer_department = thesis.department  # Use thesis department as fallback
        # Add more mappings as needed
    
    try:
        # Try to create a new view record
        if user_obj:
            # Authenticated user - track by user ID
            logger.debug(f"[RECORD VIEW] Checking authenticated user: {user_obj.username} for thesis {thesis.id} ({thesis.tracking_code})")
            view, created = ThesisView.objects.get_or_create(
                thesis=thesis,
                user=user_obj,
                defaults={
                    'ip_address': ip_address,
                    'user_agent': user_agent,
                    'gender': gender,
                    'category': category,
                    'course': course,
                    'department': viewer_department
                }
            )
            # Update analytics fields if view already exists but fields are missing
            if not created and (not view.gender or not view.category):
                if gender and not view.gender:
                    view.gender = gender
                if category and not view.category:
                    view.category = category
                if course and not view.course:
                    view.course = course
                if viewer_department and not view.department:
                    view.department = viewer_department
                view.save(update_fields=['gender', 'category', 'course', 'department'])
        else:
            # Guest user - track by guest session ID (or IP+UA hash fallback)
            # The guest_identifier should be the uniqueSessionId from frontend (e.g., guest_1234567890_abc123)
            is_guest_session = guest_identifier and guest_identifier.startswith('guest_')
            identifier_type = "guest session ID" if is_guest_session else "IP+UA hash (fallback)"
            logger.debug(f"[RECORD VIEW] Checking guest {identifier_type}: {guest_identifier[:30]}... for thesis {thesis.id} ({thesis.tracking_code})")
            
            view, created = ThesisView.objects.get_or_create(
                thesis=thesis,
                guest_identifier=guest_identifier,
                defaults={
                    'ip_address': ip_address,
                    'user_agent': user_agent,
                    'gender': gender,
                    'category': category,
                    'course': course,
                    'department': viewer_department
                }
            )
            # Update analytics fields if view already exists but fields are missing
            if not created and (not view.gender or not view.category):
                if gender and not view.gender:
                    view.gender = gender
                if category and not view.category:
                    view.category = category
                if course and not view.course:
                    view.course = course
                if viewer_department and not view.department:
                    view.department = viewer_department
                view.save(update_fields=['gender', 'category', 'course', 'department'])
        
        if created:
            logger.info(f"[RECORD VIEW] NEW VIEW recorded - Thesis: {thesis.id}, Viewer: {user_obj.username if user_obj else f'Guest {guest_identifier[:20]}...'}")
        else:
            logger.info(f"[RECORD VIEW] REPEAT VIEW (not counted) - Thesis: {thesis.id}, Viewer: {user_obj.username if user_obj else f'Guest {guest_identifier[:20]}...'}")
        
        return created  # True if new view, False if already viewed
    except Exception as e:
        import traceback
        error_msg = f"Error recording unique view for thesis {thesis.id}: {str(e)}"
        logger.error(error_msg)
        logger.error(f"Traceback: {traceback.format_exc()}")
        logger.error(f"[RECORD VIEW ERROR] {error_msg}")
        # If there's an error (e.g., database constraint violation, connection issue),
        # log it and re-raise so the caller can handle it appropriately
        # This prevents silent failures while allowing proper error handling upstream
        raise


@api_view(['POST'])
def record_thesis_view(request, pk):
    """
    Record a view when a user clicks "View Details" button in BrowsePage.
    
    View Count Logic:
    - Each unique guest user session = +1 view per thesis
    - Same guest session viewing same thesis multiple times = still +1 (not counted again)
    - When User 1 ends session and User 2 (new unique guest) views same thesis = +1 again
    
    The frontend sends X-Guest-Session header with uniqueSessionId (e.g., guest_1234567890_abc123)
    This ensures accurate tracking: each unique guest session counts as one unique viewer.
    
    Only counts unique views (one per user/session per thesis).
    Returns updated view count immediately.
    
    Request body may include: gender, category, course for analytics
    """
    try:
        from apps.models import GuestSessionInfo
        
        thesis = Thesis.objects.get(pk=pk)
        
        # Get analytics data from request body
        data = request.data or {}
        gender = data.get('gender', '').strip() or None
        category = data.get('category', '').strip() or None
        course = data.get('course', '').strip() or None
        
        # Get user info from headers or session
        user = getattr(request, 'user', None)
        user_name = 'Guest'
        user_role = 'guest'
        guest_session_id = request.META.get('HTTP_X_GUEST_SESSION', '').strip()
        
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            user_name = request.user.get_full_name() or request.user.username
            if hasattr(request.user, 'userprofile'):
                user_role = request.user.userprofile.role
            logger.info(f"[VIEW COUNT] Recording view for authenticated user: {user_name} ({user_role})")
        elif request.META.get('HTTP_X_USER'):
            user_name = request.META.get('HTTP_X_USER')
            user_role = request.META.get('HTTP_X_USER_ROLE', 'librarian')
            logger.info(f"[VIEW COUNT] Recording view for librarian: {user_name}")
        elif guest_session_id:
            # Try to get guest session info for analytics
            try:
                guest_session = GuestSessionInfo.objects.filter(session_id=guest_session_id).first()
                if guest_session:
                    gender = gender or guest_session.gender
                    category = category or guest_session.category
                    course = course or guest_session.course
            except Exception:
                pass
            logger.info(f"[VIEW COUNT] Recording view for guest session: {guest_session_id[:30]}...")
        
        # Librarian/admin views should not affect public engagement metrics
        if user_role and user_role.lower() in ['librarian', 'admin']:
            logger.info(f"[VIEW COUNT] Skipping view increment for staff role '{user_role}' on thesis {thesis.id}")
            return Response({
                'success': True,
                'viewCount': thesis.view_count,
                'isNewView': False,
                'skipped': True,
                'reason': 'staff_view'
            }, status=200)

        # Record unique view - this returns True if it's a new unique view
        # The record_unique_view function handles guest session ID tracking
        try:
            is_new_view = record_unique_view(thesis, request, user, gender=gender, category=category, course=course)
        except Exception as e:
            # If recording the view fails, log it but don't fail the entire request
            # Return the current view count without incrementing
            import traceback
            error_msg = f"Error in record_unique_view for thesis {thesis.id}: {str(e)}"
            logger.error(error_msg)
            logger.error(f"Traceback: {traceback.format_exc()}")
            logger.error(f"[VIEW COUNT ERROR] {error_msg}")
            # Return current view count (don't increment)
            return Response({
                'success': False,
                'viewCount': thesis.view_count,
                'isNewView': False,
                'error': 'Failed to record view'
            }, status=200)  # Return 200 so frontend can still update UI
        
        if is_new_view:
            # This is a new unique view - increment the counter
            old_count = thesis.view_count
            thesis.view_count += 1
            thesis.save(update_fields=['view_count'])
            
            logger.info(f"[VIEW COUNT] Incremented view count for thesis {thesis.id} ({thesis.tracking_code}): {old_count} -> {thesis.view_count}")
            logger.debug(f"[VIEW COUNT - DETAILS] New unique view for thesis {thesis.id} by {user_name} (Total: {old_count} -> {thesis.view_count})")
            
            # Log the view event with guest session ID for better tracking
            ip_address = request.META.get('REMOTE_ADDR', '')
            user_agent = request.META.get('HTTP_USER_AGENT', '')
            
            activity_details = {
                'thesisId': thesis.id,
                'title': thesis.title,
                'trackingCode': thesis.tracking_code,
                'viewerRole': user_role,
                'ip': ip_address,
                'userAgent': user_agent,
                'actor': user_name,
                'department': thesis.department.name if thesis.department else 'Unknown',
                'isNewView': True,
                'totalViews': thesis.view_count,
                'viewType': 'details_button',
                'gender': gender,
                'category': category,
                'course': course
            }
            
            # Include guest session ID in activity log if available
            if guest_session_id:
                activity_details['guestSessionId'] = guest_session_id
            
            ActivityLog.objects.create(
                user=user if user and user.is_authenticated else None,
                action='thesis_details_viewed',
                description=f"{user_name} viewed thesis details: {thesis.title}",
                details=activity_details,
            )
        else:
            logger.info(f"[VIEW COUNT] Repeat view (not counted) for thesis {thesis.id} ({thesis.tracking_code}) by {user_name} (Total: {thesis.view_count})")
            logger.debug(f"[VIEW COUNT - DETAILS] Repeat view (not counted) for thesis {thesis.id} by {user_name} (Total: {thesis.view_count})")
        
        # Return the updated view count
        # Always return consistent response format for frontend
        response_data = {
            'success': True,
            'viewCount': thesis.view_count,
            'isNewView': is_new_view
        }
        logger.info(f"[VIEW COUNT] Returning response for thesis {thesis.id}: {response_data}")
        logger.debug(f"[VIEW COUNT] Response: {response_data}")
        return Response(response_data, status=200)
        
    except Thesis.DoesNotExist:
        logger.error(f"[VIEW COUNT] Thesis not found: {pk}")
        return Response({'error': 'Thesis not found'}, status=404)
    except Exception as e:
        import traceback
        error_msg = f"Error recording thesis view for thesis {pk}: {str(e)}"
        logger.error(error_msg)
        logger.error(f"Traceback: {traceback.format_exc()}")
        return Response({'error': str(e)}, status=500)


def require_librarian_auth(view_func):
    """Decorator to require librarian authentication"""
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        # Check for librarian authentication headers
        librarian_name = request.META.get('HTTP_X_USER', '')
        librarian_role = request.META.get('HTTP_X_USER_ROLE', '')
        librarian_id = request.META.get('HTTP_X_USER_ID', '')
        
        # Debug logging (avoid print() for production stability)
        logger.debug("[AUTH] Headers present: user=%s role=%s id=%s", bool(librarian_name), bool(librarian_role), bool(librarian_id))
        
        # Validate authentication
        if not librarian_name:
            logger.warning("[AUTH ERROR] Missing X-User header")
            return Response({'error': 'Unauthorized: Missing user identification'}, status=401)
        
        if not librarian_role:
            logger.warning("[AUTH ERROR] Missing X-User-Role header")
            return Response({'error': 'Unauthorized: Missing user role'}, status=401)
        
        if librarian_role.lower() != 'librarian':
            logger.warning("[AUTH ERROR] Invalid role: expected librarian, got %s", librarian_role)
            return Response({'error': f'Unauthorized: Invalid role. Expected librarian, got {librarian_role}'}, status=403)
        
        if not librarian_id:
            logger.warning("[AUTH ERROR] Missing X-User-ID header")
            return Response({'error': 'Unauthorized: Missing user ID'}, status=401)
        
        logger.info("[AUTH SUCCESS] Librarian authenticated (id=%s)", librarian_id)
        return view_func(request, *args, **kwargs)
    return wrapper

def require_admin_auth(view_func):
    """Decorator to require admin authentication"""
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        # Check for admin authentication headers
        admin_name = request.META.get('HTTP_X_USER', '')
        admin_role = request.META.get('HTTP_X_USER_ROLE', '')
        admin_id = request.META.get('HTTP_X_USER_ID', '')
        
        if not admin_name or admin_role != 'admin' or not admin_id:
            return Response({'error': 'Unauthorized access. Admin authentication required.'}, status=401)
        
        return view_func(request, *args, **kwargs)
    return wrapper


@api_view(['POST'])
def log_security_violation(request):
    """Log security violations like dev tools detection, screenshot attempts, etc."""
    try:
        data = request.data
        violation_type = data.get('type', 'unknown')
        user_agent = request.META.get('HTTP_USER_AGENT', '')
        ip_address = request.META.get('REMOTE_ADDR', '')
        
        # Log to ActivityLog
        ActivityLog.objects.create(
            user=None,  # Anonymous violations
            action='security_violation',
            details={
                'type': violation_type,
                'user_agent': user_agent,
                'ip_address': ip_address,
                'timestamp': timezone.now().isoformat(),
                'thesis_id': data.get('thesis_id'),
                'user_name': data.get('user_name', 'Anonymous'),
                'session_id': data.get('session_id')
            }
        )
        
        return Response({'status': 'logged'}, status=200)
    except Exception as e:
        return Response({'error': str(e)}, status=500)

@api_view(['POST'])
def debug_create_mock_thesis(request):
    """Create a mock approved thesis with authors for quick testing.

    Returns minimal fields needed by Certificates & Forms.
    """
    try:
        # Pick or create a department
        dept = Department.objects.first()
        if not dept:
            dept = Department.objects.create(name='College of Informatics and Computing Sciences (CICS)', code='CICS')

        # Generate tracking code
        year = timezone.now().year
        tracking = f'THS-{year}-{random.randint(10000, 99999)}'

        thesis = Thesis.objects.create(
            title='Mock Thesis – Pending Review',
            abstract='This is a mock thesis generated for testing certificates/forms.',
            keywords='mock, test, thesis',
            adviser='Test Adviser',
            department=dept,
            status='approved',
            submitted_at=timezone.now(),
            approved_at=timezone.now(),
            tracking_code=tracking,
        )

        # Add authors
        default_authors = ['VICTORIA JEAN ASHLEY M. BASCOGUIN', 'LOREN NICOL C. DIMAANDAL', 'ROSE ANN M. REYADENERA']
        for name in default_authors:
            author, _ = Author.objects.get_or_create(name=name)
            thesis.authors.add(author)

        thesis.save()

        return Response({
            'id': thesis.id,
            'title': thesis.title,
            'authors': list(thesis.authors.values_list('name', flat=True)),
            'department': thesis.department.name if thesis.department else '',
            'submittedAt': thesis.submitted_at.strftime('%Y-%m-%d'),
            'approvedAt': thesis.approved_at.strftime('%Y-%m-%d'),
            'trackingCode': thesis.tracking_code,
            'status': thesis.status,
        }, status=201)
    except Exception as e:
        return Response({'error': f'Failed to create mock thesis: {str(e)}'}, status=500)

@api_view(['DELETE'])
def debug_delete_mock_theses(request):
    """Delete all mock theses from the database.
    
    Identifies mock theses by title containing 'Mock Thesis' or keywords containing 'mock'.
    """
    try:
        # Find all mock theses
        mock_theses = Thesis.objects.filter(
            Q(title__icontains='Mock Thesis') | Q(keywords__icontains='mock')
        )
        
        # Get count before deletion
        count = mock_theses.count()
        
        # Delete related generated documents first (to avoid foreign key constraint issues)
        from apps.models import GeneratedDocument
        for thesis in mock_theses:
            GeneratedDocument.objects.filter(thesis=thesis).delete()
        
        # Delete the theses
        deleted_ids = list(mock_theses.values_list('id', flat=True))
        mock_theses.delete()
        
        return Response({
            'message': f'Successfully deleted {count} mock thesis/theses',
            'deleted_count': count,
            'deleted_ids': deleted_ids,
        }, status=200)
    except Exception as e:
        import traceback
        logger.error(f'ERROR deleting mock theses: {traceback.format_exc()}')
        return Response({'error': f'Failed to delete mock theses: {str(e)}'}, status=500)

@csrf_exempt
@api_view(['GET'])
# @require_librarian_auth  # TEMPORARILY DISABLED FOR DEBUGGING
def analytics_summary(request):
    """Get analytics summary with real data from database - User-friendly with graceful error handling"""
    from django.db.models import Count, Avg, Sum
    from apps.models import GuestSessionInfo
    
    logger.debug(f"[ANALYTICS] analytics_summary called - Method: {request.method}, Path: {request.path}")
    
    # Default response with safe fallback values
    default_response = {
        'totalViews': 0,
        'totalDownloads': 0,
        'totalTheses': 0,
        'viewedTheses': 0,
        'uniqueUsers': 0,
        'avgReads': 0,
        'topDept': 'N/A',
        'demographics': {
            'maleUsers': 0,
            'femaleUsers': 0,
            'studentUsers': 0,
            'facultyNonTeachingUsers': 0,
            'outsideResearchers': 0,
        },
        'series': {
            'monthly': {'labels': [], 'data': []},
            'topViewed': {'labels': [], 'data': []},
            'deptShare': {'labels': [], 'data': []},
        }
    }
    
    try:
        # Get base queryset excluding deleted theses (backward compatible)
        base_theses_qs = get_thesis_queryset(Thesis.objects.all(), include_deleted=False)
        
        # Get total views and unique users (including guest users)
        try:
            total_views = base_theses_qs.aggregate(total=Sum('view_count'))['total'] or 0
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error calculating total_views: {e}")
            total_views = 0
        
        try:
            total_theses = base_theses_qs.count()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error counting theses: {e}")
            total_theses = 0
        
        try:
            viewed_theses = base_theses_qs.filter(view_count__gt=0).count()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error counting viewed theses: {e}")
            viewed_theses = 0
        
        # Count authenticated users
        try:
            authenticated_users = ActivityLog.objects.filter(action='thesis_viewed', user__isnull=False).values('user').distinct().count()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error counting authenticated users: {e}")
            authenticated_users = 0
        
        # Count guest users from session creation (more accurate than thesis views)
        try:
            guest_sessions = ActivityLog.objects.filter(action='guest_session_created', user__isnull=True).values('details__ip', 'details__userAgent').distinct().count()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error counting guest sessions: {e}")
            guest_sessions = 0
        
        # Also count guest users from thesis views (fallback for existing data)
        try:
            guest_views = ActivityLog.objects.filter(action='thesis_viewed', user__isnull=True).values('details__ip', 'details__userAgent').distinct().count()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error counting guest views: {e}")
            guest_views = 0
        
        # Use the higher count between session creation and thesis views
        guest_users = max(guest_sessions, guest_views)
        unique_users = authenticated_users + guest_users
        
        # Calculate download statistics
        try:
            download_stats = base_theses_qs.aggregate(
                total_downloads=Sum('download_count'),
                avg_reads=Avg('download_count')
            )
            total_downloads = download_stats.get('total_downloads') or 0
            avg_reads = download_stats.get('avg_reads') or 0
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error calculating download stats: {e}")
            total_downloads = 0
            avg_reads = 0
        
        # Demographics & user categories (unique guest sessions = unique users)
        try:
            sessions_qs = GuestSessionInfo.objects.all()
            male_users = sessions_qs.filter(gender__iexact='Male').count()
            female_users = sessions_qs.filter(gender__iexact='Female').count()
            student_users = sessions_qs.filter(category__iexact='Student').count()
            # Normalize faculty/non-teaching label while supporting legacy values
            faculty_non_teaching = sessions_qs.filter(
                category__in=['Faculty', 'Faculty/Non-Teaching', 'Non-Teaching']
            ).count()
            outside_researchers = sessions_qs.filter(category__iexact='Outside Researcher').count()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error computing demographics: {e}")
            male_users = 0
            female_users = 0
            student_users = 0
            faculty_non_teaching = 0
            outside_researchers = 0
        
        # Get top department by view count
        try:
            top_dept = base_theses_qs.values('department__name', 'department__code').annotate(
                total_views=Sum('view_count')
            ).order_by('-total_views').first()
            top_dept_name = top_dept['department__code'] if top_dept and top_dept.get('department__code') else 'N/A'
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error getting top department: {e}")
            top_dept_name = 'N/A'
        
        # Generate monthly usage data (last 6 months) using actual calendar months
        monthly_data = []
        monthly_labels = []
        try:
            from calendar import monthrange
            now = timezone.now()
            current_year = now.year
            current_month = now.month
            
            # Get last 6 calendar months (including current month)
            for i in range(6):
                # Calculate the month and year for this iteration
                month = current_month - i
                year = current_year
                
                # Handle year rollover
                while month <= 0:
                    month += 12
                    year -= 1
                
                # Get the first and last day of the month
                days_in_month = monthrange(year, month)[1]
                month_start = timezone.make_aware(datetime(year, month, 1))
                month_end = timezone.make_aware(datetime(year, month, days_in_month, 23, 59, 59))
                
                try:
                    # Count views from ThesisView model using viewed_at timestamp
                    views_in_month = ThesisView.objects.filter(
                        viewed_at__gte=month_start,
                        viewed_at__lte=month_end
                    ).count()
                except Exception as e:
                    logger.warning(f"[ANALYTICS] Error counting views for {year}-{month}: {e}")
                    views_in_month = 0
                
                monthly_data.append(views_in_month)
                # Format month label (e.g., "Nov", "Oct")
                month_label = datetime(year, month, 1).strftime('%b')
                monthly_labels.append(month_label)
            
            # Reverse to show oldest to newest (left to right)
            monthly_data.reverse()
            monthly_labels.reverse()
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error generating monthly data: {e}")
            import traceback
            logger.debug(traceback.format_exc())
            monthly_data = []
            monthly_labels = []
        
        # Department usage data
        dept_labels = []
        dept_data = []
        try:
            dept_usage = base_theses_qs.values('department__name').annotate(
                total_views=Sum('view_count')
            ).order_by('-total_views')
            
            dept_labels = [item['department__name'] for item in dept_usage if item.get('department__name')]
            dept_data = [item['total_views'] for item in dept_usage if item.get('department__name')]
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error getting department usage: {e}")
            dept_labels = []
            dept_data = []
        
        # Top viewed theses
        top_thesis_labels = []
        top_thesis_data = []
        try:
            top_theses = base_theses_qs.order_by('-view_count')[:4]
            top_thesis_labels = [thesis.title[:20] + '...' if len(thesis.title) > 20 else thesis.title for thesis in top_theses]
            top_thesis_data = [thesis.view_count for thesis in top_theses]
        except Exception as e:
            logger.warning(f"[ANALYTICS] Error getting top theses: {e}")
            top_thesis_labels = []
            top_thesis_data = []
        
        data = {
            'totalViews': total_views,
            'totalDownloads': total_downloads,
            'totalTheses': total_theses,
            'viewedTheses': viewed_theses,
            'uniqueUsers': unique_users,
            'avgReads': round(avg_reads, 1) if avg_reads else 0,
            'topDept': top_dept_name,
            'demographics': {
                'maleUsers': male_users,
                'femaleUsers': female_users,
                'studentUsers': student_users,
                'facultyNonTeachingUsers': faculty_non_teaching,
                'outsideResearchers': outside_researchers,
            },
            'series': {
                'monthly': {'labels': monthly_labels, 'data': monthly_data},
                'topViewed': {'labels': top_thesis_labels, 'data': top_thesis_data},
                'deptShare': {'labels': dept_labels, 'data': dept_data},
            }
        }
        return Response(data)
        
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'[ANALYTICS ERROR] analytics_summary failed: {error_trace}')
        
        # Return default response with 200 status (not 500) so frontend can still display
        # This prevents breaking the UI for users
        return Response({
            **default_response,
            'error': 'Unable to load some analytics data. Please try refreshing the page.',
            'partial': True  # Indicates partial data
        }, status=200)  # Return 200 instead of 500 to prevent breaking UI


@api_view(['GET'])
def search_proxy(request):
    # Proxy to Elasticsearch (read-only). Configure ES_URL via env.
    es_url = os.environ.get('ES_URL')
    index = os.environ.get('ES_INDEX', 'ithesis')
    q = request.GET.get('q', '')
    if not es_url:
        return Response({'results': [], 'note': 'ES_URL not configured'}, status=200)

    try:
        resp = requests.get(f"{es_url}/{index}/_search", params={'q': q}, timeout=5)
        hits = resp.json().get('hits', {}).get('hits', [])
        results = [h.get('_source', {}) for h in hits]
    except Exception:
        results = []
    return Response({'results': results})


@api_view(['POST'])
def nlp_enrich(request):
    """Advanced AI-powered keyword/entity extraction and content analysis.
    Accepts JSON body: { title?: str, abstract?: str, keywords?: str, thesis_id?: int, text?: str }
    Returns: { tags: [str], entities: [str], categories: [str], confidence_scores: dict, insights: dict }
    
    If thesis_id is provided, extracts and analyzes the full PDF document for maximum accuracy.
    """
    # Check ENABLE_AI flag
    if not getattr(settings, 'ENABLE_AI', True):
        return Response({
            'error': 'AI features are currently disabled',
            'tags': [],
            'entities': [],
            'categories': [],
            'confidence_scores': {},
            'insights': {}
        }, status=503)
    
    try:
        from apps.ai_services import ai_service
        from apps.pdf_extractor import get_thesis_pdf_text
        
        data = request.data or {}
        title = (data.get('title') or '').strip()
        abstract = (data.get('abstract') or '').strip()
        keywords = (data.get('keywords') or '').strip()
        thesis_id = data.get('thesis_id')
        provided_text = (data.get('text') or '').strip()  # For backward compatibility
        
        t0 = time.time()
        pdf_text = ''
        
        # If thesis_id is provided, extract PDF text for comprehensive analysis
        if thesis_id:
            try:
                pdf_text = get_thesis_pdf_text(int(thesis_id), use_cache=True)
                if pdf_text:
                    logger.info(f"Extracted PDF text for thesis {thesis_id} ({len(pdf_text)} characters)")
            except Exception as e:
                logger.warning(f"Could not extract PDF text for thesis {thesis_id}: {e}")
                # Continue with metadata only
        
        # Use provided text if no PDF text available (backward compatibility)
        if not pdf_text and provided_text:
            pdf_text = provided_text
        
        # ETag / cache key based on content metadata (stable across runs)
        etag_source = f"{str(thesis_id or '')}|{title}|{abstract}|{keywords}"
        etag = hashlib.md5(etag_source.encode('utf-8')).hexdigest()
        cache_key = f"ai_enrich:{etag}"

        # If-None-Match handling (best effort even for POST)
        client_etag = request.META.get('HTTP_IF_NONE_MATCH')
        cached_payload = cache.get(cache_key)
        if client_etag and cached_payload and client_etag.strip('"') == etag:
            resp = Response(status=304)
            resp['ETag'] = f'"{etag}"'
            resp['Cache-Control'] = 'public, max-age=86400'
            resp['X-Cache'] = 'HIT'
            return resp

        if cached_payload:
            resp = Response(cached_payload)
            resp['ETag'] = f'"{etag}"'
            resp['Cache-Control'] = 'public, max-age=86400'
            resp['X-Cache'] = 'HIT'
            resp['X-Processing-Time'] = f"{(time.time() - t0):.3f}s"
            return resp

        # Generate advanced AI tags with PDF text for better accuracy
        ai_result = ai_service.generate_advanced_tags(title, abstract, keywords, pdf_text=pdf_text)
        
        # Get content insights
        insights = ai_service.get_content_insights(title, abstract, keywords)
        
        result_payload = {
            'tags': ai_result.tags,
            'entities': ai_result.entities,
            'categories': ai_result.categories,
            'confidence_scores': ai_result.confidence_scores,
            'insights': insights,
            'processing_time': ai_result.processing_time,
            'pdf_analyzed': bool(pdf_text)  # Indicate if PDF was analyzed
        }
        # Store cache for 1 day
        cache.set(cache_key, result_payload, 86400)
        resp = Response(result_payload)
        resp['ETag'] = f'"{etag}"'
        resp['Cache-Control'] = 'public, max-age=86400'
        resp['X-Cache'] = 'MISS'
        resp['X-Processing-Time'] = f"{(time.time() - t0):.3f}s"
        return resp
        
    except Exception as e:
        logger.error(f"Error in NLP enrichment: {e}")
        # Fallback to basic processing
        import re
        from collections import Counter
        
        data = request.data or {}
        title = (data.get('title') or '').strip()
        abstract = (data.get('abstract') or '').strip()
        seed_keywords = (data.get('keywords') or '').strip()
        
        text = ' '.join([title, abstract, seed_keywords]).strip()
        if not text:
            return Response({'tags': [], 'entities': [], 'categories': [], 'confidence_scores': {}, 'insights': {}})
        
        # Basic cleanup
        text_norm = re.sub(r"[^A-Za-z0-9\-\s]", " ", text).lower()
        tokens = [t for t in text_norm.split() if len(t) > 2]
        
        stopwords = set([
            'the','and','for','with','that','this','from','are','was','were','have','has','had','but','not','you','your',
            'their','our','out','into','about','over','under','between','among','than','then','been','being','also','can',
            'will','would','could','should','may','might','one','two','three','four','five','using','use','used','based',
            'study','research','paper','thesis','system','data','analysis','method','methods','approach','result','results',
            'new','proposed','design','development','model','models','case','effect','effects','application','applications'
        ])
        tokens = [t for t in tokens if t not in stopwords]
        freq = Counter(tokens)
        
        # Prefer multi-word phrases present in original text by n-grams (simple)
        words = text_norm.split()
        bigrams = [f"{words[i]} {words[i+1]}" for i in range(len(words)-1)]
        bigrams = [b for b in bigrams if all(w not in stopwords for w in b.split())]
        bigram_freq = Counter(bigrams)
        
        # Combine scores
        candidates = []
        for w, c in freq.items():
            candidates.append((w, c))
        for b, c in bigram_freq.items():
            candidates.append((b, c*2))  # weight phrases a bit higher
        
        candidates.sort(key=lambda x: (-x[1], len(x[0])))
        tags = []
        seen = set()
        for term, _ in candidates:
            term_clean = term.strip()
            if term_clean in seen:
                continue
            # Keep to reasonable length
            if len(term_clean) > 28:
                continue
            tags.append(term_clean)
            seen.add(term_clean)
            if len(tags) >= 8:
                break
        
        # Simple entity extraction: capitalized words in original text
        entities = []
        for m in re.finditer(r"\b([A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,})*)\b", f"{title} {abstract}"):
            ent = m.group(1).strip()
            if ent not in entities and len(ent) <= 40:
                entities.append(ent)
            if len(entities) >= 6:
                break
        
        return Response({
            'tags': tags, 
            'entities': entities, 
            'categories': [], 
            'confidence_scores': {}, 
            'insights': {}
        })


@api_view(['POST'])
def nlp_enrich_queue(request):
    """
    Queue an async AI enrichment job.
    Returns 200 with cached result if available, otherwise 202 with { jobId, etag }.
    """
    # Check ENABLE_AI flag
    if not getattr(settings, 'ENABLE_AI', True):
        return Response({
            'error': 'AI features are currently disabled',
            'status': 'disabled'
        }, status=503)
    
    try:
        data = request.data or {}
        title = (data.get('title') or '').strip()
        abstract = (data.get('abstract') or '').strip()
        keywords = (data.get('keywords') or '').strip()
        thesis_id = data.get('thesis_id')

        etag_source = f"{str(thesis_id or '')}|{title}|{abstract}|{keywords}"
        etag = hashlib.md5(etag_source.encode('utf-8')).hexdigest()
        cache_key = f"ai_enrich:{etag}"

        cached = cache.get(cache_key)
        if cached:
            resp = Response({'status': 'done', 'etag': etag, 'result': cached}, status=200)
            resp['ETag'] = f'"{etag}"'
            resp['Cache-Control'] = 'public, max-age=86400'
            resp['X-Cache'] = 'HIT'
            return resp

        job_id = uuid.uuid4().hex
        cache.set(f"ai_job_status:{job_id}", {'status': 'queued', 'etag': etag}, 3600)

        # Dispatch: Celery if available, else background thread
        try:
            task_payload = {
                'title': title,
                'abstract': abstract,
                'keywords': keywords,
                'thesis_id': thesis_id,
                '_job_id': job_id,  # Pass job_id in payload for SSE updates
            }
            if getattr(settings, 'ASYNC_NLP_ENABLED', False):
                from apps.nlp_tasks import generate_ai_tags_task
                generate_ai_tags_task.delay(task_payload)
            else:
                from apps.nlp_tasks import generate_ai_tags_task as sync_task
                def _run():
                    try:
                        sync_task(task_payload)
                    finally:
                        pass
                threading.Thread(target=_run, daemon=True).start()
        except Exception as e:
            logger.error(f"Failed to queue AI task: {e}")
            # As a safe fallback, process synchronously (still return 200)
            from apps.nlp_tasks import generate_ai_tags_task as sync_task
            res = sync_task(task_payload)
            cache.set(cache_key, res['result'], 86400)
            return Response({'status': 'done', 'etag': etag, 'result': res['result']}, status=200)

        return Response({'status': 'queued', 'jobId': job_id, 'etag': etag}, status=202)
    except Exception as e:
        logger.error(f"Error in nlp_enrich_queue: {e}")
        return Response({'error': 'Failed to queue enrichment'}, status=500)


@api_view(['GET'])
def nlp_enrich_status(request, job_id):
    """
    Poll job status. Returns:
    - { status: 'done', etag, result } if cached result ready
    - { status: 'queued', etag } or { status: 'running', etag } otherwise
    """
    # Check ENABLE_AI flag
    if not getattr(settings, 'ENABLE_AI', True):
        return Response({'status': 'disabled', 'error': 'AI features are currently disabled'}, status=503)
    
    meta = cache.get(f"ai_job_status:{job_id}")
    if not meta:
        # Unknown job; check if client already has etag to fetch cached result
        return Response({'status': 'unknown'}, status=404)
    etag = meta.get('etag')
    cached = cache.get(f"ai_enrich:{etag}")
    if cached:
        return Response({'status': 'done', 'etag': etag, 'result': cached}, status=200)
    # Optionally try to detect running status
    return Response({'status': meta.get('status', 'queued'), 'etag': etag}, status=200)


@api_view(['GET'])
def nlp_enrich_sse(request, job_id):
    """
    Server-Sent Events (SSE) stream for real-time job status updates.
    Streams status updates until job completes or times out.
    """
    # Check ENABLE_AI flag
    if not getattr(settings, 'ENABLE_AI', True):
        def error_stream():
            yield f"data: {json.dumps({'status': 'disabled', 'error': 'AI features are currently disabled'})}\n\n"
        response = HttpResponse(error_stream(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache'
        response['X-Accel-Buffering'] = 'no'
        return response
    
    def event_stream():
        """Generator that yields SSE events"""
        meta = cache.get(f"ai_job_status:{job_id}")
        if not meta:
            yield f"data: {json.dumps({'status': 'unknown'})}\n\n"
            return
        
        etag = meta.get('etag')
        max_wait = 60  # Maximum wait time in seconds
        start_time = time.time()
        last_status = None
        
        while time.time() - start_time < max_wait:
            # Check if job is complete
            cached = cache.get(f"ai_enrich:{etag}")
            if cached:
                yield f"data: {json.dumps({'status': 'done', 'etag': etag, 'result': cached})}\n\n"
                return
            
            # Check current status
            current_meta = cache.get(f"ai_job_status:{job_id}")
            if current_meta:
                current_status = current_meta.get('status', 'queued')
                if current_status != last_status:
                    yield f"data: {json.dumps({'status': current_status, 'etag': etag})}\n\n"
                    last_status = current_status
            
            # Send keepalive every 15 seconds
            elapsed = time.time() - start_time
            if int(elapsed) % 15 == 0 and elapsed > 0:
                yield f": keepalive\n\n"
            
            time.sleep(0.5)  # Poll every 500ms
        
        # Timeout
        yield f"data: {json.dumps({'status': 'timeout', 'etag': etag})}\n\n"
    
    response = HttpResponse(event_stream(), content_type='text/event-stream')
    response['Cache-Control'] = 'no-cache'
    response['X-Accel-Buffering'] = 'no'  # Disable nginx buffering
    response['Connection'] = 'keep-alive'
    return response

@api_view(['POST'])
def generate_abstract_summary(request):
    """Generate AI-powered abstract summary.
    Accepts JSON body: { abstract: str, max_sentences?: int }
    Returns: { summary: str, original_length: int, summary_length: int }
    """
    # Check ENABLE_AI flag
    if not getattr(settings, 'ENABLE_AI', True):
        return Response({'error': 'AI features are currently disabled'}, status=503)
    
    try:
        from apps.ai_services import ai_service
        
        data = request.data or {}
        abstract = (data.get('abstract') or '').strip()
        max_sentences = data.get('max_sentences', 3)
        
        if not abstract:
            return Response({'error': 'Abstract is required'}, status=400)
        
        summary = ai_service.generate_abstract_summary(abstract, max_sentences)
        
        return Response({
            'summary': summary,
            'original_length': len(abstract.split()),
            'summary_length': len(summary.split()),
            'compression_ratio': round(len(summary.split()) / max(len(abstract.split()), 1), 2)
        })
        
    except Exception as e:
        logger.error(f"Error generating abstract summary: {e}")
        return Response({'error': 'Failed to generate summary'}, status=500)


@api_view(['GET'])
def get_similar_theses(request, thesis_id):
    """Get similar theses based on content analysis with caching and rate limiting.
    Query params: limit (default: 5, max: 20)
    Returns: { similar_theses: [dict], similarity_scores: [float], reasons: [str] }
    """
    try:
        import time
        from django.core.cache import cache
        from django.db import OperationalError as DjangoOperationalError
        from apps.ai_services import ai_service
        from apps.models import Thesis
        
        # Sanitize limit
        try:
            limit = int(request.GET.get('limit', 5))
        except (TypeError, ValueError):
            limit = 5
        limit = max(1, min(limit, 20))
        
        # Simple per-client + per-thesis rate limiting
        client_ip = (request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip()
                     or request.META.get('REMOTE_ADDR', 'unknown'))
        rl_window_sec = 30
        rl_max = 5
        rl_key = f"rl:ai:similar:{thesis_id}:{client_ip}"
        # initialize counter if missing
        cache.add(rl_key, 0, rl_window_sec)
        try:
            current = cache.incr(rl_key)
        except Exception:
            current = 1  # fall back silently if cache backend doesn't support incr
        if current > rl_max:
            return Response(
                {'error': 'Rate limit exceeded. Please try again shortly.'},
                status=429
            )
        
        # Cache key for the response
        cache_key = f"ai:similar:{thesis_id}:{limit}"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)
        
        # Single-flight lock to prevent stampede
        lock_key = f"lock:{cache_key}"
        got_lock = cache.add(lock_key, '1', timeout=20)
        if not got_lock:
            # Another request is computing; wait briefly for result
            start = time.time()
            while time.time() - start < 8:
                time.sleep(0.05)
                cached = cache.get(cache_key)
                if cached:
                    return Response(cached)
            # Timed out waiting for computation; return a busy response
            return Response({'error': 'Service is busy. Please retry.'}, status=503)
        
        # Got the lock: compute and cache
        try:
            # Validate thesis exists with minimal query cost
            try:
                thesis = (
                    Thesis.objects
                    .select_related('department')
                    .only('id', 'title', 'abstract', 'keywords', 'submitted_at', 'department__name')
                    .get(id=thesis_id)
                )
            except Thesis.DoesNotExist:
                return Response({'error': 'Thesis not found'}, status=404)
            
            # Compute similar theses
            result = ai_service.find_similar_theses(
                thesis_id=thesis_id,
                title=thesis.title,
                abstract=thesis.abstract or '',
                keywords=thesis.keywords or '',
                limit=limit,
                department_name=thesis.department.name if thesis.department else None,
                submitted_year=thesis.submitted_at.year if thesis.submitted_at else None
            )
            
            response_payload = {
                'similar_theses': result.similar_theses,
                'similarity_scores': result.similarity_scores,
                'recommendation_reasons': result.recommendation_reasons
            }
            # Cache for 10 minutes
            cache.set(cache_key, response_payload, timeout=600)
            return Response(response_payload)
        finally:
            # Always release lock
            cache.delete(lock_key)
        
    except DjangoOperationalError as e:
        # Typical when PostgreSQL rejects with "too many clients" or connection problems
        logger.error(f"Database operational error in get_similar_theses: {e}")
        return Response(
            {'error': 'Service temporarily unavailable. Please retry later.'},
            status=503,
            headers={'Retry-After': '30'}
        )
    except Exception as e:
        logger.error(f"Error finding similar theses: {e}")
        return Response({'error': 'Failed to find similar theses'}, status=500)


@api_view(['POST'])
def analyze_content_quality(request):
    """Analyze content quality and provide insights.
    Accepts JSON body: { title: str, abstract: str, keywords?: str }
    Returns: { insights: dict, suggestions: [str] }
    """
    try:
        from apps.ai_services import ai_service
        
        data = request.data or {}
        title = (data.get('title') or '').strip()
        abstract = (data.get('abstract') or '').strip()
        keywords = (data.get('keywords') or '').strip()
        
        if not title and not abstract:
            return Response({'error': 'Title or abstract is required'}, status=400)
        
        # Get content insights
        insights = ai_service.get_content_insights(title, abstract, keywords)
        
        # Generate suggestions
        suggestions = []
        if insights['word_count'] < 100:
            suggestions.append("Consider expanding your abstract to provide more detail")
        if insights['academic_score'] < 5:
            suggestions.append("Include more academic terminology and research-specific language")
        if insights['complexity_ratio'] > 0.4:
            suggestions.append("Consider simplifying some complex sentences for better readability")
        if insights['avg_sentence_length'] > 25:
            suggestions.append("Try breaking down long sentences for better clarity")
        
        return Response({
            'insights': insights,
            'suggestions': suggestions
        })
        
    except Exception as e:
        logger.error(f"Error analyzing content quality: {e}")
        return Response({'error': 'Failed to analyze content'}, status=500)


@csrf_exempt
@api_view(['POST'])
def track_guest_session(request):
    """Track when a new guest session is created"""
    try:
        from apps.models import GuestSessionInfo
        
        data = request.data
        guest_name = data.get('name', 'Guest')
        guest_email = data.get('email', '')
        access_level = data.get('accessLevel', 'browse')
        session_id = data.get('sessionId', f"guest_{int(timezone.now().timestamp())}")  # Use frontend session ID
        
        # Extract first and last name
        name_parts = guest_name.split(' ', 1)
        first_name = name_parts[0] if name_parts else guest_name
        last_name = name_parts[1] if len(name_parts) > 1 else ''
        
        # Get analytics data
        gender = data.get('gender', '').strip() or None
        category = data.get('category', '').strip() or None
        course = data.get('course', '').strip() or None
        
        # Get client info for logging
        ip_address = request.META.get('REMOTE_ADDR', '')
        user_agent = request.META.get('HTTP_USER_AGENT', '')
        
        logger.info(f"[GUEST SESSION] New session created: {session_id[:20]}... for {guest_name}")
        
        # Store guest session info for analytics
        try:
            guest_session, created = GuestSessionInfo.objects.get_or_create(
                session_id=session_id,
                defaults={
                    'first_name': first_name,
                    'last_name': last_name,
                    'gender': gender,
                    'category': category,
                    'course': course,
                    'email': guest_email,
                    'ip_address': ip_address,
                    'expires_at': timezone.now() + timedelta(days=1)  # 24 hour expiry
                }
            )
            if not created:
                # Update existing session info
                guest_session.first_name = first_name
                guest_session.last_name = last_name
                if gender:
                    guest_session.gender = gender
                if category:
                    guest_session.category = category
                if course:
                    guest_session.course = course
                if guest_email:
                    guest_session.email = guest_email
                guest_session.save()
        except Exception as e:
            logger.error(f"Error storing guest session info: {e}")
        
        # Log the guest session creation
        ActivityLog.objects.create(
            user=None,  # Guest users have no authenticated user
            action='guest_session_created',
            description=f"Guest user {guest_name} started session with {access_level} access",
            details={
                'guestName': guest_name,
                'guestEmail': guest_email,
                'accessLevel': access_level,
                'ip': ip_address,
                'userAgent': user_agent,
                'sessionId': session_id,  # Use the unique session ID from frontend
                'actor': guest_name,  # Add actor for consistent logging
                'gender': gender,
                'category': category,
                'course': course
            },
        )
        
        return Response({'status': 'success', 'message': 'Guest session tracked'})
        
    except Exception as e:
        return Response({'status': 'error', 'message': str(e)}, status=400)

@api_view(['GET'])
def dashboard_summary(request):
    """Get dashboard summary statistics"""
    now = timezone.now()
    week_ago = now - timedelta(days=7)
    month_ago = now - timedelta(days=30)
    
    # Get counts (excluding deleted theses with backward compatibility)
    pending_qs = get_thesis_queryset(Thesis.objects.filter(status='pending'), include_deleted=False)
    approved_this_week_qs = get_thesis_queryset(
        Thesis.objects.filter(status='approved', approved_at__gte=week_ago),
        include_deleted=False
    )
    total_qs = get_thesis_queryset(Thesis.objects.filter(status='approved'), include_deleted=False)
    
    pending_reviews = pending_qs.count()
    approved_this_week = approved_this_week_qs.count()
    total_theses = total_qs.count()
    
    # Get unique users in last 30 days (including guest users)
    # Count authenticated users
    authenticated_users = ActivityLog.objects.filter(
        timestamp__gte=month_ago,
        action='thesis_viewed',
        user__isnull=False
    ).values('user').distinct().count()
    
    # Count guest users from session creation (more accurate than thesis views)
    guest_sessions = ActivityLog.objects.filter(
        timestamp__gte=month_ago,
        action='guest_session_created',
        user__isnull=True
    ).values('details__ip', 'details__userAgent').distinct().count()
    
    # Also count guest users from thesis views (fallback for existing data)
    guest_views = ActivityLog.objects.filter(
        timestamp__gte=month_ago,
        action='thesis_viewed',
        user__isnull=True
    ).values('details__ip', 'details__userAgent').distinct().count()
    
    # Use the higher count between session creation and thesis views
    guest_users = max(guest_sessions, guest_views)
    
    unique_users = authenticated_users + guest_users
    
    data = {
        'pendingReviews': pending_reviews,
        'approvedThisWeek': approved_this_week,
        'totalTheses': total_theses,
        'uniqueUsers': unique_users
    }
    
    return Response(data)


@api_view(['GET'])
def recent_submissions(request):
    """Get recent thesis submissions"""
    limit = request.GET.get('limit', 10)
    
    submissions_qs = get_thesis_queryset(
        Thesis.objects.filter(status='pending'),
        include_deleted=False
    ).order_by('-submitted_at')[:int(limit)]
    submissions = submissions_qs
    
    data = []
    for thesis in submissions:
        # Get authors from relationship
        authors = [author.name for author in thesis.authors.all()]
        
        data.append({
            'id': thesis.id,
            'title': thesis.title,
            'submittedAt': thesis.submitted_at.strftime('%Y-%m-%d'),
            'department': thesis.department.name if thesis.department else 'N/A',
            'status': thesis.status,
            'trackingCode': thesis.tracking_code,
            'submissionType': thesis.submissionType,
            'authors': authors,
            'adviserName': thesis.adviser,
            'abstract': thesis.abstract,
            'keywords': thesis.keywords,
            'documentUrl': f'/api/theses/{thesis.id}/document' if thesis.document_file else '',
        })
    
    return Response({'submissions': data})


@api_view(['GET'])
def serve_thumbnail(request, pk):
    """Generate and serve PDF thumbnail using enhanced thumbnail service"""
    try:
        from apps.thumbnail_service import thumbnail_service
        
        thesis = Thesis.objects.get(pk=pk)
        
        if not thesis.document_file:
            return Response({'error': 'Document not found'}, status=404)
        
        # Generate thumbnail using the enhanced service
        thumbnail_bytes = thumbnail_service.get_thumbnail_for_thesis(thesis)
        
        if thumbnail_bytes is None:
            return Response({'error': 'Failed to generate thumbnail'}, status=500)
        
        # Return the thumbnail
        from django.http import HttpResponse
        response = HttpResponse(thumbnail_bytes, content_type='image/jpeg')
        response['Cache-Control'] = 'public, max-age=3600'  # Cache for 1 hour
        return response
        
    except Thesis.DoesNotExist:
        return Response({'error': 'Thesis not found'}, status=404)
    except Exception as e:
        return Response({'error': f'Thumbnail generation failed: {str(e)}'}, status=500)


@api_view(['GET', 'POST'])
def generated_docs_list_create(request):
    """List or create generated documents (certificate/form).

    GET params: thesis (id), type (certificate|form)
    POST: multipart with fields thesis (id), type, file
    """
    try:
        if request.method == 'GET':
            thesis_id = request.GET.get('thesis')
            doc_type = request.GET.get('type')
            qs = GeneratedDocument.objects.all()
            if thesis_id:
                qs = qs.filter(thesis_id=thesis_id)
            if doc_type:
                qs = qs.filter(doc_type=doc_type)
            data = [
                {
                    'id': d.id,
                    'thesis': d.thesis_id,
                    'type': d.doc_type,
                    'file': d.file.url if d.file else None,
                    'created_at': d.created_at.isoformat(),
                }
                for d in qs.order_by('-created_at')
            ]
            return Response({'results': data})

        # POST
        thesis_id = request.POST.get('thesis')
        doc_type = request.POST.get('type')
        uploaded = request.FILES.get('file')
        if not thesis_id or not doc_type or not uploaded:
            return Response({'error': 'thesis, type, and file are required'}, status=400)
        if doc_type not in ['certificate', 'form']:
            return Response({'error': 'Invalid type'}, status=400)
        thesis = Thesis.objects.filter(id=thesis_id).first()
        if not thesis:
            return Response({'error': 'Thesis not found'}, status=404)
        doc = GeneratedDocument.objects.create(
            thesis=thesis,
            doc_type=doc_type,
            file=uploaded,
            created_by=getattr(request, 'user', None) if getattr(request, 'user', None) and request.user.is_authenticated else None,
        )
        return Response({'id': doc.id, 'file': doc.file.url, 'type': doc.doc_type}, status=201)
    except Exception as e:
        return Response({'error': f'Error handling generated docs: {str(e)}'}, status=500)


@api_view(['DELETE'])
def generated_docs_delete(request, doc_id):
    try:
        doc = GeneratedDocument.objects.filter(id=doc_id).first()
        if not doc:
            return Response({'error': 'Not found'}, status=404)
        # Optional: permission check could go here
        try:
            if doc.file:
                doc.file.delete(save=False)
        finally:
            doc.delete()
        return Response(status=204)
    except Exception as e:
        return Response({'error': f'Error deleting document: {str(e)}'}, status=500)

@api_view(['GET', 'HEAD'])
def serve_document(request, pk):
    """Serve thesis document with access logging and byte-range support.

    Returns inline PDF. Supports HEAD for preflight checks and GET with
    optional Range header (e.g., bytes=0-1023). Emits clear error JSON
    when something goes wrong.
    """
    # Ensure required HTTP helpers are available for all branches
    from django.http import FileResponse, Http404, StreamingHttpResponse

    try:
        thesis = Thesis.objects.get(pk=pk)
        
        if not thesis.document_file:
            return Response({'error': 'Document not found'}, status=404)
        
        logger.debug(f"[DOC SERVE] Thesis ID: {thesis.id}")
        logger.debug(f"[DOC SERVE] Document file: {thesis.document_file}")
        
        # Log the view event
        user = getattr(request, 'user', None)
        user_name = 'Guest'
        user_role = 'guest'
        
        # Get user info from headers, query params, or session
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            user_name = request.user.get_full_name() or request.user.username
            if hasattr(request.user, 'userprofile'):
                user_role = request.user.userprofile.role
        elif request.META.get('HTTP_X_USER'):
            user_name = request.META.get('HTTP_X_USER')
            user_role = request.META.get('HTTP_X_USER_ROLE', 'librarian')
        elif request.GET.get('user'):
            user_name = request.GET.get('user')
            user_role = request.GET.get('role', 'librarian')
        
        # NOTE: View counting is now done when "View Details" button is clicked,
        # not when the PDF document is accessed. This prevents counting multiple
        # HTTP requests (HEAD, range requests) as separate views.
        
        # Enhanced file serving with robust path resolution
        import os
        from django.conf import settings
        
        # Comprehensive file path resolution strategy with absolute path priority
        file_path = None
        tried_paths = []
        needs_save = False  # Track if we need to save the thesis object
        
        try:
            # Strategy 0: Use stored absolute path (HIGHEST PRIORITY - most reliable)
            if thesis.document_file_absolute_path:
                candidate = thesis.document_file_absolute_path
                tried_paths.append(('Stored absolute path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[DOC SERVE] Found via stored absolute path: {file_path}")
            
            # Strategy 1: Use Django's file.path if available
            if not file_path and hasattr(thesis.document_file, 'path') and thesis.document_file.path:
                candidate = os.path.abspath(thesis.document_file.path)
                tried_paths.append(('Django .path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[DOC SERVE] Found via Django .path: {file_path}")
                    # Auto-repair: Update absolute path if missing or incorrect
                    if not thesis.document_file_absolute_path or thesis.document_file_absolute_path != file_path:
                        thesis.document_file_absolute_path = file_path
                        needs_save = True
                        logger.debug("[DOC SERVE] Auto-repaired absolute path for document")
            
            # Strategy 2: Build from MEDIA_ROOT + stored file path
            if not file_path:
                candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.document_file)))
                tried_paths.append(('MEDIA_ROOT + path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[DOC SERVE] Found via MEDIA_ROOT: {file_path}")
                    # Auto-repair: Update absolute path
                    thesis.document_file_absolute_path = file_path
                    needs_save = True
                    logger.debug("[DOC SERVE] Auto-repaired absolute path for document")
            
            # Strategy 3: Try with 'theses/' prefix removed (legacy compatibility)
            if not file_path:
                clean_path = str(thesis.document_file).replace('theses/', '', 1) if str(thesis.document_file).startswith('theses/') else str(thesis.document_file)
                candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, 'theses', clean_path))
                tried_paths.append(('Legacy path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[DOC SERVE] Found via legacy path: {file_path}")
                    # Auto-repair: Update absolute path
                    thesis.document_file_absolute_path = file_path
                    needs_save = True
                    logger.debug("[DOC SERVE] Auto-repaired absolute path for document")
            
            # Strategy 4: Search in theses directory by filename
            if not file_path:
                filename = os.path.basename(str(thesis.document_file))
                theses_root = os.path.join(settings.MEDIA_ROOT, 'theses')
                tried_paths.append(('Filename search', f"{theses_root}/**/{filename}"))
                
                # Walk through all subdirectories
                for root, dirs, files in os.walk(theses_root):
                    if filename in files:
                        candidate = os.path.join(root, filename)
                        if os.path.isfile(candidate):
                            file_path = candidate
                            logger.debug(f"[DOC SERVE] Found via filename search: {file_path}")
                            # Auto-repair: Update absolute path
                            thesis.document_file_absolute_path = file_path
                            needs_save = True
                            logger.debug("[DOC SERVE] Auto-repaired absolute path for document")
                            break
            
            # Strategy 5: Try to restore from backup before giving up
            if not file_path:
                filename = os.path.basename(str(thesis.document_file))
                backup_theses_dir = os.path.join(settings.MEDIA_ROOT, 'backups', 'theses')
                
                if os.path.exists(backup_theses_dir):
                    for root, dirs, files in os.walk(backup_theses_dir):
                        if filename in files:
                            backup_path = os.path.join(root, filename)
                            # Try to restore to expected location
                            expected_dir = os.path.dirname(os.path.join(settings.MEDIA_ROOT, str(thesis.document_file)))
                            os.makedirs(expected_dir, exist_ok=True)
                            expected_path = os.path.join(settings.MEDIA_ROOT, str(thesis.document_file))
                            try:
                                import shutil
                                shutil.copy2(backup_path, expected_path)
                                file_path = os.path.abspath(expected_path)
                                # Update absolute path
                                thesis.document_file_absolute_path = file_path
                                needs_save = True
                                logger.info(f"[DOC SERVE] Restored document from backup: {file_path}")
                                tried_paths.append(('Backup restoration', file_path))
                                break
                            except Exception as restore_error:
                                logger.warning(f"[DOC SERVE] Failed to restore from backup: {str(restore_error)}")
                                tried_paths.append(('Backup restoration (failed)', backup_path))
            
            # Batch save all changes at once to reduce database connections
            if needs_save:
                thesis.save(update_fields=['document_file_absolute_path'])
            
            # If still not found, log all attempts and return error
            if not file_path:
                error_msg = f"Document file not found after trying {len(tried_paths)} strategies:\n"
                for strategy, path in tried_paths:
                    error_msg += f"  - {strategy}: {path}\n"
                logger.warning(f"[DOC SERVE] {error_msg}")
                
                # Create system note for monitoring
                try:
                    SystemNote.objects.create(
                        title=f"Missing file for thesis {thesis.id}",
                        content=error_msg,
                        category='error',
                        severity='high'
                    )
                except:
                    pass
                
                return Response({
                    'error': 'Document file not found',
                    'thesis_id': thesis.id,
                    'stored_path': str(thesis.document_file)
                }, status=404)
            
        except Exception as e:
            logger.exception(f"[DOC SERVE] Critical error in file resolution: {str(e)}")
            import traceback
            from django.db import connection
            connection.close()  # Close database connection on error
            return Response({'error': f'File resolution error: {str(e)}'}, status=500)

        file_size = os.path.getsize(file_path)
        
        # Optional: Header validation removed to avoid false negatives and 500s during load
        # We rely on client PDF renderer to validate. Keep detailed logs only.
        logger.debug(f"[DOC SERVE] Serving file at {file_path} (size={file_size} bytes)")
        range_header = request.META.get('HTTP_RANGE', '').strip()
        content_type = 'application/pdf'
        disposition = 'inline; filename="' + os.path.basename(file_path) + '"'

        # HEAD request: only headers
        if request.method == 'HEAD':
            import hashlib
            import time
            file_stat = os.stat(file_path)
            etag_value = hashlib.md5(f"{file_path}_{file_stat.st_mtime}_{file_stat.st_size}".encode()).hexdigest()
            
            # Check if client has cached version (304 Not Modified)
            if request.META.get('HTTP_IF_NONE_MATCH') == etag_value:
                head_resp = Response(status=304)
                head_resp['ETag'] = etag_value
                return head_resp
            
            head_resp = Response(status=200)
            head_resp['Content-Type'] = content_type
            head_resp['Content-Length'] = str(file_size)
            head_resp['Accept-Ranges'] = 'bytes'
            head_resp['Content-Disposition'] = disposition
            head_resp['Access-Control-Allow-Origin'] = '*'
            head_resp['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
            head_resp['Access-Control-Allow-Headers'] = 'Range, Content-Range'
            # Add caching headers
            head_resp['Cache-Control'] = 'public, max-age=3600, must-revalidate'
            head_resp['ETag'] = etag_value
            head_resp['Last-Modified'] = time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime(file_stat.st_mtime))
            return head_resp

        # Handle byte ranges
        if range_header and 'bytes=' in range_header:
            try:
                ranges = range_header.split('=')[1]
                start_str, end_str = ranges.split('-')
                start = int(start_str) if start_str else 0
                end = int(end_str) if end_str else file_size - 1
                if start > end or end >= file_size:
                    return Response({'error': 'Invalid Range'}, status=416)

                def file_iterator(path, offset, length, chunk_size=8192):
                    with open(path, 'rb') as f:
                        f.seek(offset)
                        remaining = length
                        while remaining > 0:
                            chunk = f.read(min(chunk_size, remaining))
                            if not chunk:
                                break
                            remaining -= len(chunk)
                            yield chunk

                length = end - start + 1
                resp = StreamingHttpResponse(
                    file_iterator(file_path, start, length),
                    status=206,
                    content_type=content_type,
                )
                resp['Content-Range'] = f'bytes {start}-{end}/{file_size}'
                resp['Content-Length'] = str(length)
                resp['Accept-Ranges'] = 'bytes'
                resp['Content-Disposition'] = disposition
                resp['Access-Control-Allow-Origin'] = '*'
                resp['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
                resp['Access-Control-Allow-Headers'] = 'Range, Content-Range'
                # Add caching headers for range requests
                import hashlib
                file_stat = os.stat(file_path)
                etag_value = hashlib.md5(f"{file_path}_{file_stat.st_mtime}_{file_stat.st_size}".encode()).hexdigest()
                resp['Cache-Control'] = 'public, max-age=3600, must-revalidate'
                resp['ETag'] = etag_value
                return resp
            except Exception as e:
                return Response({'error': f'Failed to process range: {str(e)}'}, status=400)

        # Check download permissions based on user role
        can_download = False
        user = getattr(request, 'user', None)
        if user and user.is_authenticated:
            # Check if user has a profile with role information
            try:
                if hasattr(user, 'userprofile'):
                    user_role = user.userprofile.role
                    can_download = user_role in ['admin', 'librarian', 'adviser']
                else:
                    # Fallback: check if user is staff (admin/librarian)
                    can_download = user.is_staff
            except:
                can_download = False
        
        # Fallback: full file with enhanced security
        try:
            f = open(file_path, 'rb')
        except Exception as e:
            logger.warning(f"[DOC SERVE] Failed to open file for reading: {e}")
            return Response({'error': 'Could not open document'}, status=500)

        try:
            response = FileResponse(f, content_type=content_type, as_attachment=False)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError) as e:
            # Client went away; avoid throwing 500s
            logger.info(f"[DOC SERVE] Client connection dropped while preparing response: {e}")
            try:
                f.close()
            except:
                pass
            return Response(status=499)
        except Exception as e:
            logger.warning(f"[DOC SERVE] Error creating FileResponse: {e}")
            try:
                f.close()
            except:
                pass
            return Response({'error': 'Error serving document'}, status=500)
        
        # Add caching headers for better performance
        import hashlib
        import time
        file_stat = os.stat(file_path)
        etag_value = hashlib.md5(f"{file_path}_{file_stat.st_mtime}_{file_stat.st_size}".encode()).hexdigest()
        
        # Check if client has cached version (304 Not Modified)
        if request.META.get('HTTP_IF_NONE_MATCH') == etag_value:
            response = Response(status=304)
            response['ETag'] = etag_value
            return response
        
        # Set appropriate headers based on permissions
        if can_download:
            response['Content-Disposition'] = f'attachment; filename="{os.path.basename(file_path)}"'
        else:
            response['Content-Disposition'] = f'inline; filename="{os.path.basename(file_path)}"'
            # Add security headers
            response['X-Content-Type-Options'] = 'nosniff'
            response['X-Frame-Options'] = 'ALLOWALL'
        
        # Add caching headers for better performance
        response['Cache-Control'] = 'public, max-age=3600, must-revalidate'  # Cache for 1 hour
        response['ETag'] = etag_value
        response['Last-Modified'] = time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime(file_stat.st_mtime))
        response['Accept-Ranges'] = 'bytes'
        response['Content-Length'] = str(file_size)
        
        # Check if it's embedded in iframe
        embedded = request.GET.get('embedded', 'false').lower() == 'true'
        if embedded:
            # Set headers to prevent browser from opening PDF natively
            response['Content-Security-Policy'] = "frame-ancestors *"
        response['Access-Control-Allow-Origin'] = '*'
        response['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
        response['Access-Control-Allow-Headers'] = 'Range, Content-Range'
        return response
        
    except Thesis.DoesNotExist:
        from django.db import connection
        connection.close()  # Close database connection on error
        return Response({'error': 'Thesis not found'}, status=404)
    except Http404:
        # Ensure Http404 becomes a proper 404 response for the client
        return Response({'error': 'Document not found'}, status=404)
    except Exception as e:
        from django.db import connection
        import traceback
        traceback.print_exc()
        connection.close()  # Close database connection on error
        return Response({'error': f'Error serving document: {str(e)}'}, status=500)


@api_view(['POST'])
@require_librarian_auth
def approve_thesis(request, pk):
    """Approve a thesis submission"""
    try:
        from apps.models import ThesisReviewLog
        
        thesis = Thesis.objects.get(pk=pk)
        thesis.status = 'approved'
        thesis.approved_at = timezone.now()
        thesis.review_notes = (request.data or {}).get('notes', '')
        thesis.save()

        # Get user info from headers or session
        user_name = 'Unknown'
        reviewer_user = None
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            reviewer_user = request.user
            user_name = request.user.get_full_name() or request.user.username
        elif request.META.get('HTTP_X_USER'):
            user_name = request.META.get('HTTP_X_USER')
        
        # Track review timing
        review_start_time = (request.data or {}).get('review_start_time')
        review_end_time = timezone.now()
        
        # Find or create review log
        review_log = None
        if review_start_time:
            try:
                from datetime import datetime
                start_dt = datetime.fromisoformat(review_start_time.replace('Z', '+00:00'))
                if timezone.is_naive(start_dt):
                    start_dt = timezone.make_aware(start_dt)
                
                # Find existing review log or create new one
                review_log = ThesisReviewLog.objects.filter(
                    thesis=thesis,
                    reviewer=reviewer_user,
                    review_ended_at__isnull=True
                ).order_by('-review_started_at').first()
                
                if not review_log:
                    review_log = ThesisReviewLog.objects.create(
                        thesis=thesis,
                        reviewer=reviewer_user,
                        review_started_at=start_dt,
                        review_ended_at=review_end_time,
                        approved=True
                    )
                else:
                    review_log.review_ended_at = review_end_time
                    review_log.approved = True
                    review_log.save()
                
                # Calculate delivery status
                review_log.calculate_delivery_status()
            except Exception as e:
                logger.error(f"Error tracking review time: {e}")
        
        ActivityLog.objects.create(
            user=reviewer_user,
            action='thesis_approved',
            description=f"Librarian {user_name} approved thesis: {thesis.title}",
            details={
                'trackingCode': thesis.tracking_code,
                'actor': user_name,
                'title': thesis.title,
                'department': thesis.department.name if thesis.department else 'Unknown',
                'review_duration': review_log.review_duration_seconds if review_log else None,
                'delivered_on_time': review_log.delivered_on_time if review_log else None
            }
        )
        return Response({'message': 'Thesis approved'})
    except Thesis.DoesNotExist:
        return Response({'error': 'Thesis not found'}, status=404)


@api_view(['POST'])
@require_librarian_auth
def reject_thesis(request, pk):
    """Reject a thesis submission with a reason"""
    try:
        from apps.models import ThesisReviewLog
        
        thesis = Thesis.objects.get(pk=pk)
        reason = (request.data or {}).get('reason', '')
        if not reason:
            return Response({'error': 'reason is required'}, status=400)
        thesis.status = 'rejected'
        # Note: rejection_reason field doesn't exist in model
        # thesis.review_notes = reason  # This field also doesn't exist
        # thesis.reviewed_at = timezone.now()  # This field also doesn't exist
        thesis.save()

        # Get user info from headers or session
        user_name = 'Unknown'
        reviewer_user = None
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            reviewer_user = request.user
            user_name = request.user.get_full_name() or request.user.username
        elif request.META.get('HTTP_X_USER'):
            user_name = request.META.get('HTTP_X_USER')
        
        # Track review timing
        review_start_time = (request.data or {}).get('review_start_time')
        review_end_time = timezone.now()
        
        # Find or create review log
        review_log = None
        if review_start_time:
            try:
                from datetime import datetime
                start_dt = datetime.fromisoformat(review_start_time.replace('Z', '+00:00'))
                if timezone.is_naive(start_dt):
                    start_dt = timezone.make_aware(start_dt)
                
                # Find existing review log or create new one
                review_log = ThesisReviewLog.objects.filter(
                    thesis=thesis,
                    reviewer=reviewer_user,
                    review_ended_at__isnull=True
                ).order_by('-review_started_at').first()
                
                if not review_log:
                    review_log = ThesisReviewLog.objects.create(
                        thesis=thesis,
                        reviewer=reviewer_user,
                        review_started_at=start_dt,
                        review_ended_at=review_end_time,
                        approved=False
                    )
                else:
                    review_log.review_ended_at = review_end_time
                    review_log.approved = False
                    review_log.save()
                
                # Calculate delivery status
                review_log.calculate_delivery_status()
            except Exception as e:
                logger.error(f"Error tracking review time: {e}")
        
        ActivityLog.objects.create(
            user=reviewer_user,
            action='thesis_rejected',
            description=f"Librarian {user_name} rejected thesis: {thesis.title} - {reason}",
            details={
                'trackingCode': thesis.tracking_code,
                'reason': reason,
                'actor': user_name,
                'title': thesis.title,
                'department': thesis.department.name if thesis.department else 'Unknown',
                'review_duration': review_log.review_duration_seconds if review_log else None,
                'delivered_on_time': review_log.delivered_on_time if review_log else None
            }
        )
        return Response({'message': 'Thesis rejected'})
    except Thesis.DoesNotExist:
        return Response({'error': 'Thesis not found'}, status=404)


@api_view(['GET'])
def quick_actions(request):
    """Get available quick actions for the dashboard"""
    actions = [
        {
            'id': 'review_submissions',
            'title': 'Review Submissions',
            'description': 'Review pending thesis submissions',
            'url': '/librarian/review',
            'icon': 'review'
        },
        {
            'id': 'generate_certificates',
            'title': 'Generate Certificates',
            'description': 'Create certificates for approved theses',
            'url': '/librarian/certifications',
            'icon': 'certificate'
        },
        {
            'id': 'view_analytics',
            'title': 'View Analytics',
            'description': 'Check usage statistics and reports',
            'url': '/librarian/analytics',
            'icon': 'analytics'
        }
    ]
    
    return Response({'actions': actions})


@api_view(['GET'])
def system_notes(request):
    """Get system notes with pagination"""
    # Get pagination parameters
    page = int(request.GET.get('page', 1))
    page_size = int(request.GET.get('page_size', 5))
    category = request.GET.get('category', None)
    severity = request.GET.get('severity', None)
    
    # Build query
    notes_query = SystemNote.objects.all()
    
    # Apply filters
    if category:
        notes_query = notes_query.filter(category=category)
    if severity:
        notes_query = notes_query.filter(severity=severity)
    
    # Order by creation date (newest first)
    notes_query = notes_query.order_by('-created_at')
    
    # Calculate pagination
    total_count = notes_query.count()
    start_index = (page - 1) * page_size
    end_index = start_index + page_size
    
    # Get paginated results
    notes = notes_query[start_index:end_index]
    
    # Prepare response data
    data = []
    for note in notes:
        # Handle case where created_by might be None
        created_by_name = 'System'
        if note.created_by:
            created_by_name = note.created_by.get_full_name() or note.created_by.username
        
        data.append({
            'id': note.id,
            'title': note.title,
            'content': note.content,
            'category': note.category,
            'severity': note.severity,
            'createdAt': note.created_at.strftime('%Y-%m-%d %H:%M'),
            'createdBy': created_by_name
        })
    
    # Calculate pagination info
    total_pages = (total_count + page_size - 1) // page_size
    has_next = page < total_pages
    has_previous = page > 1
    
    return Response({
        'notes': data,
        'pagination': {
            'current_page': page,
            'page_size': page_size,
            'total_count': total_count,
            'total_pages': total_pages,
            'has_next': has_next,
            'has_previous': has_previous,
            'next_page': page + 1 if has_next else None,
            'previous_page': page - 1 if has_previous else None
        }
    })


def _get_cached_ai_tags_from_fields(thesis_id, title, abstract, keywords):
    try:
        base = f"{thesis_id}|{(title or '').strip()}|{(abstract or '').strip()}|{(keywords or '').strip()}"
        cache_key = f"ai_enrich:{hashlib.md5(base.encode('utf-8')).hexdigest()}"
        cached = cache.get(cache_key)
        if isinstance(cached, dict):
            if isinstance(cached.get('tags'), list):
                return cached['tags']
            result = cached.get('result')
            if isinstance(result, dict) and isinstance(result.get('tags'), list):
                return result['tags']
    except Exception:
        pass
    return []


def _get_cached_ai_tags(thesis):
    return _get_cached_ai_tags_from_fields(thesis.id, thesis.title, thesis.abstract, thesis.keywords)


@api_view(['GET'])
def browse_theses(request):
    """Browse theses with search, filter, and pagination"""
    from apps.cache_utils import cache_search_results, CacheManager
    
    try:
        from apps.search_views import advanced_search
        return advanced_search(request)
    except ImportError:
        pass
    except Exception:
        pass
    
    query = request.GET.get('q', '').strip()
    lower_query = query.lower()
    department_codes = [code.upper() for code in request.GET.getlist('department') if code]
    sort_by = request.GET.get('sort_by', 'newest')
    submission_type = request.GET.get('submission_type', '')
    year_min = request.GET.get('year_min', '')
    year_max = request.GET.get('year_max', '')
    page_number = request.GET.get('page', 1)
    page_size = request.GET.get('page_size', 9)

    base_queryset = Thesis.objects.filter(status='approved').select_related('department')
    base_queryset = get_thesis_queryset(base_queryset, include_deleted=False)

    if department_codes:
        base_queryset = base_queryset.filter(department__code__in=department_codes)

    if submission_type in ['new', 'resubmission']:
        base_queryset = base_queryset.filter(submissionType=submission_type)

    if year_min:
        base_queryset = base_queryset.filter(submitted_at__year__gte=int(year_min))
    if year_max:
        base_queryset = base_queryset.filter(submitted_at__year__lte=int(year_max))

    theses = base_queryset
    if query:
        text_filter = (
            Q(title__icontains=query) |
            Q(abstract__icontains=query) |
            Q(keywords__icontains=query) |
            Q(authors__name__icontains=query) |
            Q(adviser__icontains=query) |
            Q(department__name__icontains=query) |
            Q(department__code__icontains=query)
        )
        theses = base_queryset.filter(text_filter).distinct()

        ai_match_ids = []
        try:
            sample_qs = base_queryset.only('id', 'title', 'abstract', 'keywords').iterator(chunk_size=200)
            for thesis in sample_qs:
                tags = _get_cached_ai_tags_from_fields(thesis.id, thesis.title, thesis.abstract, thesis.keywords)
                if tags and any(lower_query in (tag or '').lower() for tag in tags):
                    ai_match_ids.append(thesis.id)
        except Exception:
            ai_match_ids = []

        if ai_match_ids:
            theses = theses | base_queryset.filter(id__in=ai_match_ids)
            theses = theses.distinct()

    if sort_by == 'newest':
        theses = theses.order_by('-submitted_at')
    elif sort_by == 'oldest':
        theses = theses.order_by('submitted_at')
    elif sort_by == 'title_asc':
        theses = theses.order_by('title')
    elif sort_by == 'title_desc':
        theses = theses.order_by('-title')

    paginator = Paginator(theses, page_size)
    try:
        page_obj = paginator.page(page_number)
    except PageNotAnInteger:
        page_obj = paginator.page(1)
    except EmptyPage:
        page_obj = paginator.page(paginator.num_pages)

    data = []
    for thesis in page_obj:
        authors = [author.name for author in thesis.authors.all()]
        tags = _get_cached_ai_tags(thesis)
        data.append({
            'id': thesis.id,
            'title': thesis.title,
            'abstract': thesis.abstract,
            'keywords': thesis.keywords,
            'aiTags': tags,
            'thesisType': 'Thesis',
            'submissionType': thesis.submissionType,
            'yearSubmitted': thesis.submitted_at.year,
            'authors': authors,
            'adviserName': thesis.adviser,
            'department': thesis.department.name if thesis.department else 'N/A',
            'departmentCode': thesis.department.code if thesis.department else 'N/A',
            'status': thesis.status,
            'submittedAt': thesis.submitted_at.strftime('%Y-%m-%d'),
            'approvedAt': thesis.approved_at.strftime('%Y-%m-%d') if thesis.approved_at else None,
            'trackingCode': thesis.tracking_code,
            'viewCount': thesis.view_count,
            'downloadCount': thesis.download_count,
            'documentUrl': f'/api/theses/{thesis.id}/document' if thesis.document_file else '',
        })

    return Response({
        'results': data,
        'count': paginator.count,
        'num_pages': paginator.num_pages,
        'current_page': page_obj.number,
        'has_next': page_obj.has_next(),
        'has_previous': page_obj.has_previous(),
    })


@api_view(['GET', 'DELETE'])
def thesis_detail(request, pk):
    """Get or delete a single thesis"""
    try:
        # Use backward-compatible query
        thesis = Thesis.objects.get(pk=pk)
        # Check if deleted (if soft delete is available)
        if is_thesis_deleted(thesis):
            return Response({'error': 'Thesis not found'}, status=404)
    except Thesis.DoesNotExist:
        return Response({'error': 'Thesis not found'}, status=404)

    if request.method == 'DELETE':
        # Only librarians can delete theses
        librarian_name = request.META.get('HTTP_X_USER', '')
        librarian_role = request.META.get('HTTP_X_USER_ROLE', '')
        librarian_id = request.META.get('HTTP_X_USER_ID', '')
        logger.info("Thesis delete requested: thesis_id=%s user_id=%s role=%s", pk, librarian_id, librarian_role)
        
        if librarian_role.lower() != 'librarian':
            return Response({'error': 'Unauthorized: Only librarians can delete theses'}, status=403)
        
        # Get password from request body
        import json
        try:
            body = json.loads(request.body)
            password = body.get('password', '')
        except:
            return Response({'error': 'Invalid request body'}, status=400)
        
        if not password:
            return Response({'error': 'Password is required'}, status=400)
        
        # Verify password using the user ID from the auth header
        from django.contrib.auth.models import User
        try:
            if not librarian_id:
                return Response({'error': 'User ID is required'}, status=401)
            
            # Find user by ID (most reliable)
            user = User.objects.filter(id=librarian_id).first()
            
            if not user:
                logger.warning("Thesis delete auth failed: user not found id=%s", librarian_id)
                return Response({'error': 'User not found'}, status=401)
            
            # Check password
            if not user.check_password(password):
                logger.warning("Thesis delete auth failed: bad password user=%s id=%s", user.username, librarian_id)
                return Response({'error': 'Incorrect password'}, status=401)

        except Exception as e:
            logger.exception("Thesis delete auth failed: %s", str(e))
            return Response({'error': 'Authentication failed'}, status=401)
        
        # Soft delete the thesis (with backward compatibility)
        from django.contrib.auth.models import User
        thesis_id = thesis.id
        thesis_title = thesis.title
        
        # Get user for deleted_by field
        deleted_by_user = None
        try:
            deleted_by_user = User.objects.get(id=librarian_id)
        except User.DoesNotExist:
            pass
        
        # Attempt soft delete (falls back to hard delete if fields don't exist)
        soft_delete_succeeded = soft_delete_thesis(thesis, deleted_by_user)
        
        if not soft_delete_succeeded:
            # Fields don't exist - perform hard delete
            # Best-effort: delete thesis-scoped files to avoid leaving orphan media.
            try:
                if getattr(thesis, 'document_file', None):
                    thesis.document_file.delete(save=False)
                if getattr(thesis, 'executive_summary_file', None):
                    thesis.executive_summary_file.delete(save=False)
                try:
                    for doc in getattr(thesis, 'generated_documents', []).all():
                        if getattr(doc, 'file', None):
                            doc.file.delete(save=False)
                except Exception:
                    pass
            except Exception as e:
                logger.warning("Thesis hard delete file cleanup failed: thesis_id=%s err=%s", thesis_id, str(e))
            thesis.delete()
        
        # Delete from Elasticsearch index if available
        try:
            from apps.search import es_service
            es_service.delete_thesis(thesis.id)
        except Exception as e:
            logger.info("Elasticsearch delete skipped/failed for thesis_id=%s: %s", thesis_id, str(e))
        
        # Log the deletion
        ActivityLog.objects.create(
            action='thesis_deleted',
            details={
                'thesis_id': thesis_id,
                'thesis_title': thesis_title,
                'deleted_by': librarian_name,
            }
        )
        
        return Response({
            'message': 'Thesis deleted successfully',
            'thesis_id': thesis_id
        }, status=200)

    # GET request
    # Get authors from relationship
    authors = [author.name for author in thesis.authors.all()]
    
    data = {
        'id': thesis.id,
        'title': thesis.title,
        'abstract': thesis.abstract,
        'keywords': thesis.keywords,
        'thesisType': 'Thesis',  # Default value since thesis_type field doesn't exist
        'yearSubmitted': thesis.submitted_at.year,  # Extract year from submitted_at
        'authors': authors,
        'adviserName': thesis.adviser,
        'department': thesis.department.name if thesis.department else 'N/A',
        'departmentCode': thesis.department.code if thesis.department else 'N/A',
        'status': thesis.status,
        'submittedAt': thesis.submitted_at.strftime('%Y-%m-%d'),
        'approvedAt': thesis.approved_at.strftime('%Y-%m-%d') if thesis.approved_at else None,
        'trackingCode': thesis.tracking_code,
        'viewCount': thesis.view_count,
        'downloadCount': thesis.download_count,
        'submissionType': thesis.submissionType,
    }
    return Response(data)


@api_view(['GET'])
def check_soft_delete_status(request):
    """Check if soft delete feature is enabled - Librarian/Admin only"""
    user_role = request.META.get('HTTP_X_USER_ROLE', '')
    
    if user_role.lower() not in ['librarian', 'admin']:
        return Response({'error': 'Unauthorized'}, status=403)
    
    is_enabled = has_deleted_fields()
    
    return Response({
        'enabled': is_enabled,
        'message': 'Soft delete feature is enabled' if is_enabled else 'Soft delete feature is not enabled. Run migrations to enable.',
        'migration_command': 'python manage.py migrate' if not is_enabled else None
    })


@api_view(['GET'])
def deleted_theses_list(request):
    """List all deleted theses (soft-deleted) - Librarian only"""
    librarian_role = request.META.get('HTTP_X_USER_ROLE', '')
    
    if librarian_role.lower() != 'librarian':
        return Response({'error': 'Unauthorized: Only librarians can view deleted theses'}, status=403)
    
    # Check if soft delete is available
    if not has_deleted_fields():
        return Response({
            'results': [],
            'count': 0,
            'num_pages': 1,
            'current_page': 1,
            'has_next': False,
            'has_previous': False,
            'message': 'Soft delete feature is not yet enabled. Please run database migrations to enable this feature.'
        })
    
    # Get query parameters
    query = request.GET.get('q', '')
    page_number = request.GET.get('page', 1)
    page_size = request.GET.get('page_size', 20)
    
    # Get all soft-deleted theses
    try:
        theses = Thesis.objects.filter(deleted_at__isnull=False).select_related('department', 'deleted_by').prefetch_related('authors')
    except (FieldError, AttributeError):
        # Fields don't exist - return empty result
        return Response({
            'results': [],
            'count': 0,
            'num_pages': 1,
            'current_page': 1,
            'has_next': False,
            'has_previous': False,
        })
    
    # Search filter
    if query:
        theses = theses.filter(
            Q(title__icontains=query) |
            Q(abstract__icontains=query) |
            Q(keywords__icontains=query) |
            Q(authors__name__icontains=query) |
            Q(adviser__icontains=query) |
            Q(tracking_code__icontains=query)
        ).distinct()
    
    # Order by most recently deleted first
    theses = theses.order_by('-deleted_at')
    
    # Pagination
    paginator = Paginator(theses, page_size)
    try:
        page_obj = paginator.page(page_number)
    except PageNotAnInteger:
        page_obj = paginator.page(1)
    except EmptyPage:
        page_obj = paginator.page(paginator.num_pages)
    
    data = []
    for thesis in page_obj:
        authors = [author.name for author in thesis.authors.all()]
        
        data.append({
            'id': thesis.id,
            'title': thesis.title,
            'abstract': thesis.abstract[:200] + '...' if len(thesis.abstract) > 200 else thesis.abstract,
            'keywords': thesis.keywords,
            'authors': authors,
            'adviserName': thesis.adviser,
            'department': thesis.department.name if thesis.department else 'N/A',
            'departmentCode': thesis.department.code if thesis.department else 'N/A',
            'status': thesis.status,
            'submittedAt': thesis.submitted_at.strftime('%Y-%m-%d') if thesis.submitted_at else None,
            'approvedAt': thesis.approved_at.strftime('%Y-%m-%d') if thesis.approved_at else None,
            'trackingCode': thesis.tracking_code,
            'viewCount': thesis.view_count,
            'downloadCount': thesis.download_count,
            'submissionType': thesis.submissionType,
            'deletedAt': thesis.deleted_at.strftime('%Y-%m-%d %H:%M:%S') if thesis.deleted_at else None,
            'deletedBy': thesis.deleted_by.username if thesis.deleted_by else 'Unknown',
            'deletedByName': thesis.deleted_by.get_full_name() if thesis.deleted_by and thesis.deleted_by.get_full_name() else (thesis.deleted_by.username if thesis.deleted_by else 'Unknown'),
        })
    
    return Response({
        'results': data,
        'count': paginator.count,
        'num_pages': paginator.num_pages,
        'current_page': page_obj.number,
        'has_next': page_obj.has_next(),
        'has_previous': page_obj.has_previous(),
    })


@api_view(['POST'])
def recover_thesis(request, pk):
    """Recover a soft-deleted thesis - Librarian only"""
    librarian_role = request.META.get('HTTP_X_USER_ROLE', '')
    librarian_name = request.META.get('HTTP_X_USER', '')
    librarian_id = request.META.get('HTTP_X_USER_ID', '')
    
    if librarian_role.lower() != 'librarian':
        return Response({'error': 'Unauthorized: Only librarians can recover theses'}, status=403)
    
    # Check if soft delete is available
    if not has_deleted_fields():
        return Response({
            'error': 'Soft delete feature is not yet enabled. Please run database migrations to enable this feature.'
        }, status=400)
    
    try:
        # Get the thesis including deleted ones
        thesis = Thesis.objects.get(pk=pk)
    except Thesis.DoesNotExist:
        return Response({'error': 'Thesis not found'}, status=404)
    
    # Check if thesis is actually deleted
    if not is_thesis_deleted(thesis):
        return Response({'error': 'Thesis is not deleted'}, status=400)
    
    # Recover the thesis
    if not recover_thesis_util(thesis):
        return Response({
            'error': 'Failed to recover thesis. Soft delete feature may not be enabled.'
        }, status=500)
    
    # Re-index in Elasticsearch if available
    try:
        from apps.search import es_service
        es_service.index_thesis(thesis.id)
    except Exception as e:
        logger.info(f"Error re-indexing thesis in Elasticsearch: {e}")
    
    # Log the recovery
    ActivityLog.objects.create(
        action='thesis_recovered',
        details={
            'thesis_id': thesis.id,
            'thesis_title': thesis.title,
            'recovered_by': librarian_name,
        }
    )
    
    return Response({
        'message': 'Thesis recovered successfully',
        'thesis_id': thesis.id,
        'thesis_title': thesis.title
    }, status=200)


@api_view(['GET'])
def thesis_track(request):
    """Track thesis submission status by tracking code.

    Query params:
      - code: tracking code string (case-insensitive)

    Returns 404 if not found.
    """
    code = (request.GET.get('code') or '').strip()
    if not code:
        return Response({'error': 'code is required'}, status=400)
    try:
        thesis = Thesis.objects.get(tracking_code__iexact=code)
        # Check if deleted (if soft delete is available)
        if is_thesis_deleted(thesis):
            return Response({'error': 'not_found'}, status=404)
    except Thesis.DoesNotExist:
        return Response({'error': 'not_found'}, status=404)

    # Try to retrieve the latest rejection reason from ActivityLog (details JSON)
    rejection_reason = ''
    try:
        last_reject_log = ActivityLog.objects.filter(
            action='thesis_rejected',
            details__trackingCode=thesis.tracking_code
        ).order_by('-timestamp').first()
        if last_reject_log:
            rejection_reason = (last_reject_log.details or {}).get('reason', '')
    except Exception:
        rejection_reason = ''

    data = {
        'trackingCode': thesis.tracking_code,
        'status': thesis.status,
        'title': thesis.title,
        'rejectionReason': rejection_reason,
        'submittedAt': thesis.submitted_at.strftime('%Y-%m-%d'),
        'approvedAt': thesis.approved_at.strftime('%Y-%m-%d') if thesis.approved_at else None,
    }
    return Response(data)


@api_view(['POST'])
def submit_thesis(request):
    """Submit a thesis with metadata and PDF upload.

    Accepts multipart/form-data. Authors should be sent as a JSON array in the
    `authors` field. Department may be provided as `department` (name),
    `department_code` (code), or `department_id` (id).
    """
    try:
        from apps.pdf_utils import validate_pdf_file, get_file_size_mb
        import json
        
        data = request.POST
        files = request.FILES

        # File required
        uploaded = files.get('file')
        if not uploaded:
            return Response({'error': 'PDF file is required'}, status=400)

        # Basic required metadata
        if not data.get('title'):
            return Response({'error': 'title is required'}, status=400)
        if not data.get('abstract'):
            return Response({'error': 'abstract is required'}, status=400)
        
        # Validate abstract word count (maximum 300 words)
        abstract = data.get('abstract', '').strip()
        abstract_word_count = len(abstract.split()) if abstract else 0
        if abstract_word_count > 300:
            return Response({
                'error': f'Abstract must not exceed 300 words. Current: {abstract_word_count} words'
            }, status=400)
        
        # Check if adviser is required based on user role
        uploader_role = 'guest'
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            try:
                if hasattr(request.user, 'userprofile') and request.user.userprofile.role in ['librarian', 'admin']:
                    uploader_role = request.user.userprofile.role
                elif request.user.is_staff or request.user.is_superuser:
                    uploader_role = 'admin'
            except Exception:
                pass
        elif request.META.get('HTTP_X_USER_ROLE') in ['librarian', 'admin']:
            uploader_role = request.META.get('HTTP_X_USER_ROLE')
        
        # Adviser is required for guest/student uploads, optional for librarian/admin
        if uploader_role == 'guest' and not data.get('adviser'):
            return Response({'error': 'adviser is required'}, status=400)

        # Parse authors JSON from FormData
        raw_authors = data.get('authors', '[]')
        try:
            authors_data = json.loads(raw_authors) if isinstance(raw_authors, str) else raw_authors
        except Exception:
            return Response({'error': 'Invalid authors payload. Expected JSON array.'}, status=400)
        if not isinstance(authors_data, list):
            return Response({'error': 'Authors must be an array'}, status=400)
        authors_data = [a.strip() for a in authors_data if isinstance(a, str) and a.strip()]
        if len(authors_data) == 0:
            return Response({'error': 'At least one author is required'}, status=400)
        if len(authors_data) > 10:
            return Response({'error': 'Maximum 10 authors allowed per thesis'}, status=400)

        # Validate PDF file
        try:
            from apps.pdf_utils import validate_pdf_with_feedback
            is_valid, feedback = validate_pdf_with_feedback(uploaded)
            if not is_valid:
                return Response({'error': 'PDF Validation Failed', 'message': feedback, 'fileSize': get_file_size_mb(uploaded), 'fileName': uploaded.name}, status=400)
        except ValidationError:
            return Response({'error': 'Invalid PDF file', 'message': '❌ This is not a valid PDF file. Please upload a proper PDF document.', 'fileSize': get_file_size_mb(uploaded), 'fileName': uploaded.name}, status=400)

        # Resolve department by id -> code -> name, fallback to first
        department = None
        dept_id = data.get('department_id')
        dept_code = data.get('department_code')
        dept_name = data.get('department')
        if dept_id:
            department = Department.objects.filter(id=dept_id).first()
        if not department and dept_code:
            department = Department.objects.filter(code__iexact=dept_code).first()
        if not department and dept_name:
            department = Department.objects.filter(name__iexact=dept_name).first() or Department.objects.filter(name__icontains=dept_name).first()
        if not department:
            department = Department.objects.first()

        # Check for duplicate thesis before creating
        title = data.get('title', '').strip()
        adviser = data.get('adviser', '').strip()
        
        # Check for exact title match across ALL departments
        existing_by_title = Thesis.objects.filter(
            title__iexact=title
        ).exclude(status='rejected')  # Allow resubmission of rejected theses
        
        if existing_by_title.exists():
            existing_thesis = existing_by_title.first()
            return Response({
                'error': 'Duplicate thesis detected',
                'message': f'A thesis with the title "{title}" already exists in the system.',
                'duplicate_info': {
                    'existing_id': existing_thesis.id,
                    'existing_tracking_code': existing_thesis.tracking_code,
                    'existing_status': existing_thesis.status,
                    'existing_submitted_at': existing_thesis.submitted_at.isoformat(),
                    'existing_authors': [author.name for author in existing_thesis.authors.all()],
                    'existing_department': existing_thesis.department.name if existing_thesis.department else 'Unknown'
                }
            }, status=409)  # 409 Conflict
        
        
        if not department:
            return Response({'error': 'No departments available. Please contact administrator.'}, status=500)

        # Enhanced file storage with validation and error handling
        from django.conf import settings
        from django.core.files.base import File
        import hashlib
        
        # Generate unique filename to prevent overwrites
        file_hash = hashlib.md5(f"{uploaded.name}{timezone.now().isoformat()}".encode()).hexdigest()[:8]
        safe_filename = f"{timezone.now().strftime('%Y%m%d_%H%M%S')}_{file_hash}_{uploaded.name}"
        file_path = f"theses/{timezone.now().strftime('%Y/%m/%d')}/{safe_filename}"
        
        # Validate file exists and has content
        if not uploaded or uploaded.size == 0:
            return Response({'error': 'Invalid or empty file'}, status=400)
        
        # Ensure directory exists
        full_dir = os.path.join(settings.MEDIA_ROOT, f"theses/{timezone.now().strftime('%Y/%m/%d')}")
        os.makedirs(full_dir, exist_ok=True)
        
        # Save with full path validation
        try:
            saved_path = default_storage.save(file_path, uploaded)
            
            # Verify file was actually saved
            full_file_path = os.path.join(settings.MEDIA_ROOT, saved_path)
            if not os.path.exists(full_file_path):
                raise Exception(f"File not found after save: {full_file_path}")
            
            file_size = os.path.getsize(full_file_path)
            if file_size == 0:
                raise Exception("Saved file is empty")
            
            logger.info(f"File saved successfully: {full_file_path} ({file_size} bytes)")
            
            # Create backup immediately after successful save
            try:
                backup_dir = os.path.join(settings.MEDIA_ROOT, 'backups', 'theses')
                os.makedirs(backup_dir, exist_ok=True)
                backup_filename = f"thesis_{timezone.now().strftime('%Y%m%d_%H%M%S')}_{file_hash}_{os.path.basename(uploaded.name)}"
                backup_path = os.path.join(backup_dir, backup_filename)
                import shutil
                shutil.copy2(full_file_path, backup_path)
                logger.info(f"Backup created: {backup_path}")
            except Exception as backup_error:
                logger.warning(f"Backup creation warning: {str(backup_error)}")
                # Don't fail upload if backup fails
            
            file_path = saved_path
        except Exception as save_error:
            logger.error(f"File save error: {str(save_error)}")
            return Response({'error': f'Failed to save file: {str(save_error)}'}, status=500)
        
        # Handle executive summary file with same validation
        executive_summary_file = files.get('executive_summary')
        executive_summary_path = None
        if executive_summary_file:
            try:
                summary_hash = hashlib.md5(f"{executive_summary_file.name}{timezone.now().isoformat()}".encode()).hexdigest()[:8]
                safe_summary_name = f"{timezone.now().strftime('%Y%m%d_%H%M%S')}_{summary_hash}_{executive_summary_file.name}"
                summary_path = f"executive_summaries/{timezone.now().strftime('%Y/%m/%d')}/{safe_summary_name}"
                
                # Ensure directory exists
                summary_dir = os.path.join(settings.MEDIA_ROOT, f"executive_summaries/{timezone.now().strftime('%Y/%m/%d')}")
                os.makedirs(summary_dir, exist_ok=True)
                
                executive_summary_path = default_storage.save(summary_path, executive_summary_file)
                
                # Verify
                full_summary_path = os.path.join(settings.MEDIA_ROOT, executive_summary_path)
                if os.path.exists(full_summary_path):
                    logger.info(f"Executive summary saved: {full_summary_path}")
                    
                    # Create backup immediately after successful save
                    try:
                        backup_dir = os.path.join(settings.MEDIA_ROOT, 'backups', 'executive_summaries')
                        os.makedirs(backup_dir, exist_ok=True)
                        backup_filename = f"summary_{timezone.now().strftime('%Y%m%d_%H%M%S')}_{summary_hash}_{os.path.basename(executive_summary_file.name)}"
                        backup_path = os.path.join(backup_dir, backup_filename)
                        import shutil
                        shutil.copy2(full_summary_path, backup_path)
                        logger.info(f"Executive summary backup created: {backup_path}")
                    except Exception as backup_error:
                        logger.warning(f"Executive summary backup creation warning: {str(backup_error)}")
                        # Don't fail upload if backup fails
                else:
                    logger.warning(f"Executive summary path not verified: {full_summary_path}")
            except Exception as summary_error:
                logger.warning(f"Executive summary save warning: {str(summary_error)}")
                # Non-critical, continue without executive summary

        # Normalize author names and create records
        def normalize_author(name: str) -> str:
            n = name.strip().title()
            if len(n) < 2 or len(n) > 100:
                raise ValueError(f'Invalid author name: {name}')
            return n
        authors_to_add = []
        for a in authors_data:
            n = normalize_author(a)
            author, _ = Author.objects.get_or_create(name=n, defaults={'email': ''})
            authors_to_add.append(author)

        # Determine if uploader is librarian/admin to auto-approve
        uploader_role = 'guest'
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            try:
                if hasattr(request.user, 'userprofile') and request.user.userprofile.role in ['librarian', 'admin']:
                    uploader_role = request.user.userprofile.role
                elif request.user.is_staff or request.user.is_superuser:
                    uploader_role = 'admin'
            except Exception:
                pass
        elif request.META.get('HTTP_X_USER_ROLE') in ['librarian', 'admin']:
            uploader_role = request.META.get('HTTP_X_USER_ROLE')

        auto_approve = uploader_role in ['librarian', 'admin']

        # Get absolute paths for permanent storage with verification
        document_absolute_path = os.path.abspath(os.path.join(settings.MEDIA_ROOT, file_path))
        
        # CRITICAL: Verify document file exists before saving to database
        if not os.path.exists(document_absolute_path):
            return Response({'error': f'Document file not found after save: {document_absolute_path}'}, status=500)
        
        # Verify file is not empty
        doc_size = os.path.getsize(document_absolute_path)
        if doc_size == 0:
            return Response({'error': 'Saved document file is empty'}, status=500)
        
        executive_summary_absolute = None
        if executive_summary_path:
            executive_summary_absolute = os.path.abspath(os.path.join(settings.MEDIA_ROOT, executive_summary_path))
            # Verify executive summary exists if provided
            if not os.path.exists(executive_summary_absolute):
                logger.warning(f"Warning: Executive summary path not found: {executive_summary_absolute}")
                # Don't fail, but log warning
            else:
                summary_size = os.path.getsize(executive_summary_absolute)
                if summary_size == 0:
                    logger.warning("Warning: Executive summary file is empty")
        
        # Create thesis with both relative and absolute paths
        thesis = Thesis.objects.create(
            title=data.get('title', ''),
            abstract=abstract,
            keywords=data.get('keywords', ''),
            adviser=data.get('adviser', ''),
            submissionType=data.get('submissionType', 'new'),
            department=department,
            status='approved' if auto_approve else 'pending',
            tracking_code=f"THS-{timezone.now().strftime('%Y')}-{random.randint(10000, 99999)}",
            document_file=file_path,
            document_file_absolute_path=document_absolute_path,
            executive_summary_file=executive_summary_path,
            executive_summary_absolute_path=executive_summary_absolute,
        )
        
        # Post-save verification: Double-check absolute paths are correct
        thesis.refresh_from_db()
        if thesis.document_file_absolute_path != document_absolute_path:
            thesis.document_file_absolute_path = document_absolute_path
            thesis.save(update_fields=['document_file_absolute_path'])
            logger.info("Corrected document absolute path after save")
        
        if executive_summary_absolute and thesis.executive_summary_absolute_path != executive_summary_absolute:
            thesis.executive_summary_absolute_path = executive_summary_absolute
            thesis.save(update_fields=['executive_summary_absolute_path'])
            logger.info("Corrected executive summary absolute path after save")
        
        # Final verification: Ensure files still exist
        if not os.path.exists(document_absolute_path):
            logger.error("CRITICAL: Document file disappeared after database save!")
            return Response({'error': 'File verification failed after save'}, status=500)
        
        # Log file verification details (no print to avoid encoding issues on Windows)
        logger.info("Thesis created with verified paths (thesis_id=%s).", thesis.id)
        logger.debug("   - Relative: %s", file_path)
        logger.debug("   - Absolute: %s", document_absolute_path)
        logger.debug("   - File exists: %s", os.path.exists(document_absolute_path))
        logger.debug("   - File size: %s bytes", doc_size)
        if executive_summary_absolute:
            logger.debug("   - Executive summary absolute: %s", executive_summary_absolute)
            logger.debug("   - Executive summary exists: %s", os.path.exists(executive_summary_absolute))
        for author in authors_to_add:
            thesis.authors.add(author)

        # If auto-approved, stamp approved_at now
        if auto_approve:
            thesis.approved_at = timezone.now()
            thesis.save(update_fields=['approved_at'])

        # Post-save file verification and backup
        from apps.file_management import verify_and_log_file_save, FileIntegrityManager
        
        try:
            # Verify file was saved correctly
            file_verified = verify_and_log_file_save(thesis)
            
            if not file_verified:
                logger.warning(f"File verification failed for thesis {thesis.id}, but thesis was created")
        except Exception as verify_error:
            logger.error(f"File verification error: {str(verify_error)}")
        
        # Activity log (best-effort)
        user_name = 'Guest User'
        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
            user_name = request.user.get_full_name() or request.user.username
        elif request.META.get('HTTP_X_USER'):
            user_name = request.META.get('HTTP_X_USER')
        
        # Create better description
        action = 'thesis_approved' if auto_approve else 'thesis_submitted'
        if auto_approve:
            description = f"Librarian {user_name} auto-approved thesis: {thesis.title}"
        else:
            description = f"Student {user_name} submitted thesis: {thesis.title}"
        
        ActivityLog.objects.create(
            user=request.user if getattr(request, 'user', None) and request.user.is_authenticated else None,
            action=action,
            description=description,
            details={
                'title': thesis.title, 
                'trackingCode': thesis.tracking_code, 
                'actor': user_name, 
                'autoApproved': auto_approve,
                'department': thesis.department.name if thesis.department else 'Unknown',
                'file_path': file_path,
                'file_size': os.path.getsize(os.path.join(settings.MEDIA_ROOT, file_path)) if os.path.exists(os.path.join(settings.MEDIA_ROOT, file_path)) else 0
            }
        )

        return Response({
            'id': thesis.id, 
            'trackingCode': thesis.tracking_code, 
            'status': thesis.status, 
            'message': '✅ Thesis submitted successfully.' + (' Auto-approved.' if auto_approve else ''),
            'file_verified': file_verified if 'file_verified' in locals() else True
        }, status=201)
    except Exception as e:
        import traceback
        logger.error(f"Submit thesis error: {str(e)}")
        logger.error(f"Traceback: {traceback.format_exc()}" )
        return Response({'error': f'Server error: {str(e)}'}, status=500)


@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
def extract_thesis_fields(request):
    """
    Upload a PDF (manuscript or executive summary) and return extracted fields for auto-fill:
    { authors, authors_list, title, abstract, adviser, department_code }

    Rules:
    - Do not fabricate values; return empty strings when missing/uncertain.
    - Abstract extracted only if ABSTRACT heading exists; trimmed to 300 words max.
    - Title returned in ALL CAPS if confidently identified.
    - Authors returned in UPPERCASE if confidently identified.
    - Adviser returned in ALL CAPS only if explicitly labeled "Adviser" and confidently identified.
    - Department auto-selected only if the PDF clearly matches exactly one known department code.
    """
    try:
        pdf = request.FILES.get('pdf') or request.FILES.get('file') or request.FILES.get('executive_summary')
        if not pdf:
            return Response({'error': 'Missing file', 'message': 'No PDF file provided.'}, status=400)

        name = getattr(pdf, 'name', '') or ''
        if name and not name.lower().endswith('.pdf'):
            return Response({'error': 'Invalid file', 'message': 'Only PDF files are supported.'}, status=400)

        from apps.pdf_metadata_extraction import extract_thesis_fields_from_pdf

        debug = (request.META.get('HTTP_X_DEBUG_EXTRACT') == '1') or (request.GET.get('debug') == '1')
        fields = extract_thesis_fields_from_pdf(pdf, max_pages=10, debug=debug)
        return Response(fields.as_dict(), status=200)
    except Exception as e:
        return Response({'error': 'Extraction failed', 'message': str(e)}, status=500)


@api_view(['GET'])
def get_departments(request):
    """Get a list of all departments"""
    departments = Department.objects.all().order_by('name')
    data = []
    for dept in departments:
        data.append({
            'id': dept.id,
            'name': dept.name,
            'code': dept.code,
        })
    return Response(data)


@api_view(['GET'])
@require_librarian_auth
def analytics_thesis_usage_monthly(request):
    """
    Get monthly thesis usage analytics per department, per gender, per day
    Returns data in format matching Image 3: Use of Thesis for the Month
    """
    try:
        from django.db.models import Count, Q, Sum
        from calendar import monthrange
        
        # Get month and year from query params (default to current month)
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        
        # Calculate date range
        month_start = timezone.make_aware(datetime(year, month, 1))
        days_in_month = monthrange(year, month)[1]
        month_end = month_start + timedelta(days=days_in_month)
        
        # Get all departments
        departments = Department.objects.all().order_by('code')
        dept_codes = ['CET', 'CAS', 'CICS', 'CABE', 'CTE']
        
        # Initialize daily data structure
        daily_data = {}
        for dept_code in dept_codes:
            daily_data[dept_code] = {day: 0 for day in range(1, days_in_month + 1)}
        
        # Add Faculty/Employee and Outside Researcher rows
        daily_data['FACULTY/EMPLOYEE'] = {day: 0 for day in range(1, days_in_month + 1)}
        daily_data['OUTSIDE RESEARCHER'] = {day: 0 for day in range(1, days_in_month + 1)}
        
        # Query thesis views for the month
        # All ThesisView records are created when users access theses via AccessModal
        # Use prefetch_related and select_related for optimal performance
        views = ThesisView.objects.filter(
            viewed_at__gte=month_start,
            viewed_at__lt=month_end
        ).select_related('thesis', 'thesis__department', 'department', 'user').prefetch_related('thesis__authors')
        
        # Process views by department and day
        # Daily usage counts thesis views per day (not unique users per day)
        # Each ThesisView record represents one thesis access via AccessModal
        for view in views:
            day = view.viewed_at.day
            
            # Determine department based on thesis department (which department's thesis was viewed)
            # For Faculty/Outside Researcher, use their category instead
            if view.category == 'Faculty':
                dept_key = 'FACULTY/EMPLOYEE'
            elif view.category == 'Outside Researcher':
                dept_key = 'OUTSIDE RESEARCHER'
            elif view.thesis and view.thesis.department:
                dept_code = view.thesis.department.code
                if dept_code in dept_codes:
                    dept_key = dept_code
                else:
                    continue  # Skip unknown departments
            else:
                continue  # Skip views without department
            
            if dept_key in daily_data:
                daily_data[dept_key][day] = daily_data[dept_key].get(day, 0) + 1
        
        # Calculate subtotals
        result_data = []
        overall_total = {day: 0 for day in range(1, days_in_month + 1)}
        
        for dept_key in dept_codes + ['FACULTY/EMPLOYEE', 'OUTSIDE RESEARCHER']:
            dept_data = daily_data.get(dept_key, {})
            subtotal = sum(dept_data.values())
            
            row = {
                'department': dept_key,
                'daily_counts': [dept_data.get(day, 0) for day in range(1, days_in_month + 1)],
                'subtotal': subtotal
            }
            result_data.append(row)
            
            # Add to overall total
            for day in range(1, days_in_month + 1):
                overall_total[day] += dept_data.get(day, 0)
        
        # Add overall total row
        result_data.append({
            'department': 'OVERALL TOTAL',
            'daily_counts': [overall_total.get(day, 0) for day in range(1, days_in_month + 1)],
            'subtotal': sum(overall_total.values())
        })
        
        # Gender breakdown - count unique users (not just view counts)
        # Count unique male users (from ThesisView records created via AccessModal)
        male_authenticated = views.filter(gender='Male', user__isnull=False).values('user').distinct().count()
        male_guests = views.filter(gender='Male', user__isnull=True).exclude(guest_identifier__isnull=True).exclude(guest_identifier='').values('guest_identifier').distinct().count()
        male_users = male_authenticated + male_guests
        
        # Count unique female users (from ThesisView records created via AccessModal)
        female_authenticated = views.filter(gender='Female', user__isnull=False).values('user').distinct().count()
        female_guests = views.filter(gender='Female', user__isnull=True).exclude(guest_identifier__isnull=True).exclude(guest_identifier='').values('guest_identifier').distinct().count()
        female_users = female_authenticated + female_guests
        
        # Calculate total unique users for the month (all views, regardless of gender)
        # This counts unique users who accessed theses via AccessModal
        # We'll recalculate this at the end to ensure it matches the sum of all categories
        total_unique_authenticated = views.filter(user__isnull=False).values('user').distinct().count()
        total_unique_guests = views.filter(user__isnull=True).exclude(guest_identifier__isnull=True).exclude(guest_identifier='').values('guest_identifier').distinct().count()
        total_unique_users_initial = total_unique_authenticated + total_unique_guests
        
        # Course display name mapping for reports
        COURSE_DISPLAY_NAMES = {
            'BS Information Technology': 'BSIT',
            'BSBA Major in Human Resource Management': 'BSBA HRM',
            'BSBA Major in Marketing Management': 'BSBA MM',
            'BSBA Major Operations Management': 'BSBA OM',
            'Bachelor of Science in Management Accounting': 'BS MA',
            'Bachelor in Public Administration': 'BS PA',
            'BSED Major in English': 'BSED English',
            'BSED Major in Mathematics': 'BSED Mathematics',
            'BSED Major in Science': 'BSED Science',
            'BA Communication': 'BA COMM',
            'BS Psychology': 'BS PSY',
            'Bachelor of Computer Engineering Technology': 'BCET',
            'Bachelor of Electrical Engineering Technology': 'BIT ELT',
            'Bachelor of Electronics Engineering Technology': 'BIT ELX',
            'Bachelor of Instrumentation & Control': 'BIT I&C',
        }
        
        # Course specialization mapping for BSIT
        COURSE_SPECIALIZATION_MAPPING = {
            'Business Analytics': 'BSIT BA',
            'Network Technology': 'BSIT NT',
            'Service Management': 'BSIT SM',
        }
        
        # Calculate unique users by department
        # Note: This counts users who viewed theses from each department (thesis department, not viewer department)
        user_counts_by_dept = {}
        
        # Count unique users per department (using user or guest_identifier)
        for dept_key in dept_codes + ['FACULTY/EMPLOYEE', 'OUTSIDE RESEARCHER']:
            dept_views = views
            if dept_key == 'FACULTY/EMPLOYEE':
                dept_views = views.filter(category='Faculty')
            elif dept_key == 'OUTSIDE RESEARCHER':
                dept_views = views.filter(category='Outside Researcher')
            else:
                # Filter by thesis department (which department's theses were viewed)
                dept_views = views.filter(thesis__department__code=dept_key)
            
            # Count unique users (authenticated users + unique guest identifiers)
            # These are users from AccessModal who viewed theses
            unique_users = dept_views.filter(user__isnull=False).values('user').distinct().count()
            unique_guests = dept_views.filter(user__isnull=True).exclude(guest_identifier__isnull=True).exclude(guest_identifier='').values('guest_identifier').distinct().count()
            user_counts_by_dept[dept_key] = unique_users + unique_guests
        
        # Calculate course/program breakdown with user counts
        # This counts ACTIVE guest sessions per course (real-time data)
        try:
            from apps.course_mapping import DEPARTMENT_COURSE_MAPPING, get_courses_for_department
            from apps.models import GuestSessionInfo
        except ImportError as e:
            logger.error(f'Failed to import course_mapping or GuestSessionInfo: {e}')
            logger.error(f'[ANALYTICS ERROR] Failed to import course_mapping or GuestSessionInfo: {e}')
            # Use empty mapping as fallback
            DEPARTMENT_COURSE_MAPPING = {}
            def get_courses_for_department(dept_code):
                return []
            GuestSessionInfo = None
        
        # Initialize course_counts - will count active guest sessions by course
        course_counts = {}
        
        # Get all ACTIVE guest sessions (expires_at > now())
        # This provides real-time count of currently logged-in users
        try:
            if GuestSessionInfo:
                now = timezone.now()
                active_sessions = GuestSessionInfo.objects.filter(
                    expires_at__gt=now
                ).exclude(course__isnull=True).exclude(course='')
                
                # Group by course and count unique active sessions
                for session in active_sessions.only('session_id', 'course', 'category'):
                    try:
                        course_name = session.course.strip() if session.course else None
                        if not course_name:
                            continue
                        
                        # Count each unique session_id (each active user)
                        if course_name not in course_counts:
                            course_counts[course_name] = set()
                        course_counts[course_name].add(session.session_id)
                    except Exception as e:
                        logger.warning(f'Error processing active session: {e}')
                        continue  # Skip this session and continue
            else:
                logger.warning('[ANALYTICS] GuestSessionInfo model not available, using empty course_counts')
        except Exception as e:
            logger.error(f'Error processing active guest sessions: {e}')
            logger.error(f'[ANALYTICS ERROR] Error processing active guest sessions: {e}')
            # Continue with empty course_counts
        
        # Initialize course_breakdown
        course_breakdown = []
        
        # Get all courses from course mapping and create breakdown (include all courses, even with 0 users)
        try:
            all_courses_list = []
            if DEPARTMENT_COURSE_MAPPING:
                for dept_code, courses in DEPARTMENT_COURSE_MAPPING.items():
                    if courses:
                        for course_name in courses:
                            if course_name not in all_courses_list:
                                all_courses_list.append(course_name)
            
            # Build course breakdown with all courses
            for course_name in all_courses_list:
                try:
                    user_set = course_counts.get(course_name, set())
                    display_name = COURSE_DISPLAY_NAMES.get(course_name, course_name)
                    
                    # Handle BSIT specializations - check if course contains specialization
                    # For now, we'll use the base course name
                    course_breakdown.append({
                        'course': course_name,
                        'display_name': display_name,
                        'user_count': len(user_set)
                    })
                except Exception as e:
                    logger.warning(f'Error processing course {course_name}: {e}')
                    continue
        except Exception as e:
            logger.error(f'Error building course breakdown: {e}')
            # Continue with empty course_breakdown - will be populated with faculty/outside later
        
        # Add Faculty/Non-Teaching and Outside Researcher to course breakdown
        # Count ACTIVE guest sessions for these categories (real-time data)
        faculty_total = 0
        outside_total = 0
        
        try:
            if GuestSessionInfo:
                now = timezone.now()
                # Count active Faculty sessions
                faculty_sessions = GuestSessionInfo.objects.filter(
                    category='Faculty',
                    expires_at__gt=now
                ).values('session_id').distinct()
                faculty_total = faculty_sessions.count()
                
                # Count active Outside Researcher sessions
                outside_sessions = GuestSessionInfo.objects.filter(
                    category='Outside Researcher',
                    expires_at__gt=now
                ).values('session_id').distinct()
                outside_total = outside_sessions.count()
        except Exception as e:
            logger.error(f'Error counting active faculty/outside researcher sessions: {e}')
            logger.error(f'[ANALYTICS ERROR] Error counting active faculty/outside researcher sessions: {e}')
        
        # Recalculate total unique users as the sum of all active guest sessions from all categories
        # This ensures accuracy - total = sum of all course users + faculty + outside researcher
        # Collect all unique active session identifiers
        all_unique_session_ids = set()
        
        try:
            # Add active sessions from course breakdown (students)
            for course_name, session_set in course_counts.items():
                if session_set:  # Check if set is not empty
                    all_unique_session_ids.update(session_set)
            
            # Add active faculty sessions
            try:
                if GuestSessionInfo:
                    now = timezone.now()
                    faculty_active = GuestSessionInfo.objects.filter(
                        category='Faculty',
                        expires_at__gt=now
                    ).values_list('session_id', flat=True)
                    all_unique_session_ids.update(faculty_active)
            except Exception as e:
                logger.warning(f'Error processing active faculty sessions: {e}')
            
            # Add active outside researcher sessions
            try:
                if GuestSessionInfo:
                    now = timezone.now()
                    outside_active = GuestSessionInfo.objects.filter(
                        category='Outside Researcher',
                        expires_at__gt=now
                    ).values_list('session_id', flat=True)
                    all_unique_session_ids.update(outside_active)
            except Exception as e:
                logger.warning(f'Error processing active outside researcher sessions: {e}')
            
            # Total unique users is the count of all unique active session identifiers
            total_unique_users = len(all_unique_session_ids)
            
            # Fallback: calculate from course breakdown if set is empty
            if total_unique_users == 0:
                # Sum all course counts + faculty + outside
                course_total = sum(len(session_set) for session_set in course_counts.values())
                total_unique_users = course_total + faculty_total + outside_total
                if total_unique_users > 0:
                    logger.info(f'[ANALYTICS] Calculated total_unique_users from course breakdown: {total_unique_users}')
        except Exception as e:
            logger.error(f'Error calculating total unique users: {e}')
            # Fallback: calculate from course breakdown
            try:
                course_total = sum(len(session_set) for session_set in course_counts.values())
                total_unique_users = course_total + faculty_total + outside_total
            except:
                total_unique_users = 0
        
        # Add Faculty/Non-Teaching
        course_breakdown.append({
            'course': 'Faculty/Non-Teaching',
            'display_name': 'Faculty/Non-Teaching',
            'user_count': faculty_total
        })
        
        # Add Outside Researcher
        course_breakdown.append({
            'course': 'Outside Researcher',
            'display_name': 'Outside Researcher',
            'user_count': outside_total
        })
        
        # Sort: courses first (by user count descending), then Faculty/Non-Teaching, then Outside Researcher
        # Separate courses from special categories
        regular_courses = []
        faculty_item = None
        outside_item = None
        
        for item in course_breakdown:
            if item['display_name'] == 'Faculty/Non-Teaching':
                faculty_item = item
            elif item['display_name'] == 'Outside Researcher':
                outside_item = item
            else:
                regular_courses.append(item)
        
        # Sort regular courses by user count descending
        regular_courses.sort(key=lambda x: (x['user_count'], x['display_name']), reverse=True)
        
        # Rebuild course_breakdown: courses first, then Faculty/Non-Teaching, then Outside Researcher
        course_breakdown = regular_courses.copy()
        if faculty_item:
            course_breakdown.append(faculty_item)
        if outside_item:
            course_breakdown.append(outside_item)
        
        # Get department breakdown with courses - map courses to departments using course_mapping
        dept_course_breakdown = {}
        try:
            for dept_code in dept_codes:
                try:
                    dept_courses_list = get_courses_for_department(dept_code) if 'get_courses_for_department' in locals() else []
                    course_list = []
                    
                    for course_name in dept_courses_list:
                        try:
                            # Count active sessions for this course (real-time data from active guest sessions)
                            session_set = course_counts.get(course_name, set())
                            display_name = COURSE_DISPLAY_NAMES.get(course_name, course_name)
                            
                            course_list.append({
                                'course': course_name,
                                'display_name': display_name,
                                'user_count': len(session_set)
                            })
                        except Exception as e:
                            logger.warning(f'Error processing course {course_name} for dept {dept_code}: {e}')
                            continue
                    
                    # Sort by user count descending
                    course_list.sort(key=lambda x: (x['user_count'], x['display_name']), reverse=True)
                    # Always include department even if all courses have 0 users
                    dept_course_breakdown[dept_code] = course_list
                except Exception as e:
                    logger.warning(f'Error processing department {dept_code}: {e}')
                    dept_course_breakdown[dept_code] = []
        except Exception as e:
            logger.error(f'Error building department course breakdown: {e}')
            # Initialize empty breakdown for all departments
            for dept_code in dept_codes:
                if dept_code not in dept_course_breakdown:
                    dept_course_breakdown[dept_code] = []
        
        # Ensure all required fields are present and valid (defensive programming)
        # Initialize variables if they don't exist to prevent NameError
        if 'result_data' not in locals():
            result_data = []
        if 'user_counts_by_dept' not in locals():
            user_counts_by_dept = {}
        if 'course_breakdown' not in locals():
            course_breakdown = []
        if 'dept_course_breakdown' not in locals():
            dept_course_breakdown = {}
        if 'male_users' not in locals():
            male_users = 0
        if 'female_users' not in locals():
            female_users = 0
        if 'total_unique_users' not in locals():
            total_unique_users = 0
        
        try:
            response_data = {
                'year': year,
                'month': month,
                'month_name': datetime(year, month, 1).strftime('%B').upper(),
                'daily_data': result_data if result_data else [],
                'user_counts_by_dept': user_counts_by_dept if user_counts_by_dept else {},
                'course_breakdown': course_breakdown if course_breakdown else [],
                'dept_course_breakdown': dept_course_breakdown if dept_course_breakdown else {},
                'summary': {
                    'male_users': male_users,
                    'female_users': female_users,
                    'male_requestors': male_users,  # Keep for backward compatibility
                    'female_requestors': female_users,  # Keep for backward compatibility
                    'total_unique_users': total_unique_users,
                    'total_requests': total_unique_users,
                    'delivered_on_time': 0,  # Not applicable for thesis usage
                    'delivered_over_time': 0,  # Not applicable for thesis usage
                    'unserved': 0  # Not applicable for thesis usage
                }
            }
            
            # Log successful response with detailed info
            logger.info(f'[ANALYTICS] Successfully returning data for {year}-{month}:')
            logger.info(f'  - Daily rows: {len(result_data)}')
            logger.info(f'  - Courses: {len(course_breakdown)}')
            logger.info(f'  - Total unique users: {total_unique_users}')
            logger.info(f'  - Male users: {male_users}, Female users: {female_users}')
            
            return Response(response_data)
        except Exception as e:
            logger.error(f'Error creating response data: {e}')
            # Return minimal valid response
            return Response({
                'year': year,
                'month': month,
                'month_name': datetime(year, month, 1).strftime('%B').upper(),
                'daily_data': [],
                'user_counts_by_dept': {},
                'course_breakdown': [],
                'dept_course_breakdown': {},
                'summary': {
                    'male_users': 0,
                    'female_users': 0,
                    'male_requestors': 0,
                    'female_requestors': 0,
                    'total_unique_users': 0,
                    'total_requests': 0,
                    'delivered_on_time': 0,
                    'delivered_over_time': 0,
                    'unserved': 0
                },
                'error': str(e),
                'error_message': 'Error processing analytics data'
            }, status=200)
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'[ANALYTICS ERROR] analytics_thesis_usage_monthly failed: {error_trace}')
        logger.error(f'[ANALYTICS ERROR] analytics_thesis_usage_monthly failed: {error_trace}')
        
        # Try to get year/month from request or use defaults
        try:
            error_year = int(request.GET.get('year', timezone.now().year))
            error_month = int(request.GET.get('month', timezone.now().month))
        except:
            error_year = timezone.now().year
            error_month = timezone.now().month
        
        # Return empty data structure with error flag
        # Frontend should handle this gracefully
        return Response({
            'year': error_year,
            'month': error_month,
            'month_name': datetime(error_year, error_month, 1).strftime('%B').upper(),
            'daily_data': [],
            'user_counts_by_dept': {},
            'course_breakdown': [],
            'dept_course_breakdown': {},
            'summary': {
                'male_users': 0,
                'female_users': 0,
                'male_requestors': 0,
                'female_requestors': 0,
                'total_unique_users': 0,
                'total_requests': 0,
                'delivered_on_time': 0,
                'delivered_over_time': 0,
                'unserved': 0
            },
            'error': str(e),
            'error_message': 'Unable to load usage data. Please try refreshing the page.',
            'partial': True
        }, status=200)

@api_view(['GET'])
@require_librarian_auth
def analytics_certificate_requests_monthly(request):
    """
    Get monthly certificate/form request analytics per department, per gender, per day
    Returns data in format matching Image 1: Request for Certificate for the Month
    """
    try:
        from django.db.models import Count, Q
        from calendar import monthrange
        
        # Get month and year from query params
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        
        # Calculate date range
        month_start = timezone.make_aware(datetime(year, month, 1))
        days_in_month = monthrange(year, month)[1]
        month_end = month_start + timedelta(days=days_in_month)
        
        # Get certificate requests for the month
        requests = CertificateRequest.objects.filter(
            requested_at__gte=month_start,
            requested_at__lt=month_end
        ).select_related('thesis', 'department')
        
        # Get all departments
        dept_codes = ['CET', 'CAS', 'CICS', 'CE', 'CABE', 'CTE']
        
        # Initialize daily data structure
        daily_data = {}
        for dept_code in dept_codes:
            daily_data[dept_code] = {day: 0 for day in range(1, days_in_month + 1)}
        
        # Process requests by department and day
        for req in requests:
            day = req.requested_at.day
            
            if req.department and req.department.code in dept_codes:
                dept_code = req.department.code
                daily_data[dept_code][day] = daily_data[dept_code].get(day, 0) + 1
        
        # Calculate subtotals
        result_data = []
        overall_total = {day: 0 for day in range(1, days_in_month + 1)}
        
        for dept_code in dept_codes:
            dept_data = daily_data.get(dept_code, {})
            subtotal = sum(dept_data.values())
            
            row = {
                'department': dept_code,
                'daily_counts': [dept_data.get(day, 0) for day in range(1, days_in_month + 1)],
                'subtotal': subtotal
            }
            result_data.append(row)
            
            # Add to overall total
            for day in range(1, days_in_month + 1):
                overall_total[day] += dept_data.get(day, 0)
        
        # Add overall total row
        result_data.append({
            'department': 'OVERALL TOTAL',
            'daily_counts': [overall_total.get(day, 0) for day in range(1, days_in_month + 1)],
            'subtotal': sum(overall_total.values())
        })
        
        # Gender breakdown
        male_count = requests.filter(gender='Male').count()
        female_count = requests.filter(gender='Female').count()
        total_requests = requests.count()
        delivered_on_time = requests.filter(delivered_on_time=True).count()
        unserved = requests.filter(delivered_at__isnull=True).count()
        
        return Response({
            'year': year,
            'month': month,
            'month_name': datetime(year, month, 1).strftime('%B').upper(),
            'daily_data': result_data,
            'summary': {
                'male_requestors': male_count,
                'female_requestors': female_count,
                'total_requests': total_requests,
                'delivered_on_time': delivered_on_time,
                'unserved': unserved
            }
        })
    except Exception as e:
        logger.error(f"Error in analytics_certificate_requests_monthly: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return Response({'error': str(e)}, status=500)

@api_view(['GET'])
@require_librarian_auth
def analytics_thesis_submissions_monthly(request):
    """
    Get monthly thesis submission analytics (access code usage, approval times)
    Returns data in format matching Image 4: Total Number of Requestor of Thesis
    """
    try:
        from django.db.models import Count, Q
        from calendar import monthrange
        
        # Get month and year from query params
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        
        # Calculate date range
        month_start = timezone.make_aware(datetime(year, month, 1))
        days_in_month = monthrange(year, month)[1]
        month_end = month_start + timedelta(days=days_in_month)
        
        # Get access codes used for thesis submission in this month
        used_codes = AccessCode.objects.filter(
            status='used',
            used_at__gte=month_start,
            used_at__lt=month_end
        )
        
        # Get theses submitted in this month (excluding deleted theses)
        base_qs = get_thesis_queryset(Thesis.objects.all(), include_deleted=False)
        submitted_theses = base_qs.filter(
            submitted_at__gte=month_start,
            submitted_at__lt=month_end
        )
        
        # Get review logs for submitted theses
        review_logs = ThesisReviewLog.objects.filter(
            thesis__in=submitted_theses,
            review_ended_at__isnull=False
        )
        
        # Import course mapping utility
        from apps.course_mapping import get_courses_for_department, map_department_to_course
        
        # Group by course using proper course mapping
        course_data = {}
        for thesis in submitted_theses:
            # Try to determine course from department
            dept_code = thesis.department.code if thesis.department else None
            if dept_code:
                # Get courses for this department
                courses = get_courses_for_department(dept_code)
                if courses:
                    # Use first course as default (or could use thesis metadata if available)
                    course = courses[0]
                else:
                    # Fallback: use department code if no mapping found
                    course = f"BS {dept_code}"
            else:
                course = "Unknown"
            
            if course not in course_data:
                course_data[course] = 0
            course_data[course] += 1
        
        # Calculate approval times
        delivered_on_time = review_logs.filter(delivered_on_time=True).count()
        delivered_over_time = review_logs.filter(delivered_on_time=False).count()
        unserved = submitted_theses.filter(status='pending').count()
        
        return Response({
            'year': year,
            'month': month,
            'month_name': datetime(year, month, 1).strftime('%B').upper(),
            'total_submissions': used_codes.count(),
            'course_breakdown': [
                {'course': course, 'count': count}
                for course, count in sorted(course_data.items())
            ],
            'summary': {
                'total_submissions': used_codes.count(),
                'delivered_on_time': delivered_on_time,
                'delivered_over_time': delivered_over_time,
                'unserved': unserved
            }
        })
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'[ANALYTICS ERROR] analytics_thesis_submissions_monthly failed: {error_trace}')
        # Return empty data with 200 status to prevent breaking UI
        try:
            year = int(request.GET.get('year', timezone.now().year))
            month = int(request.GET.get('month', timezone.now().month))
        except:
            year = timezone.now().year
            month = timezone.now().month
        
        return Response({
            'year': year,
            'month': month,
            'month_name': datetime(year, month, 1).strftime('%B').upper(),
            'total_submissions': 0,
            'course_breakdown': [],
            'summary': {
                'total_submissions': 0,
                'total_access_codes_used': 0,
                'average_approval_time_hours': 0,
                'delivered_on_time': 0,
                'delivered_over_time': 0,
                'unserved': 0
            },
            'error': 'Unable to load submission data. Please try refreshing the page.',
            'partial': True
        }, status=200)

@api_view(['GET'])
@require_librarian_auth
def analytics_monthly_dashboard(request):
    """
    Unified monthly analytics dashboard payload.
    Returns thesis usage table, certificate requests table, requestor distribution,
    plus computed anomaly highlights and a single lastUpdated timestamp.
    Query params: year, month
    """
    try:
        from django.test import RequestFactory
        factory = RequestFactory()
        year = request.GET.get('year', timezone.now().year)
        month = request.GET.get('month', timezone.now().month)

        # Call existing endpoints to preserve single source of truth
        req_usage = factory.get(f'/api/analytics/thesis-usage-monthly?year={year}&month={month}')
        req_usage.user = getattr(request, 'user', None)
        req_usage.META = request.META.copy()
        usage_resp = analytics_thesis_usage_monthly(req_usage)

        req_cert = factory.get(f'/api/analytics/certificate-requests-monthly?year={year}&month={month}')
        req_cert.user = getattr(request, 'user', None)
        req_cert.META = request.META.copy()
        cert_resp = analytics_certificate_requests_monthly(req_cert) if 'analytics_certificate_requests_monthly' in globals() else None

        req_req = factory.get(f'/api/analytics/thesis-submissions-monthly?year={year}&month={month}')
        req_req.user = getattr(request, 'user', None)
        req_req.META = request.META.copy()
        req_resp = analytics_thesis_submissions_monthly(req_req) if 'analytics_thesis_submissions_monthly' in globals() else None

        if usage_resp.status_code != 200:
            return Response({'error': 'Failed to load thesis usage'}, status=usage_resp.status_code)

        usage = usage_resp.data or {}
        certificate = (cert_resp.data if cert_resp and cert_resp.status_code == 200 else {}) or {}
        requestor = (req_resp.data if req_resp and req_resp.status_code == 200 else {}) or {}

        # Anomaly detection on thesis usage "OVERALL TOTAL" daily counts
        anomalies = []
        try:
            import math
            overall_row = None
            for row in usage.get('daily_data', []):
                if row.get('department') == 'OVERALL TOTAL':
                    overall_row = row
                    break
            series = overall_row.get('daily_counts', []) if overall_row else []
            if series:
                n = len(series)
                mean = sum(series) / float(n)
                variance = sum((x - mean) ** 2 for x in series) / float(n)
                std = math.sqrt(variance) if variance > 0 else 0.0
                threshold_z = 2.5
                min_delta = 5
                for idx, value in enumerate(series, start=1):
                    delta = abs(value - mean)
                    z = (delta / std) if std > 0 else 0.0
                    if z >= threshold_z and delta >= min_delta:
                        anomalies.append({
                            'day': idx,
                            'value': int(value),
                            'mean': round(mean, 2),
                            'std': round(std, 2),
                            'zScore': round(z, 2),
                            'type': 'spike' if value > mean else 'dip'
                        })
        except Exception as e:
            logger.warning(f'Anomaly detection failed: {e}')

        # Simple insights
        insights = []
        try:
            total_users = usage.get('summary', {}).get('total_unique_users') or usage.get('summary', {}).get('total_requests', 0)
            if total_users:
                insights.append({'title': 'Active Usage', 'detail': f'{total_users} unique users accessed theses.'})
            top_course = None
            if usage.get('course_breakdown'):
                top_course = max(usage['course_breakdown'], key=lambda c: c.get('user_count', 0))
                if top_course:
                    insights.append({'title': 'Top Course', 'detail': f"{top_course.get('display_name')} led usage with {top_course.get('user_count')} users."})
            if anomalies:
                insights.append({'title': 'Anomalies', 'detail': f"{len(anomalies)} unusual day(s) detected this month."})
        except Exception:
            pass

        return Response({
            'thesisUsage': usage,
            'certificateRequests': certificate,
            'requestorDistribution': requestor,
            'anomalies': anomalies,
            'insights': insights,
            'lastUpdated': timezone.now().isoformat()
        })
    except Exception as e:
        logger.error(f'analytics_monthly_dashboard error: {e}')
        import traceback
        logger.error(traceback.format_exc())
        return Response({'error': str(e)}, status=500)

@api_view(['GET'])
def analytics_recent_activity(request):
    """Get recent activity data for analytics - User-friendly with graceful error handling"""
    logger.debug(f"[ANALYTICS] analytics_recent_activity called - Method: {request.method}, Path: {request.path}")
    
    try:
        # Get base queryset excluding deleted theses (backward compatible)
        base_qs = get_thesis_queryset(Thesis.objects.all(), include_deleted=False)
        recent_theses = base_qs.order_by('-view_count')[:9]
        
        data = []
        for thesis in recent_theses:
            try:
                # Truncate long titles to match the display format
                display_title = thesis.title
                if len(display_title) > 30:
                    display_title = display_title[:27] + "..."
                
                data.append({
                    'id': thesis.id,
                    'title': display_title,
                    'views': thesis.view_count or 0,
                    'reads': thesis.download_count or 0,
                    'department': thesis.department.code if thesis.department else 'N/A',
                })
            except Exception as e:
                logger.warning(f"[ANALYTICS] Error processing thesis {thesis.id}: {e}")
                continue  # Skip this thesis and continue with others
        
        return Response(data)
        
    except Exception as e:
        import traceback
        logger.error(f'[ANALYTICS ERROR] analytics_recent_activity failed: {traceback.format_exc()}')
        # Return empty array with 200 status instead of 500 to prevent breaking UI
        return Response({
            'data': [],
            'error': 'Unable to load recent activity data. Please try refreshing the page.',
            'partial': True
        }, status=200)


@api_view(['GET'])
@require_librarian_auth
def export_analytics_csv(request):
    """Export analytics data as CSV"""
    import csv
    from django.db.models import Sum, Count
    from apps.models import GuestSessionInfo
    
    # Get filter parameters
    dept_filter = request.GET.get('department', 'all')
    days_filter = request.GET.get('days', 'all')
    
    # Build query
    theses = Thesis.objects.all()
    
    # Apply department filter
    if dept_filter != 'all':
        theses = theses.filter(department__code=dept_filter)
    
    # Apply time filter
    if days_filter != 'all':
        try:
            days_int = int(days_filter)
            cutoff_date = timezone.now() - timedelta(days=days_int)
            theses = theses.filter(submitted_at__gte=cutoff_date)
        except ValueError:
            pass
    
    # Get analytics data
    theses = theses.order_by('-view_count')
    
    # Create CSV response
    response = HttpResponse(content_type='text/csv')
    response['Content-Disposition'] = f'attachment; filename="analytics_export_{timezone.now().strftime("%Y%m%d_%H%M%S")}.csv"'
    
    writer = csv.writer(response)
    
    # ===============================
    # Section 1: Summary (unique users)
    # ===============================
    # Guest sessions are treated as unique users
    sessions = GuestSessionInfo.objects.all()
    if days_filter != 'all':
        try:
            days_int = int(days_filter)
            cutoff_date = timezone.now() - timedelta(days=days_int)
            sessions = sessions.filter(created_at__gte=cutoff_date)
        except ValueError:
            pass
    # Demographics / categories based on unique sessions
    total_male = sessions.filter(gender__iexact='Male').count()
    total_female = sessions.filter(gender__iexact='Female').count()
    faculty_non_teaching = sessions.filter(category__in=['Faculty', 'Faculty/Non-Teaching', 'Non-Teaching']).count()
    outside_researchers = sessions.filter(category__iexact='Outside Researcher').count()
    
    writer.writerow(['iThesis Usage Analytics Export'])
    writer.writerow([f'Generated at: {timezone.now().strftime("%Y-%m-%d %H:%M:%S")}'])
    writer.writerow([])
    writer.writerow(['Summary Counts (Unique Guest Sessions)'])
    writer.writerow(['Total Male Users', total_male])
    writer.writerow(['Total Female Users', total_female])
    writer.writerow(['Faculty/Non-Teaching Users', faculty_non_teaching])
    writer.writerow(['Outside Researchers', outside_researchers])
    writer.writerow([])
    
    # ===============================
    # Section 2: Unique Guest Sessions (deduplicated)
    # ===============================
    writer.writerow(['Unique Guest Sessions'])
    writer.writerow(['Session ID', 'First Name', 'Last Name', 'Gender', 'Category', 'Course', 'Created At', 'Expires At'])
    for s in sessions.order_by('-created_at'):
        if s.category in ['Faculty', 'Faculty/Non-Teaching', 'Non-Teaching']:
            cat_label = 'Faculty/Non-Teaching'
        elif s.category == 'Student':
            cat_label = 'Student - Specific Course'
        else:
            cat_label = s.category or ''
        writer.writerow([
            s.session_id,
            s.first_name or '',
            s.last_name or '',
            s.gender or '',
            cat_label,
            s.course or '',
            s.created_at.strftime('%Y-%m-%d %H:%M') if s.created_at else '',
            s.expires_at.strftime('%Y-%m-%d %H:%M') if s.expires_at else ''
        ])
    writer.writerow([])
    
    # ===============================
    # Section 3: Department Usage (views)
    # ===============================
    writer.writerow(['Department Usage'])
    writer.writerow(['Department Code/Name', 'Theses', 'Total Views'])
    dept_usage = Thesis.objects.all()
    if dept_filter != 'all':
        dept_usage = dept_usage.filter(department__code=dept_filter)
    if days_filter != 'all':
        try:
            days_int = int(days_filter)
            cutoff_date = timezone.now() - timedelta(days=days_int)
            dept_usage = dept_usage.filter(submitted_at__gte=cutoff_date)
        except ValueError:
            pass
    dept_usage = dept_usage.values('department__name', 'department__code').annotate(
        total_views=Sum('view_count'),
        thesis_count=Count('id')
    ).order_by('-total_views')
    for d in dept_usage:
        label = d.get('department__code') or (d.get('department__name') or 'N/A')
        writer.writerow([label, d.get('thesis_count', 0), d.get('total_views', 0)])
    writer.writerow([])
    
    # ===============================
    # Section 4: Most Viewed Theses (Top 10)
    # ===============================
    writer.writerow(['Most Viewed Theses (Top 10)'])
    writer.writerow(['Rank', 'Title', 'Views', 'Department'])
    top_theses = theses[:10]
    for i, thesis in enumerate(top_theses, 1):
        writer.writerow([
            i,
            thesis.title,
            thesis.view_count or 0,
            thesis.department.code if thesis.department else 'N/A'
        ])
    writer.writerow([])
    
    # ===============================
    # Section 5: Theses list (filtered)
    # ===============================
    writer.writerow(['Theses (Filtered List)'])
    writer.writerow(['Thesis ID', 'Title', 'Authors', 'Department', 'Adviser', 'Status', 'Views', 'Downloads', 'Submitted Date', 'Approved Date'])
    
    # Write data
    for thesis in theses:
        # Get authors as a comma-separated string
        authors = thesis.authors.all()
        author_names = ', '.join([author.name for author in authors])
        
        writer.writerow([
            thesis.id,
            thesis.title,
            author_names,
            thesis.department.name if thesis.department else 'N/A',
            thesis.adviser or '',
            thesis.status,
            thesis.view_count,
            thesis.download_count,
            thesis.submitted_at.strftime('%Y-%m-%d') if thesis.submitted_at else '',
            thesis.approved_at.strftime('%Y-%m-%d') if thesis.approved_at else ''
        ])
    
    return response


@api_view(['GET'])
def cache_stats(request):
    """Get cache statistics and performance metrics"""
    from apps.cache_utils import CacheManager
    
    try:
        stats = CacheManager.get_cache_stats()
        return Response({
            'status': 'success',
            'cache_stats': stats,
            'timestamp': timezone.now().isoformat()
        })
    except Exception as e:
        return Response({
            'status': 'error',
            'message': str(e)
        }, status=500)


@api_view(['POST'])
def clear_cache(request):
    """Clear specific cache or all cache"""
    from apps.cache_utils import CacheManager
    
    try:
        cache_type = request.data.get('type', 'all')
        
        if cache_type == 'search':
            CacheManager.invalidate_search_cache()
            message = 'Search cache cleared'
        elif cache_type == 'analytics':
            CacheManager.invalidate_analytics_cache()
            message = 'Analytics cache cleared'
        elif cache_type == 'all':
            CacheManager.invalidate_all_cache()
            message = 'All cache cleared'
        else:
            return Response({
                'status': 'error',
                'message': 'Invalid cache type'
            }, status=400)
        
        return Response({
            'status': 'success',
            'message': message,
            'timestamp': timezone.now().isoformat()
        })
    except Exception as e:
        return Response({
            'status': 'error',
            'message': str(e)
        }, status=500)


@api_view(['GET'])
@require_librarian_auth
def export_analytics_report(request):
    """Export analytics data as PDF report"""
    from reportlab.lib.pagesizes import letter, A4
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_LEFT
    import io
    # Aggregations
    from django.db.models import Sum, Count
    from apps.models import GuestSessionInfo
    from datetime import timedelta
    
    # Get filter parameters (tolerant parsing)
    dept_filter = request.GET.get('department', 'all')
    raw_days_filter = request.GET.get('days', 'all')
    try:
        days_int = int(raw_days_filter)
        days_filter = days_int
    except (TypeError, ValueError):
        days_filter = 'all'

    # Optional: view/template hints from frontend (safe to ignore if not used)
    export_view = request.GET.get('view')
    export_template = request.GET.get('template')
    
    # Create PDF response
    response = HttpResponse(content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="analytics_report_{timezone.now().strftime("%Y%m%d_%H%M%S")}.pdf"'
    
    # Create PDF document
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=72, leftMargin=72, topMargin=72, bottomMargin=18)
    
    # Get styles
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('CustomTitle', parent=styles['Heading1'], fontSize=18, spaceAfter=30, alignment=TA_CENTER)
    heading_style = ParagraphStyle('CustomHeading', parent=styles['Heading2'], fontSize=14, spaceAfter=12, alignment=TA_LEFT)
    normal_style = styles['Normal']
    
    # Build content
    story = []
    
    # Title
    story.append(Paragraph("iThesis Library - Usage Analytics Report", title_style))
    story.append(Spacer(1, 12))
    
    # Report info
    report_date = timezone.now().strftime("%B %d, %Y at %I:%M %p")
    story.append(Paragraph(f"Generated on: {report_date}", normal_style))
    story.append(Spacer(1, 12))
    
    # Helper to apply time filter to thesis querysets
    def apply_days_filter(qs, date_field='submitted_at'):
        if days_filter == 'all':
            return qs
        cutoff = timezone.now() - timedelta(days=days_filter)
        return qs.filter(**{f"{date_field}__gte": cutoff})

    # Get analytics summary (including guest users)
    thesis_qs = Thesis.objects.all()
    if dept_filter != 'all':
        thesis_qs = thesis_qs.filter(department__code=dept_filter)
    thesis_qs = apply_days_filter(thesis_qs, 'submitted_at')
    total_views = thesis_qs.aggregate(total=Sum('view_count'))['total'] or 0
    
    # Count authenticated users
    auth_qs = ActivityLog.objects.filter(action='thesis_viewed', user__isnull=False)
    if dept_filter != 'all':
        auth_qs = auth_qs.filter(details__department=dept_filter)
    auth_qs = apply_days_filter(auth_qs, 'created_at')
    authenticated_users = auth_qs.values('user').distinct().count()
    
    # Count guest users from session creation (more accurate than thesis views)
    guest_session_qs = ActivityLog.objects.filter(action='guest_session_created', user__isnull=True)
    guest_session_qs = apply_days_filter(guest_session_qs, 'created_at')
    guest_sessions = guest_session_qs.values('details__ip', 'details__userAgent').distinct().count()
    
    # Also count guest users from thesis views (fallback for existing data)
    guest_view_qs = ActivityLog.objects.filter(action='thesis_viewed', user__isnull=True)
    guest_view_qs = apply_days_filter(guest_view_qs, 'created_at')
    guest_views = guest_view_qs.values('details__ip', 'details__userAgent').distinct().count()
    
    # Use the higher count between session creation and thesis views
    guest_users = max(guest_sessions, guest_views)
    
    unique_users = authenticated_users + guest_users
    total_theses = Thesis.objects.count()
    approved_theses = Thesis.objects.filter(status='approved').count()
    
    # Summary statistics
    story.append(Paragraph("Summary Statistics", heading_style))
    summary_data = [
        ['Metric', 'Value'],
        ['Total Views', str(total_views)],
        ['Unique Users', str(unique_users)],
        ['Total Theses', str(total_theses)],
        ['Approved Theses', str(approved_theses)]
    ]
    
    summary_table = Table(summary_data, colWidths=[2*inch, 1.5*inch])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.black)
    ]))
    
    story.append(summary_table)
    story.append(Spacer(1, 20))
    
    # Demographics & Categories (Unique Guest Sessions)
    try:
        sessions = GuestSessionInfo.objects.all()
        if dept_filter != 'all':
            sessions = sessions.filter(department__code=dept_filter)
        if days_filter != 'all':
            cutoff_date = timezone.now() - timedelta(days=days_filter)
            sessions = sessions.filter(created_at__gte=cutoff_date)
        male_users = sessions.filter(gender__iexact='Male').count()
        female_users = sessions.filter(gender__iexact='Female').count()
        faculty_non_teaching = sessions.filter(category__in=['Faculty', 'Faculty/Non-Teaching', 'Non-Teaching']).count()
        outside_researchers = sessions.filter(category__iexact='Outside Researcher').count()
        
        story.append(Paragraph("Demographics & User Categories (Unique Guest Sessions)", heading_style))
        demo_data = [
            ['Metric', 'Value'],
            ['Total Male Users', str(male_users)],
            ['Total Female Users', str(female_users)],
            ['Faculty/Non-Teaching Users', str(faculty_non_teaching)],
            ['Outside Researchers', str(outside_researchers)],
        ]
        demo_table = Table(demo_data, colWidths=[2.8*inch, 1.2*inch])
        demo_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
        ]))
        story.append(demo_table)
        story.append(Spacer(1, 20))
        
        # Unique Guest Sessions table (limited to recent 200 to keep PDF readable)
        session_rows = [['Session ID', 'Name', 'Gender', 'Category', 'Course', 'Created']]
        for s in sessions.order_by('-created_at')[:200]:
            full_name = f"{(s.first_name or '').strip()} {(s.last_name or '').strip()}".strip() or 'Guest'
            if s.category in ['Faculty', 'Faculty/Non-Teaching', 'Non-Teaching']:
                label_category = 'Faculty/Non-Teaching'
            elif s.category == 'Student':
                label_category = 'Student - Specific Course'
            else:
                label_category = s.category or ''
            session_rows.append([
                (s.session_id[:16] + '…') if s.session_id and len(s.session_id) > 17 else (s.session_id or ''),
                full_name,
                s.gender or '',
                label_category,
                s.course or '',
                s.created_at.strftime('%Y-%m-%d %H:%M') if s.created_at else ''
            ])
        if len(session_rows) > 1:
            story.append(Paragraph("Unique Guest Sessions (latest 200)", heading_style))
            sessions_table = Table(session_rows, colWidths=[1.4*inch, 1.8*inch, 0.9*inch, 1.5*inch, 1.6*inch, 1.2*inch])
            sessions_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 10),
                ('FONTSIZE', (0, 1), (-1, -1), 8),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black)
            ]))
            story.append(sessions_table)
            story.append(Spacer(1, 20))
    except Exception as e:
        # If demographics section fails, continue the rest of the PDF
        logger.warning(f"Failed to add demographics section: {e}")
    
    # Department breakdown
    story.append(Paragraph("Department Usage", heading_style))
    dept_usage = Thesis.objects.values('department__name', 'department__code').annotate(
        total_views=Sum('view_count'),
        thesis_count=Count('id')
    ).order_by('-total_views')
    
    dept_data = [['Department', 'Theses', 'Total Views']]
    for dept in dept_usage:
        # Prefer short department code to avoid overflow; fallback to abbreviated name
        dept_label = dept.get('department__code') or (dept.get('department__name') or 'N/A')
        if len(dept_label) > 12:
            dept_label = dept_label[:12] + '…'
        dept_data.append([
            dept_label,
            str(dept['thesis_count']),
            str(dept['total_views'])
        ])
    
    dept_table = Table(dept_data, colWidths=[2*inch, 1*inch, 1.5*inch])
    dept_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.black)
    ]))
    
    story.append(dept_table)
    story.append(Spacer(1, 20))
    
    # Top viewed theses
    story.append(Paragraph("Most Viewed Theses", heading_style))
    top_theses = Thesis.objects.order_by('-view_count')[:10]
    
    top_data = [['Rank', 'Title', 'Views', 'Department']]
    for i, thesis in enumerate(top_theses, 1):
        title = thesis.title[:40] + '...' if len(thesis.title) > 40 else thesis.title
        top_data.append([
            str(i),
            title,
            str(thesis.view_count),
            thesis.department.code if thesis.department else 'N/A'
        ])
    
    top_table = Table(top_data, colWidths=[0.5*inch, 3*inch, 0.8*inch, 1*inch])
    top_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.black),
        ('FONTSIZE', (0, 1), (-1, -1), 8)
    ]))
    
    story.append(top_table)
    
    # Build PDF
    doc.build(story)
    pdf = buffer.getvalue()
    buffer.close()
    
    response.write(pdf)
    return response


@api_view(['GET'])
@require_librarian_auth
def export_monthly_report_pdf(request):
    """
    Export monthly analytics report as PDF matching the official document format.
    Query params:
        - type: 'thesis-usage' | 'certificate-requests' | 'thesis-submissions'
        - year: year (default: current year)
        - month: month (1-12, default: current month)
    """
    try:
        from reportlab.lib.pagesizes import letter, A4
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import inch
        from reportlab.lib import colors
        from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
        from calendar import monthrange
        import io
        
        report_type = request.GET.get('type', 'thesis-usage')
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        month_name = datetime(year, month, 1).strftime('%B').upper()
        
        # Fetch data based on report type - call functions directly to avoid circular imports
        if report_type == 'thesis-usage':
            # Create a mock request object with query parameters
            from django.test import RequestFactory
            factory = RequestFactory()
            req = factory.get(f'/api/analytics/thesis-usage-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            # Call function directly (defined earlier in this file)
            data_response = analytics_thesis_usage_monthly(req)
            if data_response.status_code != 200:
                return Response({'error': 'Failed to fetch data'}, status=500)
            data = data_response.data
            title = f"USE of Thesis for the Month of {month_name} {year}"
        elif report_type == 'certificate-requests':
            factory = RequestFactory()
            req = factory.get(f'/api/analytics/certificate-requests-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            # Call function directly (defined earlier in this file)
            data_response = analytics_certificate_requests_monthly(req)
            if data_response.status_code != 200:
                return Response({'error': 'Failed to fetch data'}, status=500)
            data = data_response.data
            title = f"REQUEST FOR Certificate for the Month of {month_name} {year}"
        elif report_type == 'thesis-submissions':
            factory = RequestFactory()
            req = factory.get(f'/api/analytics/thesis-submissions-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            # Call function directly (defined earlier in this file)
            data_response = analytics_thesis_submissions_monthly(req)
            if data_response.status_code != 200:
                return Response({'error': 'Failed to fetch data'}, status=500)
            data = data_response.data
            title = f"Total Number of Requestor of Thesis for the Month of {month_name} {year}"
        else:
            return Response({'error': 'Invalid report type'}, status=400)
        
        # Create PDF response
        response = HttpResponse(content_type='application/pdf')
        filename = f"{report_type}_{month_name}_{year}.pdf"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        # Create PDF document (Landscape A4 size)
        from reportlab.lib.pagesizes import landscape, A4
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=landscape(A4), 
                                rightMargin=0.5*inch, leftMargin=0.5*inch, 
                                topMargin=0.5*inch, bottomMargin=0.5*inch)
        
        # Get styles
        styles = getSampleStyleSheet()
        
        # Custom styles matching document format
        header_style = ParagraphStyle(
            'HeaderStyle',
            parent=styles['Normal'],
            fontSize=12,
            fontName='Helvetica-Bold',
            alignment=TA_CENTER,
            spaceAfter=12
        )
        
        title_style = ParagraphStyle(
            'TitleStyle',
            parent=styles['Normal'],
            fontSize=14,
            fontName='Helvetica-Bold',
            alignment=TA_CENTER,
            spaceAfter=20
        )
        
        normal_style = ParagraphStyle(
            'NormalStyle',
            parent=styles['Normal'],
            fontSize=10,
            fontName='Helvetica',
            alignment=TA_LEFT
        )
        
        signature_style = ParagraphStyle(
            'SignatureStyle',
            parent=styles['Normal'],
            fontSize=10,
            fontName='Helvetica',
            alignment=TA_LEFT,
            spaceAfter=5
        )
        
        # Build content
        story = []
        
        # University Header with logo (matching document format)
        try:
            import os
            from django.conf import settings
            logo_path = os.path.join(settings.BASE_DIR, '..', 'ithesis', 'public', 'batstate-u_logo.png')
            if os.path.exists(logo_path):
                logo = Image(logo_path, width=1*inch, height=1*inch)
                # Create header table with logo and text
                header_table_data = [
                    [logo, Paragraph("Republic of the Philippines<br/>BATANGAS STATE UNIVERSITY<br/>The National Engineering University<br/>Lipa Campus<br/><br/>Office of the Library Services<br/>A Tanco Drive, Brgy. Marawoy Lipa City, Batangas, Philippines 4217<br/>(+63 43) 980-0385; 980-0387; 980-0392 to 94 loc. 3110<br/>library.lipa@g.batstate-u.edu.ph<br/>http://www.library.batstate-u.edu.ph", header_style)]
                ]
                header_table = Table(header_table_data, colWidths=[1.2*inch, 7*inch])
                header_table.setStyle(TableStyle([
                    ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                    ('LEFTPADDING', (0, 0), (-1, -1), 0),
                    ('RIGHTPADDING', (0, 0), (-1, -1), 0),
                    ('TOPPADDING', (0, 0), (-1, -1), 0),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
                ]))
                story.append(header_table)
            else:
                # Fallback without logo
                story.append(Paragraph("Republic of the Philippines", header_style))
                story.append(Paragraph("BATANGAS STATE UNIVERSITY", header_style))
                story.append(Paragraph("The National Engineering University", header_style))
                story.append(Paragraph("Lipa Campus", header_style))
                story.append(Spacer(1, 6))
                story.append(Paragraph("Office of the Library Services", header_style))
                story.append(Paragraph("A Tanco Drive, Brgy. Marawoy Lipa City, Batangas, Philippines 4217", normal_style))
                story.append(Paragraph("(+63 43) 980-0385; 980-0387; 980-0392 to 94 loc. 3110", normal_style))
                story.append(Paragraph("library.lipa@g.batstate-u.edu.ph", normal_style))
                story.append(Paragraph("http://www.library.batstate-u.edu.ph", normal_style))
        except Exception as e:
            # Fallback without logo if error occurs
            story.append(Paragraph("Republic of the Philippines", header_style))
            story.append(Paragraph("BATANGAS STATE UNIVERSITY", header_style))
            story.append(Paragraph("The National Engineering University", header_style))
            story.append(Paragraph("Lipa Campus", header_style))
            story.append(Spacer(1, 6))
            story.append(Paragraph("Office of the Library Services", header_style))
            story.append(Paragraph("A Tanco Drive, Brgy. Marawoy Lipa City, Batangas, Philippines 4217", normal_style))
            story.append(Paragraph("(+63 43) 980-0385; 980-0387; 980-0392 to 94 loc. 3110", normal_style))
            story.append(Paragraph("library.lipa@g.batstate-u.edu.ph", normal_style))
            story.append(Paragraph("http://www.library.batstate-u.edu.ph", normal_style))
        
        story.append(Spacer(1, 12))
        
        # Report Title
        story.append(Paragraph(title, title_style))
        story.append(Spacer(1, 20))
        
        # Build table based on report type
        if report_type == 'thesis-usage':
            days_in_month = len(data.get('daily_data', [{}])[0].get('daily_counts', [])) if data.get('daily_data') else 31
            
            # Daily usage table
            table_data = []
            # Header row
            header_row = ['College/Department/Office']
            header_row.extend([str(day) for day in range(1, days_in_month + 1)])
            header_row.append('Subtotal')
            table_data.append(header_row)
            
            # Data rows
            for row in data.get('daily_data', []):
                data_row = [row.get('department', '')]
                data_row.extend([str(count) for count in row.get('daily_counts', [])])
                data_row.append(str(row.get('subtotal', 0)))
                table_data.append(data_row)
            
            # Create table (landscape orientation allows more columns)
            col_widths = [1.5*inch] + [0.25*inch] * days_in_month + [0.6*inch]
            table = Table(table_data, colWidths=col_widths, repeatRows=1)
            
            # Style table
            table_style = TableStyle([
                # Header styling
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),  # Blue header
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 8),
                ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
                ('TOPPADDING', (0, 0), (-1, 0), 8),
                # Data rows
                ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
                ('FONTSIZE', (0, 1), (-1, -1), 7),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                # Highlight total row
                ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#D9E1F2')),
                ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
            ])
            table.setStyle(table_style)
            story.append(table)
            story.append(Spacer(1, 20))
            
            # Summary table - Gender counts and department breakdown with courses
            summary = data.get('summary', {})
            dept_course_breakdown = data.get('dept_course_breakdown', {})
            
            summary_data = []
            
            # Add gender counts
            male_users = summary.get('male_users', summary.get('male_requestors', 0))
            female_users = summary.get('female_users', summary.get('female_requestors', 0))
            summary_data.append(['Number of Male Users', str(male_users)])
            summary_data.append(['Number of Female Users', str(female_users)])
            
            # Add department breakdown with courses
            dept_order = ['CABE', 'CAS', 'CET', 'CICS', 'CTE']
            dept_names = {
                'CABE': 'College of Accountancy, Business and Economics',
                'CAS': 'College of Arts and Sciences',
                'CET': 'College of Engineering Technology',
                'CICS': 'College of Informatics and Computing Sciences',
                'CTE': 'College of Teacher Education'
            }
            
            for dept_code in dept_order:
                courses = dept_course_breakdown.get(dept_code, [])
                if courses:
                    # Add department header
                    summary_data.append([dept_names.get(dept_code, dept_code), ''])
                    # Add courses under department
                    for course in courses:
                        summary_data.append([course.get('display_name', course.get('course', '')), str(course.get('user_count', 0))])
            
            # Add total (use total_unique_users if available, fallback to total_requests)
            total_users = summary.get('total_unique_users') or summary.get('total_requests', 0)
            summary_data.append(['Total Number of Users', str(total_users)])
            
            if summary_data:
                summary_table = Table(summary_data, colWidths=[4*inch, 2*inch])
                table_style_list = [
                    ('FONTNAME', (0, 0), (-1, -1), 'Helvetica'),
                    ('FONTSIZE', (0, 0), (-1, -1), 9),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                    ('ALIGN', (0, 0), (0, -1), 'LEFT'),
                    ('ALIGN', (1, 0), (1, -1), 'RIGHT'),
                ('LEFTPADDING', (0, 0), (-1, -1), 8),
                ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
                ]
                
                # Style gender rows (first 2 rows)
                table_style_list.append(('FONTNAME', (0, 0), (-1, 1), 'Helvetica'))
                table_style_list.append(('FONTSIZE', (0, 0), (-1, 1), 9))
                
                # Style department headers and courses dynamically
                row_idx = 2  # Start after gender rows
                for dept_code in dept_order:
                    courses = dept_course_breakdown.get(dept_code, [])
                    if courses:
                        # Department header row
                        table_style_list.append(('FONTNAME', (0, row_idx), (0, row_idx), 'Helvetica-Bold'))
                        table_style_list.append(('FONTSIZE', (0, row_idx), (0, row_idx), 10))
                        row_idx += 1
                        # Course rows
                        for _ in courses:
                            table_style_list.append(('LEFTPADDING', (0, row_idx), (0, row_idx), 16))
                            table_style_list.append(('FONTSIZE', (0, row_idx), (0, row_idx), 8))
                            row_idx += 1
                
                # Highlight total row (last row)
                total_row_idx = len(summary_data) - 1
                table_style_list.append(('FONTNAME', (0, total_row_idx), (-1, total_row_idx), 'Helvetica-Bold'))
                table_style_list.append(('BACKGROUND', (0, total_row_idx), (-1, total_row_idx), colors.HexColor('#E7E6E6')))
                
                summary_table.setStyle(TableStyle(table_style_list))
            story.append(summary_table)
            
        elif report_type == 'certificate-requests':
            days_in_month = len(data.get('daily_data', [{}])[0].get('daily_counts', [])) if data.get('daily_data') else 31
            
            # Daily requests table
            table_data = []
            header_row = ['College/Department/Office']
            header_row.extend([str(day) for day in range(1, days_in_month + 1)])
            header_row.append('Subtotal')
            table_data.append(header_row)
            
            for row in data.get('daily_data', []):
                data_row = [row.get('department', '')]
                data_row.extend([str(count) for count in row.get('daily_counts', [])])
                data_row.append(str(row.get('subtotal', 0)))
                table_data.append(data_row)
            
            col_widths = [2*inch] + [0.3*inch] * days_in_month + [0.5*inch]
            table = Table(table_data, colWidths=col_widths, repeatRows=1)
            table_style = TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 8),
                ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
                ('FONTSIZE', (0, 1), (-1, -1), 7),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#D9E1F2')),
                ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
            ])
            table.setStyle(table_style)
            story.append(table)
            story.append(Spacer(1, 20))
            
            # Summary table
            summary = data.get('summary', {})
            summary_data = [
                ['Number of Male Requestor', str(summary.get('male_requestors', 0))],
                ['Number of Female Requestor', str(summary.get('female_requestors', 0))],
                ['Total Number of Certification Request', str(summary.get('total_requests', 0))],
                ['No. of Delivered Certification on Time', str(summary.get('delivered_on_time', 0))],
                ['Unserved', str(summary.get('unserved', 0))],
            ]
            summary_table = Table(summary_data, colWidths=[3*inch, 2*inch])
            summary_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 10),
                ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
                ('FONTSIZE', (0, 1), (-1, -1), 9),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ('LEFTPADDING', (0, 0), (-1, -1), 8),
                ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
            ]))
            story.append(summary_table)
            
        elif report_type == 'thesis-submissions':
            # Course breakdown table
            course_data = data.get('course_breakdown', [])
            course_table_data = [['Course', 'Total Number of User per Course']]
            for item in course_data:
                course_table_data.append([item.get('course', ''), str(item.get('count', 0))])
            
            # Add total row
            total_submissions = data.get('total_submissions', 0)
            course_table_data.append(['OVERALL TOTAL', str(total_submissions)])
            
            course_table = Table(course_table_data, colWidths=[4*inch, 2*inch])
            course_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 10),
                ('FONTNAME', (0, 1), (-1, -2), 'Helvetica'),
                ('FONTSIZE', (0, 1), (-1, -2), 9),
                ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
                ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#D9E1F2')),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ('LEFTPADDING', (0, 0), (-1, -1), 8),
                ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
            ]))
            story.append(course_table)
            story.append(Spacer(1, 20))
            
            # Include bar chart visualization (as requested)
            try:
                from reportlab.graphics.shapes import Drawing
                from reportlab.graphics.charts.barcharts import VerticalBarChart
                from reportlab.graphics.charts.textlabels import Label
                from reportlab.lib.colors import HexColor
                
                labels = [c.get('course', '') for c in course_data]
                values = [int(c.get('count', 0)) for c in course_data]
                if labels and values:
                    drawing_width = 500
                    drawing_height = 240
                    d = Drawing(drawing_width, drawing_height)
                    bc = VerticalBarChart()
                    bc.x = 40
                    bc.y = 30
                    bc.height = 170
                    bc.width = 420
                    bc.data = [values]
                    bc.strokeColor = colors.black
                    bc.fillColor = colors.white
                    bc.valueAxis.valueMin = 0
                    bc.valueAxis.labels.fontName = 'Helvetica'
                    bc.valueAxis.labels.fontSize = 8
                    # Step size heuristic
                    vmax = max(values) if values else 10
                    bc.valueAxis.valueStep = max(1, int(round(max(5, vmax // 5))))
                    bc.categoryAxis.categoryNames = [lbl if len(lbl) <= 12 else (lbl[:12] + '…') for lbl in labels]
                    bc.categoryAxis.labels.angle = 45
                    bc.categoryAxis.labels.boxAnchor = 'ne'
                    bc.categoryAxis.labels.fontName = 'Helvetica'
                    bc.categoryAxis.labels.fontSize = 7
                    bc.bars[0].fillColor = HexColor('#8B4513')  # chocolate-like
                    d.add(bc)
                    
                    title = Label()
                    title.fontName = 'Helvetica-Bold'
                    title.fontSize = 12
                    title.setText('Requestor Distribution by Course')
                    title.x = drawing_width / 2
                    title.y = drawing_height - 10
                    title.textAnchor = 'middle'
                    d.add(title)
                    
                    story.append(d)
                    story.append(Spacer(1, 10))
            except Exception as e:
                logger.warning(f'Failed to render bar chart in PDF: {e}')
            
            # Summary table
            summary = data.get('summary', {})
            summary_data = [
                ['Total Number of Thesis Submission', str(summary.get('total_submissions', 0))],
                ['No. of Delivered Thesis on Time', str(summary.get('delivered_on_time', 0))],
                ['No. of Delivered Thesis over Time', str(summary.get('delivered_over_time', 0))],
                ['Unserved', str(summary.get('unserved', 0))],
            ]
            summary_table = Table(summary_data, colWidths=[3*inch, 2*inch])
            summary_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 10),
                ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
                ('FONTSIZE', (0, 1), (-1, -1), 9),
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
                ('LEFTPADDING', (0, 0), (-1, -1), 8),
                ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                ('TOPPADDING', (0, 0), (-1, -1), 6),
                ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
            ]))
            story.append(summary_table)
        
        story.append(Spacer(1, 10))
        
        # Build PDF
        doc.build(story)
        pdf = buffer.getvalue()
        buffer.close()
        
        response.write(pdf)
        return response
        
    except Exception as e:
        logger.error(f"Error in export_monthly_report_pdf: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return Response({'error': str(e)}, status=500)


@api_view(['GET'])
@require_librarian_auth
def export_official_usage_report_pdf(request):
    """
    Export the institutionally compliant 2-page Usage Analytics report PDF
    using the fixed ReportFormat template (pixel-aligned overlay).

    Query params:
        - year: int (default: current year)
        - month: int (1-12, default: current month)
    """
    try:
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        if month < 1 or month > 12:
            return Response({'error': 'month must be 1-12'}, status=400)

        # Locate template PDF at: <repo>/ithesis/ReportFormat.pdf
        # Use Django settings.BASE_DIR (which points to <repo>/ithesis/backend) for stability.
        from pathlib import Path
        backend_base = Path(getattr(settings, 'BASE_DIR', Path(__file__).resolve().parent.parent)).resolve()
        template_path = str((backend_base.parent / 'ReportFormat.pdf').resolve())
        if not os.path.exists(template_path):
            return Response({'error': 'ReportFormat.pdf not found on server', 'template_path': template_path}, status=500)

        from apps.official_usage_report import build_official_usage_report_pdf, FontMissingError

        pdf_bytes = build_official_usage_report_pdf(
            year=year,
            month=month,
            template_pdf_path=template_path,
        )

        month_name = datetime(year, month, 1).strftime('%B')
        filename = f"Usage_Analytics_Official_Report_{month_name}_{year}.pdf"
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = f'attachment; filename=\"{filename}\"'
        return resp
    except FontMissingError as fe:
        logger.error(f"Official report font error: {fe}")
        return Response({'error': str(fe)}, status=500)
    except Exception as e:
        logger.error(f"Error in export_official_usage_report_pdf: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return Response({'error': str(e)}, status=500)


@api_view(['GET'])
@require_librarian_auth
def export_monthly_report_csv(request):
    """
    Export monthly analytics report as CSV formatted for Excel.
    Query params:
        - type: 'thesis-usage' | 'certificate-requests' | 'thesis-submissions'
        - year: year (default: current year)
        - month: month (1-12, default: current month)
    """
    try:
        import csv
        from calendar import monthrange
        
        report_type = request.GET.get('type', 'thesis-usage')
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        month_name = datetime(year, month, 1).strftime('%B').upper()
        
        # Fetch data - call functions directly to avoid circular imports
        from django.test import RequestFactory
        factory = RequestFactory()
        
        if report_type == 'thesis-usage':
            req = factory.get(f'/api/analytics/thesis-usage-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            # Call function directly (defined earlier in this file)
            data_response = analytics_thesis_usage_monthly(req)
            title = f"USE of Thesis for the Month of {month_name} {year}"
        elif report_type == 'certificate-requests':
            req = factory.get(f'/api/analytics/certificate-requests-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            # Call function directly (defined earlier in this file)
            data_response = analytics_certificate_requests_monthly(req)
            title = f"REQUEST FOR Certificate for the Month of {month_name} {year}"
        elif report_type == 'thesis-submissions':
            req = factory.get(f'/api/analytics/thesis-submissions-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            # Call function directly (defined earlier in this file)
            data_response = analytics_thesis_submissions_monthly(req)
            title = f"Total Number of Requestor of Thesis for the Month of {month_name} {year}"
        else:
            return Response({'error': 'Invalid report type'}, status=400)
        
        if data_response.status_code != 200:
            return Response({'error': 'Failed to fetch data'}, status=500)
        data = data_response.data
        
        # Create CSV response
        response = HttpResponse(content_type='text/csv; charset=utf-8-sig')  # UTF-8 BOM for Excel
        filename = f"{report_type}_{month_name}_{year}.csv"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        writer = csv.writer(response)
        
        # Write header
        writer.writerow([title])
        writer.writerow([])  # Empty row
        
        # Write daily data table
        if report_type in ['thesis-usage', 'certificate-requests']:
            days_in_month = len(data.get('daily_data', [{}])[0].get('daily_counts', [])) if data.get('daily_data') else 31
            
            # Header row
            header_row = ['College/Department/Office']
            header_row.extend([str(day) for day in range(1, days_in_month + 1)])
            header_row.append('Subtotal')
            writer.writerow(header_row)
            
            # Data rows
            for row in data.get('daily_data', []):
                data_row = [row.get('department', '')]
                data_row.extend([str(count) for count in row.get('daily_counts', [])])
                data_row.append(str(row.get('subtotal', 0)))
                writer.writerow(data_row)
            
            writer.writerow([])  # Empty row
            
            # Summary section
            writer.writerow(['SUMMARY'])
            summary = data.get('summary', {})
            if report_type == 'thesis-usage':
                writer.writerow(['Number of Male Requestor', summary.get('male_requestors', 0)])
                writer.writerow(['Number of Female Requestor', summary.get('female_requestors', 0)])
                total_users = summary.get('total_unique_users') or summary.get('total_requests', 0)
                writer.writerow(['Total Number of Users', total_users])
            else:  # certificate-requests
                writer.writerow(['Number of Male Requestor', summary.get('male_requestors', 0)])
                writer.writerow(['Number of Female Requestor', summary.get('female_requestors', 0)])
                writer.writerow(['Total Number of Certification Request', summary.get('total_requests', 0)])
                writer.writerow(['No. of Delivered Certification on Time', summary.get('delivered_on_time', 0)])
                writer.writerow(['Unserved', summary.get('unserved', 0)])
        
        elif report_type == 'thesis-submissions':
            # Course breakdown
            writer.writerow(['Course', 'Total Number of User per Course'])
            for item in data.get('course_breakdown', []):
                writer.writerow([item.get('course', ''), item.get('count', 0)])
            
            total_submissions = data.get('total_submissions', 0)
            writer.writerow(['OVERALL TOTAL', total_submissions])
            writer.writerow([])  # Empty row
            
            # Summary
            writer.writerow(['SUMMARY'])
            summary = data.get('summary', {})
            writer.writerow(['Total Number of Thesis Submission', summary.get('total_submissions', 0)])
            writer.writerow(['No. of Delivered Thesis on Time', summary.get('delivered_on_time', 0)])
            writer.writerow(['No. of Delivered Thesis over Time', summary.get('delivered_over_time', 0)])
            writer.writerow(['Unserved', summary.get('unserved', 0)])
        
        return response
        
    except Exception as e:
        logger.error(f"Error in export_monthly_report_csv: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return Response({'error': str(e)}, status=500)


@api_view(['GET'])
@require_librarian_auth
def export_monthly_report_xlsx(request):
    """
    Export monthly analytics report as Excel (XLSX).
    Query params:
        - type: 'thesis-usage' | 'certificate-requests' | 'thesis-submissions'
        - year: year
        - month: 1-12
    """
    try:
        import openpyxl
        from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
        from calendar import monthrange
        from django.test import RequestFactory

        report_type = request.GET.get('type', 'thesis-usage')
        year = int(request.GET.get('year', timezone.now().year))
        month = int(request.GET.get('month', timezone.now().month))
        month_name = datetime(year, month, 1).strftime('%B').upper()

        factory = RequestFactory()
        if report_type == 'thesis-usage':
            req = factory.get(f'/api/analytics/thesis-usage-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            data_response = analytics_thesis_usage_monthly(req)
            title = f"USE of Thesis for the Month of {month_name} {year}"
        elif report_type == 'certificate-requests':
            req = factory.get(f'/api/analytics/certificate-requests-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            data_response = analytics_certificate_requests_monthly(req)
            title = f"REQUEST FOR Certificate for the Month of {month_name} {year}"
        elif report_type == 'thesis-submissions':
            req = factory.get(f'/api/analytics/thesis-submissions-monthly?year={year}&month={month}')
            req.user = getattr(request, 'user', None)
            req.META = request.META.copy()
            data_response = analytics_thesis_submissions_monthly(req)
            title = f"Total Number of Requestor of Thesis for the Month of {month_name} {year}"
        else:
            return Response({'error': 'Invalid report type'}, status=400)

        if data_response.status_code != 200:
            return Response({'error': 'Failed to fetch data'}, status=500)
        data = data_response.data

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Monthly Report"

        # Styles
        header_fill = PatternFill(start_color='4472C4', end_color='4472C4', fill_type='solid')
        header_font = Font(color='FFFFFF', bold=True)
        bold_font = Font(bold=True)
        center = Alignment(horizontal='center', vertical='center')
        right = Alignment(horizontal='right', vertical='center')
        thin = Side(border_style='thin', color='000000')
        border = Border(left=thin, right=thin, top=thin, bottom=thin)

        # Title
        ws.append([title])
        ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=20)
        ws['A1'].font = Font(bold=True, size=14)
        ws['A1'].alignment = center
        ws.append([])

        if report_type in ['thesis-usage', 'certificate-requests']:
            days_in_month = len(data.get('daily_data', [{}])[0].get('daily_counts', [])) if data.get('daily_data') else monthrange(year, month)[1]
            header = ['College/Department/Office'] + [str(i) for i in range(1, days_in_month + 1)] + ['Subtotal']
            ws.append(header)
            for col in range(1, len(header) + 1):
                cell = ws.cell(row=ws.max_row, column=col)
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = center
                cell.border = border
            for row in data.get('daily_data', []):
                row_vals = [row.get('department', '')] + [row.get('daily_counts', [])[i] if i < len(row.get('daily_counts', [])) else 0 for i in range(days_in_month)] + [row.get('subtotal', 0)]
                ws.append(row_vals)
                for col in range(1, len(header) + 1):
                    cell = ws.cell(row=ws.max_row, column=col)
                    cell.border = border
                    cell.alignment = center if col > 1 else Alignment(horizontal='left', vertical='center')
            # Summary (simple)
            ws.append([])
            ws.append(['SUMMARY'])
            ws['A' + str(ws.max_row)].font = bold_font
            summary = data.get('summary', {})
            if report_type == 'thesis-usage':
                ws.append(['Number of Male Users', summary.get('male_users', summary.get('male_requestors', 0))])
                ws.append(['Number of Female Users', summary.get('female_users', summary.get('female_requestors', 0))])
                total_users = summary.get('total_unique_users') or summary.get('total_requests', 0)
                ws.append(['Total Number of Users', total_users])
            else:
                ws.append(['Number of Male Requestor', summary.get('male_requestors', 0)])
                ws.append(['Number of Female Requestor', summary.get('female_requestors', 0)])
                ws.append(['Total Number of Certification Request', summary.get('total_requests', 0)])
                ws.append(['No. of Delivered Certification on Time', summary.get('delivered_on_time', 0)])
                ws.append(['Unserved', summary.get('unserved', 0)])
        else:
            # thesis-submissions
            ws.append(['Course', 'Total Number of User per Course'])
            for cell in ws[ws.max_row]:
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = center
                cell.border = border
            for item in data.get('course_breakdown', []):
                ws.append([item.get('course', ''), item.get('count', 0)])
                ws.cell(row=ws.max_row, column=1).border = border
                ws.cell(row=ws.max_row, column=2).border = border
                ws.cell(row=ws.max_row, column=2).alignment = right
            total_submissions = data.get('total_submissions', 0)
            ws.append(['OVERALL TOTAL', total_submissions])
            ws.cell(row=ws.max_row, column=1).font = bold_font
            ws.cell(row=ws.max_row, column=1).border = border
            ws.cell(row=ws.max_row, column=2).font = bold_font
            ws.cell(row=ws.max_row, column=2).border = border
            ws.append([])
            ws.append(['SUMMARY'])
            ws['A' + str(ws.max_row)].font = bold_font
            summary = data.get('summary', {})
            ws.append(['Total Number of Thesis Submission', summary.get('total_submissions', 0)])
            ws.append(['No. of Delivered Thesis on Time', summary.get('delivered_on_time', 0)])
            ws.append(['No. of Delivered Thesis over Time', summary.get('delivered_over_time', 0)])
            ws.append(['Unserved', summary.get('unserved', 0)])

        # Auto width for first 20 columns
        for col in ws.columns:
            max_length = 0
            column = col[0].column_letter
            for cell in col:
                try:
                    val = str(cell.value) if cell.value is not None else ''
                    max_length = max(max_length, len(val))
                except Exception:
                    pass
            ws.column_dimensions[column].width = min(max(10, max_length + 2), 28)

        # Response
        response = HttpResponse(content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        filename = f"{report_type}_{month_name}_{year}.xlsx"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        from io import BytesIO
        output = BytesIO()
        wb.save(output)
        response.write(output.getvalue())
        return response
    except Exception as e:
        logger.error(f"Error in export_monthly_report_xlsx: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return Response({'error': str(e)}, status=500)

@api_view(['GET'])
@require_admin_auth
def admin_dashboard_summary(request):
    """Get admin dashboard summary statistics"""
    from django.contrib.auth.models import User
    
    try:
        # Active Librarians (users with librarian role)
        active_librarians = UserProfile.objects.filter(role='librarian').count()
        
        # Total Theses in Repository
        total_theses = Thesis.objects.count()
        
        data = {
            'activeLibrarians': active_librarians,
            'totalTheses': total_theses,
        }
        return Response(data)
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'[ADMIN ERROR] admin_dashboard_summary failed: {error_trace}')
        # Return default values with 200 status to prevent UI breakage
        return Response({
            'activeLibrarians': 0,
            'totalTheses': 0,
            'error': 'Unable to load dashboard data. Please try refreshing the page.',
            'partial': True
        }, status=200)


@api_view(['GET'])
@require_admin_auth
def admin_system_logs(request):
    """Get user action logs for admin dashboard with pagination"""
    from django.utils import timezone
    from datetime import timedelta
    
    # Get pagination parameters
    page = int(request.GET.get('page', 1))
    page_size = int(request.GET.get('page_size', 20))
    user_type = request.GET.get('user_type', 'all')
    days = request.GET.get('days', 14)
    
    # Calculate date range
    if days == 'all':
        start_date = None
    else:
        try:
            days = int(days)
            start_date = timezone.now() - timedelta(days=days)
        except (ValueError, TypeError):
            start_date = timezone.now() - timedelta(days=14)
    
    # Get real user activities (including guest activities)
    user_activities = ActivityLog.objects.exclude(
        action__in=['SYSTEM_ERROR', 'SYSTEM_STATUS', 'PERFORMANCE_ALERT', 'SECURITY_ALERT', 'API_ERROR', 'DATABASE_ERROR', 'VALIDATION_ERROR', 'AUTHENTICATION_ERROR']
    )
    
    if start_date:
        user_activities = user_activities.filter(timestamp__gte=start_date)
    
    # Apply user type filter
    if user_type == 'authenticated':
        user_activities = user_activities.filter(user__isnull=False)
    elif user_type == 'guest':
        user_activities = user_activities.filter(user__isnull=True)
    
    # Get total count for pagination
    total_count = user_activities.count()
    
    # Apply pagination
    start = (page - 1) * page_size
    end = start + page_size
    user_activities = user_activities.select_related('user').order_by('-timestamp')[start:end]
    
    # Process activities
    data = []
    for activity in user_activities:
        user_name = 'Unknown'
        
        # Parse details
        details_dict = {}
        if activity.details:
            try:
                if isinstance(activity.details, str):
                    import json
                    details_dict = json.loads(activity.details)
                else:
                    details_dict = activity.details
            except (json.JSONDecodeError, TypeError):
                details_dict = {}
        
        if details_dict and details_dict.get('actor'):
            user_name = details_dict.get('actor')
        elif activity.user:
            user_name = activity.user.get_full_name() or activity.user.username
        
        # Generate better descriptions based on action
        description = activity.description or activity.action.replace('_', ' ').title()
        
        data.append({
            'id': activity.id,
            'date': activity.timestamp.strftime('%Y-%m-%d'),
            'time': activity.timestamp.strftime('%H:%M:%S'),
            'user': user_name,
            'action': activity.action,
            'description': description,
            'details': details_dict,
            'severity': 'info'
        })
    
    # Calculate pagination info
    has_next = end < total_count
    has_previous = page > 1
    
    return Response({
        'logs': data,
        'pagination': {
            'page': page,
            'page_size': page_size,
            'total': total_count,
            'has_next': has_next,
            'has_previous': has_previous,
            'total_pages': (total_count + page_size - 1) // page_size
        }
    })


@api_view(['GET'])
@require_admin_auth
def admin_error_logs(request):
    """Get error logs for admin dashboard with pagination"""
    from django.utils import timezone
    from datetime import timedelta
    
    # Get pagination parameters
    page = int(request.GET.get('page', 1))
    page_size = int(request.GET.get('page_size', 20))
    days = request.GET.get('days', 14)
    severity_filter = request.GET.get('severity', '')
    
    # Calculate date range
    if days == 'all':
        start_date = None
    else:
        try:
            days = int(days)
            start_date = timezone.now() - timedelta(days=days)
        except (ValueError, TypeError):
            start_date = timezone.now() - timedelta(days=14)
    
    # Get error activities
    error_activities = ActivityLog.objects.filter(
        action__in=['SYSTEM_ERROR', 'API_ERROR', 'DATABASE_ERROR', 'VALIDATION_ERROR', 'AUTHENTICATION_ERROR']
    )
    
    if start_date:
        error_activities = error_activities.filter(timestamp__gte=start_date)
    
    # Get total count for pagination
    total_count = error_activities.count()
    
    # Apply pagination
    start = (page - 1) * page_size
    end = start + page_size
    error_activities = error_activities.select_related('user').order_by('-timestamp')[start:end]
    
    data = []
    for activity in error_activities:
        user_name = 'Unknown'
        user_role = 'unknown'
        
        # Parse details
        details_dict = {}
        if activity.details:
            try:
                if isinstance(activity.details, str):
                    import json
                    details_dict = json.loads(activity.details)
                else:
                    details_dict = activity.details
            except (json.JSONDecodeError, TypeError):
                details_dict = {}
        
        if details_dict and details_dict.get('actor'):
            user_name = details_dict.get('actor')
        elif activity.user:
            user_name = activity.user.get_full_name() or activity.user.username
            if hasattr(activity.user, 'userprofile'):
                user_role = activity.user.userprofile.role
        else:
            # For system events without a user, show more specific information
            if details_dict:
                if details_dict.get('path'):
                    user_name = f"System ({details_dict.get('path', 'Unknown Path')})"
                elif details_dict.get('component'):
                    user_name = f"System ({details_dict.get('component')})"
                elif details_dict.get('module'):
                    user_name = f"System ({details_dict.get('module')})"
                else:
                    user_name = f"System ({activity.action})"
            else:
                user_name = f"System ({activity.action})"
        
        # Determine severity based on action type
        severity = 'error'
        if activity.action in ['API_ERROR', 'VALIDATION_ERROR']:
            severity = 'warning'
        elif activity.action in ['AUTHENTICATION_ERROR']:
            severity = 'info'
        
        data.append({
            'id': activity.id,
            'date': activity.timestamp.strftime('%Y-%m-%d'),
            'time': activity.timestamp.strftime('%H:%M:%S'),
            'user': user_name,
            'action': activity.action,
            'description': activity.description,
            'details': details_dict,
            'severity': severity
        })
    
    # Calculate pagination info
    has_next = end < total_count
    has_previous = page > 1
    
    return Response({
        'logs': data,
        'pagination': {
            'page': page,
            'page_size': page_size,
            'total': total_count,
            'has_next': has_next,
            'has_previous': has_previous,
            'total_pages': (total_count + page_size - 1) // page_size
        }
    })


@api_view(['DELETE'])
def admin_clear_activity_logs(request):
    """Clear all activity logs (admin only)"""
    try:
        # Check for admin authentication - more flexible approach
        admin_name = request.META.get('HTTP_X_USER', '')
        admin_role = request.META.get('HTTP_X_USER_ROLE', '')
        admin_id = request.META.get('HTTP_X_USER_ID', '')
        
        # Also check Django user authentication
        is_authenticated_user = hasattr(request, 'user') and request.user and request.user.is_authenticated
        is_admin_user = False
        
        if is_authenticated_user:
            # Check if user is admin via Django user model
            if request.user.is_superuser or request.user.is_staff:
                is_admin_user = True
            # Check if user has admin role in profile
            elif hasattr(request.user, 'userprofile') and request.user.userprofile.role == 'admin':
                is_admin_user = True
        
        # Allow access if either header-based or Django user-based admin auth
        if not ((admin_name and admin_role == 'admin' and admin_id) or is_admin_user):
            return Response({'error': 'Unauthorized access. Admin authentication required.'}, status=401)
        
        # Get confirmation from request data
        confirm = request.data.get('confirm', False)
        if not confirm:
            return Response({
                'error': 'Confirmation required. Send {"confirm": true} to clear all logs.'
            }, status=400)
        
        # Count logs before deletion
        total_logs = ActivityLog.objects.count()
        
        # Clear all activity logs
        ActivityLog.objects.all().delete()
        
        # Log this admin action
        user_name = 'Unknown'
        if admin_name:
            user_name = admin_name
        elif is_authenticated_user:
            user_name = request.user.get_full_name() or request.user.username
        
        # Create a new log entry for this admin action
        ActivityLog.objects.create(
            user=request.user if is_authenticated_user else None,
            action='admin_cleared_logs',
            description=f"Admin {user_name} cleared all activity logs ({total_logs} entries removed)",
            details={
                'actor': user_name,
                'logs_cleared': total_logs,
                'admin_action': True,
                'auth_method': 'header' if admin_name else 'django_user'
            }
        )
        
        return Response({
            'message': f'Successfully cleared {total_logs} activity logs',
            'logs_cleared': total_logs
        })
        
    except Exception as e:
        return Response({
            'error': f'Failed to clear logs: {str(e)}'
        }, status=500)


@api_view(['GET'])
@require_admin_auth
def admin_recent_activity(request):
    """Get recent system activity for admin dashboard"""
    try:
        recent_activities = ActivityLog.objects.select_related('user').order_by('-timestamp')[:10]
        data = []
        for activity in recent_activities:
            # Use the same logic as admin_system_logs to get the correct user name
            user_name = 'Unknown'
            user_role = 'unknown'
            
            # Try to get user name from details.actor first, then from user
            details_dict = {}
            if activity.details:
                try:
                    # Parse details if it's a JSON string
                    if isinstance(activity.details, str):
                        import json
                        details_dict = json.loads(activity.details)
                    else:
                        details_dict = activity.details
                except (json.JSONDecodeError, TypeError):
                    details_dict = {}
            
            if details_dict and details_dict.get('actor'):
                user_name = details_dict.get('actor')
            elif activity.user:
                user_name = activity.user.get_full_name() or activity.user.username
                if hasattr(activity.user, 'userprofile'):
                    user_role = activity.user.userprofile.role
            else:
                # For system events without a user, show more specific information
                if activity.action in ['SYSTEM_ERROR', 'PERFORMANCE_ALERT', 'SECURITY_ALERT']:
                    # Extract source information from details
                    if details_dict:
                        if details_dict.get('path'):
                            user_name = f"System ({details_dict.get('path', 'Unknown Path')})"
                        elif details_dict.get('component'):
                            user_name = f"System ({details_dict.get('component')})"
                        elif details_dict.get('module'):
                            user_name = f"System ({details_dict.get('module')})"
                        else:
                            user_name = f"System ({activity.action})"
                    else:
                        user_name = f"System ({activity.action})"
            
            data.append({
                'id': activity.id,
                'date': activity.timestamp.strftime('%Y-%m-%d'),
                'user': user_name,
                'action': activity.action,
                'details': activity.details,
            })
        return Response(data)
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'[ADMIN ERROR] admin_recent_activity failed: {error_trace}')
        # Return empty array with 200 status to prevent UI breakage
        return Response({
            'data': [],
            'error': 'Unable to load recent activity. Please try refreshing the page.',
            'partial': True
        }, status=200)


@api_view(['GET'])
def admin_quick_actions(request):
    """Get quick actions for admin dashboard"""
    actions = [
        {
            'title': 'Manage Librarians',
            'description': 'Add, edit, or remove librarian accounts',
            'url': '/admin/librarians',
            'icon': '👥'
        },
        {
            'title': 'View System Logs',
            'description': 'Monitor system activity and user actions',
            'url': '/admin/logs',
            'icon': '📋'
        },
        {
            'title': 'System Settings',
            'description': 'Configure system parameters and preferences',
            'url': '/admin/settings',
            'icon': '⚙️'
        }
    ]
    return Response(actions)


@api_view(['GET'])
@require_admin_auth
def admin_librarians_list(request):
    """Get list of librarians with search functionality"""
    from django.contrib.auth.models import User
    from django.db.models import Q
    
    search_query = request.GET.get('q', '')
    
    # Get all users with librarian role
    librarians = UserProfile.objects.filter(role='librarian').select_related('user')
    
    # Apply search filter if provided
    if search_query:
        librarians = librarians.filter(
            Q(user__first_name__icontains=search_query) |
            Q(user__last_name__icontains=search_query) |
            Q(user__username__icontains=search_query) |
            Q(user__email__icontains=search_query)
        )
    
    data = []
    for profile in librarians:
        user = profile.user
        data.append({
            'id': user.id,
            'username': user.username,
            'firstName': user.first_name,
            'lastName': user.last_name,
            'email': user.email,
            'fullName': user.get_full_name() or user.username,
            'department': 'N/A',  # UserProfile doesn't have department field
            'isActive': user.is_active,
            'dateJoined': user.date_joined.strftime('%Y-%m-%d'),
            'lastLogin': user.last_login.strftime('%Y-%m-%d %H:%M') if user.last_login else 'Never',
        })
    
    return Response(data)


@api_view(['POST'])
@require_admin_auth
def admin_create_librarian(request):
    """Create a new librarian account"""
    from django.contrib.auth.models import User
    from django.contrib.auth.hashers import make_password
    
    try:
        data = request.data
        
        # Validate required fields
        required_fields = ['firstName', 'lastName', 'email', 'username', 'password']
        for field in required_fields:
            if not data.get(field):
                return Response({'error': f'{field} is required'}, status=400)
        
        email = (data.get('email') or '').strip()
        if not email:
            return Response({'error': 'Email is required'}, status=400)
        
        # Check if username or email already exists
        if User.objects.filter(username=data['username']).exists():
            return Response({'error': 'Username already exists'}, status=400)
        
        if User.objects.filter(email__iexact=email).exists():
            return Response({'error': 'Email already exists'}, status=400)
        
        # Security rule: prevent username == password (case-insensitive),
        # except for seeded default accounts: 'admin' and 'librarian'
        uname = (data['username'] or '').strip()
        pwd = (data['password'] or '').strip()
        if uname.lower() == pwd.lower() and uname.lower() not in ['admin', 'librarian']:
            return Response({'error': 'Password cannot be the same as the username.'}, status=400)

        # Create user
        user = User.objects.create_user(
            username=data['username'],
            email=email,
            password=data['password'],
            first_name=data['firstName'],
            last_name=data['lastName'],
            is_active=True
        )
        
        # Create user profile
        profile = UserProfile.objects.create(
            user=user,
            role='librarian'
        )
        
        return Response({
            'id': user.id,
            'username': user.username,
            'firstName': user.first_name,
            'lastName': user.last_name,
            'email': user.email,
            'fullName': user.get_full_name(),
            'department': 'N/A',  # UserProfile doesn't have department field
            'isActive': user.is_active,
            'dateJoined': user.date_joined.strftime('%Y-%m-%d'),
        }, status=201)
        
    except Exception as e:
        return Response({'error': str(e)}, status=500)


@api_view(['POST'])
@require_librarian_auth
def reconcile_guest_sessions(request):
    """
    Backfill and normalize GuestSessionInfo records from ActivityLog and ThesisView.
    - Creates missing GuestSessionInfo rows for historical guest_session_created logs
    - Fills missing gender/category/course using latest available details
    - No destructive deletes; idempotent and safe to run multiple times
    """
    try:
        from apps.models import GuestSessionInfo, ActivityLog, ThesisView

        created = 0
        updated = 0
        checked = 0

        # 1) Ensure a GuestSessionInfo exists for each logged guest session creation
        logs = ActivityLog.objects.filter(action='guest_session_created').only('details', 'timestamp').order_by('timestamp')
        for log in logs:
            details = getattr(log, 'details', {}) or {}
            session_id = details.get('sessionId') or details.get('session_id')
            if not session_id:
                continue
            checked += 1
            first_name = ''
            last_name = ''
            guest_name = details.get('guestName') or ''
            if guest_name:
                parts = str(guest_name).split(' ', 1)
                first_name = parts[0]
                last_name = parts[1] if len(parts) > 1 else ''

            gender = details.get('gender') or None
            category = details.get('category') or None
            course = details.get('course') or None

            gsi, was_created = GuestSessionInfo.objects.get_or_create(
                session_id=session_id,
                defaults={
                    'first_name': first_name or 'Guest',
                    'last_name': last_name or '',
                    'gender': gender,
                    'category': category,
                    'course': course,
                }
            )
            if was_created:
                created += 1
            else:
                # 2) Fill missing fields from latest ActivityLog or ThesisView
                needs_update = False
                if not gsi.gender and gender:
                    gsi.gender = gender
                    needs_update = True
                if not gsi.category and category:
                    gsi.category = category
                    needs_update = True
                if not gsi.course and course:
                    gsi.course = course
                    needs_update = True

                if not (gsi.gender and gsi.category and gsi.course):
                    # Try latest log for this session id
                    latest = ActivityLog.objects.filter(
                        action='guest_session_created',
                        details__sessionId=session_id
                    ).order_by('-timestamp').first()
                    if latest:
                        d = latest.details or {}
                        if not gsi.gender and d.get('gender'):
                            gsi.gender = d.get('gender')
                            needs_update = True
                        if not gsi.category and d.get('category'):
                            gsi.category = d.get('category')
                            needs_update = True
                        if not gsi.course and d.get('course'):
                            gsi.course = d.get('course')
                            needs_update = True

                if not (gsi.gender and gsi.category):
                    # Try ThesisView records keyed by session id
                    tv = ThesisView.objects.filter(guest_identifier=session_id).order_by('-viewed_at').first()
                    if tv:
                        if not gsi.gender and tv.gender:
                            gsi.gender = tv.gender
                            needs_update = True
                        if not gsi.category and tv.category:
                            gsi.category = tv.category
                            needs_update = True
                        if not gsi.course and tv.course:
                            gsi.course = tv.course
                            needs_update = True

                if needs_update:
                    gsi.save(update_fields=['gender', 'category', 'course'])
                    updated += 1

        return Response({
            'status': 'success',
            'created': created,
            'updated': updated,
            'checked': checked,
            'message': 'Guest session reconciliation complete'
        })
    except Exception as e:
        logger.error(f"Error reconciling guest sessions: {e}")
        return Response({'status': 'error', 'message': str(e)}, status=500)

@api_view(['PUT'])
def admin_update_librarian(request, pk):
    """Update librarian account"""
    from django.contrib.auth.models import User
    
    try:
        user = User.objects.get(id=pk)
        profile = user.userprofile
        
        data = request.data
        
        # Update user fields
        if 'firstName' in data:
            user.first_name = data['firstName']
        if 'lastName' in data:
            user.last_name = data['lastName']
        if 'email' in data:
            user.email = data['email']
        if 'isActive' in data:
            user.is_active = data['isActive']
        # Optional password update
        if data.get('password'):
            user.set_password(data['password'])
        
        user.save()
        
        # Update profile fields (department not supported in UserProfile model)
        # profile.save()  # No additional fields to update
        
        return Response({
            'id': user.id,
            'username': user.username,
            'firstName': user.first_name,
            'lastName': user.last_name,
            'email': user.email,
            'fullName': user.get_full_name(),
            'department': 'N/A',  # UserProfile doesn't have department field
            'isActive': user.is_active,
            'dateJoined': user.date_joined.strftime('%Y-%m-%d'),
            'lastLogin': user.last_login.strftime('%Y-%m-%d %H:%M') if user.last_login else 'Never',
        })
        
    except User.DoesNotExist:
        return Response({'error': 'Librarian not found'}, status=404)
    except Exception as e:
        return Response({'error': str(e)}, status=500)


@api_view(['DELETE'])
def admin_delete_librarian(request, pk):
    """Delete/deactivate librarian account"""
    from django.contrib.auth.models import User
    
    try:
        user = User.objects.get(id=pk)
        
        # Instead of deleting, deactivate the user
        user.is_active = False
        user.save()
        
        return Response({'message': 'Librarian account deactivated successfully'})
        
    except User.DoesNotExist:
        return Response({'error': 'Librarian not found'}, status=404)
    except Exception as e:
        return Response({'error': str(e)}, status=500)


# ===== Access Codes API =====
from django.utils.crypto import get_random_string

@csrf_exempt
@api_view(['GET'])
# @require_librarian_auth  # TEMPORARILY DISABLED FOR DEBUGGING
def access_codes_list(request):
    """Get access codes list with pagination (librarian only)"""
    logger.debug(f"[ACCESS CODES] access_codes_list called - Method: {request.method}, Path: {request.path}")
    try:
        status_filter = request.GET.get('status', 'all')
        try:
            page_number = int(request.GET.get('page', 1))
        except Exception:
            page_number = 1
        try:
            page_size = int(request.GET.get('page_size', 10))
        except Exception:
            page_size = 10

        qs = AccessCode.objects.all()
        if status_filter in ['unused', 'used', 'expired']:
            qs = qs.filter(status=status_filter)
        qs = qs.order_by('-created_at')

        paginator = Paginator(qs, page_size)
        try:
            page_obj = paginator.page(page_number)
        except PageNotAnInteger:
            page_obj = paginator.page(1)
        except EmptyPage:
            page_obj = paginator.page(paginator.num_pages)

        items = []
        for ac in page_obj:
            items.append({
                'id': ac.id,
                'code': ac.code,
                'status': ac.status,
                'usedBy': ac.used_by_name or '',
                'usedAt': ac.used_at.strftime('%Y-%m-%d %H:%M') if ac.used_at else None,
                'date': ac.created_at.strftime('%Y-%m-%d')
            })

        return Response({
            'results': items,
            'count': paginator.count,
            'num_pages': paginator.num_pages,
            'current_page': page_obj.number,
            'has_next': page_obj.has_next(),
            'has_previous': page_obj.has_previous(),
        })
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'ERROR in access_codes_list: {error_trace}')
        # Return 200 status with error message to prevent UI breakage
        return Response({
            'error': f'Failed to load access codes: {str(e)}',
            'results': [],
            'count': 0,
            'num_pages': 1,
            'current_page': 1,
            'has_next': False,
            'has_previous': False,
            'partial': True  # Indicates partial/error state
        }, status=200)


@csrf_exempt
@api_view(['POST'])
def access_codes_generate(request):
    count = 10
    try:
        count = int((request.data or {}).get('count', 10))
    except Exception:
        count = 10
    created = []
    for _ in range(max(1, min(count, 100))):
        code = get_random_string(6, allowed_chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789')
        ac, _ = AccessCode.objects.get_or_create(code=code)
        ac.status = 'unused'
        ac.save()
        created.append({'id': ac.id, 'code': ac.code, 'status': ac.status, 'date': ac.created_at.strftime('%Y-%m-%d')})
    return Response({'created': created})


@api_view(['DELETE'])
@require_librarian_auth
def access_codes_clear(request):
    """Clear all access codes (librarian only)"""
    try:
        # Delete all access codes
        deleted_count = AccessCode.objects.all().delete()[0]
        
        return Response({
            'message': f'Successfully cleared {deleted_count} access codes',
            'deleted_count': deleted_count
        })
    except Exception as e:
        return Response({'error': f'Failed to clear access codes: {str(e)}'}, status=500)

@csrf_exempt
@api_view(['POST'])
def access_verify(request):
    """Verify and consume an access code for public users.
    Body: { code, name, email }
    Returns: { ok: true } and marks code as used.
    """
    code = (request.data or {}).get('code', '').strip().upper()
    name = (request.data or {}).get('name', '').strip()
    email = (request.data or {}).get('email', '').strip()
    if not code:
        return Response({'ok': False, 'error': 'code is required'}, status=400)
    try:
        ac = AccessCode.objects.get(code=code)
    except AccessCode.DoesNotExist:
        return Response({'ok': False, 'error': 'invalid'}, status=404)
    if ac.status == 'expired':
        return Response({'ok': False, 'error': 'expired'}, status=400)
    if ac.status == 'used':
        return Response({'ok': False, 'error': 'used'}, status=400)
    # Mark as used
    ac.status = 'used'
    ac.used_by_name = name
    ac.used_by_email = email
    ac.used_at = timezone.now()
    ac.save()
    # Log activity
    ActivityLog.objects.create(
        user=None, 
        action='user_login', 
        details={
            'accessCode': code, 
            'name': name, 
            'email': email,
            'actor': name  # Add actor for consistent logging
        }
    )
    return Response({'ok': True})


@csrf_exempt
@api_view(['POST'])
@permission_classes([AllowAny])
def auth_login(request):
    """Authenticate user and return role + basic profile.
    Accepts { usernameOrEmail, password }.
    """
    from django.contrib.auth.models import User
    data = request.data or {}
    identifier = (data.get('username') or data.get('usernameOrEmail') or data.get('email') or '').strip()
    password = (data.get('password') or '').strip()
    if not identifier or not password:
        return Response({'error': 'username/email and password are required'}, status=400)

    # Support login via email
    user = None
    if '@' in identifier:
        try:
            matched = User.objects.get(email__iexact=identifier)
            user = authenticate(request, username=matched.username, password=password)
        except User.DoesNotExist:
            user = None
        # Fallback: some users might use email as their username
        if not user:
            user = authenticate(request, username=identifier, password=password)
    else:
        user = authenticate(request, username=identifier, password=password)

    if not user:
        return Response({'error': 'Invalid credentials'}, status=401)
    if not user.is_active:
        return Response({'error': 'Account is inactive'}, status=403)

    login(request, user)
    role = 'student'
    if hasattr(user, 'userprofile'):
        role = user.userprofile.role
    elif user.is_staff or user.is_superuser:
        role = 'admin'

    return Response({
        'id': user.id,
        'username': user.username,
        'fullName': user.get_full_name() or user.username,
        'email': user.email,
        'role': role
    })


@csrf_exempt
@api_view(['POST'])
@permission_classes([AllowAny])
def auth_logout(request):
    try:
        logout(request)
        return Response({'ok': True})
    except Exception as e:
        return Response({'error': str(e)}, status=500)


@api_view(['POST'])
@csrf_exempt
def forgot_password(request):
    """
    Password resets via email are intentionally disabled.
    This endpoint returns a consistent response so the frontend can display guidance.
    """
    logging.info("Password reset requested but email functionality is disabled.")
    return Response({
        'error': 'Email-based password resets are disabled. Please contact the administrator to reset your password.'
    }, status=400)


@api_view(['POST'])
@csrf_exempt
def reset_password(request):
    """Reset password using token from email"""
    from django.contrib.auth.models import User
    from django.contrib.auth.tokens import default_token_generator
    from django.utils.http import urlsafe_base64_decode
    from django.utils.encoding import force_str
    
    try:
        data = request.data or {}
        uid = data.get('uid', '').strip()
        token = data.get('token', '').strip()
        new_password = data.get('password', '').strip()
        
        if not uid or not token or not new_password:
            return Response({'error': 'uid, token, and password are required'}, status=400)
        
        if len(new_password) < 8:
            return Response({'error': 'Password must be at least 8 characters'}, status=400)
        
        # Decode user ID
        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id)
        except (TypeError, ValueError, User.DoesNotExist):
            return Response({'error': 'Invalid reset link'}, status=400)
        
        # Verify token
        if not default_token_generator.check_token(user, token):
            return Response({'error': 'Invalid or expired reset link'}, status=400)
        
        # Set new password
        user.set_password(new_password)
        user.save()
        
        return Response({'message': 'Password has been reset successfully'}, status=200)
        
    except Exception as e:
        logging.error(f"Password reset error: {str(e)}")
        return Response({'error': 'An error occurred. Please try again later.'}, status=500)

@api_view(['GET'])
@require_admin_auth
def test_email_connection(request):
    """Email system deprecated - provide consistent response to admin tools."""
    return Response({
        'success': False,
        'message': 'Email functionality has been removed from iThesis.'
    }, status=410)


@api_view(['POST'])
@require_admin_auth
def send_test_email(request):
    """Email system deprecated - block attempts to send emails."""
    logging.info("Admin attempted to send a test email, but email functionality is disabled.")
    return Response({
        'success': False,
        'message': 'Email functionality has been removed from iThesis.'
    }, status=410)


@api_view(['GET'])
def get_signed_document_url(request, pk):
    """Get a signed URL for accessing a thesis document"""
    try:
        # Get user role and name from request
        user_role = 'guest'  # Default
        user_name = 'Guest'
        
        if hasattr(request, 'user') and request.user.is_authenticated:
            if request.user.is_staff:
                user_role = 'admin'
            else:
                user_role = 'librarian'
            user_name = request.user.get_full_name() or request.user.username
        else:
            # For guest users, try to get name from query params or headers
            user_name = request.GET.get('user_name', 'Guest')
            if request.META.get('HTTP_X_USER'):
                user_name = request.META.get('HTTP_X_USER')
        
        # Get expiry hours from query params (default 1 hour)
        expiry_hours = int(request.GET.get('expiry_hours', 1))
        expiry_hours = min(max(expiry_hours, 1), 24)  # Between 1-24 hours
        
        # Generate signed URL
        result = signed_url_service.get_document_access_url(pk, user_role, user_name, expiry_hours)
        
        if result['success']:
            return Response({
                'success': True,
                'signed_url': result['url'],
                'expires_at': result['expires_at'],
                'expires_in_hours': result['expires_in_hours']
            })
        else:
            return Response({
                'success': False,
                'error': result['error']
            }, status=400)
            
    except Exception as e:
        return Response({
            'success': False,
            'error': f'Error generating signed URL: {str(e)}'
        }, status=500)


@api_view(['GET', 'HEAD'])
def serve_executive_summary(request, pk):
    """Serve executive summary file for a thesis with robust path resolution.
    Supports both GET and HEAD requests for validation and serving."""
    from django.http import FileResponse, Http404, StreamingHttpResponse
    import os
    from django.conf import settings
    
    from django.db import connection
    
    try:
        logger.debug(f"[EXEC SUMMARY] request for thesis ID: {pk}")
        thesis = Thesis.objects.get(pk=pk)
        logger.debug(f"[EXEC SUMMARY] Thesis found: {thesis.id}")
        
        if not thesis.executive_summary_file:
            logger.info("[EXEC SUMMARY] No executive summary file attached to this thesis")
            return Response({'error': 'No executive summary available for this thesis'}, status=404)
        
        # Comprehensive file path resolution strategy (same as document serving)
        file_path = None
        tried_paths = []
        needs_save = False  # Track if we need to save the thesis object
        
        try:
            # Strategy 0: Use stored absolute path (HIGHEST PRIORITY - most reliable)
            if thesis.executive_summary_absolute_path:
                candidate = thesis.executive_summary_absolute_path
                tried_paths.append(('Stored absolute path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[EXEC SUMMARY] Found via stored absolute path: {file_path}")
            
            # Strategy 1: Use Django's file.path if available
            if not file_path and hasattr(thesis.executive_summary_file, 'path') and thesis.executive_summary_file.path:
                candidate = os.path.abspath(thesis.executive_summary_file.path)
                tried_paths.append(('Django .path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[EXEC SUMMARY] Found via Django .path: {file_path}")
                    # Auto-repair: Update absolute path if missing
                    if not thesis.executive_summary_absolute_path:
                        thesis.executive_summary_absolute_path = file_path
                        needs_save = True
                        logger.debug("[EXEC SUMMARY] Auto-repaired absolute path for executive summary")
            
            # Strategy 2: Build from MEDIA_ROOT + stored file path
            if not file_path:
                candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file)))
                tried_paths.append(('MEDIA_ROOT + path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[EXEC SUMMARY] Found via MEDIA_ROOT: {file_path}")
                    # Auto-repair: Update absolute path
                    thesis.executive_summary_absolute_path = file_path
                    needs_save = True
                    logger.debug("[EXEC SUMMARY] Auto-repaired absolute path for executive summary")
            
            # Strategy 3: Try with 'executive_summaries/' prefix removed (legacy compatibility)
            if not file_path:
                clean_path = str(thesis.executive_summary_file).replace('executive_summaries/', '', 1) if str(thesis.executive_summary_file).startswith('executive_summaries/') else str(thesis.executive_summary_file)
                candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, 'executive_summaries', clean_path))
                tried_paths.append(('Legacy path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[EXEC SUMMARY] Found via legacy path: {file_path}")
                    # Auto-repair: Update absolute path
                    thesis.executive_summary_absolute_path = file_path
                    needs_save = True
                    logger.debug("[EXEC SUMMARY] Auto-repaired absolute path for executive summary")
            
            # Strategy 4: Search in executive_summaries directory by filename
            if not file_path:
                filename = os.path.basename(str(thesis.executive_summary_file))
                summaries_root = os.path.join(settings.MEDIA_ROOT, 'executive_summaries')
                tried_paths.append(('Filename search', f"{summaries_root}/**/{filename}"))
                
                # Walk through all subdirectories
                if os.path.exists(summaries_root):
                    for root, dirs, files in os.walk(summaries_root):
                        if filename in files:
                            candidate = os.path.join(root, filename)
                            if os.path.isfile(candidate):
                                file_path = candidate
                                logger.debug(f"[EXEC SUMMARY] Found via filename search: {file_path}")
                                # Auto-repair: Update absolute path
                                thesis.executive_summary_absolute_path = file_path
                                needs_save = True
                                logger.debug("[EXEC SUMMARY] Auto-repaired absolute path for executive summary")
                                break
            
            # If still not found, try to restore from backup before giving up
            if not file_path:
                filename = os.path.basename(str(thesis.executive_summary_file))
                backup_summaries_dir = os.path.join(settings.MEDIA_ROOT, 'backups', 'executive_summaries')
                
                if os.path.exists(backup_summaries_dir):
                    for root, dirs, files in os.walk(backup_summaries_dir):
                        if filename in files:
                            backup_path = os.path.join(root, filename)
                            # Try to restore to expected location
                            expected_dir = os.path.dirname(os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file)))
                            os.makedirs(expected_dir, exist_ok=True)
                            expected_path = os.path.join(settings.MEDIA_ROOT, str(thesis.executive_summary_file))
                            try:
                                import shutil
                                shutil.copy2(backup_path, expected_path)
                                file_path = os.path.abspath(expected_path)
                                # Update absolute path
                                thesis.executive_summary_absolute_path = file_path
                                needs_save = True
                                logger.info(f"[EXEC SUMMARY] Restored executive summary from backup: {file_path}")
                                tried_paths.append(('Backup restoration', file_path))
                                break
                            except Exception as restore_error:
                                logger.warning(f"[EXEC SUMMARY] Failed to restore from backup: {str(restore_error)}")
                                tried_paths.append(('Backup restoration (failed)', backup_path))
            
            # Batch save all changes at once to reduce database connections
            if needs_save:
                thesis.save(update_fields=['executive_summary_absolute_path'])
            
            # If still not found, log all attempts and return error
            if not file_path:
                error_msg = f"Executive summary file not found after trying {len(tried_paths)} strategies:\n"
                for strategy, path in tried_paths:
                    error_msg += f"  - {strategy}: {path}\n"
                logger.warning(f"[EXEC SUMMARY] {error_msg}")
                
                # Create system note for monitoring
                try:
                    SystemNote.objects.create(
                        title=f"Missing executive summary for thesis {thesis.id}",
                        content=error_msg,
                        category='error',
                        severity='high'
                    )
                except:
                    pass
                
                return Response({
                    'error': 'Executive summary file not found',
                    'thesis_id': thesis.id,
                    'stored_path': str(thesis.executive_summary_file)
                }, status=404)
            
        except Exception as e:
            logger.exception(f"[EXEC SUMMARY] Critical error in executive summary file resolution: {str(e)}")
            return Response({'error': f'File resolution error: {str(e)}'}, status=500)
        
        # Verify file exists and get size
        if not os.path.exists(file_path) or not os.path.isfile(file_path):
            return Response({'error': 'File not found at resolved path'}, status=404)
        
        file_size = os.path.getsize(file_path)
        logger.debug(f"[EXEC SUMMARY] Serving executive summary: {file_path} (size={file_size} bytes)")
        
        # Handle HEAD request
        if request.method == 'HEAD':
            head_resp = Response(status=200)
            head_resp['Content-Type'] = 'application/pdf'
            head_resp['Content-Length'] = str(file_size)
            head_resp['Accept-Ranges'] = 'bytes'
            head_resp['Content-Disposition'] = f'inline; filename="{os.path.basename(file_path)}"'
            head_resp['Access-Control-Allow-Origin'] = '*'
            return head_resp
        
        # Handle byte ranges for streaming
        range_header = request.META.get('HTTP_RANGE', '').strip()
        if range_header and 'bytes=' in range_header:
            try:
                ranges = range_header.split('=')[1]
                start_str, end_str = ranges.split('-')
                start = int(start_str) if start_str else 0
                end = int(end_str) if end_str else file_size - 1
                
                if start >= file_size or end >= file_size or start > end:
                    return Response({'error': 'Invalid range'}, status=416)
                
                def file_iterator():
                    with open(file_path, 'rb') as f:
                        f.seek(start)
                        remaining = end - start + 1
                        while remaining > 0:
                            chunk_size = min(8192, remaining)
                            chunk = f.read(chunk_size)
                            if not chunk:
                                break
                            remaining -= len(chunk)
                            yield chunk
                
                response = StreamingHttpResponse(file_iterator(), status=206)
                response['Content-Type'] = 'application/pdf'
                response['Content-Range'] = f'bytes {start}-{end}/{file_size}'
                response['Content-Length'] = str(end - start + 1)
                response['Accept-Ranges'] = 'bytes'
                response['Content-Disposition'] = f'inline; filename="{os.path.basename(file_path)}"'
                response['Access-Control-Allow-Origin'] = '*'
                return response
            except Exception as range_error:
                logger.warning(f"[EXEC SUMMARY] Range request error: {str(range_error)}")
                # Fall through to full file serve
        
        # Serve full file - use context manager to ensure file is properly closed
        file_handle = open(file_path, 'rb')
        try:
            response = FileResponse(
                file_handle,
                content_type='application/pdf',
                as_attachment=False
            )
            response['Content-Length'] = str(file_size)
            response['Content-Disposition'] = f'inline; filename="{os.path.basename(file_path)}"'
            response['Accept-Ranges'] = 'bytes'
            response['Access-Control-Allow-Origin'] = '*'
            response['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
            response['Access-Control-Allow-Headers'] = 'Range, Content-Range'
            # FileResponse will close the file handle when response is finished
            return response
        except Exception as file_error:
            # Ensure file is closed on error
            file_handle.close()
            raise file_error
        
    except Thesis.DoesNotExist:
        logger.info(f"[EXEC SUMMARY] Thesis with ID {pk} not found")
        # Close database connection on error to free it up
        connection.close()
        return Response({'error': 'Thesis not found'}, status=404)
    except Exception as e:
        import traceback
        logger.error(f"[EXEC SUMMARY] Error serving executive summary: {str(e)}")
        logger.debug(traceback.format_exc())
        # Close database connection on error to free it up
        connection.close()
        return Response({'error': f'Error serving executive summary: {str(e)}'}, status=500)

@api_view(['GET', 'HEAD'])
def serve_document_signed(request, pk):
    """Serve thesis document using signed URL with validation"""
    try:
        # Get token from query parameters
        token = request.GET.get('token')
        expires = request.GET.get('expires')
        
        if not token or not expires:
            return Response({
                'error': 'Missing token or expires parameter'
            }, status=400)
        
        # Get user role from request
        user_role = 'guest'  # Default
        if hasattr(request, 'user') and request.user.is_authenticated:
            if request.user.is_staff:
                user_role = 'admin'
            else:
                user_role = 'librarian'
        
        # Validate signed URL and get payload
        validation = signed_url_service.validate_signed_url(pk, token, user_role)
        
        if not validation['valid']:
            return Response({
                'error': f'Invalid or expired token: {validation["reason"]}'
            }, status=403)
        
        # Extract user name from the signed URL payload
        user_name = 'Unknown'
        if 'payload' in validation:
            user_name = validation['payload'].get('user_name', 'Unknown')
        
        # Get thesis and serve document (reuse existing logic)
        thesis = Thesis.objects.get(pk=pk)
        
        if not thesis.document_file:
            return Response({
                'error': 'Thesis document not found'
            }, status=404)
        
        # NOTE: View counting is now done when "View Details" button is clicked,
        # not when the PDF document is accessed via signed URL.

        # Serve the document directly
        from django.http import FileResponse, Http404
        import os
        from django.conf import settings
        
        # Comprehensive file path resolution (same as main document serving)
        file_path = None
        tried_paths = []
        needs_save = False  # Track if we need to save the thesis object
        
        try:
            # Strategy 0: Use stored absolute path (HIGHEST PRIORITY)
            if thesis.document_file_absolute_path:
                candidate = thesis.document_file_absolute_path
                tried_paths.append(('Stored absolute path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[SIGNED DOC] Found via stored absolute path: {file_path}")
            
            # Strategy 1: Use Django's file.path if available
            if not file_path and hasattr(thesis.document_file, 'path') and thesis.document_file.path:
                candidate = os.path.abspath(thesis.document_file.path)
                tried_paths.append(('Django .path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[SIGNED DOC] Found via Django .path: {file_path}")
                    # Auto-repair: Update absolute path if missing or incorrect
                    if not thesis.document_file_absolute_path or thesis.document_file_absolute_path != file_path:
                        thesis.document_file_absolute_path = file_path
                        needs_save = True
                        logger.debug("[SIGNED DOC] Auto-repaired absolute path for document")
            
            # Strategy 2: Build from MEDIA_ROOT + stored file path
            if not file_path:
                candidate = os.path.abspath(os.path.join(settings.MEDIA_ROOT, str(thesis.document_file)))
                tried_paths.append(('MEDIA_ROOT + path', candidate))
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    file_path = candidate
                    logger.debug(f"[SIGNED DOC] Found via MEDIA_ROOT: {file_path}")
                    # Auto-repair: Update absolute path
                    thesis.document_file_absolute_path = file_path
                    needs_save = True
                    logger.debug("[SIGNED DOC] Auto-repaired absolute path for document")
            
            # Strategy 3: Search by filename
            if not file_path:
                filename = os.path.basename(str(thesis.document_file))
                theses_root = os.path.join(settings.MEDIA_ROOT, 'theses')
                tried_paths.append(('Filename search', f"{theses_root}/**/{filename}"))
                
                if os.path.exists(theses_root):
                    for root, dirs, files in os.walk(theses_root):
                        if filename in files:
                            candidate = os.path.join(root, filename)
                            if os.path.isfile(candidate):
                                file_path = candidate
                                logger.debug(f"[SIGNED DOC] Found via filename search: {file_path}")
                                # Auto-repair: Update absolute path
                                thesis.document_file_absolute_path = file_path
                                needs_save = True
                                logger.debug("[SIGNED DOC] Auto-repaired absolute path for document")
                                break
            
            # Batch save all changes at once to reduce database connections
            if needs_save:
                thesis.save(update_fields=['document_file_absolute_path'])
            
            # If still not found, return error
            if not file_path:
                error_msg = f"Document file not found after trying {len(tried_paths)} strategies"
                logger.warning(f"[SIGNED DOC] {error_msg}")
                return Response({'error': 'File not found'}, status=404)
            
        except Exception as e:
            logger.exception(f"[SIGNED DOC] Critical error in file resolution: {str(e)}")
            import traceback
            from django.db import connection
            connection.close()  # Close database connection on error
            return Response({'error': f'File resolution error: {str(e)}'}, status=500)
        
        # For HEAD requests, just return headers without body
        if request.method == 'HEAD':
            response = Response(status=200)
            response['Content-Type'] = 'application/pdf'
            if file_path and os.path.exists(file_path):
                response['Content-Length'] = str(os.path.getsize(file_path))
            response['Content-Disposition'] = 'inline; filename="thesis.pdf"'
            return response
        
        # Serve the file with caching and optimization
        import hashlib
        import time
        
        # Generate ETag based on file path and modification time for better caching
        file_stat = os.stat(file_path)
        etag_value = hashlib.md5(f"{file_path}_{file_stat.st_mtime}_{file_stat.st_size}".encode()).hexdigest()
        
        # Check if client has cached version (304 Not Modified)
        if request.META.get('HTTP_IF_NONE_MATCH') == etag_value:
            response = Response(status=304)
            response['ETag'] = etag_value
            return response
        
        # Use StreamingHttpResponse for better performance with large files
        from django.http import StreamingHttpResponse
        
        def file_iterator(file_path, chunk_size=8192):
            with open(file_path, 'rb') as f:
                while True:
                    chunk = f.read(chunk_size)
                    if not chunk:
                        break
                    yield chunk
        
        response = StreamingHttpResponse(
            file_iterator(file_path),
            content_type='application/pdf'
        )
        response['Content-Disposition'] = 'inline; filename="thesis.pdf"'
        response['X-Frame-Options'] = 'ALLOWALL'
        
        # Add caching headers for better performance
        response['Cache-Control'] = 'public, max-age=3600, must-revalidate'  # Cache for 1 hour
        response['ETag'] = etag_value
        response['Last-Modified'] = time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime(file_stat.st_mtime))
        
        # Check if it's embedded in iframe
        embedded = request.GET.get('embedded', 'false').lower() == 'true'
        if embedded:
            # Set headers to prevent browser from opening PDF natively
            response['Content-Security-Policy'] = "frame-ancestors *"
            response['X-Content-Type-Options'] = 'nosniff'
        
        return response
        
    except Thesis.DoesNotExist:
        from django.db import connection
        connection.close()  # Close database connection on error
        return Response({
            'error': 'Thesis not found'
        }, status=404)
    except Exception as e:
        from django.db import connection
        import traceback
        traceback.print_exc()
        connection.close()  # Close database connection on error
        return Response({
            'error': f'Error serving document: {str(e)}'
        }, status=500)


@api_view(['GET'])
def debug_preview_certificate(request):
    """Debug endpoint to preview certificate generation using librarian CertificateGenerator logic"""
    try:
        # Create sample thesis data that matches the librarian interface structure
        sample_thesis = {
            'id': 999,
            'title': 'SAMPLE THESIS TITLE: A COMPREHENSIVE STUDY OF MODERN TECHNOLOGY',
            'authors': ['JOHN DOE', 'JANE SMITH'],
            'department': 'College of Informatics and Computing Sciences (CICS)',
            'yearSubmitted': 2024,
            'trackingCode': 'THS-2024-12345',
            'submittedAt': '2024-01-15T10:30:00Z',
            'approvedAt': '2024-01-16T14:20:00Z'
        }
        
        # Use the same certificate generation logic as the librarian interface
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import inch
        from reportlab.lib import colors
        from io import BytesIO
        import os
        
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=0.5*inch, bottomMargin=0.5*inch)
        styles = getSampleStyleSheet()
        story = []
        
        # University header (matching librarian interface)
        header_style = ParagraphStyle(
            'UniversityHeader',
            parent=styles['Heading1'],
            fontSize=16,
            spaceAfter=20,
            alignment=1,  # Center alignment
            textColor=colors.darkblue,
            fontName='Helvetica-Bold'
        )
        
        story.append(Paragraph("BATANGAS STATE UNIVERSITY", header_style))
        story.append(Paragraph("THE NATIONAL ENGINEERING UNIVERSITY", header_style))
        story.append(Paragraph("Lipa Campus — Library Services", header_style))
        story.append(Spacer(1, 20))
        
        # Certificate title
        cert_title_style = ParagraphStyle(
            'CertTitle',
            parent=styles['Heading1'],
            fontSize=18,
            spaceAfter=30,
            alignment=1,
            textColor=colors.darkblue,
            fontName='Helvetica-Bold'
        )
        story.append(Paragraph("CERTIFICATE OF THESIS SUBMISSION", cert_title_style))
        story.append(Spacer(1, 20))
        
        # Certificate content
        content_style = ParagraphStyle(
            'CertContent',
            parent=styles['Normal'],
            fontSize=12,
            spaceAfter=12,
            alignment=0,  # Left alignment
            fontName='Helvetica'
        )
        
        story.append(Paragraph("This is to certify that:", content_style))
        story.append(Spacer(1, 12))
        
        # Student names
        for author in sample_thesis['authors']:
            story.append(Paragraph(f"<b>{author}</b>", content_style))
        
        story.append(Paragraph("has successfully submitted their thesis entitled:", content_style))
        story.append(Spacer(1, 12))
        story.append(Paragraph(f"<b>\"{sample_thesis['title']}\"</b>", content_style))
        story.append(Spacer(1, 20))
        
        # Department and details
        story.append(Paragraph(f"Department: <b>{sample_thesis['department']}</b>", content_style))
        story.append(Paragraph(f"Academic Year: <b>{sample_thesis['yearSubmitted']}</b>", content_style))
        story.append(Paragraph(f"Date Submitted: <b>{sample_thesis['submittedAt'][:10]}</b>", content_style))
        story.append(Paragraph(f"Tracking Code: <b>{sample_thesis['trackingCode']}</b>", content_style))
        story.append(Spacer(1, 30))
        
        # Signature section
        story.append(Paragraph("Librarian Signature: _________________________", content_style))
        story.append(Paragraph("Date: _________________________", content_style))
        story.append(Spacer(1, 20))
        story.append(Paragraph("This certificate is generated by the iThesis Library Management System", 
                              ParagraphStyle('Footer', parent=styles['Normal'], fontSize=8, alignment=1, textColor=colors.grey)))
        
        doc.build(story)
        buffer.seek(0)
        
        response = FileResponse(
            buffer,
            content_type='application/pdf',
            as_attachment=False
        )
        response['Content-Disposition'] = 'inline; filename="certificate_preview.pdf"'
        return response
        
    except Exception as e:
        return Response({'error': f'Error generating certificate preview: {str(e)}'}, status=500)


@api_view(['GET'])
def debug_preview_form(request):
    """Debug endpoint to preview consent form using Library.pdf reference"""
    try:
        # Create sample thesis data
        sample_thesis = {
            'id': 999,
            'title': 'SAMPLE THESIS TITLE: A COMPREHENSIVE STUDY OF MODERN TECHNOLOGY',
            'authors': ['JOHN DOE', 'JANE SMITH'],
            'department': 'College of Informatics and Computing Sciences (CICS)',
            'yearSubmitted': 2024,
            'trackingCode': 'THS-2024-12345',
            'submittedAt': '2024-01-15T10:30:00Z',
            'approvedAt': '2024-01-16T14:20:00Z'
        }
        
        # Use ReportLab to generate consent form matching Library.pdf
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import inch
        from reportlab.lib import colors
        from io import BytesIO
        
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=0.5*inch, bottomMargin=0.5*inch)
        styles = getSampleStyleSheet()
        story = []
        
        # Republic of the Philippines
        republic_style = ParagraphStyle(
            'Republic',
            parent=styles['Normal'],
            fontSize=9,
            alignment=1,  # Center
            fontName='Times-Roman'
        )
        story.append(Paragraph("Republic of the Philippines", republic_style))
        story.append(Spacer(1, 5))
        
        # University header
        header_style = ParagraphStyle(
            'UniversityHeader',
            parent=styles['Heading1'],
            fontSize=13,
            spaceAfter=5,
            alignment=1,  # Center alignment
            fontName='Times-Bold'
        )
        
        story.append(Paragraph("BATANGAS STATE UNIVERSITY", header_style))
        
        # University subtitle
        subtitle_style = ParagraphStyle(
            'UniversitySubtitle',
            parent=styles['Normal'],
            fontSize=11,
            spaceAfter=5,
            alignment=1,  # Center alignment
            fontName='Times-Roman'
        )
        story.append(Paragraph("The National Engineering University", subtitle_style))
        story.append(Paragraph("Lipa Campus", subtitle_style))
        story.append(Spacer(1, 5))
        
        # Address
        address_style = ParagraphStyle(
            'Address',
            parent=styles['Normal'],
            fontSize=8,
            alignment=1,
            fontName='Times-Roman'
        )
        story.append(Paragraph("A Tasco Drive, Bgy. Marawoy Lipa City, Batangas, Philippines 4217", address_style))
        story.append(Spacer(1, 5))
        
        # Contact info
        contact_style = ParagraphStyle(
            'Contact',
            parent=styles['Normal'],
            fontSize=8,
            alignment=1,
            fontName='Times-Roman'
        )
        story.append(Paragraph("Tel Nos: (+63 43) 980-0385; 980-0387; 980-0092 loc. 3110", contact_style))
        story.append(Paragraph("E-mail Address: library.lipa@g.batstate-u.edu.ph", contact_style))
        story.append(Paragraph("Website Address: http://www.library.batstate-u.edu.ph", contact_style))
        story.append(Spacer(1, 10))
        
        # Add University Logo (placeholder - would need actual image file)
        # story.append(Image('path/to/batstateu.jpg', width=0.8*inch, height=0.8*inch))
        
        # Form title
        title_style = ParagraphStyle(
            'FormTitle',
            parent=styles['Heading1'],
            fontSize=14,
            spaceAfter=5,
            alignment=1,  # Center alignment
            fontName='Times-Bold'
        )
        story.append(Paragraph("THESIS/DISSERTATION PUBLICITY CONSENT FORM", title_style))
        
        subtitle_style = ParagraphStyle(
            'FormSubtitle',
            parent=styles['Normal'],
            fontSize=10,
            alignment=1,
            fontName='Times-Roman'
        )
        story.append(Paragraph("For Online Document Delivery (Scanning Services)", subtitle_style))
        story.append(Spacer(1, 15))
        
        # Form content style
        content_style = ParagraphStyle(
            'FormContent',
            parent=styles['Normal'],
            fontSize=11,
            spaceAfter=6,
            alignment=0,  # Left alignment
            fontName='Times-Roman'
        )
        
        # Dear Researcher(s)
        story.append(Paragraph("Dear Researcher(s),", content_style))
        story.append(Spacer(1, 8))
        
        # First paragraph
        para1 = 'The library offers "Online Document Delivery or Scanning Services" to allow authorized users (students, faculty, researchers) to request scanned copies of specific chapters of books and approved theses or dissertations.'
        story.append(Paragraph(para1, content_style))
        story.append(Spacer(1, 8))
        
        # Second paragraph
        para2 = 'To support this initiative while maintaining ethical standards and confidentiality, we kindly ask for your informed consent regarding the selective public dissemination of your academic work.'
        story.append(Paragraph(para2, content_style))
        story.append(Spacer(1, 15))
        
        # CONSENT AND AGREEMENT section
        section_style = ParagraphStyle(
            'SectionHeader',
            parent=styles['Normal'],
            fontSize=12,
            spaceAfter=8,
            fontName='Times-Bold'
        )
        story.append(Paragraph("CONSENT AND AGREEMENT", section_style))
        
        story.append(Paragraph("I/We, the undersigned author(s) of the thesis/dissertation titled:", content_style))
        story.append(Spacer(1, 6))
        
        # Thesis title
        title_quote_style = ParagraphStyle(
            'TitleQuote',
            parent=content_style,
            fontName='Times-Bold',
            leftIndent=10
        )
        story.append(Paragraph('"' + sample_thesis['title'] + '"', title_quote_style))
        story.append(Spacer(1, 8))
        
        story.append(Paragraph("submitted to Batangas State University, The National Engineering University – Lipa Campus do hereby grant the Office of the Library Services the permission to:", content_style))
        story.append(Spacer(1, 8))
        
        # Permission items
        story.append(Paragraph("1. Publicize and deliver only selected parts of my thesis/dissertation upon request through the Online Document Delivery and Scanning Services.", content_style))
        story.append(Spacer(1, 6))
        
        # Add the red slogan
        slogan_style = ParagraphStyle(
            'Slogan',
            parent=styles['Normal'],
            fontSize=10,
            alignment=1,  # Center
            fontName='Times-Italic',
            textColor=colors.red
        )
        story.append(Paragraph("Leading Innovations, Transforming Lives, Building the Nation", slogan_style))
        story.append(Spacer(1, 8))
        
        story.append(Paragraph("2. Automatically publicize the following sections:", content_style))
        story.append(Spacer(1, 6))
        
        # Auto-publicize sections
        auto_sections = ['• Abstract', '• Appendices', '• References/Bibliography']
        for section in auto_sections:
            indent_style = ParagraphStyle(
                'Indent',
                parent=content_style,
                leftIndent=15
            )
            story.append(Paragraph(section, indent_style))
            story.append(Spacer(1, 5))
        
        story.append(Spacer(1, 8))
        story.append(Paragraph("3. Publicize any of the following chapters (Chapters 1-5) based on my selected consent (please check those you allow to be shared upon request):", content_style))
        story.append(Spacer(1, 6))
        
        # Chapter checkboxes
        chapters = [
            'Chapter 1 – Introduction',
            'Chapter 2 – Review of Related Literature',
            'Chapter 3 – Methodology',
            'Chapter 4 – Results and Discussion',
            'Chapter 5 – Summary, Conclusion, and Recommendations'
        ]
        
        for chapter in chapters:
            checkbox_style = ParagraphStyle(
                'Checkbox',
                parent=content_style,
                leftIndent=15
            )
            story.append(Paragraph("☐ " + chapter, checkbox_style))
            story.append(Spacer(1, 5))
        
        story.append(Spacer(1, 8))
        
        # Note
        note_style = ParagraphStyle(
            'Note',
            parent=content_style,
            fontName='Times-Italic',
            fontSize=10
        )
        story.append(Paragraph("Note: Only one chapter will be delivered per request. Full copies of thesis/dissertations will not be provided under any circumstance through this service.", note_style))
        story.append(Spacer(1, 15))
        
        # CONFIDENTIALITY AND USAGE POLICY section
        story.append(Paragraph("CONFIDENTIALITY AND USAGE POLICY", section_style))
        
        policy_items = [
            "The library ensures the confidentiality of all personal and sensitive information included in your thesis/dissertation.",
            "Requests for scanned chapters will be handled strictly for academic, research, or scholarly purposes.",
            "Requesters will be informed of their responsibility not to reproduce, redistribute, or misuse the content.",
            "Your thesis/dissertation remains your intellectual property, and this consent does not transfer copyright."
        ]
        
        for item in policy_items:
            story.append(Paragraph("• " + item, content_style))
            story.append(Spacer(1, 3))
        
        story.append(Spacer(1, 10))
        
        # DECLARATION section
        story.append(Paragraph("DECLARATION", section_style))
        
        declaration = "By signing this form, I/we acknowledge that I/we have read and understood the above terms, and voluntarily grant the BatStateU, TheNEU – Lipa Campus, Office of the Library Services permission to publicize and distribute the specified parts of my thesis/dissertation as described."
        story.append(Paragraph(declaration, content_style))
        story.append(Spacer(1, 20))
        
        # Signature table - Auto-filled with author names
        author_names = sample_thesis['authors']
        sig_data = [
            ['Name(s) of Author(s)', 'Signature(s)'],
        ]
        
        # Add up to 4 author rows, auto-filling names
        for i in range(4):
            if i < len(author_names):
                sig_data.append([author_names[i], ''])  # Auto-fill name, leave signature blank
            else:
                sig_data.append(['', ''])  # Empty row
        
        sig_table = Table(sig_data, colWidths=[3*inch, 3*inch])
        sig_table.setStyle(TableStyle([
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (0, 0), 'Times-Bold'),
            ('FONTNAME', (1, 0), (1, 0), 'Times-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 11),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
            ('TOPPADDING', (0, 0), (-1, -1), 4),
            ('LINEBELOW', (0, 1), (-1, -1), 0.5, colors.black),
            # Make author names bold
            ('FONTNAME', (0, 1), (0, 4), 'Times-Bold'),
        ]))
        
        story.append(sig_table)
        story.append(Spacer(1, 10))
        story.append(Paragraph("Date: _________________________", content_style))
        story.append(Spacer(1, 20))
        
        # Footer
        footer_style = ParagraphStyle(
            'Footer',
            parent=styles['Normal'],
            fontSize=10,
            alignment=1,
            fontName='Times-Bold',
            textColor=colors.red
        )
        story.append(Paragraph("Leading Innovations, Transforming Lives, Building the Nation", footer_style))
        
        doc.build(story)
        buffer.seek(0)
        
        response = FileResponse(
            buffer,
            content_type='application/pdf',
            as_attachment=False
        )
        response['Content-Disposition'] = 'inline; filename="consent_form_preview.pdf"'
        return response
        
    except Exception as e:
        return Response({'error': f'Error generating consent form preview: {str(e)}'}, status=500)

@api_view(['GET'])
def generate_document_from_library(request):
    """Generate certificate or form from scratch to exactly match Library templates.

    Query params:
      - thesis: thesis ID
      - type: 'form' | 'certificate'
      - authors: comma-separated author names (optional, overrides thesis authors)
      - department: department name (optional, overrides thesis department)
      - title: thesis title (optional, overrides thesis title)
      - date: custom date in YYYY-MM-DD format (optional)
      - chapter_1, chapter_2, chapter_3, chapter_4, chapter_5: 'true'/'false' for form checkboxes
    """
    try:
        thesis_id = int(request.GET.get('thesis', '0'))
        doc_type = (request.GET.get('type') or 'certificate').lower()
        if not thesis_id:
            return Response({'error': 'Missing thesis parameter'}, status=400)

        th = Thesis.objects.get(pk=thesis_id)
        
        # Allow override from query params, otherwise use thesis data
        authors_param = request.GET.get('authors', '')
        if authors_param:
            authors = [a.strip() for a in authors_param.split(',') if a.strip()]
        else:
            authors = [a.name for a in th.authors.all()]
        
        department_param = request.GET.get('department', '')
        department = department_param if department_param else (th.department.name if th.department else '')
        
        title_param = request.GET.get('title', '')
        title = title_param.strip() if title_param else (th.title or '').strip()
        
        # Get custom date or use thesis date
        custom_date = request.GET.get('date', '')
        if custom_date:
            try:
                issued = datetime.strptime(custom_date, '%Y-%m-%d')
            except ValueError:
                issued = th.approved_at or th.submitted_at or timezone.now()
        else:
            issued = th.approved_at or th.submitted_at or timezone.now()
        
        # Get chapter selections for form (default all false if not specified)
        chapter_selections = {}
        for i in range(1, 6):
            chapter_key = f'chapter_{i}'
            chapter_selections[chapter_key] = request.GET.get(chapter_key, 'false').lower() == 'true'

        # Lazy imports to keep module light
        from reportlab.lib.pagesizes import letter
        from reportlab.pdfgen import canvas as rl_canvas
        from reportlab.pdfbase import pdfmetrics
        from reportlab.platypus import Paragraph, Table, TableStyle
        from reportlab.lib.styles import ParagraphStyle
        from reportlab.lib.enums import TA_JUSTIFY, TA_CENTER, TA_LEFT
        from reportlab.lib.units import inch
        from reportlab.lib import colors
        from io import BytesIO
        from django.conf import settings
        import os

        # Find logo file in public folder, support multiple extensions
        project_root = os.path.abspath(os.path.join(settings.BASE_DIR, '..'))
        public_dir = os.path.join(project_root, 'public')
        # Prefer university-logo.*; keep old names as fallback
        candidate_names = [
            'university-logo.png',
            'university-logo.jpg',
            'university-logo.jpeg',
            'university-logo.webp',
            'batstate-u_logo.png',
            'batstate-u_logo.jpg',
            'batstate-u_logo.jpeg',
            'batstate-u_logo.webp',
        ]
        logo_path = None
        for name in candidate_names:
            path = os.path.join(public_dir, name)
            if os.path.exists(path):
                logo_path = path
                break
        
        # Import document generator
        from apps.document_generator import generate_certificate, generate_consent_form

        # Generate PDF using the document generator
        logo_to_use = logo_path if (logo_path and os.path.exists(logo_path)) else None
        if doc_type == 'form':
            pdf_buffer = generate_consent_form(
                authors=authors,
                department=department,
                title=title,
                issued_date=issued,
                chapter_selections=chapter_selections,
                logo_path=logo_to_use
            )
        else:  # certificate
            pdf_buffer = generate_certificate(
                authors=authors,
                department=department,
                title=title,
                issued_date=issued,
                logo_path=logo_to_use
            )
        
        # Read PDF content for database storage
        pdf_content = pdf_buffer.read()
        pdf_buffer.seek(0)
        
        # Validate PDF content
        if not pdf_content or len(pdf_content) == 0:
            logger.warning(f'PDF content is empty for thesis {th.id}, type {doc_type}')
            return Response({'error': 'Generated PDF is empty'}, status=500)
        
        # Save to database as GeneratedDocument
        try:
            # Check if document already exists for this thesis and type
            existing = GeneratedDocument.objects.filter(
                thesis=th, 
                doc_type=doc_type
            ).first()
            
            if existing:
                # Update existing document
                existing.file.delete(save=False)  # Delete old file
                existing.file.save(
                    f'{th.tracking_code}_{doc_type}.pdf',
                    ContentFile(pdf_content, name=f'{th.tracking_code}_{doc_type}.pdf'),
                    save=True
                )
                logger.info(f'Updated GeneratedDocument for thesis {th.id}, type {doc_type}, file size: {len(pdf_content)} bytes')
                
                # Track certificate request for analytics (even for updates)
                try:
                    # Get requestor info from query params or headers
                    requestor_name = request.GET.get('requestor_name', '')
                    gender = request.GET.get('gender', '').strip() or None
                    category = request.GET.get('category', '').strip() or None
                    course = request.GET.get('course', '').strip() or None
                    
                    # If no requestor name provided, use librarian name or default
                    if not requestor_name:
                        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
                            requestor_name = request.user.get_full_name() or request.user.username
                        elif request.META.get('HTTP_X_USER'):
                            requestor_name = request.META.get('HTTP_X_USER')
                        else:
                            requestor_name = 'Unknown'
                    
                    # Determine requestor department from requestor info (per official mapping).
                    # - Students: map by selected course (preferred source of truth)
                    # - Faculty/Outside Researcher: no academic department mapping in DB by default
                    # - Fallback: thesis.department (only if we truly cannot map)
                    requestor_dept = None
                    try:
                        from apps.course_mapping import get_department_for_course
                        if category == 'Student' and course:
                            dept_code = get_department_for_course(course)
                            if dept_code:
                                requestor_dept = Department.objects.filter(code=dept_code).first()
                    except Exception:
                        requestor_dept = None
                    if requestor_dept is None and category == 'Student':
                        requestor_dept = th.department
                    
                    # Create certificate request record
                    cert_request = CertificateRequest.objects.create(
                        thesis=th,
                        requestor_name=requestor_name,
                        gender=gender,
                        category=category,
                        course=course,
                        department=requestor_dept,
                        doc_type=doc_type,
                        delivered_at=timezone.now(),
                        delivered_on_time=True,  # Assume on-time for now (can be enhanced)
                        created_by=getattr(request, 'user', None) if hasattr(request, 'user') and request.user.is_authenticated else None
                    )
                    logger.info(f'Created CertificateRequest {cert_request.id} for thesis {th.id}, type {doc_type} (update)')
                except Exception as track_error:
                    logger.error(f"Error tracking certificate request: {track_error}")
                    # Don't fail the generation if tracking fails
            else:
                # Create new document
                doc = GeneratedDocument.objects.create(
                    thesis=th,
                    doc_type=doc_type,
                    file=ContentFile(pdf_content, name=f'{th.tracking_code}_{doc_type}.pdf'),
                    created_by=getattr(request, 'user', None) if hasattr(request, 'user') and request.user.is_authenticated else None,
                )
                logger.info(f'Created GeneratedDocument {doc.id} for thesis {th.id}, type {doc_type}, file size: {len(pdf_content)} bytes')
                
                # Track certificate request for analytics
                try:
                    # Get requestor info from query params or headers
                    requestor_name = request.GET.get('requestor_name', '')
                    gender = request.GET.get('gender', '').strip() or None
                    category = request.GET.get('category', '').strip() or None
                    course = request.GET.get('course', '').strip() or None
                    
                    # If no requestor name provided, use librarian name or default
                    if not requestor_name:
                        if hasattr(request, 'user') and request.user and request.user.is_authenticated:
                            requestor_name = request.user.get_full_name() or request.user.username
                        elif request.META.get('HTTP_X_USER'):
                            requestor_name = request.META.get('HTTP_X_USER')
                        else:
                            requestor_name = 'Unknown'
                    
                    # Determine requestor department from requestor info (per official mapping).
                    # - Students: map by selected course (preferred source of truth)
                    # - Faculty/Outside Researcher: no academic department mapping in DB by default
                    # - Fallback: thesis.department (only if we truly cannot map)
                    requestor_dept = None
                    try:
                        from apps.course_mapping import get_department_for_course
                        if category == 'Student' and course:
                            dept_code = get_department_for_course(course)
                            if dept_code:
                                requestor_dept = Department.objects.filter(code=dept_code).first()
                    except Exception:
                        requestor_dept = None
                    if requestor_dept is None and category == 'Student':
                        requestor_dept = th.department
                    
                    # Create certificate request record
                    cert_request = CertificateRequest.objects.create(
                            thesis=th,
                            requestor_name=requestor_name,
                            gender=gender,
                            category=category,
                            course=course,
                            department=requestor_dept,
                            doc_type=doc_type,
                            delivered_at=timezone.now(),
                            delivered_on_time=True,  # Assume on-time for now (can be enhanced)
                            created_by=getattr(request, 'user', None) if hasattr(request, 'user') and request.user.is_authenticated else None
                        )
                    logger.info(f'Created CertificateRequest {cert_request.id} for thesis {th.id}, type {doc_type}')
                except Exception as track_error:
                    logger.error(f"Error tracking certificate request: {track_error}")
                    # Don't fail the generation if tracking fails
        except Exception as save_err:
            # Log error with traceback but don't fail - still return the PDF
            import traceback
            logger.error(f'ERROR: Failed to save GeneratedDocument for thesis {th.id}, type {doc_type}: {save_err}')
            logger.error(traceback.format_exc())
        
        # Return the PDF
        return FileResponse(pdf_buffer, as_attachment=False, content_type='application/pdf')

    except Exception as e:
        import traceback
        logger.error('ERROR generating PDF: %s', traceback.format_exc())
        return Response({'error': f'Failed to generate: {str(e)}'}, status=500, content_type='application/json')