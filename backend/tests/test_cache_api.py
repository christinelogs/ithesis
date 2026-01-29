"""
API tests for Cache Management endpoints
"""
import pytest
from django.urls import reverse
from rest_framework import status
from tests.conftest import APITestCase


class TestCacheAPI(APITestCase):
    """Test cases for cache management endpoints"""
    
    def test_get_cache_stats(self):
        """Test cache statistics endpoint"""
        url = reverse('cache_stats')
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Verify response structure
        self.assertIn('cache_stats', data)
        
        # Verify cache stats structure
        cache_stats = data['cache_stats']
        self.assertIn('cache_type', cache_stats)
    
    def test_clear_cache(self):
        """Test cache clearing endpoint"""
        url = reverse('clear_cache')
        response = self.client.post(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        # Verify response structure
        self.assertIn('message', data)
        self.assertIn('cleared_entries', data)
        
        # Verify message content
        self.assertIn('cleared', data['message'].lower())
        self.assertIsInstance(data['cleared_entries'], int)
        self.assertGreaterEqual(data['cleared_entries'], 0)
    
    def test_cache_stats_after_clear(self):
        """Test cache stats after clearing cache"""
        # Get initial stats
        stats_url = reverse('cache_stats')
        initial_response = self.client.get(stats_url)
        self.assertEqual(initial_response.status_code, status.HTTP_200_OK)
        
        # Clear cache
        clear_url = reverse('clear_cache')
        clear_response = self.client.post(clear_url)
        self.assertEqual(clear_response.status_code, status.HTTP_200_OK)
        
        # Get stats after clearing
        final_response = self.client.get(stats_url)
        self.assertEqual(final_response.status_code, status.HTTP_200_OK)
        
        # Stats should be available (even if reset)
        data = final_response.json()
        self.assertIn('cache_stats', data)
        self.assertIn('memory_usage', data)


@pytest.mark.django_db
def test_cache_stats_pytest(api_client):
    """Pytest-style test for cache stats"""
    response = api_client.get('/api/cache/stats/')
    assert response.status_code == 200
    
    data = response.json()
    assert 'cache_stats' in data
    assert 'memory_usage' in data


@pytest.mark.django_db
def test_clear_cache_pytest(api_client):
    """Pytest-style test for cache clearing"""
    response = api_client.post('/api/cache/clear/')
    assert response.status_code == 200
    
    data = response.json()
    assert 'message' in data
    assert 'cleared_entries' in data
