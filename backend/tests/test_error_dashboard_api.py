"""
Comprehensive API tests for Error Dashboard endpoints
"""
import pytest
import json
from django.urls import reverse
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APIClient
from apps.models import SystemNote, ActivityLog
from tests.conftest import APITestCase


class TestErrorDashboardStatsAPI(APITestCase):
    """Test cases for error dashboard stats endpoint"""
    
    def test_get_error_dashboard_stats_unauthorized(self):
        """Test that unauthenticated requests are rejected"""
        url = reverse('error_dashboard_stats')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_get_error_dashboard_stats_regular_user(self):
        """Test that regular users cannot access admin endpoints"""
        self.authenticate_user()
        url = reverse('error_dashboard_stats')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_get_error_dashboard_stats_admin_success(self):
        """Test successful retrieval of error dashboard stats by admin"""
        self.authenticate_admin()
        
        # Create sample data
        self.create_sample_error_logs(3)
        SystemNote.objects.create(
            title='Security Event',
            content='Failed login attempt',
            category='security',
            severity='warning'
        )
        SystemNote.objects.create(
            title='Performance Alert',
            content='High memory usage',
            category='performance',
            severity='info'
        )
        
        url = reverse('error_dashboard_stats')
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Verify response structure
        self.assertIn('error_stats', data)
        self.assertIn('security_events', data)
        self.assertIn('performance_alerts', data)
        self.assertIn('activity_summary', data)
        
        # Verify error stats
        self.assertEqual(data['error_stats']['total_errors'], 3)
        self.assertGreaterEqual(data['error_stats']['critical_errors'], 0)
        self.assertGreaterEqual(data['error_stats']['warning_errors'], 0)
    
    def test_get_error_dashboard_stats_with_hours_parameter(self):
        """Test error dashboard stats with custom hours parameter"""
        self.authenticate_admin()
        
        url = reverse('error_dashboard_stats')
        response = self.client.get(url, {'hours': 48})
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertIn('error_stats', data)
    
    def test_get_error_dashboard_stats_invalid_hours_parameter(self):
        """Test error dashboard stats with invalid hours parameter"""
        self.authenticate_admin()
        
        url = reverse('error_dashboard_stats')
        response = self.client.get(url, {'hours': 'invalid'})
        
        # Should handle gracefully and use default
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class TestErrorLogsAPI(APITestCase):
    """Test cases for error logs endpoint"""
    
    def test_get_error_logs_unauthorized(self):
        """Test that unauthenticated requests are rejected"""
        url = reverse('error_logs')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_get_error_logs_regular_user(self):
        """Test that regular users cannot access admin endpoints"""
        self.authenticate_user()
        url = reverse('error_logs')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_get_error_logs_admin_success(self):
        """Test successful retrieval of error logs by admin"""
        self.authenticate_admin()
        
        # Create sample data
        self.create_sample_error_logs(5)
        
        url = reverse('error_logs')
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Verify response structure
        self.assertIn('logs', data)
        self.assertIn('pagination', data)
        
        # Verify pagination
        self.assertEqual(data['pagination']['page'], 1)
        self.assertEqual(data['pagination']['page_size'], 20)
        self.assertEqual(data['pagination']['total'], 5)
        self.assertFalse(data['pagination']['has_next'])
        self.assertFalse(data['pagination']['has_previous'])
        
        # Verify log structure
        self.assertEqual(len(data['logs']), 5)
        for log in data['logs']:
            self.assertIn('id', log)
            self.assertIn('title', log)
            self.assertIn('content', log)
            self.assertIn('category', log)
            self.assertIn('severity', log)
            self.assertIn('created_at', log)
    
    def test_get_error_logs_with_pagination(self):
        """Test error logs with pagination"""
        self.authenticate_admin()
        
        # Create more logs than page size
        self.create_sample_error_logs(25)
        
        url = reverse('error_logs')
        response = self.client.get(url, {'page': 1, 'page_size': 10})
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        self.assertEqual(len(data['logs']), 10)
        self.assertEqual(data['pagination']['page'], 1)
        self.assertEqual(data['pagination']['page_size'], 10)
        self.assertEqual(data['pagination']['total'], 25)
        self.assertTrue(data['pagination']['has_next'])
        self.assertFalse(data['pagination']['has_previous'])
    
    def test_get_error_logs_with_category_filter(self):
        """Test error logs with category filtering"""
        self.authenticate_admin()
        
        # Create logs with different categories
        SystemNote.objects.create(
            title='Error Log',
            content='Test error',
            category='error',
            severity='critical'
        )
        SystemNote.objects.create(
            title='Security Log',
            content='Test security event',
            category='security',
            severity='warning'
        )
        
        url = reverse('error_logs')
        response = self.client.get(url, {'category': 'error'})
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Should only return error category logs
        for log in data['logs']:
            self.assertEqual(log['category'], 'error')
    
    def test_get_error_logs_with_severity_filter(self):
        """Test error logs with severity filtering"""
        self.authenticate_admin()
        
        # Create logs with different severities
        SystemNote.objects.create(
            title='Critical Error',
            content='Test critical error',
            category='error',
            severity='critical'
        )
        SystemNote.objects.create(
            title='Warning Error',
            content='Test warning error',
            category='error',
            severity='warning'
        )
        
        url = reverse('error_logs')
        response = self.client.get(url, {'severity': 'critical'})
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Should only return critical severity logs
        for log in data['logs']:
            self.assertEqual(log['severity'], 'critical')
    
    def test_get_error_logs_with_combined_filters(self):
        """Test error logs with combined filters"""
        self.authenticate_admin()
        
        # Create test data
        SystemNote.objects.create(
            title='Critical Error',
            content='Test critical error',
            category='error',
            severity='critical'
        )
        SystemNote.objects.create(
            title='Warning Security',
            content='Test security warning',
            category='security',
            severity='warning'
        )
        
        url = reverse('error_logs')
        response = self.client.get(url, {
            'category': 'error',
            'severity': 'critical',
            'page': 1,
            'page_size': 10
        })
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Should only return error category, critical severity logs
        for log in data['logs']:
            self.assertEqual(log['category'], 'error')
            self.assertEqual(log['severity'], 'critical')


class TestClearErrorLogsAPI(APITestCase):
    """Test cases for clear error logs endpoint"""
    
    def test_clear_error_logs_unauthorized(self):
        """Test that unauthenticated requests are rejected"""
        url = reverse('clear_error_logs')
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_clear_error_logs_regular_user(self):
        """Test that regular users cannot access admin endpoints"""
        self.authenticate_user()
        url = reverse('clear_error_logs')
        response = self.client.post(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_clear_error_logs_admin_success(self):
        """Test successful clearing of error logs by admin"""
        self.authenticate_admin()
        
        # Create sample data
        self.create_sample_error_logs(5)
        
        url = reverse('clear_error_logs')
        response = self.client.post(url, {
            'days': 30
        }, format='json')
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Verify response structure
        self.assertIn('message', data)
        self.assertIn('cleared_count', data)
        self.assertGreater(data['cleared_count'], 0)
    
    def test_clear_error_logs_invalid_data(self):
        """Test clear error logs with invalid data"""
        self.authenticate_admin()
        
        url = reverse('clear_error_logs')
        response = self.client.post(url, {
            'days': 'invalid'
        }, format='json')
        
        # Should handle gracefully
        self.assertIn(response.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_200_OK])


class TestErrorDashboardIntegration(APITestCase):
    """Integration tests for error dashboard functionality"""
    
    def test_error_dashboard_full_workflow(self):
        """Test complete error dashboard workflow"""
        self.authenticate_admin()
        
        # 1. Create sample error logs
        self.create_sample_error_logs(10)
        
        # 2. Get dashboard stats
        stats_url = reverse('error_dashboard_stats')
        stats_response = self.client.get(stats_url)
        self.assertEqual(stats_response.status_code, status.HTTP_200_OK)
        
        # 3. Get error logs with pagination
        logs_url = reverse('error_logs')
        logs_response = self.client.get(logs_url, {'page_size': 5})
        self.assertEqual(logs_response.status_code, status.HTTP_200_OK)
        
        # 4. Clear old logs
        clear_url = reverse('clear_error_logs')
        clear_response = self.client.post(clear_url, {'days': 1}, format='json')
        self.assertEqual(clear_response.status_code, status.HTTP_200_OK)
    
    def test_error_dashboard_performance(self):
        """Test error dashboard performance with large datasets"""
        self.authenticate_admin()
        
        # Create large dataset
        self.create_sample_error_logs(100)
        
        # Test stats endpoint performance
        stats_url = reverse('error_dashboard_stats')
        response = self.client.get(stats_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Test logs endpoint with pagination
        logs_url = reverse('error_logs')
        response = self.client.get(logs_url, {'page_size': 20})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify pagination works correctly
        data = response.json()
        self.assertEqual(len(data['logs']), 20)
        self.assertTrue(data['pagination']['has_next'])


# Pytest-style tests for additional coverage
@pytest.mark.django_db
def test_error_dashboard_stats_pytest(authenticated_admin_client, sample_error_logs):
    """Pytest-style test for error dashboard stats"""
    response = authenticated_admin_client.get('/api/errors/stats/')
    assert response.status_code == 200
    
    data = response.json()
    assert 'error_stats' in data
    assert data['error_stats']['total_errors'] == 5


@pytest.mark.django_db
def test_error_logs_pagination_pytest(authenticated_admin_client, sample_error_logs):
    """Pytest-style test for error logs pagination"""
    response = authenticated_admin_client.get('/api/errors/logs/?page=1&page_size=3')
    assert response.status_code == 200
    
    data = response.json()
    assert len(data['logs']) == 3
    assert data['pagination']['has_next'] is True


@pytest.mark.django_db
def test_error_logs_filtering_pytest(authenticated_admin_client):
    """Pytest-style test for error logs filtering"""
    # Create logs with different severities
    SystemNote.objects.create(
        title='Critical Error',
        content='Test critical',
        category='error',
        severity='critical'
    )
    SystemNote.objects.create(
        title='Warning Error',
        content='Test warning',
        category='error',
        severity='warning'
    )
    
    # Filter by critical severity
    response = authenticated_admin_client.get('/api/errors/logs/?severity=critical')
    assert response.status_code == 200
    
    data = response.json()
    assert len(data['logs']) == 1
    assert data['logs'][0]['severity'] == 'critical'
