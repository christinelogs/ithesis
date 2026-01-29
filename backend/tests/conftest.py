"""
Pytest configuration and fixtures for iThesis API testing
"""
import pytest
import os
import django
from django.conf import settings
from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from rest_framework.authtoken.models import Token
from apps.models import SystemNote, ActivityLog

# Configure Django settings for testing
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ithesis_backend.settings')
django.setup()


@pytest.fixture
def api_client():
    """Create an API client for testing"""
    return APIClient()


@pytest.fixture
def admin_user():
    """Create an admin user for testing"""
    user = User.objects.create_user(
        username='admin',
        email='admin@test.com',
        password='testpass123',
        is_staff=True,
        is_superuser=True
    )
    return user


@pytest.fixture
def regular_user():
    """Create a regular user for testing"""
    user = User.objects.create_user(
        username='user',
        email='user@test.com',
        password='testpass123'
    )
    return user


@pytest.fixture
def admin_token(admin_user):
    """Create an authentication token for admin user"""
    token, created = Token.objects.get_or_create(user=admin_user)
    return token


@pytest.fixture
def user_token(regular_user):
    """Create an authentication token for regular user"""
    token, created = Token.objects.get_or_create(user=regular_user)
    return token


@pytest.fixture
def authenticated_admin_client(api_client, admin_user, admin_token):
    """Create an authenticated API client for admin"""
    api_client.credentials(
        HTTP_AUTHORIZATION=f'Token {admin_token.key}',
        HTTP_X_USER=admin_user.username,
        HTTP_X_USER_ROLE='librarian',
        HTTP_X_USER_ID=str(admin_user.id)
    )
    return api_client


@pytest.fixture
def authenticated_user_client(api_client, regular_user, user_token):
    """Create an authenticated API client for regular user"""
    api_client.credentials(
        HTTP_AUTHORIZATION=f'Token {user_token.key}',
        HTTP_X_USER=regular_user.username,
        HTTP_X_USER_ROLE='student',
        HTTP_X_USER_ID=str(regular_user.id)
    )
    return api_client


@pytest.fixture
def sample_error_logs():
    """Create sample error logs for testing"""
    logs = []
    for i in range(5):
        log = SystemNote.objects.create(
            title=f'Test Error {i}',
            content=f'Test error content {i}',
            category='error',
            severity='warning' if i % 2 == 0 else 'critical'
        )
        logs.append(log)
    return logs


@pytest.fixture
def sample_activity_logs(admin_user):
    """Create sample activity logs for testing"""
    logs = []
    for i in range(3):
        log = ActivityLog.objects.create(
            user=admin_user,
            action=f'test_action_{i}',
            details=f'Test activity {i}'
        )
        logs.append(log)
    return logs


@pytest.fixture(autouse=True)
def setup_test_data(sample_error_logs, sample_activity_logs):
    """Setup test data for each test"""
    pass


class APITestCase(TestCase):
    """Base test case for API testing"""
    
    def setUp(self):
        """Set up test data"""
        self.client = APIClient()
        self.admin_user = User.objects.create_user(
            username='admin',
            email='admin@test.com',
            password='testpass123',
            is_staff=True,
            is_superuser=True
        )
        self.regular_user = User.objects.create_user(
            username='user',
            email='user@test.com',
            password='testpass123'
        )
        self.admin_token = Token.objects.create(user=self.admin_user)
        self.user_token = Token.objects.create(user=self.regular_user)
    
    def authenticate_admin(self):
        """Authenticate as admin user"""
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Token {self.admin_token.key}',
            HTTP_X_USER=self.admin_user.username,
            HTTP_X_USER_ROLE='librarian',
            HTTP_X_USER_ID=str(self.admin_user.id)
        )
    
    def authenticate_user(self):
        """Authenticate as regular user"""
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Token {self.user_token.key}',
            HTTP_X_USER=self.regular_user.username,
            HTTP_X_USER_ROLE='student',
            HTTP_X_USER_ID=str(self.regular_user.id)
        )
    
    def create_sample_error_logs(self, count=5):
        """Create sample error logs"""
        logs = []
        for i in range(count):
            log = SystemNote.objects.create(
                title=f'Test Error {i}',
                content=f'Test error content {i}',
                category='error',
                severity='warning' if i % 2 == 0 else 'critical'
            )
            logs.append(log)
        return logs
