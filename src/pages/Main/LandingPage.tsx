import { useState, useEffect } from 'react'
import AccessModal from '../components/AccessModal'
import UploadAccessModal from '../components/UploadAccessModal'

function Hero({ onGetStarted, onSubmitWork }: { onGetStarted: () => void; onSubmitWork: () => void }) {
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="absolute inset-0 bg-hero-top-left"></div>
      <div className="absolute -right-28 top-24 h-[360px] w-[360px] rounded-full bg-primary/90"></div>
      <div className="w-full mx-auto px-6 sm:px-8 lg:px-12 xl:px-24 relative pt-16 pb-20">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[44px] leading-tight text-chocolate">
              Empowering Research, Shaping Tomorrow – <span className="text-primary">One Thesis at a Time</span>
            </h1>
            <div className="mt-6 flex flex-wrap gap-3">
              <button onClick={onGetStarted} className="btn-primary">Get Started</button>
              <button onClick={onSubmitWork} className="btn-secondary">Submit Your Work</button>
            </div>
          </div>
          <div className="relative">
            <div className="relative w-[280px] sm:w-[320px] rounded-2xl bg-white p-2 shadow-soft border border-primary/10">
              <div className="h-[200px] sm:h-[230px] rounded-xl bg-[url('/Landing-Page-Display.jpg')] bg-cover bg-center"></div>
            </div>
            <div className="absolute -left-6 -top-6 h-[220px] sm:h-[250px] w-[220px] sm:w-[250px] rounded-3xl border-4 border-dashed border-primary/30"></div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Features() {
  const items = [
    {
      title: 'Thesis Repository Access',
      desc:
        'Explore a growing collection of undergraduate and graduate theses across departments and disciplines.',
      icon: '📚',
    },
    {
      title: 'Smart Search & Filtering',
      desc:
        'Locate relevant theses using keyword search, department filters, and abstract-based results.',
      icon: '🔎',
    },
    {
      title: 'Secure In‑House Access',
      desc:
        'Read theses on-site with restricted copy-paste and screenshot deterrents to protect academic integrity.',
      icon: '🔐',
    },
    {
      title: 'Usage Analytics',
      desc:
        'Track views, clicks, and time on content to understand what research is most accessed and useful.',
      icon: '📈',
    },
    {
      title: 'Organized by Department',
      desc:
        'Navigate categorized research works from CICS, CABE, CAS, and more for focused exploration.',
      icon: '🏷️',
    },
    {
      title: 'Accessible Interface',
      desc:
        'Designed for clarity and responsive use across devices.',
      icon: '♿',
    },
  ]

  return (
    <section className="relative bg-white">
      <div className="w-full mx-auto px-6 sm:px-8 lg:px-12 xl:px-24">
        <div className="section-card -mt-8 lg:-mt-16 p-6 sm:p-8">
          <h3 className="text-sm font-semibold text-chocolate/80 mb-4">Key Features</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((item) => (
              <div key={item.title} className="flex gap-3">
                <div className="h-9 w-9 flex items-center justify-center rounded-lg bg-accent text-primary text-lg">
                  <span aria-hidden>{item.icon}</span>
                </div>
                <div>
                  <p className="font-semibold text-chocolate">{item.title}</p>
                  <p className="text-sm text-chocolate/70 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}



export default function LandingPage() {
  const [open, setOpen] = useState(false)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)

  // Check if a guest user session exists
  // This function always reads fresh from localStorage to avoid stale data
  const readGuest = () => {
    try {
      const raw = localStorage.getItem('guest_session')
      if (!raw) {
        console.log('[LANDING PAGE] No guest session found in localStorage')
        return null
      }
      const obj = JSON.parse(raw)
      if (!obj?.expiresAt || Date.now() > obj.expiresAt) {
        console.log('[LANDING PAGE] Guest session expired, removing')
        localStorage.removeItem('guest_session')
        sessionStorage.removeItem('unique_session_id')
        return null
      }
      console.log('[LANDING PAGE] Active guest session found:', obj.name, obj.uniqueSessionId?.substring(0, 20))
      return obj
    } catch (error) {
      console.error('[LANDING PAGE] Error reading guest session:', error)
      return null 
    }
  }

  // Re-check guest session when component mounts or when route changes
  // This ensures we have fresh data after session ends and navigation
  useEffect(() => {
    // Force a fresh read when component mounts
    const activeGuest = readGuest()
    console.log('[LANDING PAGE] Component mounted, guest session check:', activeGuest ? 'Found' : 'Not found')
    
    // Also listen for hash changes to detect when user navigates back to landing page
    const handleHashChange = () => {
      const currentHash = window.location.hash
      if (currentHash === '' || currentHash === '#/' || currentHash === '/') {
        // User navigated to landing page, re-check session
        const guest = readGuest()
        console.log('[LANDING PAGE] Hash changed to landing page, guest session:', guest ? 'Found' : 'Not found')
      }
    }
    
    window.addEventListener('hashchange', handleHashChange)
    
    return () => {
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [])

  const handleGetStarted = () => {
    // Always read fresh from localStorage (don't rely on cached state)
    const activeGuest = readGuest()
    console.log('[LANDING PAGE] Get Started clicked, guest session:', activeGuest ? 'Found' : 'Not found')
    
    // If guest user exists, navigate directly to browse page
    if (activeGuest) {
      console.log('[LANDING PAGE] Navigating to /browse (guest session exists)')
      window.location.hash = '/browse'
    } else {
      // If no guest user, show the Library Access form
      console.log('[LANDING PAGE] Showing Library Access form (no guest session)')
      setOpen(true)
    }
  }

  // Create guest session when user submits Library Access form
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
    
    console.log('[LANDING PAGE] New guest session created with unique ID:', uniqueSessionId)
    console.log('[LANDING PAGE] Guest session data:', { name: p.name, accessLevel, gender: p.gender, category: p.category, course: p.course, uniqueSessionId: uniqueSessionId.substring(0, 30) + '...' })
    
    // Track guest session creation on backend (optional, don't block if it fails)
    try {
      await fetch('http://127.0.0.1:8000/api/track/guest-session', {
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
      console.log('[LANDING PAGE] Failed to track guest session (non-critical):', error)
      // Don't block the session creation if tracking fails
    }
  }

  const goToBrowse = async (info?: { name?: string; email?: string; code?: string; gender?: string; category?: string; course?: string }) => {
    setOpen(false)
    
    // Create guest session before navigating
    if (info?.name) {
      console.log('[LANDING PAGE] Creating guest session for:', info.name)
      await writeGuest({ 
        name: info.name, 
        email: info.email, 
        code: info.code || '',
        gender: info.gender,
        category: info.category,
        course: info.course
      }, 'browse')
      
      // Verify session was created
      const verifySession = readGuest()
      if (verifySession) {
        console.log('[LANDING PAGE] ✅ Guest session verified, navigating to /browse')
        window.location.hash = '/browse'
      } else {
        console.error('[LANDING PAGE] ❌ Failed to create guest session')
        // Still navigate, but log the error
        window.location.hash = '/browse'
      }
    } else {
      // Fallback if no info provided (shouldn't happen, but handle it)
      console.warn('[LANDING PAGE] No guest info provided, navigating anyway')
      window.location.hash = '/browse'
    }
  }

  const goToUpload = () => {
    setUploadModalOpen(false)
    window.location.hash = '/upload'
  }

  return (
    <div className="bg-white">
      <Hero onGetStarted={handleGetStarted} onSubmitWork={() => setUploadModalOpen(true)} />
      <Features />
      <AccessModal isOpen={open} onClose={() => setOpen(false)} onSuccess={goToBrowse} />
      <UploadAccessModal isOpen={uploadModalOpen} onClose={() => setUploadModalOpen(false)} onSuccess={goToUpload} />
    </div>
  )
}
