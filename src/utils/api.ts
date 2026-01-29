// API utility functions for authenticated requests
import { enhancedFetch } from './enhancedFetch'

interface AuthData {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: string;
}

// Determine API base URL once
const inferApiBase = (): string => {
  // Always log the inference process
  console.log('[API Config] Inferring API base URL...');
  
  // 1) Explicit env overrides
  const envBase = (import.meta as any)?.env?.VITE_API_BASE_URL as string | undefined;
  console.log('[API Config] VITE_API_BASE_URL:', envBase || '(not set)');
  if (envBase && typeof envBase === 'string' && envBase.trim().length > 0) {
    const cleanBase = envBase.replace(/\/+$/, '');
    console.log('[API Config] Using env override:', cleanBase);
    return cleanBase;
  }

  // 2) Dev default - ALWAYS use backend port 8000 when on frontend port 5173
  if (typeof window !== 'undefined') {
    const currentPort = window.location.port;
    console.log('[API Config] Current window port:', currentPort);
    
    if (currentPort === '5173' || currentPort === '5174') {
      const backendUrl = 'http://127.0.0.1:8000/api';
      console.log('[API Config] Frontend detected, using backend:', backendUrl);
      return backendUrl;
    }
  }

  // 3) Check if in development mode
  const isDev = (import.meta as any)?.env?.DEV;
  const mode = (import.meta as any)?.env?.MODE;
  console.log('[API Config] DEV mode:', isDev, 'MODE:', mode);
  
  if (isDev || mode === 'development') {
    const backendUrl = 'http://127.0.0.1:8000/api';
    console.log('[API Config] Development mode, using backend:', backendUrl);
    return backendUrl;
  }

  // 4) Fallback to same-origin /api (production)
  if (typeof window !== 'undefined') {
    const sameOrigin = `${window.location.origin}/api`;
    console.log('[API Config] Production fallback:', sameOrigin);
    return sameOrigin;
  }

  console.log('[API Config] Final fallback: /api');
  return '/api';
};

export const API_BASE = inferApiBase();
console.log('[API Config] Final API_BASE:', API_BASE);

export const buildApiUrl = (path: string): string => {
  if (!path) return API_BASE;
  if (/^https?:\/\//i.test(path)) return path; // absolute
  const normalized = path.replace(/^\/+/, '');
  return `${API_BASE}/${normalized}`;
};

const getAuthHeaders = (): HeadersInit => {
  try {
    const auth = localStorage.getItem('auth');
    if (!auth) {
      throw new Error('No authentication data found');
    }
    
    const parsed: AuthData = JSON.parse(auth);
    if (!parsed.id || !parsed.role) {
      throw new Error('Invalid authentication data');
    }
    
    return {
      'Content-Type': 'application/json',
      'X-User': parsed.fullName || parsed.username,
      'X-User-Role': parsed.role,
      'X-User-ID': parsed.id.toString()
    };
  } catch (error) {
    console.error('Failed to get auth headers:', error);
    return {
      'Content-Type': 'application/json'
    };
  }
};

export const authenticatedFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const headers = getAuthHeaders();
  const finalUrl = /^https?:\/\//i.test(url) ? url : buildApiUrl(url);
  
  // Debug logging
  console.log(`[API] ${options.method || 'GET'} ${finalUrl}`);
  
  try {
    const response = await enhancedFetch(finalUrl, {
      ...options,
      headers: {
        ...headers,
        ...options.headers
      }
    });
    
    console.log(`[API] Response: ${response.status} ${response.statusText}`);
    return response;
  } catch (error) {
    console.error(`[API] Error calling ${finalUrl}:`, error);
    throw error;
  }
};

export const apiGet = async (url: string): Promise<Response> => {
  return authenticatedFetch(url, { method: 'GET' });
};

export const apiPost = async (url: string, data?: any): Promise<Response> => {
  return authenticatedFetch(url, {
    method: 'POST',
    body: data ? JSON.stringify(data) : undefined
  });
};

export const apiPut = async (url: string, data?: any): Promise<Response> => {
  return authenticatedFetch(url, {
    method: 'PUT',
    body: data ? JSON.stringify(data) : undefined
  });
};

export const apiDelete = async (url: string): Promise<Response> => {
  return authenticatedFetch(url, { method: 'DELETE' });
};
