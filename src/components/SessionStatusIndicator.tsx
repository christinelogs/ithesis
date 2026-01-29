import { useState, useEffect } from 'react'

interface SessionStatusIndicatorProps {
  onSessionClick: () => void
}

export default function SessionStatusIndicator({ onSessionClick }: SessionStatusIndicatorProps) {
  const [session, setSession] = useState<any>(null)
  const [timeLeft, setTimeLeft] = useState<number>(0)
  const [showSessionInfo, setShowSessionInfo] = useState(false)

  useEffect(() => {
    const checkSession = () => {
      try {
        const raw = localStorage.getItem('guest_session')
        if (!raw) {
          setSession(null)
          return
        }
        
        const guestSession = JSON.parse(raw)
        if (!guestSession?.expiresAt || Date.now() > guestSession.expiresAt) {
          localStorage.removeItem('guest_session')
          setSession(null)
          return
        }
        
        setSession(guestSession)
        setTimeLeft(Math.max(0, Math.floor((guestSession.expiresAt - Date.now()) / 1000)))
      } catch (error) {
        setSession(null)
      }
    }

    checkSession()
    const interval = setInterval(checkSession, 1000)
    
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (session && timeLeft > 0) {
      const timer = setTimeout(() => {
        setTimeLeft(prev => Math.max(0, prev - 1))
      }, 1000)
      
      return () => clearTimeout(timer)
    } else if (session && timeLeft <= 0) {
      // Session expired
      localStorage.removeItem('guest_session')
      // Clear any old session ID from sessionStorage (for backwards compatibility)
      sessionStorage.removeItem('unique_session_id')
      setSession(null)
      // Navigate to landing page
      window.location.hash = '/'
    }
  }, [session, timeLeft])

  if (!session) return null

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    
    if (hours > 0) {
      return `${hours}h ${minutes}m`
    } else if (minutes > 0) {
      return `${minutes}m`
    } else {
      return `${seconds}s`
    }
  }

  const getStatusColor = () => {
    if (timeLeft < 300) return 'text-red-600' // Less than 5 minutes
    if (timeLeft < 1800) return 'text-yellow-600' // Less than 30 minutes
    return 'text-green-600'
  }

  const handleLogout = () => {
    console.log('[SESSION] Ending guest session...')
    
    // Clear session data
    localStorage.removeItem('guest_session')
    // Clear any old session ID from sessionStorage (for backwards compatibility)
    sessionStorage.removeItem('unique_session_id')
    
    // Verify session is cleared
    const verifyCleared = localStorage.getItem('guest_session')
    if (verifyCleared) {
      console.warn('[SESSION] Warning: Session still exists after removal attempt')
      localStorage.removeItem('guest_session') // Try again
    } else {
      console.log('[SESSION] ✅ Session successfully cleared')
    }
    
    setSession(null)
    
    // Small delay to ensure localStorage is fully cleared before navigation
    // This prevents race conditions where the landing page might read stale data
    setTimeout(() => {
      console.log('[SESSION] Navigating to landing page')
      window.location.hash = '/'
    }, 100)
  }

  const handleExtendSession = () => {
    if (session) {
      const extendedSession = {
        ...session,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000 // Extend by 24 hours
      }
      localStorage.setItem('guest_session', JSON.stringify(extendedSession))
      setSession(extendedSession)
    }
  }

  return (
    <>
      {/* Session Expiry Notification */}
      {timeLeft <= 300 && timeLeft > 0 && (
        <div className="fixed bottom-4 right-4 z-50 bg-yellow-50 border border-yellow-200 rounded-lg shadow-lg p-4 max-w-sm">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <div className="w-8 h-8 bg-yellow-100 rounded-full flex items-center justify-center">
                <span className="text-yellow-600 text-sm">⚠️</span>
              </div>
            </div>
            <div className="ml-3 flex-1">
              <h3 className="text-sm font-medium text-yellow-800">
                Session Expiring Soon
              </h3>
              <p className="mt-1 text-sm text-yellow-700">
                Your session will expire in {formatTime(timeLeft)}. 
                You can extend it or log out.
              </p>
              <div className="mt-3 flex space-x-2">
                <button
                  onClick={handleExtendSession}
                  className="bg-yellow-600 text-white px-3 py-1 rounded text-xs font-medium hover:bg-yellow-700 transition-colors"
                >
                  Extend Session
                </button>
                <button
                  onClick={handleLogout}
                  className="bg-gray-500 text-white px-3 py-1 rounded text-xs font-medium hover:bg-gray-600 transition-colors"
                >
                  Log Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="relative">
        <button
          onClick={() => setShowSessionInfo(!showSessionInfo)}
          className="flex items-center space-x-2 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors min-w-0 max-w-xs"
        >
          <div className="w-2 h-2 bg-green-500 rounded-full flex-shrink-0"></div>
          <span className="text-sm font-medium text-gray-700 truncate">
            {session.name.split(' ')[0]}
          </span>
          <span className={`text-xs font-mono ${getStatusColor()} flex-shrink-0`}>
            {formatTime(timeLeft)}
          </span>
        </button>

      {/* Session Info Panel */}
      {showSessionInfo && (
        <div className="absolute top-12 right-0 bg-white rounded-lg shadow-xl border border-gray-200 p-4 w-80 max-w-[calc(100vw-2rem)] z-50">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900">Guest Session</h3>
            <button
              onClick={() => setShowSessionInfo(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
          </div>
          
          <div className="space-y-2 text-sm">
            <div>
              <span className="font-medium text-gray-700">Name:</span>
              <span className="ml-2 text-gray-900">{session.name}</span>
            </div>
            
            {session.email && (
              <div>
                <span className="font-medium text-gray-700">Email:</span>
                <span className="ml-2 text-gray-900">{session.email}</span>
              </div>
            )}
            
            <div>
              <span className="font-medium text-gray-700">Access Level:</span>
              <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-medium">
                {session.accessLevel.toUpperCase()}
              </span>
            </div>
            
            <div>
              <span className="font-medium text-gray-700">Time Remaining:</span>
              <span className={`ml-2 font-mono ${timeLeft < 300 ? 'text-red-600' : 'text-gray-900'}`}>
                {formatTime(timeLeft)}
              </span>
            </div>
          </div>
          
          <div className="mt-4 pt-3 border-t border-gray-200 flex gap-2">
            <button
              onClick={handleExtendSession}
              className="flex-1 bg-blue-500 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-600 transition-colors"
            >
              Extend Session
            </button>
            <button
              onClick={handleLogout}
              className="flex-1 bg-red-500 text-white px-3 py-2 rounded text-sm font-medium hover:bg-red-600 transition-colors"
            >
              End Session
            </button>
          </div>
        </div>
      )}
      </div>
    </>
  )
}
