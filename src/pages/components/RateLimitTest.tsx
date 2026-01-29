import React from 'react';
import RateLimitModal from './RateLimitModal';
import { useRateLimit } from '../../hooks/useRateLimit';

/**
 * Test component to demonstrate rate limit modal
 * This can be used for testing the rate limit modal functionality
 */
export default function RateLimitTest() {
  const { rateLimitInfo, showRateLimitModal, hideRateLimitModal } = useRateLimit();

  const testRateLimit = (limitType: 'burst' | 'hourly' | 'daily' | 'endpoint') => {
    showRateLimitModal(60, limitType, 20, 20);
  };

  return (
    <div className="p-6 space-y-4">
      <h2 className="text-xl font-bold">Rate Limit Modal Test</h2>
      <p className="text-gray-600">Click buttons to test different rate limit scenarios:</p>
      
      <div className="space-x-2">
        <button
          onClick={() => testRateLimit('burst')}
          className="px-4 py-2 bg-yellow-500 text-white rounded hover:bg-yellow-600"
        >
          Test Burst Limit (⚡)
        </button>
        
        <button
          onClick={() => testRateLimit('hourly')}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          Test Hourly Limit (🕐)
        </button>
        
        <button
          onClick={() => testRateLimit('daily')}
          className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600"
        >
          Test Daily Limit (📅)
        </button>
      </div>

      <div className="text-sm text-gray-500">
        <p>• Burst: Too many requests per minute</p>
        <p>• Hourly: Too many requests per hour</p>
        <p>• Daily: Too many requests per day</p>
      </div>

      {/* Rate Limit Modal */}
      <RateLimitModal
        isOpen={rateLimitInfo.isOpen}
        onClose={hideRateLimitModal}
        retryAfter={rateLimitInfo.retryAfter}
        limitType={rateLimitInfo.limitType}
        current={rateLimitInfo.current}
        limit={rateLimitInfo.limit}
      />
    </div>
  );
}
