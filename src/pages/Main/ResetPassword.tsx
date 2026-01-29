import { useState, useEffect } from 'react'
import { enhancedFetch } from '../../utils/enhancedFetch'
import { buildApiUrl } from '../../utils/api'

export default function ResetPassword() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  // Extract uid and token from URL hash query parameters
  useEffect(() => {
    const hash = window.location.hash
    const queryString = hash.split('?')[1] || ''
    const params = new URLSearchParams(queryString)
    const uid = params.get('uid')
    const token = params.get('token')
    
    if (!uid || !token) {
      setError('Invalid reset link. Please request a new password reset.')
    }
  }, [])

  const getQueryParams = () => {
    const hash = window.location.hash
    const queryString = hash.split('?')[1] || ''
    const params = new URLSearchParams(queryString)
    return {
      uid: params.get('uid') || '',
      token: params.get('token') || '',
    }
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    
    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    
    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    const { uid, token } = getQueryParams()
    if (!uid || !token) {
      setError('Invalid reset link')
      return
    }
    
    setLoading(true)
    
    try {
      const response = await enhancedFetch(buildApiUrl('/auth/reset-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uid,
          token,
          password: password.trim(),
        }),
      })
      
      const data = await response.json().catch(() => ({}))
      
      if (!response.ok) {
        setError(data?.error || 'Failed to reset password. The link may have expired.')
        return
      }
      
      setSuccess(true)
    } catch (err) {
      setError('Network error. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <main className="bg-white">
        <div className="container-page max-w-full lg:max-w-[1440px] mx-auto px-4 py-10">
          <div className="max-w-xl mx-auto section-card p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-semibold text-chocolate">Password Reset</h1>
              <a
                href="#/login"
                className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent"
              >
                Exit
              </a>
            </div>

            <div className="mt-6 text-center">
              <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-green-100 text-green-600 text-3xl">✓</div>
              <p className="mt-3 text-sm font-medium text-chocolate">Password Reset Successful</p>
              <p className="mt-1 text-sm text-chocolate/70">Your password has been reset successfully. You can now log in with your new password.</p>
              <div className="mt-6 flex justify-center">
                <a href="#/login" className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark">Go to Login</a>
              </div>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="bg-white">
      <div className="container-page max-w-full lg:max-w-[1440px] mx-auto px-4 py-10">
        <div className="max-w-xl mx-auto section-card p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-chocolate">Reset Password</h1>
            <a
              href="#/login"
              className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent"
            >
              Exit
            </a>
          </div>

          <form onSubmit={onSubmit} className="mt-6">
            <p className="text-sm text-chocolate/80">
              Enter your new password below.
            </p>
            {error && (
              <div className="mt-4 p-3 rounded-md bg-red-50 border border-red-200">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}
            
            <label className="mt-4 block text-sm font-semibold text-chocolate">New Password</label>
            <input
              type="password"
              placeholder="Enter new password (min. 8 characters)"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError('')
              }}
              className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              minLength={8}
            />
            
            <label className="mt-4 block text-sm font-semibold text-chocolate">Confirm Password</label>
            <input
              type="password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                setError('')
              }}
              className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              minLength={8}
            />
            
            <button
              type="submit"
              disabled={loading || password.length < 8 || password !== confirmPassword}
              className={`mt-6 w-full rounded-md px-5 py-3 text-sm font-semibold text-white shadow-soft ${!loading && password.length >= 8 && password === confirmPassword ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
            >
              {loading ? 'Resetting Password...' : 'Reset Password'}
            </button>
          </form>
        </div>
      </div>
    </main>
  )
}

