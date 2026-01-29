import { useState, useEffect } from 'react'
import SessionExpiryNotification from './SessionExpiryNotification'

interface GuestSession {
  name: string
  email?: string
  code: string
  expiresAt: number
  accessLevel: 'browse' | 'upload'
  uniqueSessionId?: string  // Unique identifier for view tracking
}

interface GuestSessionManagerProps {
  onSessionExpired: () => void
  onLogout: () => void
}

export default function GuestSessionManager({ onSessionExpired, onLogout }: GuestSessionManagerProps) {
  const [session, setSession] = useState<GuestSession | null>(null)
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
          // Clear any old session ID from sessionStorage (for backwards compatibility)
          sessionStorage.removeItem('unique_session_id')
          setSession(null)
          onSessionExpired()
          return
        }
        
        setSession(guestSession)
        setTimeLeft(Math.max(0, Math.floor((guestSession.expiresAt - Date.now()) / 1000)))
      } catch (error) {
        console.error('Error reading guest session:', error)
        setSession(null)
      }
    }

    checkSession()
    const interval = setInterval(checkSession, 1000) // Check every second
    
    return () => clearInterval(interval)
  }, [onSessionExpired])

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
      onSessionExpired()
    }
  }, [session, timeLeft, onSessionExpired])

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    
    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`
    } else {
      return `${secs}s`
    }
  }

  const handleLogout = () => {
    // Clear guest session from localStorage
    localStorage.removeItem('guest_session')
    // Clear any old session ID from sessionStorage (for backwards compatibility)
    sessionStorage.removeItem('unique_session_id')
    
    console.log('[SESSION] Guest session ended and cleared')
    
    setSession(null)
    onLogout()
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

  if (!session) return null

  return (
    <>
      <SessionExpiryNotification
        timeLeft={timeLeft}
        onExtend={handleExtendSession}
        onLogout={handleLogout}
      />
    <div className="fixed top-4 right-4 z-50 max-w-xs">
      {/* Session Info Toggle Button */}
      <button
        onClick={() => setShowSessionInfo(!showSessionInfo)}
        className="bg-primary text-white px-3 py-2 rounded-lg text-sm font-medium shadow-lg hover:bg-primary-dark transition-colors"
      >
        👤 {session.name.split(' ')[0]} • {session.accessLevel}
      </button>

      {/* Session Info Panel */}
      {showSessionInfo && (
        <div className="absolute top-12 right-0 bg-white rounded-lg shadow-xl border border-gray-200 p-4 w-80 max-w-[calc(100vw-2rem)]">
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
          
          <div className="mt-4 pt-3 border-t border-gray-200">
            <button
              onClick={handleLogout}
              className="w-full bg-red-500 text-white px-3 py-2 rounded text-sm font-medium hover:bg-red-600 transition-colors"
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
