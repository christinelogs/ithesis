"""
Version 1 API URL patterns for iThesis
"""
from django.urls import path, include
from ithesis_backend.views import (
    cache_stats,
    clear_cache,
    get_departments,
    dashboard_summary,
    recent_submissions,
    browse_theses,
    thesis_detail,
    check_soft_delete_status,
    deleted_theses_list,
    recover_thesis,
    thesis_track,
    submit_thesis,
    extract_thesis_fields,
    serve_document,
    serve_document_signed,
    record_thesis_view,
    approve_thesis,
    reject_thesis,
    serve_executive_summary,
    serve_thumbnail,
    get_similar_theses,
    nlp_enrich,
    nlp_enrich_queue,
    nlp_enrich_status,
    nlp_enrich_sse,
    get_signed_document_url,
    auth_login,
    forgot_password,
    reset_password,
    test_email_connection,
    send_test_email,
    generate_document_from_library,
    generated_docs_list_create,
    generated_docs_delete,
    debug_delete_mock_theses,
    # Analytics endpoints
    analytics_summary,
    analytics_recent_activity,
    analytics_thesis_usage_monthly,
    analytics_certificate_requests_monthly,
    analytics_thesis_submissions_monthly,
    analytics_monthly_dashboard,
    export_analytics_csv,
    export_analytics_report,
    export_monthly_report_pdf,
    export_official_usage_report_pdf,
    export_monthly_report_csv,
    export_monthly_report_xlsx,
    reconcile_guest_sessions,
    track_guest_session,
    # Admin endpoints
    admin_dashboard_summary,
    admin_recent_activity,
    admin_quick_actions,
    admin_librarians_list,
    admin_create_librarian,
    admin_update_librarian,
    admin_delete_librarian,
    admin_system_logs,
    admin_error_logs,
    admin_clear_activity_logs,
    # Access code endpoints (librarian/public)
    access_codes_list,
    access_codes_generate,
    access_codes_clear,
    access_verify,
)
from apps.error_handlers import handle_404, handle_500, handle_403, handle_400
from apps.api_versioning import api_version_info, api_health_check
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

# Try to import Prometheus exports
try:
    from django_prometheus import exports
    PROMETHEUS_AVAILABLE = True
except ImportError:
    PROMETHEUS_AVAILABLE = False

urlpatterns = [
    # API Information endpoints
    path('version/', api_version_info, name='v1_api_version'),
    path('health/', api_health_check, name='v1_api_health'),
    
    # Core API endpoints
    # Dashboard (used by librarian/admin pages)
    path('dashboard/summary', dashboard_summary, name='dashboard_summary'),
    path('dashboard/recent-submissions', recent_submissions, name='recent_submissions'),
    # Analytics (used by librarian analytics page)
    path('analytics/summary', analytics_summary, name='analytics_summary'),
    path('analytics/recent-activity', analytics_recent_activity, name='analytics_recent_activity'),
    path('analytics/thesis-usage-monthly', analytics_thesis_usage_monthly, name='analytics_thesis_usage_monthly'),
    path('analytics/certificate-requests-monthly', analytics_certificate_requests_monthly, name='analytics_certificate_requests_monthly'),
    path('analytics/thesis-submissions-monthly', analytics_thesis_submissions_monthly, name='analytics_thesis_submissions_monthly'),
    path('analytics/monthly-dashboard', analytics_monthly_dashboard, name='analytics_monthly_dashboard'),
    path('analytics/export-csv', export_analytics_csv, name='analytics_export_csv'),
    path('analytics/export-report', export_analytics_report, name='analytics_export_report'),
    path('analytics/export-monthly-pdf', export_monthly_report_pdf, name='export_monthly_report_pdf'),
    path('analytics/export-official-usage-report', export_official_usage_report_pdf, name='export_official_usage_report_pdf'),
    path('analytics/export-monthly-csv', export_monthly_report_csv, name='export_monthly_report_csv'),
    path('analytics/export-monthly-xlsx', export_monthly_report_xlsx, name='export_monthly_report_xlsx'),
    path('analytics/reconcile-guest-sessions', reconcile_guest_sessions, name='analytics_reconcile_guest_sessions'),
    # Guest session tracking (public)
    path('track/guest-session', track_guest_session, name='track_guest_session'),

    # Access Codes for librarian panel (match frontend paths)
    path('librarian/access-codes', access_codes_list, name='librarian_access_codes_list'),
    path('librarian/access-codes/generate', access_codes_generate, name='librarian_access_codes_generate'),
    path('librarian/access-codes/clear', access_codes_clear, name='librarian_access_codes_clear'),
    # Public access code verification
    path('access/verify', access_verify, name='access_verify'),

    # Admin routes
    path('admin/dashboard/summary', admin_dashboard_summary, name='admin_dashboard_summary'),
    path('admin/dashboard/recent-activity', admin_recent_activity, name='admin_recent_activity'),
    path('admin/dashboard/quick-actions', admin_quick_actions, name='admin_quick_actions'),
    path('admin/librarians', admin_librarians_list, name='admin_librarians_list'),
    path('admin/librarians/create', admin_create_librarian, name='admin_create_librarian'),
    path('admin/librarians/<int:pk>', admin_update_librarian, name='admin_update_librarian'),
    path('admin/librarians/<int:pk>/delete', admin_delete_librarian, name='admin_delete_librarian'),
    path('admin/system-logs', admin_system_logs, name='admin_system_logs'),
    path('admin/error-logs', admin_error_logs, name='admin_error_logs'),
    path('admin/clear-logs', admin_clear_activity_logs, name='admin_clear_activity_logs'),

    path('access-codes/', include('apps.access_code_urls')),
    path('search/', include('apps.search_urls')),
    path('exports/', include('apps.export_urls')),
    
    # Add departments endpoint
    path('departments', get_departments, name='departments'),
    path('theses/browse', browse_theses, name='theses_browse'),
    path('theses/<int:pk>', thesis_detail, name='thesis_detail'),
    path('theses/deleted/status', check_soft_delete_status, name='check_soft_delete_status'),
    path('theses/deleted', deleted_theses_list, name='deleted_theses_list'),
    path('theses/<int:pk>/recover', recover_thesis, name='recover_thesis'),
    path('theses/track', thesis_track, name='thesis_track'),
    path('theses/submit', submit_thesis, name='thesis_submit'),
    path('theses/extract-fields', extract_thesis_fields, name='thesis_extract_fields'),
    path('theses/<int:pk>/document', serve_document, name='thesis_document'),
    path('theses/<int:pk>/document-signed', serve_document_signed, name='thesis_document_signed'),
    path('theses/<int:pk>/record-view', record_thesis_view, name='record_thesis_view'),
    path('theses/<int:pk>/approve', approve_thesis, name='approve_thesis'),
    path('theses/<int:pk>/reject', reject_thesis, name='reject_thesis'),
    path('theses/<int:pk>/executive-summary', serve_executive_summary, name='executive_summary'),
    
    # Cache management endpoints
    path('cache/stats/', cache_stats, name='cache_stats'),
    path('cache/clear/', clear_cache, name='clear_cache'),
    
    # Rate limiting endpoints
    path('rate-limit/', include('apps.rate_limit_urls')),
    
    # Database management endpoints
    path('db/', include('apps.db_management_urls')),
    
    # Health check endpoints
    path('system-health/', include('apps.health_urls')),
    
    # Error dashboard endpoints
    path('errors/', include('apps.error_dashboard_urls')),
    
    # API Documentation endpoints
    path('schema/', SpectacularAPIView.as_view(), name='v1_schema'),
    path('docs/', SpectacularSwaggerView.as_view(url_name='v1_schema'), name='v1_swagger-ui'),
    path('redoc/', SpectacularRedocView.as_view(url_name='v1_schema'), name='v1_redoc'),
]

# Add Prometheus metrics endpoint if available
if PROMETHEUS_AVAILABLE:
    urlpatterns.append(path('metrics/', exports.ExportToDjangoView, name='v1_prometheus_metrics'))

# Error handlers
handler404 = handle_404
handler500 = handle_500
handler403 = handle_403
handler400 = handle_400

urlpatterns += [
    path('theses/<int:pk>/thumbnail', serve_thumbnail, name='thesis_thumbnail'),
    path('ai/similar-theses/<int:thesis_id>', get_similar_theses, name='similar_theses'),
    path('nlp/enrich', nlp_enrich, name='nlp_enrich'),
    path('nlp/enrich/queue', nlp_enrich_queue, name='nlp_enrich_queue'),
    path('nlp/enrich/status/<str:job_id>', nlp_enrich_status, name='nlp_enrich_status'),
    path('nlp/enrich/sse/<str:job_id>', nlp_enrich_sse, name='nlp_enrich_sse'),
    path('theses/<int:pk>/get-signed-url', get_signed_document_url, name='get_signed_url'),
    path('auth/login', auth_login, name='auth_login'),
    path('auth/forgot-password', forgot_password, name='forgot_password'),
    path('auth/reset-password', reset_password, name='reset_password'),
    path('admin/test-email', test_email_connection, name='test_email_connection'),
    path('admin/send-test-email', send_test_email, name='send_test_email'),
    path('generate-document-from-library', generate_document_from_library, name='generate_document_from_library'),
    path('theses/<int:pk>/generate-certificate', generate_document_from_library, name='generate_certificate'),
    path('generated-docs', generated_docs_list_create, name='generated_docs_list_create'),
    path('generated-docs/<int:doc_id>', generated_docs_delete, name='generated_docs_delete'),
    path('debug/delete-mock-theses', debug_delete_mock_theses, name='debug_delete_mock_theses'),
]

# Legacy certificate endpoints are now disabled (commented out)
# path('certificates/generate', old_certificate_view, name='old_generate_certificate'),
# path('certificates/<int:pk>', old_certificate_view, name='old_certificate_detail'),
