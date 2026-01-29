"""
Comprehensive logging configuration for iThesis
"""
import os
import logging
import logging.handlers
from django.conf import settings
from datetime import datetime

class ColoredFormatter(logging.Formatter):
    """Custom formatter with colors for console output"""
    
    # Color codes
    COLORS = {
        'DEBUG': '\033[36m',    # Cyan
        'INFO': '\033[32m',     # Green
        'WARNING': '\033[33m',  # Yellow
        'ERROR': '\033[31m',    # Red
        'CRITICAL': '\033[35m', # Magenta
        'RESET': '\033[0m'      # Reset
    }
    
    def format(self, record):
        # Add color to levelname
        if record.levelname in self.COLORS:
            record.levelname = f"{self.COLORS[record.levelname]}{record.levelname}{self.COLORS['RESET']}"
        
        return super().format(record)

class IThesisLogger:
    """Centralized logging manager for iThesis"""
    
    def __init__(self):
        self.setup_logging()
    
    def setup_logging(self):
        """Configure logging for the application"""
        
        # Create logs directory if it doesn't exist
        logs_dir = os.path.join(settings.BASE_DIR, 'logs')
        os.makedirs(logs_dir, exist_ok=True)
        
        # Define log levels
        LOG_LEVEL = getattr(settings, 'LOG_LEVEL', 'INFO')
        
        # Configure root logger
        logging.basicConfig(
            level=getattr(logging, LOG_LEVEL.upper()),
            format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
            handlers=[]
        )
        
        # Get root logger
        root_logger = logging.getLogger()
        root_logger.handlers.clear()
        
        # Console handler with colors
        console_handler = logging.StreamHandler()
        console_formatter = ColoredFormatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )
        console_handler.setFormatter(console_formatter)
        console_handler.setLevel(logging.INFO)
        root_logger.addHandler(console_handler)
        
        # File handler for all logs
        file_handler = logging.handlers.RotatingFileHandler(
            os.path.join(logs_dir, 'ithesis.log'),
            maxBytes=10*1024*1024,  # 10MB
            backupCount=5
        )
        file_formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(funcName)s:%(lineno)d - %(message)s'
        )
        file_handler.setFormatter(file_formatter)
        file_handler.setLevel(logging.DEBUG)
        root_logger.addHandler(file_handler)
        
        # Error-specific file handler
        error_handler = logging.handlers.RotatingFileHandler(
            os.path.join(logs_dir, 'errors.log'),
            maxBytes=5*1024*1024,  # 5MB
            backupCount=3
        )
        error_handler.setFormatter(file_formatter)
        error_handler.setLevel(logging.ERROR)
        root_logger.addHandler(error_handler)
        
        # Security-specific file handler
        security_handler = logging.handlers.RotatingFileHandler(
            os.path.join(logs_dir, 'security.log'),
            maxBytes=5*1024*1024,  # 5MB
            backupCount=3
        )
        security_handler.setFormatter(file_formatter)
        security_handler.setLevel(logging.WARNING)
        root_logger.addHandler(security_handler)
        
        # Performance-specific file handler
        performance_handler = logging.handlers.RotatingFileHandler(
            os.path.join(logs_dir, 'performance.log'),
            maxBytes=5*1024*1024,  # 5MB
            backupCount=3
        )
        performance_handler.setFormatter(file_formatter)
        performance_handler.setLevel(logging.INFO)
        root_logger.addHandler(performance_handler)
        
        # Configure specific loggers
        self._configure_loggers()
    
    def _configure_loggers(self):
        """Configure specific loggers for different components"""
        
        # Django logger
        django_logger = logging.getLogger('django')
        django_logger.setLevel(logging.INFO)
        
        # iThesis app logger
        ithesis_logger = logging.getLogger('ithesis')
        ithesis_logger.setLevel(logging.DEBUG)
        
        # Security logger
        security_logger = logging.getLogger('ithesis.security')
        security_logger.setLevel(logging.WARNING)
        
        # Performance logger
        performance_logger = logging.getLogger('ithesis.performance')
        performance_logger.setLevel(logging.INFO)
        
        # API logger
        api_logger = logging.getLogger('ithesis.api')
        api_logger.setLevel(logging.INFO)
        
        # Database logger
        db_logger = logging.getLogger('ithesis.database')
        db_logger.setLevel(logging.WARNING)
        
        # Cache logger
        cache_logger = logging.getLogger('ithesis.cache')
        cache_logger.setLevel(logging.INFO)
        
        # Rate limiting logger
        rate_limit_logger = logging.getLogger('ithesis.rate_limit')
        rate_limit_logger.setLevel(logging.INFO)

# Initialize logging
ithesis_logger = IThesisLogger()

# Convenience functions for easy logging
def get_logger(name):
    """Get a logger instance"""
    return logging.getLogger(f'ithesis.{name}')

def log_api_request(request, response, duration=None):
    """Log API request details"""
    logger = get_logger('api')
    logger.info(
        f"API Request: {request.method} {request.path} - "
        f"Status: {response.status_code} - "
        f"User: {getattr(request, 'user', 'Anonymous')} - "
        f"IP: {request.META.get('REMOTE_ADDR', 'Unknown')} - "
        f"Duration: {duration:.3f}s" if duration else "Duration: N/A"
    )

def log_security_event(event_type, message, request=None, user=None):
    """Log security-related events"""
    logger = get_logger('security')
    context = {
        'event_type': event_type,
        'message': message,
        'timestamp': datetime.now().isoformat(),
    }
    
    if request:
        context.update({
            'ip_address': request.META.get('REMOTE_ADDR', 'Unknown'),
            'user_agent': request.META.get('HTTP_USER_AGENT', 'Unknown'),
            'path': request.path,
            'method': request.method,
        })
    
    if user:
        context['user_id'] = getattr(user, 'id', 'Unknown')
        context['username'] = getattr(user, 'username', 'Unknown')
    
    logger.warning(f"Security Event: {event_type} - {message}", extra=context)

def log_performance_metric(metric_name, value, unit='ms', context=None):
    """Log performance metrics"""
    logger = get_logger('performance')
    log_data = {
        'metric': metric_name,
        'value': value,
        'unit': unit,
        'timestamp': datetime.now().isoformat(),
    }
    
    if context:
        log_data.update(context)
    
    logger.info(f"Performance: {metric_name} = {value} {unit}", extra=log_data)

def log_database_operation(operation, table, duration=None, query_count=None):
    """Log database operations"""
    logger = get_logger('database')
    message = f"DB Operation: {operation} on {table}"
    
    if duration:
        message += f" - Duration: {duration:.3f}s"
    
    if query_count:
        message += f" - Queries: {query_count}"
    
    logger.info(message)

def log_cache_operation(operation, key, hit=None, ttl=None):
    """Log cache operations"""
    logger = get_logger('cache')
    message = f"Cache {operation}: {key}"
    
    if hit is not None:
        message += f" - Hit: {hit}"
    
    if ttl:
        message += f" - TTL: {ttl}s"
    
    logger.info(message)

def log_error(error, context=None, request=None):
    """Log errors with context"""
    logger = get_logger('error')
    error_data = {
        'error_type': type(error).__name__,
        'error_message': str(error),
        'timestamp': datetime.now().isoformat(),
    }
    
    if context:
        error_data.update(context)
    
    if request:
        error_data.update({
            'ip_address': request.META.get('REMOTE_ADDR', 'Unknown'),
            'user_agent': request.META.get('HTTP_USER_AGENT', 'Unknown'),
            'path': request.path,
            'method': request.method,
        })
    
    logger.error(f"Error: {type(error).__name__} - {str(error)}", extra=error_data, exc_info=True)
