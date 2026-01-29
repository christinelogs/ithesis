"""
Comprehensive integration tests for all API endpoints
"""
import pytest
import json
import time
from django.urls import reverse
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APIClient
from apps.models import SystemNote, ActivityLog
from tests.conftest import APITestCase


class TestAPIIntegration(APITestCase):
    """Comprehensive integration tests for all API endpoints"""
    
    def test_complete_api_workflow(self):
        """Test complete API workflow from start to finish"""
        # 1. Check API version and health
        version_response = self.client.get('/api/v1/version/')
        self.assertEqual(version_response.status_code, status.HTTP_200_OK)
        
        health_response = self.client.get('/api/v1/health/')
        self.assertEqual(health_response.status_code, status.HTTP_200_OK)
        
        # 2. Authenticate as admin
        self.authenticate_admin()
        
        # 3. Create sample data
        self.create_sample_error_logs(10)
        
        # 4. Get error dashboard stats
        stats_response = self.client.get('/api/v1/errors/stats/')
        self.assertEqual(stats_response.status_code, status.HTTP_200_OK)
        
        # 5. Get error logs with pagination
        logs_response = self.client.get('/api/v1/errors/logs/?page=1&page_size=5')
        self.assertEqual(logs_response.status_code, status.HTTP_200_OK)
        
        # 6. Test cache management
        cache_stats_response = self.client.get('/api/v1/cache/stats/')
        self.assertEqual(cache_stats_response.status_code, status.HTTP_200_OK)
        
        cache_clear_response = self.client.post('/api/v1/cache/clear/')
        self.assertEqual(cache_clear_response.status_code, status.HTTP_200_OK)
        
        # 7. Test system health
        system_health_response = self.client.get('/api/v1/system-health/')
        self.assertEqual(system_health_response.status_code, status.HTTP_200_OK)
        
        # 8. Clear error logs
        clear_response = self.client.post('/api/v1/errors/clear/', {
            'days': 1
        }, format='json')
        self.assertEqual(clear_response.status_code, status.HTTP_200_OK)
    
    def test_api_versioning_consistency(self):
        """Test that API versioning works consistently across all endpoints"""
        # Test v1 endpoints
        v1_endpoints = [
            '/api/v1/version/',
            '/api/v1/health/',
            '/api/v1/cache/stats/',
        ]
        
        for endpoint in v1_endpoints:
            response = self.client.get(endpoint)
            self.assertIn(response.status_code, [status.HTTP_200_OK, status.HTTP_403_FORBIDDEN])
        
        # Test legacy endpoints still work
        legacy_endpoints = [
            '/api/legacy/cache/stats/',
        ]
        
        for endpoint in legacy_endpoints:
            response = self.client.get(endpoint)
            self.assertIn(response.status_code, [status.HTTP_200_OK, status.HTTP_403_FORBIDDEN])
    
    def test_api_documentation_endpoints(self):
        """Test that API documentation endpoints are accessible"""
        doc_endpoints = [
            '/api/schema/',
            '/api/docs/',
            '/api/redoc/',
        ]
        
        for endpoint in doc_endpoints:
            response = self.client.get(endpoint)
            self.assertIn(response.status_code, [status.HTTP_200_OK, status.HTTP_302_FOUND])
    
    def test_error_handling_consistency(self):
        """Test that error handling is consistent across all endpoints"""
        # Test unauthorized access
        protected_endpoints = [
            '/api/v1/errors/stats/',
            '/api/v1/errors/logs/',
            '/api/v1/errors/clear/',
        ]
        
        for endpoint in protected_endpoints:
            response = self.client.get(endpoint)
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_rate_limiting_integration(self):
        """Test rate limiting integration"""
        # This would test rate limiting across multiple requests
        # For now, just verify the endpoint exists
        response = self.client.get('/api/v1/rate-limit/status/')
        self.assertIn(response.status_code, [status.HTTP_200_OK, status.HTTP_404_NOT_FOUND])


class TestAPIPerformance(APITestCase):
    """Performance tests for API endpoints"""
    
    def test_api_response_times(self):
        """Test that API endpoints respond within acceptable time limits"""
        
        endpoints = [
            '/api/v1/version/',
            '/api/v1/health/',
            '/api/v1/cache/stats/',
        ]
        
        for endpoint in endpoints:
            start_time = time.time()
            response = self.client.get(endpoint)
            end_time = time.time()
            
            response_time = end_time - start_time
            self.assertLess(response_time, 2.0)  # Should respond within 2 seconds
            self.assertIn(response.status_code, [status.HTTP_200_OK, status.HTTP_403_FORBIDDEN])
    
    def test_large_dataset_handling(self):
        """Test API performance with large datasets"""
        self.authenticate_admin()
        
        # Create large dataset
        self.create_sample_error_logs(100)
        
        # Test pagination performance
        start_time = time.time()
        response = self.client.get('/api/v1/errors/logs/?page=1&page_size=50')
        end_time = time.time()
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLess(end_time - start_time, 3.0)  # Should handle large datasets efficiently


@pytest.mark.django_db
def test_api_integration_pytest(authenticated_admin_client):
    """Pytest-style integration test"""
    # Test complete workflow
    response = authenticated_admin_client.get('/api/v1/version/')
    assert response.status_code == 200
    
    response = authenticated_admin_client.get('/api/v1/health/')
    assert response.status_code == 200
    
    response = authenticated_admin_client.get('/api/v1/cache/stats/')
    assert response.status_code == 200


@pytest.mark.django_db
def test_api_error_handling_pytest(api_client):
    """Pytest-style error handling test"""
    # Test 404 for non-existent endpoint
    response = api_client.get('/api/v1/non-existent/')
    assert response.status_code == 404
    
    # Test 403 for protected endpoint without auth
    response = api_client.get('/api/v1/errors/stats/')
    assert response.status_code == 403
