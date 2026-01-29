import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import ScrollablePdfViewer from './ScrollablePdfViewer';
// Import CSS files conditionally to avoid build errors
try {
  require('react-pdf/dist/esm/Page/AnnotationLayer.css');
  require('react-pdf/dist/esm/Page/TextLayer.css');
} catch (e) {
  // CSS files not found, continue without them
  console.warn('react-pdf CSS files not found, continuing without them');
}

// Set up PDF.js worker with better error handling
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

// Suppress PDF.js warnings
const originalConsoleWarn = console.warn;
console.warn = (...args) => {
  if (args[0] && typeof args[0] === 'string' && 
      (args[0].includes('Options prop passed to <Document />') || 
       args[0].includes('sendWithPromise'))) {
    return; // Suppress these specific warnings
  }
  originalConsoleWarn.apply(console, args);
};

interface EnhancedPdfViewerProps {
  pdfUrl: string;
  onClose: () => void;
  title?: string;
  thesisId?: number | null;
  userRole?: string;
  userName?: string;
  elapsedSeconds?: number;
  isPaused?: boolean;
}

const EnhancedPdfViewer: React.FC<EnhancedPdfViewerProps> = ({
  pdfUrl,
  onClose,
  title = "PDF Document",
  thesisId = null,
  userRole = 'student',
  userName = 'Guest',
  elapsedSeconds,
  isPaused
}) => {
  console.log('🚀 EnhancedPdfViewer component initialized');
  console.log('📄 PDF URL:', pdfUrl);
  console.log('👤 User role:', userRole);
  console.log('👤 User name:', userName);

  // For librarians, use the scrollable PDF viewer
  if (userRole === 'librarian') {
    return (
      <ScrollablePdfViewer
        pdfUrl={pdfUrl}
        onClose={onClose}
        title={title}
        thesisId={thesisId}
        userRole={userRole}
        userName={userName}
        elapsedSeconds={elapsedSeconds}
        isPaused={isPaused}
      />
    );
  }
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [canDownload, setCanDownload] = useState(false);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [showProtectionScreen, setShowProtectionScreen] = useState(false);

  // Memoize PDF.js options to prevent unnecessary reloads
  const pdfOptions = useMemo(() => ({
    cMapUrl: '//cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '//cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/standard_fonts/',
    disableWorker: true, // Disable worker to avoid sendWithPromise errors
    verbosity: 0, // Reduce logging to prevent console spam
    maxImageSize: 1024 * 1024, // Limit image size to prevent memory issues
    stopAtErrors: false, // Continue rendering even with errors
  }), []);

  // Enhanced anti-screenshot protection - keeps protection active while modifier keys are held
  useEffect(() => {
    const pressedModifierKeys = new Set<string>();
    let protectionTimeout: NodeJS.Timeout | null = null;
    let lastKeyPressTime = 0;
    let potentialFnPress = false;
    
    const checkAndUpdateProtection = () => {
      // If any modifier key is pressed, show protection screen
      if (pressedModifierKeys.size > 0) {
        setShowProtectionScreen(true);
        // Clear any existing timeout
        if (protectionTimeout) {
          clearTimeout(protectionTimeout);
          protectionTimeout = null;
        }
      } else {
        // Only hide protection screen when ALL modifier keys are released
        // Add a longer delay for Print Screen to catch Fn+PrintScreen combinations
        const delay = potentialFnPress ? 2000 : 100; // Longer delay if Fn might be involved
        protectionTimeout = setTimeout(() => {
          setShowProtectionScreen(false);
          protectionTimeout = null;
          potentialFnPress = false;
        }, delay);
      }
    };
    
    const handleKeyDown = (event: KeyboardEvent) => {
      const currentTime = Date.now();
      const timeSinceLastKey = currentTime - lastKeyPressTime;
      lastKeyPressTime = currentTime;
      
      // INSTANT TRIGGER: Check for Fn key FIRST (before other keys) - most aggressive detection
      // Fn key detection - multiple methods to catch different keyboard implementations
      let isFnKey = false;
      
      // Method 1: Standard Fn key names
      if (event.key === 'Fn' || event.key === 'Function' || (event.key === 'Meta' && event.location === 3)) {
        isFnKey = true;
      }
      
      // Method 2: Check code property (FnLeft, FnRight)
      if (event.code === 'FnLeft' || event.code === 'FnRight' || event.code === 'Function') {
        isFnKey = true;
      }
      
      // Method 3: Check keyCode (some keyboards report Fn as 0 or undefined)
      if ((event.keyCode === 0 || event.keyCode === undefined || event.keyCode === null) && 
          !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey &&
          event.key !== 'Meta' && event.key !== 'Alt' && event.key !== 'Control' && event.key !== 'Shift' &&
          event.key !== 'PrintScreen') {
        isFnKey = true;
      }
      
      // Method 4: Detect Fn key by location (some keyboards report it as location 3)
      if (event.location === 3 && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey &&
          event.key !== 'Meta' && event.key !== 'Alt' && event.key !== 'Control' && event.key !== 'PrintScreen') {
        isFnKey = true;
      }
      
      // Method 5: Detect any key with no standard key value but has modifier-like behavior
      if ((!event.key || event.key === '' || event.key === 'Unidentified') &&
          !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey &&
          event.keyCode !== 44 && event.keyCode !== 123) { // Not PrintScreen or F12
        isFnKey = true;
      }
      
      // Method 6: If Print Screen is pressed within 500ms of a suspicious key, assume Fn was pressed
      if ((event.key === 'PrintScreen' || event.keyCode === 44) && timeSinceLastKey < 500) {
        isFnKey = true;
        potentialFnPress = true;
      }
      
      if (isFnKey) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Fn');
        potentialFnPress = true;
        checkAndUpdateProtection();
        return false;
      }
      
      // INSTANT TRIGGER: Print Screen key - check immediately after Fn (before other modifier keys)
      // This ensures Print Screen triggers protection instantly, even if pressed alone
      if (event.key === 'PrintScreen' || event.keyCode === 44) {
        event.preventDefault();
        event.stopPropagation();
        // If Print Screen is pressed, ALWAYS assume Fn might be held (even if not detected)
        // This prevents bypass via Fn+PrintScreen - be very aggressive
        pressedModifierKeys.add('Fn');
        potentialFnPress = true;
        setShowProtectionScreen(true);
        // Keep protection active for longer when Print Screen is involved
        if (protectionTimeout) {
          clearTimeout(protectionTimeout);
        }
        protectionTimeout = setTimeout(() => {
          // Only hide if Fn is released
          if (!pressedModifierKeys.has('Fn')) {
            setShowProtectionScreen(false);
            potentialFnPress = false;
          }
          protectionTimeout = null;
        }, 3000); // Keep protection active for 3 seconds for Print Screen
        return false;
      }
      
      // Track modifier keys being pressed
      if (event.key === 'Meta' || event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Meta');
        checkAndUpdateProtection();
        return false;
      }
      
      if (event.key === 'Alt' || event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Alt');
        checkAndUpdateProtection();
        return false;
      }
      
      if (event.key === 'Control' || event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Control');
        checkAndUpdateProtection();
        return false;
      }
      
      // Windows + G (Game Bar / Screen Recording)
      if ((event.metaKey || event.key === 'Meta') && (event.key === 'g' || event.key === 'G' || event.keyCode === 71)) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Meta');
        setShowProtectionScreen(true);
        checkAndUpdateProtection();
        return false;
      }
      
      // Windows + Shift + S (Snipping Tool)
      if ((event.metaKey || event.key === 'Meta') && event.shiftKey && (event.key === 'S' || event.key === 's' || event.keyCode === 83)) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Meta');
        setShowProtectionScreen(true);
        checkAndUpdateProtection();
        return false;
      }
      
      // Windows + Print Screen
      if ((event.metaKey || event.key === 'Meta') && (event.key === 'PrintScreen' || event.keyCode === 44)) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Meta');
        setShowProtectionScreen(true);
        checkAndUpdateProtection();
        return false;
      }
      
      // Fn + Print Screen - already handled above by Print Screen detection
      // Print Screen always triggers protection and adds Fn to pressed keys
      
      // Alt + Print Screen
      if (event.altKey && (event.key === 'PrintScreen' || event.keyCode === 44)) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Alt');
        setShowProtectionScreen(true);
        checkAndUpdateProtection();
        return false;
      }
      
      // Ctrl + Print Screen
      if (event.ctrlKey && (event.key === 'PrintScreen' || event.keyCode === 44)) {
        event.preventDefault();
        event.stopPropagation();
        pressedModifierKeys.add('Control');
        setShowProtectionScreen(true);
        checkAndUpdateProtection();
        return false;
      }
      
      // Disable F12 (Developer Tools)
      if (event.key === 'F12' || event.keyCode === 123) {
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
      
      // Disable Ctrl + Shift + I (Developer Tools)
      if (event.ctrlKey && event.shiftKey && event.key === 'I') {
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
      
      // Disable Ctrl + Shift + C (Inspect Element)
      if (event.ctrlKey && event.shiftKey && event.key === 'C') {
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
      
      // Disable Ctrl + U (View Source)
      if (event.ctrlKey && event.key === 'u') {
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
      
      // Disable Ctrl + S (Save Page)
      if (event.ctrlKey && event.key === 's') {
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      return false;
    };

    const handleSelectStart = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      return false;
    };

    const handleDragStart = (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      return false;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      // Track modifier keys being released
      if (event.key === 'Meta') {
        pressedModifierKeys.delete('Meta');
      }
      if (event.key === 'Alt') {
        pressedModifierKeys.delete('Alt');
      }
      if (event.key === 'Control') {
        pressedModifierKeys.delete('Control');
      }
      
      // Fn key release detection - multiple methods (very aggressive)
      const isFnRelease = event.key === 'Fn' || event.key === 'Function' || 
          event.code === 'FnLeft' || event.code === 'FnRight' || event.code === 'Function' ||
          (event.keyCode === 0 && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) ||
          (event.location === 3 && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey);
      
      if (isFnRelease) {
        pressedModifierKeys.delete('Fn');
        // Add delay before clearing potentialFnPress to catch any delayed Print Screen
        setTimeout(() => {
          if (!pressedModifierKeys.has('Fn')) {
            potentialFnPress = false;
          }
        }, 1000);
      }
      
      // Print Screen release - keep protection screen active for 2 seconds after release
      if (event.key === 'PrintScreen' || event.keyCode === 44) {
        // Clear any existing timeout
        if (protectionTimeout) {
          clearTimeout(protectionTimeout);
        }
        // Keep protection screen visible for 2 seconds after Print Screen is released
        // This prevents users from quickly releasing and taking screenshots
        // Don't delete Fn immediately - keep it marked as pressed to maintain protection screen
        setShowProtectionScreen(true); // Ensure protection screen stays visible
        protectionTimeout = setTimeout(() => {
          pressedModifierKeys.delete('Fn');
          potentialFnPress = false;
          // Only hide protection screen after 2 seconds delay
          checkAndUpdateProtection();
        }, 2000); // 2 second delay before returning to viewer
      }
      
      // Also check if modifier keys are no longer pressed (fallback detection)
      if (!event.metaKey && pressedModifierKeys.has('Meta')) {
        pressedModifierKeys.delete('Meta');
      }
      if (!event.altKey && pressedModifierKeys.has('Alt')) {
        pressedModifierKeys.delete('Alt');
      }
      if (!event.ctrlKey && pressedModifierKeys.has('Control')) {
        pressedModifierKeys.delete('Control');
      }
      
      // Update protection screen based on remaining pressed keys
      checkAndUpdateProtection();
    };

    // Add event listeners
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('selectstart', handleSelectStart, true);
    document.addEventListener('dragstart', handleDragStart, true);

    // Disable text selection
    document.body.style.userSelect = 'none';
    document.body.style.webkitUserSelect = 'none';

    // Disable drag and drop
    document.body.style.webkitUserDrag = 'none';

    // Cleanup function
    return () => {
      if (protectionTimeout) {
        clearTimeout(protectionTimeout);
      }
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('selectstart', handleSelectStart, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      
      // Re-enable text selection
      document.body.style.userSelect = '';
      document.body.style.webkitUserSelect = '';
      
      // Re-enable drag and drop
      // @ts-ignore - browser-specific properties
      document.body.style.webkitUserDrag = '';
    };
  }, []);

  // Tab switching and Alt+Tab detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsTabHidden(true);
        setShowProtectionScreen(true);
      } else {
        // Delay showing content again to prevent quick switching
        setTimeout(() => {
          setIsTabHidden(false);
          setShowProtectionScreen(false);
        }, 1000);
      }
    };

    const handleFocus = () => {
      if (isTabHidden) {
        setTimeout(() => {
          setIsTabHidden(false);
          setShowProtectionScreen(false);
        }, 1000);
      }
    };

    const handleBlur = () => {
      setIsTabHidden(true);
      setShowProtectionScreen(true);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      // Detect Alt+Tab (Alt key pressed)
      if (event.altKey && event.key === 'Tab') {
        setShowProtectionScreen(true);
        setTimeout(() => {
          setShowProtectionScreen(false);
        }, 2000);
      }
    };

    // Additional screenshot detection
    const handleBeforeUnload = () => {
      // Detect if user is trying to navigate away
      setShowProtectionScreen(true);
    };

    // Detect window resize (some screenshot tools resize window)
    const handleResize = () => {
      if (window.outerHeight !== window.innerHeight || window.outerWidth !== window.innerWidth) {
        setShowProtectionScreen(true);
        setTimeout(() => {
          setShowProtectionScreen(false);
        }, 2000);
      }
    };

    // Aggressive screenshot detection - monitor for any suspicious activity
    const handleMouseDown = (event: MouseEvent) => {
      // If user clicks while holding Windows key, show protection
      if (event.metaKey || event.ctrlKey) {
        setShowProtectionScreen(true);
        setTimeout(() => {
          setShowProtectionScreen(false);
        }, 2000);
      }
    };

    // Monitor for any key combinations that might trigger screenshots
    const handleKeyUp = (event: KeyboardEvent) => {
      // If Windows key is released after being pressed, show protection
      if (event.key === 'Meta') {
        setShowProtectionScreen(true);
        setTimeout(() => {
          setShowProtectionScreen(false);
        }, 1000);
      }
    };

    // Add event listeners
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('resize', handleResize);
    };
  }, [isTabHidden]);

  // Get user info and permissions
  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const auth = JSON.parse(localStorage.getItem('auth') || '{}');
        setUserInfo(auth);
        
        // Check download permissions based on role
        const role = auth.role || userRole;
        console.log('EnhancedPdfViewer - Role:', role, 'UserRole prop:', userRole);
        
        // Only allow download for admin, librarian, or adviser roles
        const canDownloadRole = role === 'admin' || role === 'librarian' || role === 'adviser';
        const isGuest = role === 'guest' || !role;
        
        console.log('EnhancedPdfViewer - Can download role:', canDownloadRole, 'Is guest:', isGuest);
        
        // Set download permission - explicitly false for guests
        if (isGuest) {
          console.log('EnhancedPdfViewer - Guest detected, setting canDownload to false');
          setCanDownload(false);
        } else {
          console.log('EnhancedPdfViewer - Non-guest, setting canDownload to:', canDownloadRole);
          setCanDownload(canDownloadRole);
        }
        
        console.log('EnhancedPdfViewer - Final canDownload will be:', isGuest ? false : canDownloadRole);
      } catch (err) {
        console.error('Error fetching user info:', err);
      }
    };
    
    fetchUserInfo();
  }, [userRole]);

  // First-time guest guideline overlay
  useEffect(() => {
    try {
      const role = (userInfo && userInfo.role) || userRole;
      const isGuest = role === 'guest' || !role;
      if (isGuest) {
        const seen = localStorage.getItem('ithesis_guest_pdf_guidelines_seen');
        if (!seen) {
          setShowGuidelines(true);
        }
      }
    } catch {}
  }, [userInfo, userRole]);

  // Check backend connectivity before attempting to load PDF
  const checkBackendConnectivity = async (url: string): Promise<boolean> => {
    try {
      // Extract base URL from PDF URL
      const urlObj = new URL(url);
      const baseUrl = `${urlObj.protocol}//${urlObj.host}`;
      const healthCheckUrl = `${baseUrl}/api/v1/health/`;
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      
      const res = await fetch(healthCheckUrl, {
        method: 'HEAD',
        signal: controller.signal,
        cache: 'no-cache',
      });
      
      clearTimeout(timeoutId);
      return res.ok || res.status === 404; // 404 on health endpoint is OK, means server is running
    } catch (err) {
      console.warn('⚠️ Backend connectivity check failed:', err);
      return false; // Assume backend might be down, but still try to fetch PDF
    }
  };

  // Fetch PDF as blob for security with enhanced retry mechanism
  useEffect(() => {
    if (!pdfUrl) {
      console.log('❌ No PDF URL provided');
      setError('No PDF URL provided');
      setLoading(false);
      return;
    }

    const maxRetries = 5; // Increased retries for better reliability
    const baseRetryDelay = 1000; // Base delay of 1 second

    const fetchPdfWithRetry = async (url: string, attempt: number = 1): Promise<void> => {
      try {
        console.log(`🚀 Starting PDF fetch (attempt ${attempt}/${maxRetries}) for URL:`, url);
        setLoading(true);
        setError('');

        // Check backend connectivity on first attempt
        if (attempt === 1 && (url.startsWith('http://') || url.startsWith('https://'))) {
          const backendAvailable = await checkBackendConnectivity(url);
          if (!backendAvailable) {
            console.warn('⚠️ Backend server may not be running. Attempting to fetch PDF anyway...');
          }
        }

        // Exponential backoff: 1s, 2s, 4s, 8s, 16s
        const retryDelay = baseRetryDelay * Math.pow(2, attempt - 1);
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

        const res = await fetch(url, {
          signal: controller.signal,
          cache: attempt > 1 ? 'no-cache' : 'default', // Force fresh fetch on retry
        });

        clearTimeout(timeoutId);

        console.log('📡 PDF fetch response:', res.status, res.statusText);
        console.log('📄 Content-Type:', res.headers.get('content-type'));
        console.log('📏 Content-Length:', res.headers.get('content-length'));
        console.log('🔗 Response URL:', res.url);
        
        if (!res.ok) {
          console.error('❌ HTTP Error:', res.status, res.statusText);
          
          // Retry on 404, 500+ errors, or 403 (might be temporary)
          const shouldRetry = (res.status === 404 || res.status === 403 || res.status >= 500) && attempt < maxRetries;
          
          if (shouldRetry) {
            console.log(`⏳ Retrying in ${retryDelay}ms... (attempt ${attempt + 1}/${maxRetries})`);
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            return fetchPdfWithRetry(url, attempt + 1);
          }
          
          // Determine error message based on status
          let errorMsg = '';
          if (res.status === 404) {
            errorMsg = 'File not found (HTTP 404). The file may be temporarily unavailable or the backend server may not be running. Please ensure the backend server is running and try refreshing the page.';
          } else if (res.status === 403) {
            errorMsg = 'Access forbidden (HTTP 403). You may not have permission to view this file.';
          } else if (res.status >= 500) {
            errorMsg = `Server error (HTTP ${res.status}). The server may be experiencing issues. Please try again later.`;
          } else {
            errorMsg = `HTTP ${res.status}: ${res.statusText}`;
          }
          
          throw new Error(errorMsg);
        }
        
        console.log('✅ HTTP response OK, converting to blob...');
        const blob = await res.blob();
        
        console.log('📦 Blob received:', blob.type, blob.size, 'bytes');
        
        // Check if the blob is actually a PDF
        if (blob.type && !blob.type.includes('pdf') && !blob.type.includes('octet-stream')) {
          console.error('❌ Invalid blob type:', blob.type);
          // Check if it's an error HTML page
          if (blob.type.includes('text/html')) {
            const text = await blob.text();
            if (text.includes('404') || text.includes('Not Found')) {
              // Retry if we haven't exhausted retries
              if (attempt < maxRetries) {
                console.log(`⏳ Retrying due to HTML error page... (attempt ${attempt + 1}/${maxRetries})`);
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                return fetchPdfWithRetry(url, attempt + 1);
              }
              throw new Error('PDF file not found. The file may have been moved or deleted. Please ensure the backend server is running and contact the library if this issue persists.');
            }
          }
          throw new Error(`Invalid file type: ${blob.type}. Expected PDF.`);
        }
        
        // Check blob size
        if (blob.size === 0) {
          console.error('❌ Empty blob received');
          // Retry on empty blob
          if (attempt < maxRetries) {
            console.log(`⏳ Retrying due to empty blob... (attempt ${attempt + 1}/${maxRetries})`);
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            return fetchPdfWithRetry(url, attempt + 1);
          }
          throw new Error('PDF file is empty or corrupted. Please try again or contact support.');
        }
        
        console.log('✅ Blob validation passed, creating blob URL...');
        const blobUrl = URL.createObjectURL(blob);
        console.log('🔗 Blob URL created:', blobUrl);
        setBlobUrl(blobUrl);
        setLoading(false);
        setError('');
        console.log('✅ PDF loading completed successfully');
      } catch (err: any) {
        console.error(`❌ PDF loading error (attempt ${attempt}):`, err);
        
        // Detect specific error types
        const isNetworkError = err.name === 'AbortError' || 
                              err.name === 'TypeError' || 
                              err.message.includes('network') ||
                              err.message.includes('Failed to fetch') ||
                              err.message.includes('ERR_CONNECTION_REFUSED') ||
                              err.message.includes('ERR_INTERNET_DISCONNECTED');
        
        const isTimeoutError = err.name === 'AbortError' && attempt < maxRetries;
        
        // Retry on network errors, timeouts, or connection issues
        if (attempt < maxRetries && (isNetworkError || isTimeoutError)) {
          const retryDelay = baseRetryDelay * Math.pow(2, attempt - 1);
          console.log(`⏳ Retrying due to ${isTimeoutError ? 'timeout' : 'network'} error... (attempt ${attempt + 1}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, retryDelay));
          return fetchPdfWithRetry(url, attempt + 1);
        }
        
        // Final error after all retries
        let errorMessage = err.message || 'Unknown error occurred';
        
        // Provide helpful error messages based on error type
        if (isNetworkError && attempt >= maxRetries) {
          errorMessage = `Unable to connect to the server. Please ensure the backend server is running at http://127.0.0.1:8000 and try again. If the problem persists, contact support.`;
        } else if (attempt >= maxRetries) {
          errorMessage = `Failed to load PDF after ${maxRetries} attempts: ${errorMessage}. Please ensure the backend server is running and try refreshing the page. If the problem persists, contact support.`;
        }
        
        setError(errorMessage);
        setLoading(false);
      }
    };

    fetchPdfWithRetry(pdfUrl);
  }, [pdfUrl]);

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    console.log('🎉 PDF.js document loaded successfully!');
    console.log('📄 Number of pages:', numPages);
    setNumPages(numPages);
    setPageNumber(1);
    setLoading(false);
  };

  const onDocumentLoadError = (error: Error) => {
    console.error('❌ PDF.js document load error:', error);
    console.error('🔍 PDF.js error details:', {
      name: error.name,
      message: error.message,
      stack: error.stack
    });
    
    // Handle specific worker errors
    if (error.message.includes('sendWithPromise') || error.message.includes('WorkerTransport')) {
      setError('PDF.js worker error. Please refresh the page and try again.');
    } else {
      setError('Failed to load PDF document');
    }
    setLoading(false);
  };

  const goToPrevPage = () => {
    setPageNumber(prev => Math.max(prev - 1, 1));
  };

  const goToNextPage = () => {
    setPageNumber(prev => Math.min(prev + 1, numPages));
  };

  const zoomIn = useCallback(() => {
    requestAnimationFrame(() => {
      setScale(prev => Math.min(prev + 0.2, 3.0));
    });
  }, []);

  const zoomOut = useCallback(() => {
    requestAnimationFrame(() => {
      setScale(prev => Math.max(prev - 0.2, 0.5));
    });
  }, []);

  const resetZoom = useCallback(() => {
    requestAnimationFrame(() => {
      setScale(1.0);
    });
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        goToPrevPage();
        break;
      case 'ArrowRight':
        e.preventDefault();
        goToNextPage();
        break;
      case '+':
      case '=':
        e.preventDefault();
        zoomIn();
        break;
      case '-':
        e.preventDefault();
        zoomOut();
        break;
      case '0':
        e.preventDefault();
        resetZoom();
        break;
      case 'Escape':
        e.preventDefault();
        onClose();
        break;
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const handleDownload = () => {
    if (!blobUrl || !canDownload) return;
    
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${title}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Enhanced security: Block shortcuts, detect dev tools, prevent screenshots
  useEffect(() => {
    const blockShortcuts = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const hasCtrlOrMeta = e.ctrlKey || e.metaKey;

      // Block common print/save shortcuts
      if (hasCtrlOrMeta && (key === 'p' || key === 's')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (hasCtrlOrMeta && e.shiftKey && (key === 'p' || key === 's')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Block F12 (dev tools)
      if (key === 'f12') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Block Print Screen
      if (key === 'printscreen') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Block Ctrl+Shift+I (dev tools)
      if (hasCtrlOrMeta && e.shiftKey && key === 'i') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    };

    // Log security violations to backend
    const logSecurityViolation = async (type: string, details: any = {}) => {
      try {
        await fetch('http://127.0.0.1:8000/api/log-security-violation/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type,
            thesis_id: thesisId,
            user_name: userName,
            session_id: Math.random().toString(36).substring(2, 15),
            ...details
          })
        });
      } catch (err) {
        console.error('Failed to log security violation:', err);
      }
    };

    // Detect dev tools opening
    const detectDevTools = () => {
      const threshold = 160;
      if (window.outerHeight - window.innerHeight > threshold || 
          window.outerWidth - window.innerWidth > threshold) {
        console.warn('⚠️ Developer tools detected! This session is being monitored.');
        logSecurityViolation('dev_tools_detected', {
          window_size: { width: window.innerWidth, height: window.innerHeight },
          outer_size: { width: window.outerWidth, height: window.outerHeight }
        });
      }
    };

    // Disable right-click context menu
    const disableContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      logSecurityViolation('right_click_attempted');
      return false;
    };

    // Disable text selection
    const disableSelection = (e: Event) => {
      e.preventDefault();
      logSecurityViolation('text_selection_attempted');
      return false;
    };

    // Disable drag and drop
    const disableDragDrop = (e: DragEvent) => {
      e.preventDefault();
      logSecurityViolation('drag_drop_attempted');
      return false;
    };

    window.addEventListener('keydown', blockShortcuts, { capture: true });
    window.addEventListener('resize', detectDevTools);
    window.addEventListener('contextmenu', disableContextMenu);
    window.addEventListener('selectstart', disableSelection);
    window.addEventListener('dragstart', disableDragDrop);
    window.addEventListener('drop', disableDragDrop);

    // Check for dev tools periodically
    const devToolsInterval = setInterval(detectDevTools, 1000);

    return () => {
      window.removeEventListener('keydown', blockShortcuts, { capture: true } as any);
      window.removeEventListener('resize', detectDevTools);
      window.removeEventListener('contextmenu', disableContextMenu);
      window.removeEventListener('selectstart', disableSelection);
      window.removeEventListener('dragstart', disableDragDrop);
      window.removeEventListener('drop', disableDragDrop);
      clearInterval(devToolsInterval);
    };
  }, []);

  // Enhanced Watermark component with security features
  const WatermarkOverlay = ({ userName, userRole, thesisId }: { userName: string; userRole: string; thesisId: number | null }) => {
    const timestamp = new Date().toLocaleString();
    const sessionId = Math.random().toString(36).substring(2, 15);
    const watermarkText = `${userName} • ${timestamp}`;
    const securityText = `iThesis Library • Session: ${sessionId}`;
    
    // Generate multiple watermark positions
    const watermarkPositions = [
      { top: '10%', left: '10%', rotation: -15 },
      { top: '20%', right: '15%', rotation: 15 },
      { top: '40%', left: '5%', rotation: -25 },
      { top: '60%', right: '10%', rotation: 20 },
      { top: '80%', left: '20%', rotation: -10 },
      { bottom: '10%', right: '5%', rotation: 25 },
    ];

    return (
      <div 
        className="absolute inset-0 pointer-events-none select-none"
        style={{
          background: `repeating-linear-gradient(
            45deg,
            transparent,
            transparent 40px,
            rgba(0, 0, 0, 0.15) 40px,
            rgba(0, 0, 0, 0.15) 80px
          )`,
          animation: 'watermark-pulse 4s ease-in-out infinite'
        }}
      >
        {/* Multiple watermarks across the document */}
        {watermarkPositions.map((pos, index) => (
          <div 
            key={index}
            className="absolute text-base text-gray-600 font-bold opacity-80"
            style={{
              ...pos,
              transform: `rotate(${pos.rotation}deg)`,
              animation: `watermark-float ${3 + index}s ease-in-out infinite ${index * 0.5}s`,
              userSelect: 'none',
              WebkitUserSelect: 'none',
              MozUserSelect: 'none',
              msUserSelect: 'none'
            }}
          >
            {index % 2 === 0 ? watermarkText : securityText}
          </div>
        ))}
        
        {/* Center watermark */}
        <div 
          className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-3xl text-gray-500 font-black opacity-50"
          style={{
            transform: 'translate(-50%, -50%) rotate(-15deg)',
            animation: 'watermark-pulse 6s ease-in-out infinite',
            userSelect: 'none',
            WebkitUserSelect: 'none'
          }}
        >
          {securityText}
        </div>
        
        {/* Additional security overlay for guests */}
        {userRole === 'guest' && (
          <div 
            className="absolute top-4 left-4 right-4 bg-red-50 border-2 border-red-200 rounded-lg p-3"
            style={{
              background: 'rgba(254, 226, 226, 0.9)',
              border: '2px solid rgba(239, 68, 68, 0.3)'
            }}
          >
            <div className="text-red-800 font-bold text-sm text-center">
              ⚠️ GUEST ACCESS ONLY - NO DOWNLOAD PERMITTED ⚠️
            </div>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="bg-white rounded-lg p-6 shadow-lg">
          <div className="flex items-center space-x-3">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
            <span className="text-gray-700">Loading PDF...</span>
          </div>
          <div className="mt-3 text-xs text-gray-500">
            If this takes too long, <button onClick={onClose} className="underline">close</button> and reopen.
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="bg-white rounded-lg p-6 shadow-lg max-w-md">
          <div className="text-center">
            <div className="text-red-500 text-4xl mb-4">⚠️</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">PDF Loading Error</h3>
            <p className="text-gray-600 mb-4">{error}</p>
            <div className="flex space-x-3">
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary-dark"
              >
                Retry
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900 transition-opacity duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div id="pdf-viewer-modal" className="w-[95vw] max-w-6xl h-[90vh] bg-white rounded-lg shadow-2xl flex flex-col select-none" onContextMenu={handleContextMenu}>
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <p className="text-sm text-gray-500">document</p>
        </div>
        <div className="flex items-center space-x-2">
          {console.log('Rendering download button - canDownload:', canDownload, 'userRole:', userRole)}
          {canDownload && userRole !== 'guest' && (
            <button
              onClick={handleDownload}
              className="px-3 py-1 bg-green-600 text-white text-sm rounded-md hover:bg-green-700"
            >
              Download
            </button>
          )}
          <button
            onClick={onClose}
            className="px-3 py-1 bg-red-600 text-white text-sm rounded-md hover:bg-red-700"
          >
            Close
          </button>
        </div>
      </div>

      

      {/* Controls */}
      <div className="bg-gray-50 border-b border-gray-200 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <button
            onClick={goToPrevPage}
            disabled={pageNumber <= 1}
            className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Prev
          </button>
          <span className="text-sm text-gray-600">
            Page {pageNumber} of {numPages}
          </span>
          <button
            onClick={goToNextPage}
            disabled={pageNumber >= numPages}
            className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
        
        <div className="flex items-center space-x-2">
          <button
            onClick={zoomOut}
            className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
          >
            -
          </button>
          <span className="text-sm text-gray-600">{Math.round(scale * 100)}%</span>
          <button
            onClick={zoomIn}
            className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
          >
            +
          </button>
          <button
            onClick={resetZoom}
            className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Protection Screen Overlay */}
      {showProtectionScreen && (
        <div className="fixed inset-0 z-[100] bg-white flex items-center justify-center">
          <div className="text-center">
            <div className="mb-8">
              <svg className="w-24 h-24 mx-auto text-red-500 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h2 className="text-4xl font-bold text-gray-800 mb-4">Screenshot Tool Detected</h2>
            <p className="text-xl text-gray-600 mb-4">Windows + Shift + S and other screenshot tools are blocked</p>
            <p className="text-lg text-gray-500 mb-8">Please return to the document to continue viewing</p>
            <div className="animate-pulse">
              <div className="w-8 h-8 border-4 border-gray-300 border-t-red-500 rounded-full mx-auto"></div>
            </div>
          </div>
        </div>
      )}

      {/* PDF Content */}
      <div 
        className="flex-1 overflow-auto bg-gray-100 p-4"
        onKeyDown={handleKeyDown}
        tabIndex={0}
      >
        <div className="max-w-4xl mx-auto bg-white shadow-lg rounded-lg overflow-hidden relative watermark-protection screenshot-protection">
          <div 
            className="flex justify-center relative pdf-content screenshot-protection"
            onContextMenu={handleContextMenu}
          >
            <Document
              file={blobUrl || pdfUrl}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              onLoadStart={() => console.log('🔄 PDF.js starting to load document...')}
              onSourceSuccess={() => console.log('✅ PDF.js source loaded successfully')}
              onSourceError={(error) => console.error('❌ PDF.js source error:', error)}
              options={pdfOptions}
            >
              <div
                style={{
                  willChange: 'transform',
                  transform: 'translateZ(0)', // Force GPU acceleration
                }}
              >
                <Page
                  pageNumber={pageNumber}
                  scale={scale}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  className="border border-gray-200"
                />
              </div>
            </Document>
            <WatermarkOverlay 
              userName={userName}
              userRole={userRole}
              thesisId={thesisId}
            />
          </div>
          {showGuidelines && (
            <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/40">
              <div className="w-[560px] max-w-[92vw] bg-white rounded-2xl shadow-2xl border border-primary/10">
                <div className="px-6 pt-6 pb-4">
                  <h3 className="text-lg font-semibold text-chocolate">Before you view this thesis</h3>
                  <p className="mt-1 text-xs text-chocolate/60">Please read these quick guidelines.</p>
                </div>
                <div className="px-6 pb-4 text-sm text-chocolate/80 space-y-2">
                  <div className="bg-accent/30 border border-primary/20 rounded-lg p-3">
                    <div className="font-semibold text-chocolate mb-1">How to navigate</div>
                    <ul className="list-disc pl-5 space-y-1 text-xs">
                      <li>Use Arrow Left/Right to change pages</li>
                      <li>Use + / - to zoom, 0 to reset</li>
                      <li>Use Esc to close the viewer</li>
                    </ul>
                  </div>
                  <div className="bg-accent/30 border border-primary/20 rounded-lg p-3">
                    <div className="font-semibold text-chocolate mb-1">What not to do</div>
                    <ul className="list-disc pl-5 space-y-1 text-xs">
                      <li>Do not attempt to download or print (disabled for guests)</li>
                      <li>Do not take screenshots or share the content publicly</li>
                      <li>Do not remove or tamper with watermarks</li>
                    </ul>
                  </div>
                  <div className="text-[11px] text-chocolate/60">By continuing, you acknowledge these terms.</div>
                </div>
                <div className="px-6 pb-6 flex items-center justify-end gap-2">
                  <button
                    className="rounded-full border border-primary px-5 py-2 text-xs font-semibold text-primary hover:bg-accent"
                    onClick={() => {
                      setShowGuidelines(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
                    onClick={() => {
                      try { localStorage.setItem('ithesis_guest_pdf_guidelines_seen', '1'); } catch {}
                      setShowGuidelines(false);
                    }}
                  >
                    I Understand
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="bg-gray-50 border-t border-gray-200 px-4 py-2 text-center">
        <p className="text-xs text-gray-500">
          Use arrow keys to navigate, +/- to zoom, Esc to close • Right-click disabled for security
          {thesisId && ' • Press "N" to toggle notes'}
          {canDownload && ' • Download available for your role'}
          {!canDownload && (userRole === 'guest' || !userRole) && ' • Guest access - viewing only, download restricted'}
          {!canDownload && userRole !== 'guest' && userRole && ' • View only - download not permitted'}
        </p>
      </div>

      <style jsx>{`
        @keyframes watermark-pulse {
          0%, 100% { opacity: 0.1; }
          50% { opacity: 0.3; }
        }
        
        @keyframes watermark-float {
          0%, 100% { transform: rotate(-15deg) translateY(0px); }
          50% { transform: rotate(-15deg) translateY(-5px); }
        }

        /* Print-time protection */
        @media print {
          /* Hide everything inside the modal */
          #pdf-viewer-modal, #pdf-viewer-modal * { display: none !important; }
          /* Show blocker */
          .print-blocker { 
            display: flex !important; 
            position: fixed; 
            inset: 0; 
            background: #ffffff; 
            color: #111827; 
            align-items: center; 
            justify-content: center; 
            font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji";
            z-index: 2147483647;
          }
        }

        /* Screenshot prevention CSS */
        .pdf-content {
          -webkit-user-select: none;
          -moz-user-select: none;
          -ms-user-select: none;
          user-select: none;
          -webkit-touch-callout: none;
          -webkit-tap-highlight-color: transparent;
        }

        /* Disable text selection and highlighting */
        .pdf-content * {
          -webkit-user-select: none !important;
          -moz-user-select: none !important;
          -ms-user-select: none !important;
          user-select: none !important;
          -webkit-touch-callout: none !important;
          -webkit-tap-highlight-color: transparent !important;
        }

        /* Prevent drag and drop */
        .pdf-content img, .pdf-content canvas {
          -webkit-user-drag: none;
          -khtml-user-drag: none;
          -moz-user-drag: none;
          -o-user-drag: none;
          user-drag: none;
          pointer-events: none;
        }

        /* Watermark protection */
        .watermark-protection {
          position: relative;
          overflow: hidden;
        }

        .watermark-protection::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: repeating-linear-gradient(
            45deg,
            transparent,
            transparent 2px,
            rgba(0, 0, 0, 0.02) 2px,
            rgba(0, 0, 0, 0.02) 4px
          );
          pointer-events: none;
          z-index: 1;
        }
      `}</style>
      {/* Print blocker overlay (hidden on screen, visible only during print) */}
      <div aria-hidden="true" className="print-blocker hidden">
        <div className="text-center p-6">
          <div className="text-3xl mb-3">🔒</div>
          <div className="text-lg font-semibold">Printing is disabled for this document</div>
          <div className="text-sm mt-2">Please close the print dialog.</div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default EnhancedPdfViewer;
