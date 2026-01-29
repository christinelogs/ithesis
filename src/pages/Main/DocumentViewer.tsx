import { useMemo, useState } from 'react'
import EnhancedPdfViewer from '../components/EnhancedPdfViewer'

export default function DocumentViewer() {
  const [isViewerOpen, setIsViewerOpen] = useState(true)
  const [isClosing, setIsClosing] = useState(false)
  
  const pdfUrl = useMemo(() => {
    const raw = window.location.hash || '#/view'
    const qIdx = raw.indexOf('?')
    const query = qIdx >= 0 ? raw.substring(qIdx + 1) : ''
    const params = new URLSearchParams(query)
    // Accept multiple param names for resilience
    return (
      params.get('url') ||
      params.get('pdfUrl') ||
      params.get('file') ||
      '/sample.pdf'
    )
  }, [])

  // Get return URL and thesis ID from URL parameters
  const returnUrl = useMemo(() => {
    const raw = window.location.hash || '#/view'
    const qIdx = raw.indexOf('?')
    const query = qIdx >= 0 ? raw.substring(qIdx + 1) : ''
    const params = new URLSearchParams(query)
    return params.get('return') || '/browse'
  }, [])

  const thesisId = useMemo(() => {
    const raw = window.location.hash || '#/view'
    const qIdx = raw.indexOf('?')
    const query = qIdx >= 0 ? raw.substring(qIdx + 1) : ''
    const params = new URLSearchParams(query)
    return params.get('thesisId')
  }, [])

  const handleClose = () => {
    // Start fade-out animation
    setIsClosing(true)
    // Use double requestAnimationFrame for smoother transition
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          setIsViewerOpen(false)
          // Navigate back to browse page and restore modal if thesisId is provided
          if (thesisId) {
            window.location.hash = `${returnUrl}?thesisId=${thesisId}`
          } else {
            window.location.hash = returnUrl
          }
        }, 250) // Slightly longer for smoother handoff
      })
    })
  }

  if (!isViewerOpen) {
    return null
  }

  return (
    <div 
      className={`transition-opacity duration-300 ease-in-out ${isClosing ? 'opacity-0' : 'opacity-100'}`}
      style={{ 
        position: 'fixed', 
        inset: 0, 
        zIndex: 50,
        pointerEvents: isClosing ? 'none' : 'auto',
        willChange: 'opacity', // Optimize for animation
      }}
    >
      <EnhancedPdfViewer
        pdfUrl={pdfUrl}
        onClose={handleClose}
        title="Thesis Document"
        userRole="guest"
        userName="Guest"
      />
    </div>
  )
}


