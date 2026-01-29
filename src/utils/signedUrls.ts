/**
 * Utility functions for handling signed URLs for document access
 */

// Helper to get guest name (replicated from BrowsePage for self-containment)
function getGuestNameSafe(): string {
  try {
    const raw = localStorage.getItem('guest_session');
    if (raw) {
      const guest = JSON.parse(raw);
      if (guest && typeof guest.name === 'string' && guest.name.trim() !== '') {
        return guest.name;
      }
    }
  } catch (e) {
    console.error('Error parsing guest session:', e);
  }
  return 'Guest';
}

interface SignedUrlResponse {
  success: boolean;
  signed_url?: string;
  expires_at?: string;
  expires_in_hours?: number;
  error?: string;
}

/**
 * Get a signed URL for accessing a thesis document
 * @param thesisId - ID of the thesis
 * @param userRole - Role of the user (guest, librarian, admin)
 * @param expiryHours - Hours until URL expires (1-24, default 1)
 * @returns Promise with signed URL or error
 */
export async function getSignedDocumentUrl(
  thesisId: number,
  userRole: string = 'guest',
  expiryHours: number = 1
): Promise<{ success: boolean; url?: string; error?: string; expiresAt?: string }> {
  try {
    // Determine the user's name based on role and authentication status
    let userName: string;
    if (userRole === 'guest') {
      userName = getGuestNameSafe();
    } else {
      const auth = JSON.parse(localStorage.getItem('auth') || '{}');
      userName = auth.fullName || userRole; // Use full name if available, otherwise the role itself
    }

    const response = await fetch(
      `http://127.0.0.1:8000/api/theses/${thesisId}/get-signed-url?expiry_hours=${expiryHours}&user_name=${encodeURIComponent(userName)}&user_role=${userRole}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      return {
        success: false,
        error: errorData.error || 'Failed to get signed URL'
      };
    }

    const data: SignedUrlResponse = await response.json();
    
    if (data.success && data.signed_url) {
      return {
        success: true,
        url: `http://127.0.0.1:8000${data.signed_url}`,
        expiresAt: data.expires_at
      };
    } else {
      return {
        success: false,
        error: data.error || 'Failed to generate signed URL'
      };
    }
  } catch (error) {
    console.error('Error getting signed URL:', error);
    return {
      success: false,
      error: 'Network error getting signed URL'
    };
  }
}

/**
 * Get a signed URL with fallback to regular document URL
 * @param thesisId - ID of the thesis
 * @param userRole - Role of the user
 * @param expiryHours - Hours until URL expires
 * @returns Promise with document URL (signed or regular)
 */
export async function getDocumentUrlWithFallback(
  thesisId: number,
  userRole: string = 'guest',
  expiryHours: number = 1
): Promise<string> {
  try {
    // Try to get signed URL first
    const signedResult = await getSignedDocumentUrl(thesisId, userRole, expiryHours);
    
    if (signedResult.success && signedResult.url) {
      return signedResult.url;
    }
    
    // Fallback to regular document URL
    console.warn('Signed URL failed, using regular URL:', signedResult.error);
    return `http://127.0.0.1:8000/api/theses/${thesisId}/document?user=${encodeURIComponent('Guest')}&role=${userRole}`;
  } catch (error) {
    console.error('Error getting document URL:', error);
    // Fallback to regular document URL
    return `http://127.0.0.1:8000/api/theses/${thesisId}/document?user=${encodeURIComponent('Guest')}&role=${userRole}`;
  }
}

/**
 * Check if a URL is a signed URL
 * @param url - URL to check
 * @returns boolean indicating if it's a signed URL
 */
export function isSignedUrl(url: string): boolean {
  return url.includes('/document-signed?') && url.includes('token=');
}

/**
 * Get expiry time from signed URL (if available)
 * @param url - Signed URL
 * @returns Expiry timestamp or null
 */
export function getSignedUrlExpiry(url: string): number | null {
  try {
    const urlObj = new URL(url);
    const expires = urlObj.searchParams.get('expires');
    return expires ? parseInt(expires) : null;
  } catch {
    return null;
  }
}

/**
 * Check if a signed URL is expired
 * @param url - Signed URL to check
 * @returns boolean indicating if URL is expired
 */
export function isSignedUrlExpired(url: string): boolean {
  const expiry = getSignedUrlExpiry(url);
  if (!expiry) return false;
  
  const now = Math.floor(Date.now() / 1000);
  return now > expiry;
}
