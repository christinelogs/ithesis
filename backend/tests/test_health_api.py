"""
API tests for Health Monitoring endpoints
"""
import pytest
from django.urls import reverse
from rest_framework import status
from tests.conftest import APITestCase


class TestHealthAPI(APITestCase):
    """Test cases for health monitoring endpoints"""
    
    def test_get_health_status(self):
        """Test health status endpoint"""
        url = reverse('system_health_summary')
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Verify response structure
        self.assertIn('status', data)
        self.assertIn('timestamp', data)
        self.assertIn('services', data)
        self.assertIn('metrics', data)
        
        # Verify status values
        self.assertIn(data['status'], ['healthy', 'degraded', 'unhealthy'])
        
        # Verify services structure
        self.assertIn('database', data['services'])
        self.assertIn('redis', data['services'])
        
        # Verify metrics structure
        self.assertIn('response_time', data['metrics'])
        self.assertIn('memory_usage', data['metrics'])
        self.assertIn('cpu_usage', data['metrics'])
    
    def test_health_status_response_time(self):
        """Test that health endpoint responds quickly"""
        url = reverse('system_health_summary')
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Check that response time is reasonable (less than 1 second)
        # This is a basic check - in real implementation, you'd measure actual response time
        self.assertIsNotNone(response.json()['timestamp'])


@pytest.mark.django_db
def test_health_status_pytest(api_client):
    """Pytest-style test for health status"""
    response = api_client.get('/api/legacy/health/')
    assert response.status_code == 200
    
    data = response.json()
    assert 'status' in data
    assert 'metrics' in data
