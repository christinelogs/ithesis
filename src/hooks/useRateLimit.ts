import { useState, useCallback } from 'react';
import type { RateLimitError } from '../utils/enhancedFetch';

interface RateLimitInfo {
  isOpen: boolean;
  retryAfter: number;
  limitType: 'burst' | 'hourly' | 'daily' | 'endpoint' | null;
  current: number;
  limit: number;
}

export function useRateLimit() {
  const [rateLimitInfo, setRateLimitInfo] = useState<RateLimitInfo>({
    isOpen: false,
    retryAfter: 60,
    limitType: 'burst',
    current: 20,
    limit: 20
  });

  const showRateLimitModal = useCallback((
    retryAfter: number = 60,
    limitType: 'burst' | 'hourly' | 'daily' | 'endpoint' | null = 'burst',
    current: number = 20,
    limit: number = 20
  ) => {
    setRateLimitInfo({
      isOpen: true,
      retryAfter,
      limitType,
      current,
      limit
    });
  }, []);

  const hideRateLimitModal = useCallback(() => {
    setRateLimitInfo(prev => ({ ...prev, isOpen: false }));
  }, []);

  const handleApiError = useCallback((error: RateLimitError) => {
    // Check if it's a rate limit error
    if (error?.error === 'Rate limit exceeded') {
      // Extract rate limit info from error
      const retryAfter = error?.retry_after || 60;
      const limitType = error?.limit_type || 'burst';
      const current = error?.current || 20;
      const limit = error?.limit || 20;
      
      showRateLimitModal(retryAfter, limitType, current, limit);
      return true;
    }
    return false;
  }, [showRateLimitModal]);

  return {
    rateLimitInfo,
    showRateLimitModal,
    hideRateLimitModal,
    handleApiError
  };
}
