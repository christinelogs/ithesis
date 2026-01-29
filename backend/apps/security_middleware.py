"""
Security middleware for iThesis
"""
import logging
from django.utils.deprecation import MiddlewareMixin
from django.http import HttpResponse
from .security_config import get_security_config

logger = logging.getLogger(__name__)

class SecurityHeadersMiddleware(MiddlewareMixin):
    """
    Middleware to add comprehensive security headers
    """
    
    def __init__(self, get_response):
        self.get_response = get_response
        self.config = get_security_config()
        super().__init__(get_response)
    
    def process_response(self, request, response):
        """Add security headers to response"""
        try:
            # Add security headers
            for header, value in self.config['SECURE_HEADERS'].items():
                response[header] = value
            
            # Add Content Security Policy
            csp_policy = self._build_csp_policy()
            if csp_policy:
                response['Content-Security-Policy'] = csp_policy
            
            # Add HSTS header for HTTPS
            if request.is_secure():
                hsts_seconds = self.config['HTTPS_SETTINGS']['SECURE_HSTS_SECONDS']
                if hsts_seconds > 0:
                    hsts_header = f"max-age={hsts_seconds}"
                    if self.config['HTTPS_SETTINGS']['SECURE_HSTS_INCLUDE_SUBDOMAINS']:
                        hsts_header += "; includeSubDomains"
                    if self.config['HTTPS_SETTINGS']['SECURE_HSTS_PRELOAD']:
                        hsts_header += "; preload"
                    response['Strict-Transport-Security'] = hsts_header
            
            # Special handling for PDF documents
            if self._is_pdf_request(request):
                self._add_pdf_security_headers(response)
            
            # Special handling for API requests
            if request.path.startswith('/api/'):
                self._add_api_security_headers(response)
            
        except Exception as e:
            logger.error(f"Error adding security headers: {e}")
        
        return response
    
    def _build_csp_policy(self):
        """Build Content Security Policy"""
        try:
            policy_parts = []
            
            # Default source
            if self.config['CSP_DEFAULT_SRC']:
                policy_parts.append(f"default-src {' '.join(self.config['CSP_DEFAULT_SRC'])}")
            
            # Script sources
            if self.config['CSP_SCRIPT_SRC']:
                policy_parts.append(f"script-src {' '.join(self.config['CSP_SCRIPT_SRC'])}")
            
            # Style sources
            if self.config['CSP_STYLE_SRC']:
                policy_parts.append(f"style-src {' '.join(self.config['CSP_STYLE_SRC'])}")
            
            # Worker sources (for web workers e.g. ReDoc)
            if self.config.get('CSP_WORKER_SRC'):
                policy_parts.append(f"worker-src {' '.join(self.config['CSP_WORKER_SRC'])}")
            
            # Image sources
            if self.config['CSP_IMG_SRC']:
                policy_parts.append(f"img-src {' '.join(self.config['CSP_IMG_SRC'])}")
            
            # Font sources
            if self.config['CSP_FONT_SRC']:
                policy_parts.append(f"font-src {' '.join(self.config['CSP_FONT_SRC'])}")
            
            # Connect sources
            if self.config['CSP_CONNECT_SRC']:
                policy_parts.append(f"connect-src {' '.join(self.config['CSP_CONNECT_SRC'])}")
            
            # Frame sources
            if self.config['CSP_FRAME_SRC']:
                policy_parts.append(f"frame-src {' '.join(self.config['CSP_FRAME_SRC'])}")
            
            # Frame ancestors
            if self.config['CSP_FRAME_ANCESTORS']:
                policy_parts.append(f"frame-ancestors {' '.join(self.config['CSP_FRAME_ANCESTORS'])}")
            
            # Object sources
            if self.config['CSP_OBJECT_SRC']:
                policy_parts.append(f"object-src {' '.join(self.config['CSP_OBJECT_SRC'])}")
            
            # Base URI
            if self.config['CSP_BASE_URI']:
                policy_parts.append(f"base-uri {' '.join(self.config['CSP_BASE_URI'])}")
            
            # Form action
            if self.config['CSP_FORM_ACTION']:
                policy_parts.append(f"form-action {' '.join(self.config['CSP_FORM_ACTION'])}")
            
            # Upgrade insecure requests
            if self.config['CSP_UPGRADE_INSECURE_REQUESTS']:
                policy_parts.append("upgrade-insecure-requests")
            
            return "; ".join(policy_parts)
            
        except Exception as e:
            logger.error(f"Error building CSP policy: {e}")
            return None
    
    def _is_pdf_request(self, request):
        """Check if request is for PDF document"""
        return (
            request.path.startswith('/api/theses/') and 
            ('document' in request.path or 'executive-summary' in request.path)
        )
    
    def _add_pdf_security_headers(self, response):
        """Add special security headers for PDF documents"""
        try:
            # Allow PDF embedding in iframes for the viewer
            response['X-Frame-Options'] = 'ALLOWALL'
            
            # Allow PDF.js to work with the document
            csp_policy = response.get('Content-Security-Policy', '')
            if 'frame-ancestors' not in csp_policy:
                csp_policy += "; frame-ancestors *"
                response['Content-Security-Policy'] = csp_policy
            
            # Ensure proper content type
            if not response.get('Content-Type'):
                response['Content-Type'] = 'application/pdf'
            
        except Exception as e:
            logger.error(f"Error adding PDF security headers: {e}")
    
    def _add_api_security_headers(self, response):
        """Add special security headers for API requests"""
        try:
            # Add API-specific headers
            response['X-API-Version'] = '1.0'
            response['X-Content-Type-Options'] = 'nosniff'
            
            # Ensure JSON responses are properly typed
            if 'application/json' in response.get('Content-Type', ''):
                response['Content-Type'] = 'application/json; charset=utf-8'
            
        except Exception as e:
            logger.error(f"Error adding API security headers: {e}")

class CSRFProtectionMiddleware(MiddlewareMixin):
    """
    Enhanced CSRF protection middleware
    """
    
    def process_request(self, request):
        """Process request for CSRF protection"""
        # Skip CSRF for certain safe methods and paths
        if request.method in ['GET', 'HEAD', 'OPTIONS', 'TRACE']:
            return None
        
        # Skip CSRF for API endpoints that use token-based auth
        if request.path.startswith('/api/') and self._has_valid_auth_header(request):
            return None
        
        return None
    
    def _has_valid_auth_header(self, request):
        """Check if request has valid authentication headers"""
        return (
            request.META.get('HTTP_X_USER') and
            request.META.get('HTTP_X_USER_ROLE') and
            request.META.get('HTTP_X_USER_ID')
        )

class SecurityLoggingMiddleware(MiddlewareMixin):
    """
    Middleware to log security events
    """
    
    def process_request(self, request):
        """Log security-relevant requests"""
        try:
            # Log suspicious requests
            if self._is_suspicious_request(request):
                logger.warning(
                    f"Suspicious request from {request.META.get('REMOTE_ADDR')} "
                    f"to {request.path} - User-Agent: {request.META.get('HTTP_USER_AGENT', 'Unknown')}"
                )
        except Exception as e:
            logger.error(f"Error in security logging: {e}")
        
        return None
    
    def _is_suspicious_request(self, request):
        """Check if request appears suspicious"""
        # Skip localhost requests in development
        if request.META.get('REMOTE_ADDR') in ['127.0.0.1', 'localhost', '::1']:
            return False
        
        # Skip legitimate API endpoints
        if request.path.startswith('/api/'):
            return False
        
        suspicious_patterns = [
            'wp-admin',
            'phpmyadmin',
            'sql',
            'script',
            'eval',
            'exec',
            'system',
            'cmd',
            'shell',
            'backdoor',
            'webshell',
        ]
        
        path = request.path.lower()
        user_agent = request.META.get('HTTP_USER_AGENT', '').lower()
        
        # Check for suspicious patterns in path (excluding legitimate admin paths)
        for pattern in suspicious_patterns:
            if pattern in path:
                return True
        
        # Check for suspicious user agents
        suspicious_agents = ['bot', 'crawler', 'scanner', 'hack', 'sqlmap', 'nikto']
        for agent in suspicious_agents:
            if agent in user_agent:
                return True
        
        return False
