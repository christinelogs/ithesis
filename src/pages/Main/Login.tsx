import { useState, useEffect } from 'react'
import { enhancedFetch } from '../../utils/enhancedFetch'
import { buildApiUrl } from '../../utils/api'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const canSubmit = email.trim() !== '' && password.trim() !== '' && !isSubmitting

  // Clear guest session on login page load - this is admin/librarian only
  useEffect(() => {
    localStorage.removeItem('guest_session')
  }, [])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    
    setErrorMessage('')
    setIsSubmitting(true)
    
    try {
      const res = await enhancedFetch(buildApiUrl('/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usernameOrEmail: email.trim(), password: password.trim() })
      })
      
      const data = await res.json().catch(()=>({}))
      
      if (!res.ok) {
        console.error('Login failed:', data)
        const message = typeof data?.error === 'string' && data.error.trim().length > 0
          ? data.error
          : 'Login failed. Please verify your credentials.'
        setErrorMessage(message)
        return
      }
      
      // Persist auth in localStorage
      localStorage.setItem('auth', JSON.stringify(data))
      
      // Route by role
      const role = (data.role || '').toLowerCase()
      
      if (role === 'admin') {
        window.location.hash = '/admin'
      } else if (role === 'librarian') {
        window.location.hash = '/librarian'
      } else {
        window.location.hash = '/'
      }
    } catch (err: unknown) {
      console.error('Login error:', err)
      const fallback = err instanceof Error ? err.message : 'Network error. Please try again.'
      setErrorMessage(fallback)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-white via-accent/10 to-white flex items-start justify-center pt-16 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-6xl">
        <div className="grid lg:grid-cols-2 gap-6 lg:gap-10 items-start">
          {/* Left: Form */}
          <div className="w-full max-w-lg mx-auto lg:mx-0">
            {/* Welcome Title */}
            <div className="text-center mb-8">
              <h1 className="text-3xl sm:text-4xl font-extrabold text-chocolate mb-2">Welcome, Red Spartan!</h1>
              <p className="text-sm text-chocolate/70">Enter your email and password to access your account.</p>
            </div>

            {/* Login Form Card */}
            <div className="bg-white rounded-2xl shadow-soft border border-primary/10 p-8 px-10">
              <form onSubmit={onSubmit} noValidate className="space-y-5">
                <div>
                  <label className="block text-sm font-semibold text-chocolate mb-2">Email</label>
                  <input
                    type="email"
                    placeholder="you@batstate-u.edu.ph"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg bg-accent-soft px-4 py-3 text-sm placeholder:text-chocolate/40 focus:outline-none focus:ring-2 focus:ring-primary/30 border border-transparent focus:border-primary/20 transition-all"
                    autoComplete="email"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-chocolate mb-2">Password</label>
                  <input
                    type="password"
                    placeholder="••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg bg-accent-soft px-4 py-3 text-sm placeholder:text-chocolate/40 focus:outline-none focus:ring-2 focus:ring-primary/30 border border-transparent focus:border-primary/20 transition-all"
                    autoComplete="current-password"
                  />
                </div>

                <div className="flex items-center justify-end">
                  <a href="#/forgot-password" className="text-xs text-primary hover:text-primary-dark font-medium transition-colors">
                    Forgot Password?
                  </a>
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`w-full rounded-lg px-5 py-3.5 text-sm font-semibold text-white shadow-md transition-all ${
                    canSubmit 
                      ? 'bg-primary hover:bg-primary-dark hover:shadow-lg transform hover:-translate-y-0.5' 
                      : 'bg-primary/60 cursor-not-allowed'
                  }`}
                >
                  {isSubmitting ? 'Signing in…' : 'Log In'}
                </button>

                {errorMessage && (
                  <p className="text-center text-sm text-red-600 mt-2">{errorMessage}</p>
                )}
              </form>

              <div className="mt-6 pt-6 border-t border-primary/10 text-center">
                <p className="text-xs text-chocolate/60">
                  Protected by Batangas State University IT Security
                </p>
              </div>
            </div>
          </div>

          {/* Right: Campus Image */}
          <div className="hidden lg:block relative mt-2">
            <div className="relative rounded-3xl overflow-hidden shadow-2xl border-4 border-white" style={{ height: '520px', width: 'calc(100% + 40px)' }}>
              <img 
                src="/batstateu.jpg" 
                alt="Batangas State University Campus" 
                className="h-full w-full object-cover object-center"
                style={{ objectPosition: 'center center' }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-primary/40 via-transparent to-transparent"></div>
              <div className="absolute bottom-0 left-0 right-0 p-8 text-white">
                <h3 className="text-2xl font-display font-bold mb-2">TNEU Lipa Campus</h3>
                <p className="text-sm text-white/90">Library-Based Digital Thesis Repository</p>
              </div>
            </div>
            
            {/* Decorative elements */}
            <div className="absolute -top-4 -right-4 w-24 h-24 bg-primary/10 rounded-full blur-2xl"></div>
            <div className="absolute -bottom-4 -left-4 w-32 h-32 bg-accent/30 rounded-full blur-2xl"></div>
          </div>
        </div>
      </div>
    </main>
  )
}
