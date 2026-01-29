import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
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

interface ScrollablePdfViewerProps {
  pdfUrl: string;
  onClose: () => void;
  title?: string;
  thesisId?: number | null;
  userRole?: string;
  userName?: string;
  elapsedSeconds?: number;
  isPaused?: boolean;
}

// Memoized Page component for better performance during zoom
const MemoizedPage = memo(({ pageNumber, width, scale, totalPages }: { 
  pageNumber: number; 
  width: number; 
  scale: number; 
  totalPages: number;
}) => {
  return (
    <div className="mb-4 flex justify-center">
      <div 
        className="mx-auto"
        style={{
          willChange: 'transform',
          transform: 'translateZ(0)', // Force GPU acceleration
        }}
      >
        <Page
          pageNumber={pageNumber}
          width={width}
          scale={scale}
          renderTextLayer={false}
          renderAnnotationLayer={false}
          className="border border-gray-200 shadow-sm"
          loading={
            <div 
              className="flex items-center justify-center bg-white border border-gray-200 shadow-sm"
              style={{
                width: width * scale,
                height: width * scale * 1.414, // A4 aspect ratio
                minHeight: 200,
              }}
            >
              <div className="text-center">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
              </div>
            </div>
          }
        />
      </div>
      {/* Page number indicator */}
      <div className="text-center text-xs text-gray-500 mt-2">
        Page {pageNumber} of {totalPages}
      </div>
    </div>
  );
});

MemoizedPage.displayName = 'MemoizedPage';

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

const ScrollablePdfViewer: React.FC<ScrollablePdfViewerProps> = ({
  pdfUrl,
  onClose,
  title = "PDF Document",
  thesisId = null,
  userRole = 'librarian',
  userName = 'Librarian',
  elapsedSeconds,
  isPaused
}) => {
  console.log('🚀 ScrollablePdfViewer component initialized');
  console.log('📄 PDF URL:', pdfUrl);
  console.log('👤 User role:', userRole);
  console.log('👤 User name:', userName);
  
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [showProtectionScreen, setShowProtectionScreen] = useState(false);
  // Timer is only shown when explicitly provided (e.g., from ReviewSubmissions)
  // If not provided, don't show timer at all (e.g., from Browse Repository)
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const shouldShowTimer = elapsedSeconds !== undefined;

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
      // @ts-ignore - browser-specific properties
      document.body.style.mozUserSelect = '';
      // @ts-ignore - browser-specific properties
      document.body.style.msUserSelect = '';
      
      // Re-enable drag and drop
      // @ts-ignore - browser-specific properties
      document.body.style.webkitUserDrag = '';
      // @ts-ignore - browser-specific properties
      document.body.style.khtmlUserDrag = '';
      // @ts-ignore - browser-specific properties
      document.body.style.mozUserDrag = '';
      // @ts-ignore - browser-specific properties
      document.body.style.oUserDrag = '';
      // @ts-ignore - browser-specific properties
      document.body.style.userDrag = '';
    };
  }, []);

  // Tab switching and Alt+Tab detection (enabled for all users)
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
  }, [isTabHidden, userRole]);

  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // PDF.js options optimized for performance and smooth rendering
  const pdfOptions = useMemo(() => ({
    cMapUrl: `//cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `//cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/standard_fonts/`,
    verbosity: 0, // Reduce logging for better performance
    maxImageSize: 1024 * 1024, // Limit image size to prevent memory issues
  }), []);

  // Handle document load success
  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    console.log('✅ PDF loaded successfully:', numPages, 'pages');
    setNumPages(numPages);
    setLoading(false);
    setError(null);
  };

  // Handle document load error
  const onDocumentLoadError = (error: Error) => {
    console.error('❌ PDF load error:', error);
    setError('Failed to load PDF document');
    setLoading(false);
  };

  // Time warning only shows if timer is explicitly provided (from ReviewSubmissions)
  useEffect(() => {
    if (shouldShowTimer && elapsedSeconds !== undefined && elapsedSeconds >= 600 && !showTimeWarning && !warningDismissed) {
      setShowTimeWarning(true);
    }
  }, [shouldShowTimer, elapsedSeconds, showTimeWarning, warningDismissed]);

  const formatTime = (total: number) => {
    const m = Math.floor(total / 60).toString().padStart(2, '0');
    const s = (total % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Optimized zoom functions with requestAnimationFrame for smooth rendering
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
      setScale(1.25);
    });
  }, []);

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

  // Optimized PDF loading - skip validation for librarians to improve performance
  useEffect(() => {
    console.log('🔍 PDF URL in ScrollablePdfViewer:', pdfUrl);
    
    if (!pdfUrl) {
      setError('No PDF URL provided');
      setLoading(false);
      return;
    }

    // For librarians, skip validation and let PDF.js load directly (faster, like main interface)
    if (userRole === 'librarian') {
      setLoading(true);
      setError(null);
      console.log('✅ Skipping validation for librarian - loading PDF directly');
      // Set loading to false after a short delay to allow PDF.js to start loading
      const timer = setTimeout(() => {
        setLoading(false);
      }, 500);
      return () => clearTimeout(timer);
    }

    // For non-librarians, do validation checks
    const maxRetries = 5; // Increased retries for better reliability
    const baseRetryDelay = 1000; // Base delay of 1 second

    const validatePdfUrl = async (url: string, attempt: number = 1): Promise<void> => {
      // Only attempt HEAD check for http/https URLs (blob: URLs don't support HEAD)
      if (url.startsWith('http://') || url.startsWith('https://')) {
        try {
          // Check backend connectivity on first attempt
          if (attempt === 1) {
            const backendAvailable = await checkBackendConnectivity(url);
            if (!backendAvailable) {
              console.warn('⚠️ Backend server may not be running. Attempting to validate PDF URL anyway...');
            }
          }

          // Exponential backoff: 1s, 2s, 4s, 8s, 16s
          const retryDelay = baseRetryDelay * Math.pow(2, attempt - 1);
          
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 15000); // 15 second timeout

          const resp = await fetch(url, { 
            method: 'HEAD',
            signal: controller.signal,
            cache: attempt > 1 ? 'no-cache' : 'default',
          });

          clearTimeout(timeoutId);

          const type = resp.headers.get('content-type');
          
          if (!resp.ok) {
            // Retry on 404, 403, or 500+ errors (might be temporary)
            const shouldRetry = (resp.status === 404 || resp.status === 403 || resp.status >= 500) && attempt < maxRetries;
            
            if (shouldRetry) {
              console.log(`⏳ Retrying PDF validation (attempt ${attempt + 1}/${maxRetries})...`);
              await new Promise(resolve => setTimeout(resolve, retryDelay));
              return validatePdfUrl(url, attempt + 1);
            }
            
            // Determine error message based on status
            let errorMsg = '';
            if (resp.status === 404) {
              errorMsg = 'File not found (HTTP 404). The file may be temporarily unavailable or the backend server may not be running. Please ensure the backend server is running and try refreshing the page.';
            } else if (resp.status === 403) {
              errorMsg = 'Access forbidden (HTTP 403). You may not have permission to view this file.';
            } else if (resp.status >= 500) {
              errorMsg = `Server error (HTTP ${resp.status}). The server may be experiencing issues. Please try again later.`;
            } else {
              errorMsg = `Server error (HTTP ${resp.status}). Please try again.`;
            }
            
            setError(errorMsg);
            setLoading(false);
            return;
          }

          if (!type || (!type.includes('application/pdf') && !type.includes('octet-stream'))) {
            if (attempt < maxRetries) {
              console.log(`⏳ Retrying PDF validation due to content-type issue (attempt ${attempt + 1}/${maxRetries})...`);
              await new Promise(resolve => setTimeout(resolve, retryDelay));
              return validatePdfUrl(url, attempt + 1);
            }
            setError('This document could not be loaded. The file is not a valid PDF or an error was returned by the server.');
            setLoading(false);
            return;
          }

          // Validation passed
          console.log('✅ PDF URL validated successfully');
        } catch (err: any) {
          console.error(`❌ PDF validation error (attempt ${attempt}):`, err);
          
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
            console.log(`⏳ Retrying PDF validation due to ${isTimeoutError ? 'timeout' : 'network'} error (attempt ${attempt + 1}/${maxRetries})...`);
            await new Promise(resolve => setTimeout(resolve, retryDelay));
            return validatePdfUrl(url, attempt + 1);
          }
          
          // Final error after all retries
          let errorMsg = '';
          if (isNetworkError && attempt >= maxRetries) {
            errorMsg = 'Unable to connect to the server. Please ensure the backend server is running at http://127.0.0.1:8000 and try again. If the problem persists, contact support.';
          } else if (attempt >= maxRetries) {
            errorMsg = `Network error loading PDF after ${maxRetries} attempts. Please ensure the backend server is running and check your connection.`;
          } else {
            errorMsg = 'Network error loading PDF';
          }
          
          setError(errorMsg);
          setLoading(false);
        }
      } else {
        // For blob URLs, just set loading to false after a delay
        const timer = setTimeout(() => {
          setLoading(false);
        }, 2000);
        return () => clearTimeout(timer);
      }
    };

    validatePdfUrl(pdfUrl);

    // Set loading to false after a delay to allow PDF.js to load (for successful validations)
    const timer = setTimeout(() => {
      setLoading(false);
    }, 3000);
    
    return () => clearTimeout(timer);
  }, [pdfUrl, userRole]);

  // Add loading timeout to prevent infinite loading
  useEffect(() => {
    if (loading) {
      const timeout = setTimeout(() => {
        console.warn('PDF loading timeout - file may be unavailable');
        setLoading(false);
        setError('PDF loading is taking longer than expected. The file may be temporarily unavailable. Please try refreshing the page or contact support if the problem persists.');
      }, 20000); // 20 second timeout (increased for large files)

      return () => clearTimeout(timeout);
    }
  }, [loading]);

  // Watermark overlay component
  const WatermarkOverlay = ({ userName, userRole, thesisId }: { userName: string; userRole: string; thesisId: number | null }) => {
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
        {thesisId && <div>Thesis ID: {thesisId}</div>}
        <div>Role: {userRole}</div>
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

      <div className="bg-white rounded-lg shadow-xl flex flex-col w-full max-w-6xl h-[90vh] max-h-[800px]">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between rounded-t-lg">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 truncate">{title}</h2>
            <p className="text-sm text-gray-500">Scrollable Document Viewer</p>
          </div>
          
          <div className="flex items-center space-x-3">
            {/* Elapsed timer - only show if explicitly provided (e.g., from ReviewSubmissions) */}
            {shouldShowTimer && elapsedSeconds !== undefined && (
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
          style={{
            scrollBehavior: 'smooth',
            willChange: 'scroll-position', // Optimize scrolling
            transform: 'translateZ(0)', // Force GPU acceleration
          }}
        >
          {loading && (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                <p className="mt-2 text-sm text-gray-600">Loading PDF...</p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <div className="text-red-600 text-4xl mb-2">⚠️</div>
                <p className="text-red-600 font-medium">{error}</p>
                <p className="text-sm text-gray-500 mt-1">Please try refreshing the page</p>
              </div>
            </div>
          )}

          {(!loading || numPages > 0) && !error && (
            <div className="max-w-4xl mx-auto bg-white shadow-lg rounded-lg overflow-hidden relative watermark-protection screenshot-protection">
              <div 
                className="pdf-content screenshot-protection"
                onContextMenu={handleContextMenu}
              >
                <Document
                  file={pdfUrl}
                  onLoadSuccess={onDocumentLoadSuccess}
                  onLoadError={onDocumentLoadError}
                  onLoadStart={() => {
                    console.log('🔄 PDF.js starting to load document...');
                    setLoading(true);
                  }}
                  onSourceSuccess={() => {
                    console.log('✅ PDF.js source loaded successfully');
                    setLoading(false);
                  }}
                  onSourceError={(error) => {
                    console.error('❌ PDF.js source error:', error);
                    setError('Failed to load PDF document');
                    setLoading(false);
                  }}
                  options={pdfOptions}
                >
                  {/* Render all pages in a scrollable container - optimized with memoization */}
                  {Array.from({ length: numPages }, (_, index) => {
                    const pageNumber = index + 1;
                    const baseWidth = Math.min(800, containerRef.current ? containerRef.current.clientWidth - 40 : 800);
                    
                    return (
                      <MemoizedPage
                        key={`page-${pageNumber}`}
                        pageNumber={pageNumber}
                        width={baseWidth}
                        scale={scale}
                        totalPages={numPages}
                      />
                    );
                  })}
                </Document>
                {userRole !== 'librarian' && (
                  <WatermarkOverlay 
                    userName={userName}
                    userRole={userRole}
                    thesisId={thesisId}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-gray-50 border-t border-gray-200 px-4 py-2 text-center rounded-b-lg">
          <p className="text-xs text-gray-500">
            Use +/- to zoom, Esc to close • Right-click disabled for security • Download available for your role
          </p>
        </div>
      </div>

      {/* Time limit warning modal - only show if timer is explicitly provided */}
      {shouldShowTimer && showTimeWarning && (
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

export default ScrollablePdfViewer;
