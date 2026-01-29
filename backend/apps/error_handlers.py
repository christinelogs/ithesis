"""
Comprehensive error handling for iThesis
"""
import logging
import traceback
from django.http import JsonResponse, HttpResponseServerError
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import DatabaseError, IntegrityError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler
from django.conf import settings
from .logging_config import log_error, log_security_event

logger = logging.getLogger('ithesis.error')

class IThesisError(Exception):
    """Base exception class for iThesis"""
    def __init__(self, message, error_code=None, user_message=None):
        self.message = message
        self.error_code = error_code
        self.user_message = user_message or message
        super().__init__(self.message)

class ValidationError(IThesisError):
    """Custom validation error"""
    def __init__(self, message, field=None, user_message=None):
        self.field = field
        super().__init__(message, 'VALIDATION_ERROR', user_message)

class AuthenticationError(IThesisError):
    """Authentication error"""
    def __init__(self, message, user_message="Authentication failed"):
        super().__init__(message, 'AUTH_ERROR', user_message)

class AuthorizationError(IThesisError):
    """Authorization error"""
    def __init__(self, message, user_message="Access denied"):
        super().__init__(message, 'AUTHZ_ERROR', user_message)

class ResourceNotFoundError(IThesisError):
    """Resource not found error"""
    def __init__(self, message, resource_type=None, user_message=None):
        self.resource_type = resource_type
        user_message = user_message or f"{resource_type or 'Resource'} not found"
        super().__init__(message, 'NOT_FOUND', user_message)

class RateLimitError(IThesisError):
    """Rate limit exceeded error"""
    def __init__(self, message, retry_after=None, limit=None, current=None):
        self.retry_after = retry_after
        self.limit = limit
        self.current = current
        super().__init__(message, 'RATE_LIMIT', "Too many requests. Please try again later.")

class DatabaseError(IThesisError):
    """Database operation error"""
    def __init__(self, message, operation=None, user_message="Database operation failed"):
        self.operation = operation
        super().__init__(message, 'DB_ERROR', user_message)

class FileOperationError(IThesisError):
    """File operation error"""
    def __init__(self, message, file_path=None, operation=None, user_message="File operation failed"):
        self.file_path = file_path
        self.operation = operation
        super().__init__(message, 'FILE_ERROR', user_message)

class ExternalServiceError(IThesisError):
    """External service error"""
    def __init__(self, message, service=None, user_message="External service unavailable"):
        self.service = service
        super().__init__(message, 'EXTERNAL_SERVICE_ERROR', user_message)

def custom_exception_handler(exc, context):
    """Custom exception handler for DRF"""
    # Call REST framework's default exception handler first
    response = exception_handler(exc, context)
    
    if response is not None:
        # Log the error
        log_error(exc, context={'view': context.get('view'), 'request': context.get('request')})
        
        # Customize the error response
        custom_response_data = {
            'error': True,
            'error_type': type(exc).__name__,
            'message': str(exc),
            'timestamp': context.get('request').META.get('HTTP_X_TIMESTAMP', ''),
        }
        
        # Add specific error details
        if isinstance(exc, ValidationError):
            custom_response_data.update({
                'error_code': 'VALIDATION_ERROR',
                'user_message': 'Please check your input and try again.',
                'details': exc.detail if hasattr(exc, 'detail') else None
            })
        elif isinstance(exc, PermissionDenied):
            custom_response_data.update({
                'error_code': 'PERMISSION_DENIED',
                'user_message': 'You do not have permission to perform this action.',
            })
            # Log security event
            log_security_event('PERMISSION_DENIED', str(exc), context.get('request'))
        elif isinstance(exc, DatabaseError):
            custom_response_data.update({
                'error_code': 'DATABASE_ERROR',
                'user_message': 'A database error occurred. Please try again later.',
            })
        else:
            custom_response_data.update({
                'error_code': 'UNKNOWN_ERROR',
                'user_message': 'An unexpected error occurred. Please try again later.',
            })
        
        # Add debug information in development
        if settings.DEBUG:
            custom_response_data['debug_info'] = {
                'traceback': traceback.format_exc(),
                'context': str(context)
            }
        
        response.data = custom_response_data
    
    return response

def handle_404(request, exception):
    """Custom 404 handler"""
    log_error(exception, context={'request': request})
    
    return JsonResponse({
        'error': True,
        'error_type': 'Not Found',
        'error_code': 'NOT_FOUND',
        'message': 'The requested resource was not found.',
        'user_message': 'The page you are looking for does not exist.',
        'path': request.path,
        'timestamp': request.META.get('HTTP_X_TIMESTAMP', ''),
    }, status=404)

def handle_500(request):
    """Custom 500 handler"""
    log_error(Exception("Internal Server Error"), context={'request': request})
    
    return JsonResponse({
        'error': True,
        'error_type': 'Internal Server Error',
        'error_code': 'INTERNAL_ERROR',
        'message': 'An internal server error occurred.',
        'user_message': 'Something went wrong. Please try again later.',
        'timestamp': request.META.get('HTTP_X_TIMESTAMP', ''),
    }, status=500)

def handle_403(request, exception):
    """Custom 403 handler"""
    log_security_event('FORBIDDEN_ACCESS', str(exception), request)
    
    return JsonResponse({
        'error': True,
        'error_type': 'Forbidden',
        'error_code': 'FORBIDDEN',
        'message': 'Access to this resource is forbidden.',
        'user_message': 'You do not have permission to access this resource.',
        'path': request.path,
        'timestamp': request.META.get('HTTP_X_TIMESTAMP', ''),
    }, status=403)

def handle_400(request, exception):
    """Custom 400 handler"""
    log_error(exception, context={'request': request})
    
    return JsonResponse({
        'error': True,
        'error_type': 'Bad Request',
        'error_code': 'BAD_REQUEST',
        'message': 'The request was invalid.',
        'user_message': 'Please check your request and try again.',
        'timestamp': request.META.get('HTTP_X_TIMESTAMP', ''),
    }, status=400)

class ErrorContext:
    """Context manager for error handling with automatic logging"""
    
    def __init__(self, operation_name, request=None, user=None, **context):
        self.operation_name = operation_name
        self.request = request
        self.user = user
        self.context = context
        self.start_time = None
    
    def __enter__(self):
        self.start_time = time.time()
        logger.info(f"Starting operation: {self.operation_name}", extra=self.context)
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        duration = time.time() - self.start_time if self.start_time else 0
        
        if exc_type is None:
            logger.info(f"Operation completed: {self.operation_name} - Duration: {duration:.3f}s", extra=self.context)
        else:
            log_error(exc_val, context={
                'operation': self.operation_name,
                'duration': duration,
                'request': self.request,
                'user': self.user,
                **self.context
            })
            
            # Re-raise the exception
            return False

def safe_execute(func, *args, **kwargs):
    """Safely execute a function with error handling"""
    try:
        return func(*args, **kwargs)
    except IThesisError:
        # Re-raise iThesis errors as-is
        raise
    except Exception as e:
        # Wrap other exceptions
        log_error(e)
        raise IThesisError(f"Unexpected error: {str(e)}")

def validate_required_fields(data, required_fields):
    """Validate that required fields are present"""
    missing_fields = []
    for field in required_fields:
        if field not in data or not data[field]:
            missing_fields.append(field)
    
    if missing_fields:
        raise ValidationError(
            f"Missing required fields: {', '.join(missing_fields)}",
            field=missing_fields[0],
            user_message=f"Please provide: {', '.join(missing_fields)}"
        )

def validate_file_upload(file, allowed_types=None, max_size=None):
    """Validate file upload"""
    if not file:
        raise ValidationError("No file provided", user_message="Please select a file to upload")
    
    if allowed_types and file.content_type not in allowed_types:
        raise ValidationError(
            f"Invalid file type: {file.content_type}",
            user_message=f"Please upload a file of type: {', '.join(allowed_types)}"
        )
    
    if max_size and file.size > max_size:
        size_mb = max_size / (1024 * 1024)
        raise ValidationError(
            f"File too large: {file.size} bytes",
            user_message=f"File size must be less than {size_mb:.1f} MB"
        )

# Import time for ErrorContext
import time
