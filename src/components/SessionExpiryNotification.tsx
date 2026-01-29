import { useState, useEffect } from 'react'

interface SessionExpiryNotificationProps {
  timeLeft: number
  onExtend: () => void
  onLogout: () => void
}

export default function SessionExpiryNotification({ timeLeft, onExtend, onLogout }: SessionExpiryNotificationProps) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    // Show notification when less than 5 minutes (300 seconds) remain
    if (timeLeft <= 300 && timeLeft > 0) {
      setShow(true)
    } else {
      setShow(false)
    }
  }, [timeLeft])

  if (!show) return null

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${minutes}:${secs.toString().padStart(2, '0')}`
  }

  return (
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
              onClick={onExtend}
              className="bg-yellow-600 text-white px-3 py-1 rounded text-xs font-medium hover:bg-yellow-700 transition-colors"
            >
              Extend Session
            </button>
            <button
              onClick={onLogout}
              className="bg-gray-500 text-white px-3 py-1 rounded text-xs font-medium hover:bg-gray-600 transition-colors"
            >
              Log Out
            </button>
          </div>
        </div>
        <button
          onClick={() => setShow(false)}
          className="ml-2 text-yellow-400 hover:text-yellow-600"
        >
          ✕
        </button>
      </div>
    </div>
  )
}
