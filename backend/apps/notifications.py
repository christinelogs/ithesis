"""
Notification system for iThesis error handling and alerts
"""
import logging
import json
from datetime import datetime, timedelta
from django.utils import timezone
from .models import SystemNote, ActivityLog
from .logging_config import get_logger

logger = get_logger('notifications')

class NotificationManager:
    """Centralized notification management"""
    
    def __init__(self):
        self.logger = get_logger('notifications')
    
    def send_error_notification(self, error, context=None, severity='medium'):
        """Send error notification to administrators"""
        try:
            # Log the notification
            self.logger.error(f"Error notification sent: {type(error).__name__} - {str(error)}")
            
            # Create system note
            self._create_system_note(
                f"System Error: {type(error).__name__}",
                f"Error: {str(error)}\nContext: {json.dumps(context or {}, indent=2)}",
                'error',
                severity
            )
            
            # Log to activity log with component information
            component_info = "Unknown Component"
            if context:
                if context.get('path'):
                    component_info = f"API Endpoint: {context.get('path')}"
                elif context.get('component'):
                    component_info = f"Component: {context.get('component')}"
                elif context.get('module'):
                    component_info = f"Module: {context.get('module')}"
            
            self._log_activity(
                'SYSTEM_ERROR',
                f"Error occurred: {type(error).__name__} in {component_info}",
                context
            )
            
        except Exception as e:
            self.logger.error(f"Failed to send error notification: {e}")
    
    def send_security_alert(self, event_type, message, request=None, user=None):
        """Send security alert notification"""
        try:
            self.logger.warning(f"Security alert sent: {event_type} - {message}")
            
            # Create system note
            self._create_system_note(
                f"Security Alert: {event_type}",
                f"Event: {message}\nIP: {request.META.get('REMOTE_ADDR', 'Unknown') if request else 'Unknown'}\nUser: {user.username if user else 'Anonymous'}",
                'security',
                'high'
            )
            
            # Log to activity log with component information
            component_info = "Unknown Component"
            if request:
                if request.path:
                    component_info = f"API Endpoint: {request.path}"
                elif request.META.get('HTTP_REFERER'):
                    component_info = f"Referrer: {request.META.get('HTTP_REFERER')}"
            
            self._log_activity(
                'SECURITY_ALERT',
                f"Security event: {event_type} in {component_info} - {message}",
                {
                    'event_type': event_type,
                    'path': request.path if request else 'Unknown',
                    'ip_address': request.META.get('REMOTE_ADDR', 'Unknown') if request else None,
                    'user_id': user.id if user else None,
                }
            )
            
        except Exception as e:
            self.logger.error(f"Failed to send security alert: {e}")
    
    def send_performance_alert(self, metric_name, value, threshold, context=None):
        """Send performance alert notification"""
        try:
            self.logger.warning(f"Performance alert sent: {metric_name} = {value} (threshold: {threshold})")
            
            # Create system note
            self._create_system_note(
                f"Performance Alert: {metric_name}",
                f"Metric: {metric_name}\nValue: {value}\nThreshold: {threshold}\nContext: {json.dumps(context or {}, indent=2)}",
                'performance',
                'medium'
            )
            
            # Log to activity log with component information
            component_info = "Unknown Component"
            if context:
                if context.get('path'):
                    component_info = f"API Endpoint: {context.get('path')}"
                elif context.get('component'):
                    component_info = f"Component: {context.get('component')}"
                elif context.get('module'):
                    component_info = f"Module: {context.get('module')}"
            
            self._log_activity(
                'PERFORMANCE_ALERT',
                f"Performance threshold exceeded: {metric_name} = {value} in {component_info}",
                context
            )
            
        except Exception as e:
            self.logger.error(f"Failed to send performance alert: {e}")
    
    def send_system_status_notification(self, status, message, details=None):
        """Send system status notification"""
        try:
            self.logger.info(f"System status notification sent: {status} - {message}")
            
            # Create system note
            self._create_system_note(
                f"System Status: {status}",
                f"Status: {status}\nMessage: {message}\nDetails: {json.dumps(details or {}, indent=2)}",
                'system',
                'low' if status == 'healthy' else 'medium'
            )
            
            # Log to activity log
            self._log_activity(
                'SYSTEM_STATUS',
                f"System status changed: {status} - {message}",
                details
            )
            
        except Exception as e:
            self.logger.error(f"Failed to send system status notification: {e}")
    
    def _create_system_note(self, title, content, category, severity):
        """Create a system note"""
        try:
            SystemNote.objects.create(
                title=title,
                content=content,
                category=category,
                severity=severity,
                created_at=timezone.now()
            )
        except Exception as e:
            self.logger.error(f"Failed to create system note: {e}")
    
    def _log_activity(self, action, description, context=None):
        """Log activity to ActivityLog"""
        try:
            # Clean context to make it JSON serializable
            clean_context = {}
            if context:
                for key, value in context.items():
                    if hasattr(value, 'id'):
                        # Handle user objects and other model instances
                        clean_context[key] = {
                            'id': getattr(value, 'id', None),
                            'type': type(value).__name__,
                            'str': str(value)
                        }
                    elif isinstance(value, (str, int, float, bool, list, dict, type(None))):
                        clean_context[key] = value
                    else:
                        clean_context[key] = str(value)
            
            ActivityLog.objects.create(
                action=action,
                description=description,
                details=clean_context,
                timestamp=timezone.now()
            )
        except Exception as e:
            self.logger.error(f"Failed to log activity: {e}")
    
    # Email delivery intentionally removed; alerts are now logged + stored as notes only.

class ErrorNotificationMiddleware:
    """Middleware to handle error notifications"""
    
    def __init__(self, get_response):
        self.get_response = get_response
        self.notification_manager = NotificationManager()
        self.logger = get_logger('notifications')
    
    def __call__(self, request):
        response = self.get_response(request)
        
        # Check for error responses
        if response.status_code >= 400:
            self._handle_error_response(request, response)
        
        return response
    
    def _handle_error_response(self, request, response):
        """Handle error responses and send notifications"""
        try:
            # Determine severity based on status code
            if response.status_code >= 500:
                severity = 'critical'
            elif response.status_code >= 400:
                severity = 'medium'
            else:
                return
            
            # Create error context
            user = getattr(request, 'user', None)
            user_info = 'Anonymous'
            if user and hasattr(user, 'is_authenticated') and user.is_authenticated:
                user_info = user.get_full_name() or user.username
            elif user and hasattr(user, 'username'):
                user_info = user.username
            
            error_context = {
                'status_code': response.status_code,
                'path': request.path,
                'method': request.method,
                'user': user_info,
                'ip_address': request.META.get('REMOTE_ADDR', 'Unknown'),
                'user_agent': request.META.get('HTTP_USER_AGENT', 'Unknown'),
            }
            
            # Send notification
            self.notification_manager.send_error_notification(
                Exception(f"HTTP {response.status_code} error"),
                error_context,
                severity
            )
            
        except Exception as e:
            self.logger.error(f"Failed to handle error response: {e}")

# Global notification manager instance
notification_manager = NotificationManager()
