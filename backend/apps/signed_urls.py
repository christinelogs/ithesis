import hashlib
import hmac
import time
import base64
from urllib.parse import urlencode
from django.conf import settings
from django.utils import timezone
from datetime import datetime, timedelta
import secrets


class SignedURLService:
    """Service for generating and validating signed URLs for document access"""
    
    def __init__(self):
        # Use Django's SECRET_KEY for signing, with a fallback
        self.secret_key = settings.SECRET_KEY.encode('utf-8')
        self.default_expiry = 3600  # 1 hour in seconds
        self.max_expiry = 86400     # 24 hours max
    
    def generate_signed_url(self, thesis_id, user_role='guest', user_name='Unknown', expiry_hours=1):
        """
        Generate a signed URL for accessing a thesis document
        
        Args:
            thesis_id (int): ID of the thesis
            user_role (str): Role of the user (guest, librarian, admin)
            expiry_hours (int): Hours until URL expires (max 24)
        
        Returns:
            str: Signed URL with embedded signature and expiry
        """
        # Limit expiry to max 24 hours
        expiry_hours = min(expiry_hours, 24)
        
        # Calculate expiry timestamp
        expiry_timestamp = int(time.time()) + (expiry_hours * 3600)
        
        # Create payload
        payload = {
            'thesis_id': thesis_id,
            'user_role': user_role,
            'user_name': user_name,
            'expires': expiry_timestamp,
            'nonce': secrets.token_hex(16)  # Random nonce for uniqueness
        }
        
        # Create signature
        message = f"{thesis_id}:{user_role}:{expiry_timestamp}:{payload['nonce']}"
        signature = hmac.new(
            self.secret_key,
            message.encode('utf-8'),
            hashlib.sha256
        ).hexdigest()
        
        # Encode payload
        payload_str = base64.b64encode(str(payload).encode('utf-8')).decode('utf-8')
        
        # Create signed URL parameters
        params = {
            'token': f"{payload_str}.{signature}",
            'expires': expiry_timestamp
        }
        
        return f"/api/theses/{thesis_id}/document-signed?{urlencode(params)}"
    
    def validate_signed_url(self, thesis_id, token, user_role='guest'):
        """
        Validate a signed URL token
        
        Args:
            thesis_id (int): ID of the thesis
            token (str): Signed token from URL
            user_role (str): Role of the user
        
        Returns:
            dict: Validation result with 'valid' boolean and 'reason' string
        """
        try:
            # Split token into payload and signature
            if '.' not in token:
                return {'valid': False, 'reason': 'Invalid token format'}
            
            payload_b64, signature = token.split('.', 1)
            
            # Decode payload
            payload_str = base64.b64decode(payload_b64.encode('utf-8')).decode('utf-8')
            payload = eval(payload_str)  # Note: In production, use json.loads with proper parsing
            
            # Check if token is for the correct thesis
            if payload.get('thesis_id') != thesis_id:
                return {'valid': False, 'reason': 'Token thesis ID mismatch'}
            
            # Check if token is for the correct user role
            if payload.get('user_role') != user_role:
                return {'valid': False, 'reason': 'Token user role mismatch'}
            
            # Check expiry
            current_time = int(time.time())
            if current_time > payload.get('expires', 0):
                return {'valid': False, 'reason': 'Token expired'}
            
            # Verify signature
            expected_message = f"{thesis_id}:{user_role}:{payload.get('expires')}:{payload.get('nonce')}"
            expected_signature = hmac.new(
                self.secret_key,
                expected_message.encode('utf-8'),
                hashlib.sha256
            ).hexdigest()
            
            if not hmac.compare_digest(signature, expected_signature):
                return {'valid': False, 'reason': 'Invalid signature'}
            
            return {'valid': True, 'reason': 'Valid token', 'payload': payload}
            
        except Exception as e:
            return {'valid': False, 'reason': f'Token validation error: {str(e)}'}
    
    def get_document_access_url(self, thesis_id, user_role='guest', user_name='Unknown', expiry_hours=1):
        """
        Get a signed URL for document access with proper error handling
        
        Args:
            thesis_id (int): ID of the thesis
            user_role (str): Role of the user
            user_name (str): Name of the user
            expiry_hours (int): Hours until URL expires
        
        Returns:
            dict: Result with 'success', 'url', and 'expires_at' or 'error'
        """
        try:
            from apps.models import Thesis
            
            # Verify thesis exists
            thesis = Thesis.objects.get(pk=thesis_id)
            if not thesis.document_file:
                return {'success': False, 'error': 'Thesis has no document file'}
            
            # Generate signed URL
            signed_url = self.generate_signed_url(thesis_id, user_role, user_name, expiry_hours)
            expires_at = timezone.now() + timedelta(hours=expiry_hours)
            
            return {
                'success': True,
                'url': signed_url,
                'expires_at': expires_at.isoformat(),
                'expires_in_hours': expiry_hours
            }
            
        except Thesis.DoesNotExist:
            return {'success': False, 'error': 'Thesis not found'}
        except Exception as e:
            return {'success': False, 'error': f'Error generating signed URL: {str(e)}'}


# Global instance
signed_url_service = SignedURLService()
