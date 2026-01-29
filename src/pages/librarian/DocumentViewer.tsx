import { useMemo, useState } from 'react'
import EnhancedPdfViewer from '../components/EnhancedPdfViewer'

export default function LibrarianDocumentViewer() {
  const [isViewerOpen, setIsViewerOpen] = useState(true)
  const [isClosing, setIsClosing] = useState(false)
  
  const file = useMemo(() => {
    const raw = window.location.hash || '#/librarian/view'
    const queryIndex = raw.indexOf('?')
    const query = queryIndex >= 0 ? raw.substring(queryIndex + 1) : ''
    const params = new URLSearchParams(query)
    const pdfUrl = params.get('url') || params.get('pdfUrl') || ''
    const fb = params.get('facebookLink') || ''
    const direct = params.get('file') || ''
    return pdfUrl || fb || direct || '/sample.pdf'
  }, [])

  // Get return URL and thesis ID from URL parameters
  const returnUrl = useMemo(() => {
    const raw = window.location.hash || '#/librarian/view'
    const qIdx = raw.indexOf('?')
    const query = qIdx >= 0 ? raw.substring(qIdx + 1) : ''
    const params = new URLSearchParams(query)
    return params.get('return') || '/librarian/browse'
  }, [])

  const thesisId = useMemo(() => {
    const raw = window.location.hash || '#/librarian/view'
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
        pdfUrl={file}
        onClose={handleClose}
        title="Document Viewer"
        userRole="librarian"
        userName="Librarian"
      />
    </div>
  )
}
