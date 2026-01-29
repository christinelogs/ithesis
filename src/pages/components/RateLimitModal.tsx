import React, { useState, useEffect } from 'react';

interface RateLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  retryAfter?: number;
  limitType?: 'burst' | 'hourly' | 'daily' | 'endpoint' | null;
  current?: number;
  limit?: number;
}

export default function RateLimitModal({ 
  isOpen, 
  onClose, 
  retryAfter = 60, 
  limitType = 'burst',
  current = 20,
  limit = 20
}: RateLimitModalProps) {
  const [timeLeft, setTimeLeft] = useState(retryAfter);

  useEffect(() => {
    if (!isOpen) return;

    setTimeLeft(retryAfter);
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, retryAfter, onClose]);

  if (!isOpen) return null;

  const getLimitTypeText = () => {
    switch (limitType) {
      case 'burst':
        return 'requests per minute';
      case 'hourly':
        return 'requests per hour';
      case 'daily':
        return 'requests per day';
      default:
        return 'requests';
    }
  };

  const getLimitTypeIcon = () => {
    switch (limitType) {
      case 'burst':
        return '⚡';
      case 'hourly':
        return '🕐';
      case 'daily':
        return '📅';
      default:
        return '⚠️';
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <div className="text-3xl">{getLimitTypeIcon()}</div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Rate Limit Exceeded
              </h3>
              <p className="text-sm text-gray-600">
                Too many requests detected
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="space-y-4">
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex items-start space-x-3">
              <div className="text-yellow-600 text-xl">⚠️</div>
              <div className="flex-1">
                <p className="text-sm text-yellow-800">
                  You've exceeded the rate limit of <strong>{limit} {getLimitTypeText()}</strong>.
                  You've made <strong>{current} requests</strong> in the current time window.
                </p>
              </div>
            </div>
          </div>

          {/* Countdown Timer */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-900">
                  Please wait before trying again
                </p>
                <p className="text-xs text-blue-700">
                  This helps protect the server from overload
                </p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-blue-600">
                  {timeLeft}s
                </div>
                <div className="text-xs text-blue-500">
                  remaining
                </div>
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all duration-1000"
              style={{ 
                width: `${Math.max(0, ((retryAfter - timeLeft) / retryAfter) * 100)}%` 
              }}
            />
          </div>

          {/* Tips */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h4 className="text-sm font-medium text-gray-900 mb-2">
              💡 Tips to avoid rate limiting:
            </h4>
            <ul className="text-xs text-gray-700 space-y-1">
              <li>• Wait a moment between searches</li>
              <li>• Use filters instead of typing rapidly</li>
              <li>• Avoid refreshing the page frequently</li>
              <li>• Consider logging in for higher limits</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
          >
            I Understand
          </button>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
          >
            Refresh Page
          </button>
        </div>
      </div>
    </div>
  );
}
