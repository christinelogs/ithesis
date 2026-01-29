/**
 * Enhanced fetch function with rate limit detection
 */
export interface RateLimitError {
  error: string;
  message: string;
  limit_type: 'burst' | 'hourly' | 'daily' | 'endpoint';
  limit: number;
  current: number;
  retry_after: number;
}

// Read a cookie value by name
function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function enhancedFetch(
  url: string, 
  options: RequestInit = {}
): Promise<Response> {
  try {
    // Ensure credentials and CSRF header for unsafe methods
    const method = (options.method || 'GET').toString().toUpperCase();
    const isUnsafe =
      method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

    const headers = new Headers(options.headers || {});
    if (isUnsafe) {
      const csrf = typeof document !== 'undefined' ? getCookie('csrftoken') : null;
      if (csrf) headers.set('X-CSRFToken', csrf);
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }

    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
    
    // Check for rate limit status
    if (response.status === 429) {
      // Try to get rate limit info from response body
      let rateLimitData: RateLimitError;
      try {
        rateLimitData = await response.json();
      } catch {
        // Fallback if JSON parsing fails
        rateLimitData = {
          error: 'Rate limit exceeded',
          message: 'Too many requests. Please try again later.',
          limit_type: 'burst',
          limit: 0,
          current: 0,
          retry_after: parseInt(response.headers.get('Retry-After') || '60', 10)
        };
      }
      
      throw rateLimitData;
    }
    
    return response;
  } catch (error) {
    // Re-throw rate limit errors
    if (error && typeof error === 'object' && 'error' in error && (error as any).error === 'Rate limit exceeded') {
      throw error;
    }
    
    // Re-throw other errors
    throw error;
  }
}

/**
 * Fetch with automatic rate limit handling
 */
export async function fetchWithRateLimitHandling(
  url: string,
  options: RequestInit = {},
  onRateLimit?: (error: RateLimitError) => void
): Promise<Response> {
  try {
    return await enhancedFetch(url, options);
  } catch (error) {
    if (error && typeof error === 'object' && 'error' in error && (error as any).error === 'Rate limit exceeded') {
      const rateLimitError = error as RateLimitError;
      if (onRateLimit) {
        onRateLimit(rateLimitError);
      }
      throw rateLimitError;
    }
    throw error;
  }
}
