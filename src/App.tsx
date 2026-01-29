import './App.css'
import { useEffect, useMemo, useState } from 'react'
import LandingPage from './pages/Main/LandingPage'
import BrowsePage from './pages/Main/BrowsePage'
import Login from './pages/Main/Login'
import UploadThesis from './pages/Main/UploadThesis'
import ForgotPassword from './pages/Main/ForgotPassword'
import ResetPassword from './pages/Main/ResetPassword'
import LibrarianDashboard from './pages/librarian/Dashboard'
import ReviewSubmissions from './pages/librarian/ReviewSubmissions'
import BrowseRepository from './pages/librarian/BrowseRepository'
import CertificationsForms from './pages/librarian/CertificationsForms'
import UsageAnalytics from './pages/librarian/UsageAnalytics'
import UploadThesisLibrarian from './pages/librarian/UploadThesis'
import LibrarianFAQ from './pages/librarian/FAQ.tsx'
import AdminDashboard from './pages/admin/Dashboard'
import ManageLibrarians from './pages/admin/ManageLibrarians'
import AddLibrarian from './pages/admin/AddLibrarian'
import SystemLogs from './pages/admin/SystemLogs'
import ErrorLogs from './pages/admin/ErrorLogs'
import Settings from './pages/admin/Settings'
import AccessCodeManagement from './pages/admin/AccessCodeManagement'
import DocumentViewer from './pages/Main/DocumentViewer'
import LibrarianDocumentViewer from './pages/librarian/DocumentViewer'
import AboutPage from './pages/Main/AboutPage'
import FAQPage from './pages/Main/FAQPage'
import AccessModal from './pages/components/AccessModal'
import { buildApiUrl } from './utils/api'
import AccessCodes from './pages/librarian/AccessCodes'
import TrackingCodes from './pages/librarian/TrackingCodes'
import DeletedTheses from './pages/librarian/DeletedTheses'
import SessionStatusIndicator from './components/SessionStatusIndicator'

function NavBar({ onOpenAccess, active }: { onOpenAccess: (target: '/upload' | '/browse') => void; active: string }) {
  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-primary/10">
      <div className="container-page flex items-center justify-between py-4">
        {/* Left side - Logo and title */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <img src="/logo.jpg" alt="iThesis logo" className="h-8 w-8 rounded-md object-cover" />
          <span className="brand-name text-xl text-primary hidden sm:block">Batangas State University TNEU Lipa - Library</span>
          <span className="brand-name text-lg text-primary sm:hidden">iThesis Library</span>
        </div>
        
        {/* Center - Navigation links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm text-chocolate/80 flex-1 justify-end mr-8">
          <a href="#/" className={`hover:text-primary pb-1 whitespace-nowrap ${active==='home'?'border-b-2 border-primary text-primary':''}`}>Home</a>
          <button onClick={() => onOpenAccess('/browse')} className={`hover:text-primary pb-1 whitespace-nowrap ${active==='browse'?'border-b-2 border-primary text-primary':''}`}>Theses</button>
          <button onClick={() => onOpenAccess('/upload')} className={`hover:text-primary pb-1 whitespace-nowrap ${active==='upload'?'border-b-2 border-primary text-primary':''}`}>Upload Theses</button>
          <a href="#/about" className={`hover:text-primary pb-1 whitespace-nowrap ${active==='about'?'border-b-2 border-primary text-primary':''}`}>About</a>
          <a href="#/faq" className={`hover:text-primary pb-1 whitespace-nowrap ${active==='faq'?'border-b-2 border-primary text-primary':''}`}>FAQ</a>
        </nav>
        
        {/* Mobile navigation - simplified for small screens */}
        <nav className="md:hidden flex items-center gap-4 text-sm text-chocolate/80">
          <button onClick={() => onOpenAccess('/browse')} className={`hover:text-primary pb-1 ${active==='browse'?'border-b-2 border-primary text-primary':''}`}>Theses</button>
          <button onClick={() => onOpenAccess('/upload')} className={`hover:text-primary pb-1 ${active==='upload'?'border-b-2 border-primary text-primary':''}`}>Upload</button>
        </nav>
        
        {/* Right side - Session indicator with proper spacing */}
        <div className="flex items-center gap-2 ml-4">
          <SessionStatusIndicator 
            onSessionClick={() => {
              // This will be handled by the GuestSessionManager
              console.log('Session status clicked')
            }}
          />
        </div>
      </div>
    </header>
  )
}

function AboutFooter() {
  return (
    <footer className="pt-10">
      <div className="container-page">
        <div className="section-card p-6">
          <h4 className="font-semibold text-chocolate">About Us</h4>
          <p className="mt-2 text-sm text-chocolate/80 leading-relaxed">
            iThesis is a digital thesis repository developed for Batangas State University — The National
            Engineering University, Lipa Campus, designed to provide secure, in‑house access to past
            academic works. The platform streamlines research by offering organized archives, smart
            search tools, and a user‑friendly interface that supports academic exploration while
            preserving the integrity of student research.
          </p>
          <p className="mt-3 text-sm text-chocolate/70">
            If you experience any difficulty accessing content on this site or require assistance, please
            contact: library.lipa@g.batstate-u.edu.ph, Phone: +63 (43) 3110, 3136 (Mon–Fri, 9 AM–5 PM). Location: 5th Floor ABB (Andres Bonifacio Building), Batangas State University TNEU Lipa Campus.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 py-10 text-sm text-chocolate/80">
          <div>
            <div className="flex items-center gap-2">
              <img src="/logo.jpg" alt="iThesis logo" className="h-7 w-7 rounded-md object-cover" />
              <span className="font-display text-xl font-extrabold text-primary">iThesis</span>
            </div>
            <p className="mt-3 text-chocolate/70">© 2025 Batangas State University – NEU, Lipa Campus</p>
          </div>
          <div>
            <p className="font-semibold text-chocolate">About iThesis</p>
            <ul className="mt-3 space-y-2">
              <li><a className="hover:text-primary" href="#/about#what-is-ithesis">What is iThesis?</a></li>
              <li><a className="hover:text-primary" href="#/about#mission-vision">Mission & Vision</a></li>
              <li><a className="hover:text-primary" href="#/about#contact-us">Contact Us</a></li>
              <li><a className="hover:text-primary" href="#/about#feedback">Feedback</a></li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  )
}

function useHashRoute() {
  const [route, setRoute] = useState<string>(() => window.location.hash.replace(/^#/, '') || '/')
  useEffect(() => {
    const onHashChange = () => setRoute(window.location.hash.replace(/^#/, '') || '/')
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  return route
}

export default function App() {
  const route = useHashRoute()
  const pathOnly = useMemo(() => route.split('?')[0].split('#')[0], [route])
  const [uploadModal, setUploadModal] = useState(false)
  const [accessModal, setAccessModal] = useState(false)
  const [uaFullName, setUaFullName] = useState('')
  const [uaSrCode, setUaSrCode] = useState('')
  const [uaEmail, setUaEmail] = useState('')
  const [uaAccess, setUaAccess] = useState('')
  const [accessTarget, setAccessTarget] = useState<'/upload' | '/browse'>('/upload')
  const [uaError, setUaError] = useState<string>('')
  const [uaEmailError, setUaEmailError] = useState('')
  const [uaSrCodeError, setUaSrCodeError] = useState('')

  // Ensure CSRF cookie exists (safe GET that sets csrftoken)
  useEffect(() => {
    try {
      if (typeof document !== 'undefined' && !document.cookie.includes('csrftoken=')) {
        fetch(buildApiUrl('/version/'), { credentials: 'include' }).catch(() => {})
      }
    } catch {}
  }, [])

  const readGuest = () => {
    try {
      const raw = localStorage.getItem('guest_session')
      if (!raw) return null
      const obj = JSON.parse(raw)
      if (!obj?.expiresAt || Date.now() > obj.expiresAt) {
        localStorage.removeItem('guest_session')
        return null
      }
      return obj
    } catch { return null }
  }

  // Authentication check functions
  const isAuthenticatedLibrarian = () => {
    try {
      const auth = localStorage.getItem('auth')
      if (!auth) return false
      const parsed = JSON.parse(auth)
      return parsed && parsed.role === 'librarian' && parsed.id
    } catch { return false }
  }

  const isAuthenticatedAdmin = () => {
    try {
      const auth = localStorage.getItem('auth')
      if (!auth) return false
      const parsed = JSON.parse(auth)
      return parsed && parsed.role === 'admin' && parsed.id
    } catch { return false }
  }

  // Redirect to login if not authenticated
  const redirectToLogin = () => {
    window.location.hash = '/login'
  }

  const writeGuest = async (p: { name: string; email?: string; code: string; gender?: string; category?: string; course?: string }, accessLevel: 'browse' | 'upload' = 'browse') => {
    // Generate a NEW unique session ID for THIS guest user
    // This ensures each guest session is tracked separately, even on the same device
    const uniqueSessionId = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
    
    const session = { 
      ...p, 
      expiresAt: Date.now() + 24*60*60*1000, 
      accessLevel,
      uniqueSessionId // Store the unique ID with the session
    }
    localStorage.setItem('guest_session', JSON.stringify(session))
    
    console.log('[SESSION] New guest session created with unique ID:', uniqueSessionId)
    
    // Track guest session creation on backend
    try {
      const { enhancedFetch } = await import('./utils/enhancedFetch')
      await enhancedFetch(buildApiUrl('/track/guest-session'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: p.name,
          email: p.email || '',
          accessLevel: accessLevel,
          sessionId: uniqueSessionId,
          gender: p.gender || '',
          category: p.category || '',
          course: p.course || ''
        })
      })
    } catch (error) {
      console.log('Failed to track guest session:', error)
      // Don't block the session creation if tracking fails
    }
  }

  // Validation functions
  const validateEmail = (email: string) => {
    const general = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    const institutional = /^[^@\s]+@g\.batstate-u\.edu\.ph$/i
    return general.test(email) || institutional.test(email)
  }

  // SR code must follow YY-XXXXX (e.g., 22-37726)
  const validateSrCode = (srCode: string) => /^(\d{2})-(\d{5})$/.test(srCode.trim())

  const handleUaEmailChange = (value: string) => {
    setUaEmail(value)
    if (value.trim() !== '' && !validateEmail(value)) {
      setUaEmailError('Enter a valid email (e.g., XX-XXXXX@g.batstate-u.edu.ph)')
    } else {
      setUaEmailError('')
    }
  }

  const handleUaSrCodeChange = (value: string) => {
    // Auto-format to YY-XXXXX
    const digits = value.replace(/\D/g, '').slice(0, 7)
    const formatted = digits.length <= 2 ? digits : `${digits.slice(0,2)}-${digits.slice(2)}`
    setUaSrCode(formatted)
    if (formatted.trim() !== '' && !validateSrCode(formatted)) {
      setUaSrCodeError('Format: XX-XXXXX')
    } else {
      setUaSrCodeError('')
    }
  }


  const page = useMemo(() => {
    // Librarian routes - require authentication
    if (pathOnly === '/librarian') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <LibrarianDashboard route={route} />
    }
    if (pathOnly === '/librarian/review') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <ReviewSubmissions route={route} />
    }
    if (pathOnly === '/librarian/browse') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <BrowseRepository route={route} />
    }
    if (pathOnly === '/librarian/certifications') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <CertificationsForms route={route} />
    }
    if (pathOnly === '/librarian/analytics') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <UsageAnalytics route={route} />
    }
    if (pathOnly === '/librarian/upload') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <UploadThesisLibrarian route={route} />
    }
    if (pathOnly === '/librarian/view') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <LibrarianDocumentViewer />
    }
    if (pathOnly === '/librarian/access-codes') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <AccessCodes route={route} />
    }
    if (pathOnly === '/librarian/tracking-codes') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <TrackingCodes route={route} />
    }
    if (pathOnly === '/librarian/deleted-theses') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <DeletedTheses route={route} />
    }
    if (pathOnly === '/librarian/faq') {
      if (!isAuthenticatedLibrarian()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <LibrarianFAQ route={route} />
    }

    // Admin routes - require authentication
    if (pathOnly === '/admin') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <AdminDashboard route={route} />
    }
    if (pathOnly === '/admin/librarians') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <ManageLibrarians route={route} />
    }
    if (pathOnly === '/admin/librarians/new') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <AddLibrarian route={route} />
    }
    if (pathOnly === '/admin/logs') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <SystemLogs route={route} />
    }
    if (pathOnly === '/admin/error-logs') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <ErrorLogs />
    }
    if (pathOnly === '/admin/settings') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <Settings route={route} />
    }
    if (pathOnly === '/admin/access-codes') {
      if (!isAuthenticatedAdmin()) {
        redirectToLogin()
        return <div>Redirecting to login...</div>
      }
      return <AccessCodeManagement route={route} />
    }

    // Public routes
    if (pathOnly === '/browse') return <BrowsePage />
    if (pathOnly === '/login') return <Login />
    if (pathOnly === '/forgot-password') return <ForgotPassword />
    if (pathOnly === '/reset-password') return <ResetPassword />
    if (pathOnly === '/upload') return <UploadThesis />
    if (pathOnly === '/view') return <DocumentViewer />
    if (pathOnly === '/about') return <AboutPage />
    if (pathOnly === '/faq') return <FAQPage />
    return <LandingPage />
  }, [route, pathOnly])

  const isLibrarian = pathOnly.startsWith('/librarian')
  const isAdmin = pathOnly.startsWith('/admin')
  const hideChrome = pathOnly === '/forgot-password' || pathOnly === '/reset-password'
  const showFooter = !isLibrarian && !isAdmin && !hideChrome && pathOnly !== '/browse' && pathOnly !== '/login' && pathOnly !== '/upload' && pathOnly !== '/about' && pathOnly !== '/faq'
  const activeTop = pathOnly === '/' ? 'home' : pathOnly === '/browse' ? 'browse' : pathOnly === '/upload' ? 'upload' : pathOnly === '/about' ? 'about' : pathOnly === '/faq' ? 'faq' : ''

  return (
    <div className="bg-white">
      {!isLibrarian && !isAdmin && !hideChrome && (
        <>
          <NavBar
          onOpenAccess={(t)=>{
            const activeGuest = readGuest()
            console.log('onOpenAccess - activeGuest:', activeGuest)
            if (activeGuest) { 
              // Check if guest has appropriate access level
              if (t === '/browse' && (activeGuest.accessLevel === 'browse' || activeGuest.accessLevel === 'upload')) {
                console.log('Guest has browse access, navigating to:', t)
                window.location.hash = t; 
                return 
              } else if (t === '/upload' && activeGuest.accessLevel === 'upload') {
                console.log('Guest has upload access, navigating to:', t)
                window.location.hash = t; 
                return 
              } else if (t === '/upload' && activeGuest.accessLevel === 'browse') {
                console.log('Guest needs upload access, showing upload modal')
                setAccessTarget(t)
                setUploadModal(true)
                return
              }
            }
            console.log('No active guest or insufficient access, showing modal for:', t)
            setAccessTarget(t)
            if (t === '/browse') setAccessModal(true)
            else setUploadModal(true)
          }}
            active={activeTop}
          />
        </>
      )}
      {page}
      {showFooter && <AboutFooter />}
      {accessModal && (
        <AccessModal
          isOpen={accessModal}
          onClose={()=>setAccessModal(false)}
          onSuccess={(info?: { name?: string; email?: string; code?: string; gender?: string; category?: string; course?: string })=>{
            writeGuest({ 
              name: info?.name || uaFullName || 'Guest', 
              email: info?.email, 
              code: info?.code || '',
              gender: info?.gender,
              category: info?.category,
              course: info?.course
            }, 'browse')
            setAccessModal(false)
            window.location.hash = '/browse'
          }}
        />
      )}
      {uploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
            <h2 className="text-center text-lg font-semibold text-chocolate">Thesis Upload Access</h2>
            <p className="mt-2 text-center text-xs text-chocolate/70">Please enter your details and access code provided by the library to continue.</p>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-chocolate">Full Name</label>
                <input value={uaFullName} onChange={(e)=>setUaFullName(e.target.value)} placeholder="Enter Full Name" className="mt-2 w-full rounded-md bg-accent-soft px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-semibold text-chocolate">SR-Code</label>
                <input 
                  value={uaSrCode} 
                  onChange={(e)=>handleUaSrCodeChange(e.target.value)} 
                  placeholder="Enter your SR-Code" 
                  className={`mt-2 w-full rounded-md bg-accent-soft px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 ${
                    uaSrCodeError ? 'focus:ring-red-500 border-red-300' : 'focus:ring-primary/30'
                  }`} 
                />
                {uaSrCodeError && (
                  <p className="mt-1 text-xs text-red-600">{uaSrCodeError}</p>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-chocolate">Email</label>
                <input 
                  value={uaEmail} 
                  onChange={(e)=>handleUaEmailChange(e.target.value)} 
                  placeholder="Enter Email (e.g., example@gmail.com)" 
                  className={`mt-2 w-full rounded-md bg-accent-soft px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 ${
                    uaEmailError ? 'focus:ring-red-500 border-red-300' : 'focus:ring-primary/30'
                  }`} 
                />
                {uaEmailError && (
                  <p className="mt-1 text-xs text-red-600">{uaEmailError}</p>
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-chocolate">Access Code</label>
                <input value={uaAccess} onChange={(e)=>setUaAccess(e.target.value)} placeholder="Enter Access Code" className="mt-2 w-full rounded-md bg-accent-soft px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
            </div>

            {/* Access Code Help */}
            <div className="mt-3 rounded-md bg-blue-50 border border-blue-200 px-3 py-2.5">
              <div className="flex items-start gap-2">
                <svg className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
                <div className="flex-1">
                  <p className="text-xs text-blue-900">
                    <span className="font-semibold">Don't have an access code?</span> Visit the library office to request a one-time code for thesis upload. Each code is valid for single use only.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 text-center text-xs text-red-600 min-h-4">{uaError}</div>
            <div className="mt-4 flex items-center justify-center gap-3">
              <button 
                disabled={!uaFullName.trim() || !uaSrCode.trim() || !uaEmail.trim() || !uaAccess.trim() || !!uaEmailError || !!uaSrCodeError}
                className={`rounded-full px-6 py-2.5 text-sm font-semibold text-white ${
                  (!uaFullName.trim() || !uaSrCode.trim() || !uaEmail.trim() || !uaAccess.trim() || !!uaEmailError || !!uaSrCodeError)
                    ? 'bg-primary/60 cursor-not-allowed' 
                    : 'bg-primary hover:bg-primary-dark'
                }`} 
                onClick={async () => {
                setUaError('')
                if (!uaAccess.trim()) { setUaError('Access code is required'); return }
                try {
                  const { enhancedFetch } = await import('./utils/enhancedFetch')
                  const res = await enhancedFetch(buildApiUrl('/access/verify'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: uaAccess.trim().toUpperCase(), name: uaFullName || uaSrCode, email: uaEmail })
                  })
                  const data = await res.json().catch(()=>({}))
                  if (!res.ok || !data.ok) {
                    const msg = data?.error === 'invalid' ? 'Invalid code' : data?.error === 'used' ? 'Code already used' : data?.error === 'expired' ? 'Code expired' : (data?.error || 'Verification failed')
                    setUaError(msg)
                    return
                  }
                  writeGuest({ name: uaFullName || uaSrCode || 'Guest', email: uaEmail, code: uaAccess.trim().toUpperCase() }, 'upload')
                  setUploadModal(false)
                  window.location.hash = accessTarget
                } catch (e:any) {
                  setUaError('Network error')
                }
              }}>Continue</button>
              <button className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent" onClick={() => setUploadModal(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

