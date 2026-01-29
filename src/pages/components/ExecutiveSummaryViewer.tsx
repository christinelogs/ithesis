import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
/* eslint-disable @typescript-eslint/no-require-imports */
// Import CSS files conditionally to avoid build errors
try {
  require('react-pdf/dist/esm/Page/AnnotationLayer.css');
  require('react-pdf/dist/esm/Page/TextLayer.css');
} catch (_error) {
  // CSS files not found, continue without them
  console.warn('react-pdf CSS files not found, continuing without them');
}
/* eslint-enable @typescript-eslint/no-require-imports */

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

interface ExecutiveSummaryViewerProps {
  thesisId: number;
  onClose: () => void;
  title?: string;
  userRole?: string;
  userName?: string;
  elapsedSeconds?: number;
  isPaused?: boolean;
}

// Timer display component - Clean and minimal design
function TimerDisplay({ elapsedSeconds, isPaused }: { elapsedSeconds: number; isPaused: boolean }) {
  const minutes = Math.floor(elapsedSeconds / 60)
  const seconds = elapsedSeconds % 60
  const isWarning = elapsedSeconds >= 600 // 10 minutes = 600 seconds
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  
  return (
    <div className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border transition-all duration-200 ${
      isWarning 
        ? 'bg-red-50 border-red-200 text-red-700 shadow-sm' 
        : isPaused
        ? 'bg-gray-50 border-gray-200 text-gray-500'
        : 'bg-blue-50 border-blue-200 text-blue-700 shadow-sm'
    }`}>
      <div className={`relative ${isPaused ? 'opacity-40' : ''}`}>
        <svg className={`w-5 h-5 ${isWarning && !isPaused ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        {!isPaused && (
          <div className={`absolute inset-0 ${isWarning ? 'text-red-500' : 'text-blue-500'} animate-ping opacity-20`}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        )}
      </div>
      <div className="flex flex-col">
        <span className={`text-base font-bold tracking-wider leading-none ${isWarning ? 'text-red-700' : ''}`}>
          {formattedTime}
        </span>
        {isPaused && (
          <span className="text-[10px] font-medium text-gray-400 mt-0.5 leading-none">PAUSED</span>
        )}
      </div>
    </div>
  )
}

const ExecutiveSummaryViewer: React.FC<ExecutiveSummaryViewerProps> = ({
  thesisId,
  onClose,
  title = "Executive Summary",
  userRole = 'librarian',
  userName = 'Librarian',
  elapsedSeconds = 0,
  isPaused = false
}) => {
  console.log('🚀 ExecutiveSummaryViewer component initialized');
  console.log('📄 Thesis ID:', thesisId);
  console.log('👤 User role:', userRole);
  console.log('👤 User name:', userName);
  
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false); // Track if component is ready to render PDF
  const containerRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [showProtectionScreen, setShowProtectionScreen] = useState(false);
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const [warningDismissed, setWarningDismissed] = useState(false);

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
    document.body.style.mozUserSelect = 'none';
    document.body.style.msUserSelect = 'none';

    // Disable drag and drop
    document.body.style.webkitUserDrag = 'none';
    document.body.style.khtmlUserDrag = 'none';
    document.body.style.mozUserDrag = 'none';
    document.body.style.oUserDrag = 'none';
    document.body.style.userDrag = 'none';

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
      // @ts-expect-error - browser-specific properties
      document.body.style.mozUserSelect = '';
      // @ts-expect-error - browser-specific properties
      document.body.style.msUserSelect = '';
      
      // Re-enable drag and drop
      // @ts-expect-error - browser-specific properties
      document.body.style.webkitUserDrag = '';
      // @ts-expect-error - browser-specific properties
      document.body.style.khtmlUserDrag = '';
      // @ts-expect-error - browser-specific properties
      document.body.style.mozUserDrag = '';
      // @ts-expect-error - browser-specific properties
      document.body.style.oUserDrag = '';
      // @ts-expect-error - browser-specific properties
      document.body.style.userDrag = '';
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

    // Add event listeners
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('keydown', handleKeyDown);

    // Cleanup
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTabHidden]);

  // PDF.js options for better performance
  const pdfOptions = useMemo(() => ({
    cMapUrl: `//cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `//cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/standard_fonts/`,
  }), []);

  // Retry state for PDF loading
  const [retryCount, setRetryCount] = useState(0);
  const maxRetries = 5;

  // Handle document load success
  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    if (!isMountedRef.current) return;
    
    console.log('✅ Executive Summary PDF loaded successfully:', numPages, 'pages');
    setNumPages(numPages);
    setLoading(false);
    setError(null);
    // Reset retry count on successful load
    if (retryCount > 0) {
      setRetryCount(0);
    }
  };

  // Handle document load error with retry mechanism
  const onDocumentLoadError = (error: Error) => {
    console.error('❌ Executive Summary PDF load error:', error);
    
    const errorMessage = error.message || String(error);
    const isNetworkError = errorMessage.includes('Failed to fetch') || 
                          errorMessage.includes('ERR_CONNECTION_REFUSED') ||
                          errorMessage.includes('ERR_INTERNET_DISCONNECTED') ||
                          errorMessage.includes('NetworkError') ||
                          errorMessage.includes('404') ||
                          errorMessage.includes('Not Found');
    
    if (retryCount < maxRetries && isNetworkError) {
      const retryDelay = 1000 * Math.pow(2, retryCount); // Exponential backoff
      console.log(`⏳ Retrying Executive Summary PDF load (attempt ${retryCount + 1}/${maxRetries}) in ${retryDelay}ms...`);
      
      setTimeout(() => {
        if (!isMountedRef.current) return;
        setRetryCount(prev => prev + 1);
        setLoading(true);
        setError(null);
        // Force Document to reload by updating key
      }, retryDelay);
    } else {
      let errorMsg = 'Failed to load Executive Summary PDF';
      if (isNetworkError && retryCount >= maxRetries) {
        errorMsg = 'Unable to load Executive Summary PDF after multiple attempts. The system is attempting to restore the file automatically. Please wait a moment and try again, or ensure the backend server is running at http://127.0.0.1:8000.';
      } else if (errorMessage.includes('404') || errorMessage.includes('Not Found')) {
        errorMsg = 'Executive Summary PDF not found. The system is attempting to restore the file from backup automatically. Please wait a moment and click "Retry" to try again.';
      } else {
        errorMsg = `Failed to load Executive Summary PDF: ${errorMessage}. The system will attempt to restore the file automatically.`;
      }
      setError(errorMsg);
      setLoading(false);
    }
  };

  // Manual retry function
  const handleRetry = () => {
    setRetryCount(0);
    setError(null);
    setLoading(true);
    setIsReady(false);
    // Small delay to reset state
    setTimeout(() => {
      if (isMountedRef.current) {
        setIsReady(true);
      }
    }, 100);
  };

  // Zoom functions
  const zoomIn = () => {
    setScale(prev => Math.min(prev + 0.2, 3.0));
  };

  const zoomOut = () => {
    setScale(prev => Math.max(prev - 0.2, 0.5));
  };

  const resetZoom = () => {
    setScale(1.25);
  };

  // Handle keyboard shortcuts
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomIn();
    } else if (e.key === '-') {
      e.preventDefault();
      zoomOut();
    }
  };

  // Handle context menu (right-click) prevention
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  // Show time warning when elapsed seconds reaches 10 minutes (600 seconds)
  useEffect(() => {
    if (elapsedSeconds >= 600 && !showTimeWarning && !warningDismissed) {
      setShowTimeWarning(true);
    }
  }, [elapsedSeconds, showTimeWarning, warningDismissed]);

  // Check backend connectivity before attempting to load PDF
  const checkBackendConnectivity = async (): Promise<boolean> => {
    try {
      const healthCheckUrl = 'http://127.0.0.1:8000/api/v1/health/';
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

  // Get executive summary URL with user/role parameters (stable - doesn't change on retries)
  const executiveSummaryUrl = useMemo(() => {
    const baseUrl = `http://127.0.0.1:8000/api/theses/${thesisId}/executive-summary`;
    const params = new URLSearchParams();
    if (userName) {
      params.append('user', userName);
    }
    if (userRole) {
      params.append('role', userRole);
    }
    return `${baseUrl}?${params.toString()}`;
  }, [thesisId, userName, userRole]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Reset retry count and error when thesisId changes
  useEffect(() => {
    isMountedRef.current = true;
    setRetryCount(0);
    setError(null);
    setLoading(true);
    setIsReady(false);
    
    // Small delay to let modal settle before starting validation
    const readyTimer = setTimeout(() => {
      if (isMountedRef.current) {
        setIsReady(true);
      }
    }, 100);
    
    return () => clearTimeout(readyTimer);
  }, [thesisId]);

  // Optimized PDF loading - skip validation for librarians to improve performance
  // Only run when component is ready and thesisId or userRole changes, not on retries
  useEffect(() => {
    if (!isReady) return; // Wait for component to be ready
    
    console.log('🔍 Executive Summary URL:', executiveSummaryUrl);
    
    if (!executiveSummaryUrl || !thesisId) {
      if (isMountedRef.current) {
        setError('No executive summary URL provided');
        setLoading(false);
      }
      return;
    }

    // For librarians, skip validation and let PDF.js load directly (faster)
    // For other roles, do validation for better error handling
    if (userRole === 'librarian') {
      // Skip validation for librarians - let PDF.js handle loading directly
      if (isMountedRef.current) {
        setLoading(true);
        setError(null);
      }
      console.log('✅ Skipping validation for librarian - loading PDF directly');
      return; // PDF.js will handle the loading
    }

    // For non-librarians, do validation checks (only on initial load, not retries)
    if (retryCount === 0) {
      const validateAndLoad = async () => {
        if (!isMountedRef.current) return;
        
        setLoading(true);
        setError(null);
        
        try {
          const backendAvailable = await checkBackendConnectivity();
          if (!backendAvailable) {
            console.warn('⚠️ Backend server may not be running. Attempting to load PDF anyway...');
          }

          // Validate URL exists before passing to PDF.js
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000);
          
          const res = await fetch(executiveSummaryUrl.split('?')[0], { // Remove query params for validation
            method: 'HEAD',
            signal: controller.signal,
            cache: 'no-cache',
          });
          
          clearTimeout(timeoutId);
          
          if (!isMountedRef.current) return;
          
          if (!res.ok) {
            if (res.status === 404) {
              setError('Executive Summary PDF not found. The file may be temporarily unavailable or the backend server may not be running. Please ensure the backend server is running and try again.');
            } else {
              setError(`Failed to load Executive Summary PDF (HTTP ${res.status}). Please try again.`);
            }
            setLoading(false);
            return;
          }
          
          // URL is valid, PDF.js will handle the actual loading
          console.log('✅ Executive Summary URL validated successfully');
        } catch (err: unknown) {
          if (!isMountedRef.current) return;
          
          console.error('❌ Executive Summary URL validation error:', err);
          const errorName = err instanceof Error ? err.name : 'Error';
          const errorMessage = err instanceof Error ? err.message : String(err);
          const isNetworkError = errorName === 'AbortError' || 
                                errorName === 'TypeError' || 
                                errorMessage.includes('Failed to fetch') ||
                                errorMessage.includes('ERR_CONNECTION_REFUSED');
          
          if (isNetworkError) {
            setError('Unable to connect to the server. Please ensure the backend server is running at http://127.0.0.1:8000 and try again.');
          } else {
            setError('Failed to validate Executive Summary PDF URL. Please try again.');
          }
          setLoading(false);
        }
      };

      validateAndLoad();
    }
  }, [isReady, executiveSummaryUrl, thesisId, userRole, retryCount]); // Added isReady dependency

  // Add loading timeout to prevent infinite loading
  useEffect(() => {
    if (loading) {
      const timeout = setTimeout(() => {
        console.warn('Executive Summary PDF loading timeout');
        if (retryCount < maxRetries) {
          console.log(`⏳ Retrying due to timeout (attempt ${retryCount + 1}/${maxRetries})...`);
          setRetryCount(prev => prev + 1);
          setLoading(true);
          setError(null);
        } else {
          setError('Executive Summary PDF loading is taking longer than expected. Please ensure the backend server is running and try refreshing the page.');
          setLoading(false);
        }
      }, 20000); // 20 second timeout

      return () => clearTimeout(timeout);
    }
  }, [loading, retryCount]);

  // Watermark overlay component
  const WatermarkOverlay = ({ userName, userRole, thesisId }: { userName: string; userRole: string; thesisId: number }) => {
    const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
      const handleMouseMove = (e: MouseEvent) => {
        setMousePosition({ x: e.clientX, y: e.clientY });
        setIsVisible(true);
        
        // Hide watermark after 3 seconds of no movement
        const timer = setTimeout(() => setIsVisible(false), 3000);
        return () => clearTimeout(timer);
      };

      const handleMouseLeave = () => setIsVisible(false);

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseleave', handleMouseLeave);

      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseleave', handleMouseLeave);
      };
    }, []);

    if (!isVisible) return null;

    return (
      <div
        className="fixed pointer-events-none z-50 text-xs text-gray-400 opacity-60 select-none"
        style={{
          left: mousePosition.x + 10,
          top: mousePosition.y - 10,
          transform: 'rotate(-15deg)',
          fontFamily: 'monospace',
          textShadow: '1px 1px 2px rgba(0,0,0,0.3)',
          userSelect: 'none',
        }}
      >
        {userName} • {new Date().toLocaleString()}
        <div>Thesis ID: {thesisId}</div>
        <div>Role: {userRole}</div>
        <div>Executive Summary</div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-gray-700 bg-opacity-10 flex items-center justify-center p-4">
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

      <div className="bg-white rounded-lg shadow-xl flex flex-col w-full max-w-5xl h-[85vh] max-h-[700px] transition-opacity duration-200">
        {/* Header with Timer */}
        <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between rounded-t-lg">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 truncate">{title}</h2>
            <p className="text-sm text-gray-500">Executive Summary Viewer</p>
          </div>
          
          <div className="flex items-center space-x-3">
            {/* Timer display */}
            {elapsedSeconds !== undefined && (
              <TimerDisplay elapsedSeconds={elapsedSeconds} isPaused={isPaused || false} />
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
            >
              Close
            </button>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="bg-gray-50 border-b border-gray-200 px-4 py-2 flex items-center justify-center">
          <div className="flex items-center space-x-2">
            <button
              onClick={zoomOut}
              className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
            >
              -
            </button>
            <span className="text-sm text-gray-600 min-w-[60px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={zoomIn}
              className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
            >
              +
            </button>
            <button
              onClick={resetZoom}
              className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 ml-2"
            >
              Reset
            </button>
          </div>
        </div>

        {/* PDF Content - Scrollable */}
        <div 
          className="flex-1 overflow-auto bg-gray-100 p-4"
          onKeyDown={handleKeyDown}
          tabIndex={0}
          ref={containerRef}
        >
          {error ? (
            <div className="flex items-center justify-center h-64">
              <div className="text-center max-w-md">
                <div className="text-red-600 text-4xl mb-2">⚠️</div>
                <p className="text-red-600 font-medium mb-3">{error}</p>
                <div className="flex flex-col items-center gap-2">
                  <button
                    onClick={handleRetry}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                  >
                    Retry Loading
                  </button>
                  <p className="text-sm text-gray-500 mt-1">The system is attempting to restore files automatically</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto bg-white shadow-lg rounded-lg overflow-hidden relative watermark-protection screenshot-protection">
              <div 
                className="pdf-content screenshot-protection"
                onContextMenu={handleContextMenu}
              >
                {loading && numPages === 0 && (
                  <div className="flex items-center justify-center h-64">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                      <p className="mt-2 text-sm text-gray-600">Loading Executive Summary...</p>
                    </div>
                  </div>
                )}
                {isReady && (
                  <>
                    <Document
                      key={`exec-summary-${thesisId}-${retryCount}`}
                      file={executiveSummaryUrl}
                      onLoadSuccess={onDocumentLoadSuccess}
                      onLoadError={onDocumentLoadError}
                      loading={null}
                      options={pdfOptions}
                    >
                      {/* Render all pages in a scrollable container */}
                      {Array.from({ length: numPages }, (_, index) => (
                        <div key={index + 1} className="mb-4 flex justify-center">
                          <div className="mx-auto">
                            <Page
                              pageNumber={index + 1}
                              width={Math.min(600, containerRef.current ? containerRef.current.clientWidth - 40 : 600)}
                              scale={scale}
                              renderTextLayer={false}
                              renderAnnotationLayer={false}
                              className="border border-gray-200 shadow-sm"
                            />
                          </div>
                          {/* Page number indicator */}
                          <div className="text-center text-xs text-gray-500 mt-2">
                            Page {index + 1} of {numPages}
                          </div>
                        </div>
                      ))}
                    </Document>
                    <WatermarkOverlay 
                      userName={userName}
                      userRole={userRole}
                      thesisId={thesisId}
                    />
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-gray-50 border-t border-gray-200 px-4 py-2 text-center rounded-b-lg">
          <p className="text-xs text-gray-500">
            Use +/- to zoom, Esc to close • Right-click disabled for security • Executive Summary Viewer
          </p>
        </div>
      </div>

      {/* Time limit warning modal */}
      {showTimeWarning && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mx-auto h-14 w-14 flex items-center justify-center rounded-full bg-red-100 text-red-600 text-2xl">⏱</div>
            <h3 className="mt-4 text-center text-lg font-semibold text-chocolate">You have been viewing for 10 minutes</h3>
            <p className="mt-2 text-center text-sm text-chocolate/70">Please wrap up soon or take a short break to keep reviews efficient.</p>
            <div className="mt-6 flex items-center justify-center">
              <button
                className="rounded-full bg-primary px-6 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={() => {
                  setShowTimeWarning(false);
                  setWarningDismissed(true);
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExecutiveSummaryViewer;
