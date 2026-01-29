import { useState, useEffect, useRef } from 'react'
import LibrarianLayout from './LibrarianLayout'
import RecommendationPanel from '../components/RecommendationPanel'
import { getDocumentUrlWithFallback } from '../../utils/signedUrls'
import { useAITags } from '../../hooks/useAITags'
import { isWithinLastDays, MANILA_OFFSET_MINUTES } from '../../utils/dateHelpers'

const CURRENT_YEAR = new Date().getFullYear()

function DeleteThesisModal({ 
  open, 
  thesis, 
  onClose, 
  onDelete 
}: { 
  open: boolean; 
  thesis: { id: number; title: string } | null; 
  onClose: () => void;
  onDelete: () => void;
}) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Reset form when modal opens/closes
  useEffect(() => {
    if (open) {
      setPassword('')
      setConfirmPassword('')
      setError('')
      setShowPassword(false)
      setShowConfirmPassword(false)
    }
  }, [open])

  if (!open || !thesis) return null

  const passwordsMatch = password && confirmPassword && password === confirmPassword
  const canDelete = passwordsMatch && password.length >= 6

  const handleDelete = async () => {
    if (!canDelete) return
    
    setLoading(true)
    setError('')

    try {
      // Get auth info from localStorage
      const auth = JSON.parse(localStorage.getItem('auth') || '{}')
      const librarianName = auth.fullName || auth.username || 'Librarian'
      const librarianId = auth.id || auth.userId || '1'  // Use 'id' from login response

      console.log('[DELETE] Auth info:', { librarianName, librarianId, role: auth.role })
      console.log('[DELETE] Deleting thesis:', thesis.id)

      const response = await fetch(`http://127.0.0.1:8000/api/theses/${thesis.id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-User': librarianName,
          'X-User-Role': 'librarian',
          'X-User-ID': librarianId.toString()
        },
        body: JSON.stringify({ password })
      })

      console.log('[DELETE] Response status:', response.status)
      
      const data = await response.json().catch(() => ({}))
      console.log('[DELETE] Response data:', data)

      if (!response.ok) {
        if (response.status === 401) {
          setError('Incorrect password. Please verify and try again.')
        } else if (response.status === 403) {
          setError('Unauthorized. Only librarians can delete theses.')
        } else {
          setError(data?.error || 'Failed to delete thesis. Please try again.')
        }
        setLoading(false)
        return
      }

      // Success
      console.log('[DELETE] Thesis deleted successfully')
      setLoading(false)
      onDelete()
      onClose()
    } catch (err) {
      console.error('[DELETE] Error:', err)
      setError('Network error. Please check your connection and try again.')
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" onClick={(e) => {
      // Close modal if clicking outside
      if (e.target === e.currentTarget && !loading) {
        onClose()
      }
    }}>
      <div className="w-[460px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
        <div className="flex items-center justify-center mb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 text-2xl">
            ⚠️
          </div>
        </div>
        
        <h2 className="text-center text-lg font-semibold text-chocolate">
          Delete Thesis Confirmation
        </h2>
        
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3">
          <p className="text-sm text-chocolate">
            <strong>You are about to delete:</strong>
          </p>
          <p className="text-sm text-chocolate/80 mt-1 line-clamp-2">
            {thesis.title}
          </p>
        </div>

        <div className="mt-4 rounded-lg bg-yellow-50 border border-yellow-200 p-3">
          <p className="text-xs text-yellow-800 font-semibold">
            ⚠️ This action cannot be undone!
          </p>
          <p className="text-xs text-yellow-700 mt-1">
            All associated data including the document, executive summary, and analytics will be permanently deleted.
          </p>
        </div>

        <form onSubmit={(e) => {
          e.preventDefault()
          handleDelete()
        }}>
        <div className="mt-5 space-y-3">
          <div>
            <label className="text-sm font-semibold text-chocolate">Password</label>
            <div className="mt-1 relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
                disabled={loading}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                data-form-type="other"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-chocolate/50 hover:text-chocolate text-sm"
                disabled={loading}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold text-chocolate">Confirm Password</label>
            <div className="mt-1 relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
                disabled={loading}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                data-form-type="other"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-chocolate/50 hover:text-chocolate text-sm"
                disabled={loading}
              >
                {showConfirmPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          {password && confirmPassword && !passwordsMatch && (
            <p className="text-xs text-red-600">Passwords do not match</p>
          )}
          
          {password && password.length < 6 && (
            <p className="text-xs text-red-600">Password must be at least 6 characters</p>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3">
              <p className="text-xs text-red-800">{error}</p>
            </div>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-primary/20 px-5 py-2.5 text-sm font-semibold text-chocolate hover:bg-accent"
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canDelete || loading}
            className="flex-1 rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
        </form>
      </div>
    </div>
  )
}

interface Thesis {
  id: number
  title: string
  abstract: string
  keywords: string
  aiTags?: string[]
  thesisType: string
  yearSubmitted: number
  authors: string[]
  adviserName: string
  department: string
  departmentCode: string
  status: string
  submittedAt: string
  uploadedAt?: string
  approvedAt?: string
  trackingCode: string
  viewCount: number
  downloadCount: number
  submissionType?: 'new' | 'resubmission'
}

interface Department {
  id: number
  name: string
  code: string
}

type FilterState = {
  query: string
  departments: Record<string, boolean>
  sortBy: string
  yearRange: [number, number]
}

// Thesis Card Component with AI Tags
function ThesisCard({ 
  thesis, 
  failedThumbIds, 
  setFailedThumbIds, 
  openDrawer 
}: { 
  thesis: Thesis
  failedThumbIds: Set<number>
  setFailedThumbIds: React.Dispatch<React.SetStateAction<Set<number>>>
  openDrawer: (thesis: Thesis) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  useEffect(() => {
    if (!containerRef.current) return
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true)
      return
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setIsVisible(true)
          if (containerRef.current) observer.unobserve(containerRef.current)
          observer.disconnect()
          break
        }
      }
    }, { rootMargin: '150px 0px', threshold: 0.1 })
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  const { tags, loading: tagsLoading } = useAITags(
    thesis.id,
    thesis.title,
    thesis.abstract || '',
    thesis.keywords || '',
    { enabled: isVisible, preferDirect: true }
  )

  const [imageLoading, setImageLoading] = useState(true)
  const uploadedAt = thesis.uploadedAt || thesis.submittedAt
  const isResubmission = thesis.submissionType === 'resubmission'
  const isNewUpload = !isResubmission && isWithinLastDays(uploadedAt, 7, MANILA_OFFSET_MINUTES)

  return (
    <div ref={containerRef} className="group bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden hover:border-primary/30 h-full flex flex-col">
      {/* Thumbnail Section */}
      <div className="h-56 rounded-t-xl bg-gradient-to-br from-gray-50 via-white to-gray-50 flex items-center justify-center overflow-hidden relative border-b border-gray-100">
        {failedThumbIds.has(thesis.id) ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-4 w-full">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-2">
              <svg className="w-8 h-8 text-primary/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div className="text-lg font-bold text-primary mb-1">{thesis.yearSubmitted}</div>
            <div className="text-xs text-primary/60 font-medium">{thesis.departmentCode}</div>
          </div>
        ) : (
          <>
            {imageLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100">
                <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
              </div>
            )}
            <img
              src={`http://127.0.0.1:8000/api/theses/${thesis.id}/thumbnail?t=${Date.now()}`}
              alt={`${thesis.title} thumbnail`}
              className={`w-full h-full object-contain transition-all duration-300 ${
                imageLoading ? 'opacity-0' : 'opacity-100'
              } group-hover:scale-[1.02]`}
              style={{
                imageRendering: '-webkit-optimize-contrast',
              }}
              onLoad={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false)
                setFailedThumbIds((prev) => new Set(prev).add(thesis.id))
              }}
              loading="eager"
            />
            {/* Document shadow effect */}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-gray-900/5 pointer-events-none"></div>
            {/* Hover overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></div>
          </>
        )}
      </div>
      
      {/* Content Section */}
      <div className="p-4 flex flex-col gap-3 flex-1">
        {/* Title */}
        <h4 className="font-semibold text-chocolate text-sm leading-tight line-clamp-2 mb-2 group-hover:text-primary transition-colors" title={thesis.title}>
          {thesis.title}
        </h4>
        
        {/* Authors */}
        <div className="mb-3">
          <p className="text-xs text-chocolate/70 leading-relaxed line-clamp-2">
            {thesis.authors?.join(', ') || '—'}
          </p>
        </div>
        
        {/* AI Powered Tags */}
        <div className="mb-0.5 min-h-[20px]">
          {tagsLoading ? (
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
              <span className="text-[10px] text-chocolate/50">Analyzing content...</span>
            </div>
          ) : tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center px-2.5 py-1 rounded-md text-[10px] font-semibold bg-rose-50 text-primary border border-rose-200/50 shadow-sm hover:bg-rose-100 transition-colors"
                >
                  [{tag}]
                </span>
              ))}
            </div>
          ) : null}
        </div>
        
        {/* Footer Actions */}
        <div className="mt-auto grid grid-cols-[96px,1fr] items-center gap-1 pt-0.5 border-t border-gray-100">
          <div className="h-8 flex items-center">
            {isResubmission ? (
              <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                Resubmission
              </span>
            ) : isNewUpload ? (
              <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                New
              </span>
            ) : (
              <>
                <span className="sr-only">Uploaded more than 7 days ago</span>
                <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold opacity-0 select-none">
                  New
                </span>
              </>
            )}
          </div>
          <button
            className="flex-1 rounded-lg border border-primary/30 bg-white px-3 py-1.5 text-xs font-medium text-chocolate hover:bg-primary hover:text-white hover:border-primary transition-all duration-200 shadow-sm hover:shadow-md"
            onClick={() => openDrawer(thesis)}
          >
            View Details
          </button>
        </div>
      </div>
    </div>
  )
}

function ThesisDetailsDrawer({ open, thesis, onClose, theses, onThesisSelect, onDelete }: { 
  open: boolean; 
  thesis: Thesis | null; 
  onClose: () => void;
  theses: Thesis[];
  onThesisSelect: (thesis: Thesis) => void;
  onDelete: (thesisId: number) => void;
}) {
  const { tags: hookTags, loading: tagsLoading } = useAITags(
    thesis ? thesis.id : null,
    thesis?.title || '',
    thesis?.abstract || '',
    thesis?.keywords || ''
  )
  const aiTags = hookTags && hookTags.length ? hookTags : null
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  if (!thesis) return null;
  const uploadedAt = (thesis as any).uploadedAt || (thesis as any).submittedAt
  const isNewUpload = isWithinLastDays(uploadedAt, 7, MANILA_OFFSET_MINUTES)

  const librarianName = (typeof window !== 'undefined' && localStorage.getItem('librarianName')) || 'Librarian'

  return (
    <>
      <div 
        className={`${open ? 'fixed' : 'hidden'} inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${open ? 'opacity-100' : 'opacity-0'}`} 
        onClick={onClose}
        style={{ willChange: 'opacity' }}
      />
      <aside
        className={`fixed right-0 top-0 z-50 h-full w-full sm:w-[480px] lg:w-[520px] bg-white shadow-2xl transform transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
        aria-hidden={!open}
        style={{ willChange: 'transform' }}
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className="flex-shrink-0 border-b border-gray-200 bg-gradient-to-r from-primary/5 to-accent/5 px-6 py-4" style={{ willChange: 'auto' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div>
                  <h2 className="font-bold text-chocolate text-base">Thesis Details</h2>
                  <p className="text-xs text-chocolate/60">Complete information</p>
                </div>
              </div>
              <button 
                onClick={onClose} 
                aria-label="Close" 
                className="w-8 h-8 rounded-lg flex items-center justify-center text-chocolate/60 hover:text-chocolate hover:bg-gray-100 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div 
            className="flex-1 overflow-y-auto overscroll-contain"
            style={{ 
              willChange: 'scroll-position',
              WebkitOverflowScrolling: 'touch',
              scrollBehavior: 'smooth',
              transform: 'translateZ(0)',
              backfaceVisibility: 'hidden',
              perspective: '1000px'
            }}
          >
            <div className="p-6 space-y-6" style={{ willChange: 'auto' }}>
              {/* Title Section */}
              <div className="bg-gradient-to-br from-primary/5 to-transparent rounded-xl p-5 border border-primary/10">
                <h1 className="text-lg font-bold text-chocolate leading-tight mb-3">
                  {thesis.title}
                </h1>
                <div className="flex items-center gap-2 flex-wrap">
                  {isNewUpload && (
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 border border-emerald-300">
                      New
                    </span>
                  )}
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                    {thesis.yearSubmitted}
                  </span>
                </div>
              </div>

              {/* Thesis Information Card */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <h3 className="text-sm font-bold text-chocolate uppercase tracking-wide">Thesis Information</h3>
                </div>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="text-xs font-semibold text-chocolate/60 min-w-[80px]">Authors:</span>
                    <span className="text-sm text-chocolate flex-1 leading-relaxed">{thesis.authors?.join(', ') || '—'}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-chocolate/60 min-w-[80px]">Department:</span>
                    <span className="text-sm text-chocolate flex-1">{thesis.department}</span>
                  </div>
                  {thesis.adviserName && (
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-chocolate/60 min-w-[80px]">Adviser:</span>
                      <span className="text-sm text-chocolate flex-1">{thesis.adviserName}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-chocolate/60 min-w-[80px]">Year:</span>
                    <span className="text-sm text-chocolate flex-1">{thesis.yearSubmitted}</span>
                  </div>
                </div>
              </div>

              {/* Stats Card */}
              <div className="bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-xl p-4 border border-blue-200">
                <div className="flex items-center gap-2 mb-2">
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <span className="text-xs font-semibold text-blue-700">Views</span>
                </div>
                <div className="text-2xl font-bold text-blue-900">{thesis.viewCount}</div>
              </div>

              {/* Abstract Section */}
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <h3 className="text-sm font-bold text-chocolate uppercase tracking-wide">Abstract</h3>
                </div>
                <p className="text-sm text-chocolate/80 leading-relaxed whitespace-pre-wrap">
                  {thesis.abstract}
                </p>
              </div>

              {/* AI Tags & Keywords Section */}
              {(tagsLoading || (aiTags && aiTags.length) || thesis.keywords) && (
                <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-4">
                    <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                    </svg>
                    <h3 className="text-sm font-bold text-chocolate uppercase tracking-wide">
                      {tagsLoading ? 'Loading Tags...' : (aiTags && aiTags.length ? 'AI Powered Tags' : 'Keywords')}
                    </h3>
                  </div>
                  {tagsLoading ? (
                    <div className="flex items-center gap-2 py-2">
                      <div className="h-4 w-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
                      <span className="text-xs text-chocolate/60">Analyzing thesis content...</span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {((aiTags && aiTags.length ? aiTags.join(',') : thesis.keywords) || '')
                        .split(',')
                        .map(k => k.trim())
                        .filter(Boolean)
                        .slice(0, 10)
                        .map((keyword, idx) => (
                          <span 
                            key={idx} 
                            className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold ${
                              aiTags && aiTags.length && idx < aiTags.length
                                ? 'bg-rose-50 text-primary border border-rose-200 shadow-sm'
                                : 'bg-primary/10 text-primary border border-primary/20'
                            }`}
                          >
                            {aiTags && aiTags.length && idx < aiTags.length ? `[${keyword}]` : keyword}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* AI Recommendations */}
              {thesis && (
                <div>
                  <RecommendationPanel
                    thesisId={thesis.id}
                    title={thesis.title}
                    abstract={thesis.abstract || ''}
                    keywords={thesis.keywords || ''}
                    onThesisClick={(thesisId) => {
                      // Find and select the similar thesis
                      const similarThesis = theses.find(t => t.id === thesisId)
                      if (similarThesis) {
                        onThesisSelect(similarThesis)
                      }
                    }}
                  />
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <button 
                  className="w-full group relative overflow-hidden rounded-xl bg-gradient-to-r from-primary to-primary-dark px-6 py-3.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center gap-2"
                  onClick={async () => {
                    if (thesis?.id) {
                      try {
                        const docUrl = await getDocumentUrlWithFallback(thesis.id, 'librarian', 2)
                        const returnUrl = encodeURIComponent('/librarian/browse')
                        const thesisId = thesis.id.toString()
                        window.location.hash = `#/librarian/view?url=${encodeURIComponent(docUrl)}&return=${returnUrl}&thesisId=${thesisId}`;
                      } catch (error) {
                        console.error('Error getting document URL:', error)
                        // Fallback to regular URL
                        const fallbackUrl = `http://127.0.0.1:8000/api/theses/${thesis.id}/document?user=${encodeURIComponent(librarianName)}&role=librarian`;
                        const returnUrl = encodeURIComponent('/librarian/browse')
                        const thesisId = thesis.id.toString()
                        window.location.hash = `#/librarian/view?url=${encodeURIComponent(fallbackUrl)}&return=${returnUrl}&thesisId=${thesisId}`;
                      }
                    }
                  }}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>View Document</span>
                </button>
                
                <button 
                  className="w-full rounded-xl border-2 border-primary/30 bg-white px-6 py-3.5 text-sm font-semibold text-primary hover:bg-primary/5 hover:border-primary transition-all duration-200 flex items-center justify-center gap-2 shadow-sm"
                  onClick={async () => {
                    if (thesis?.id) {
                      try {
                        const executiveSummaryUrl = `http://127.0.0.1:8000/api/theses/${thesis.id}/executive-summary?user=${encodeURIComponent(librarianName)}&role=librarian`;
                        const returnUrl = encodeURIComponent('/librarian/browse')
                        const thesisId = thesis.id.toString()
                        window.location.hash = `#/librarian/view?url=${encodeURIComponent(executiveSummaryUrl)}&return=${returnUrl}&thesisId=${thesisId}`;
                      } catch (error) {
                        console.error('Error getting executive summary URL:', error)
                        alert('Executive summary not available for this thesis.');
                      }
                    }
                  }}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>View Executive Summary</span>
                </button>
              </div>

              {/* Danger Zone */}
              <div className="pt-6 border-t-2 border-red-100">
                <div className="bg-red-50 rounded-xl p-4 border border-red-200">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                      <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-red-700 mb-1">Danger Zone</p>
                      <p className="text-xs text-red-600/80 leading-relaxed">
                        Deleting this thesis is permanent and cannot be undone. All associated data will be permanently removed.
                      </p>
                    </div>
                  </div>
                  <button 
                    className="w-full rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold text-white hover:bg-red-700 transition-colors duration-200 flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
                    onClick={() => setDeleteModalOpen(true)}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    <span>Delete Thesis</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Delete Confirmation Modal */}
      <DeleteThesisModal
        open={deleteModalOpen}
        thesis={thesis ? { id: thesis.id, title: thesis.title } : null}
        onClose={() => setDeleteModalOpen(false)}
        onDelete={() => {
          if (thesis) {
            onDelete(thesis.id)
            setDeleteModalOpen(false)
            onClose()
          }
        }}
      />
    </>
  )
}

export default function BrowseRepository({ route = '/librarian/browse' }: { route?: string }) {
  const [theses, setTheses] = useState<Thesis[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [failedThumbIds, setFailedThumbIds] = useState<Set<number>>(new Set())
  const [filters, setFilters] = useState<FilterState>(() => ({
    query: '',
    departments: {},
    sortBy: 'newest',
    yearRange: [2015, CURRENT_YEAR],
  }))

  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Thesis | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(9)

  const fetchTheses = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const selectedDepts = Object.entries(filters.departments)
        .filter(([_, selected]) => selected)
        .map(([deptName, _]) => {
          const dept = departments.find(d => d.name === deptName)
          return dept?.code
        })
        .filter((code): code is string => Boolean(code))

      const params = new URLSearchParams({
        q: filters.query,
        sort_by: filters.sortBy,
        page: currentPage.toString(),
        page_size: pageSize.toString()
      })

      if (selectedDepts.length > 0) {
        params.append('department', selectedDepts[0]) // For now, only one department filter
      }

      if (filters.yearRange[0] > 2015) {
        params.append('year_min', filters.yearRange[0].toString())
      }
      if (filters.yearRange[1] < CURRENT_YEAR) {
        params.append('year_max', filters.yearRange[1].toString())
      }

      // Removed submission type filtering

      const response = await fetch(`http://127.0.0.1:8000/api/theses/browse?${params}`)
      if (!response.ok) {
        throw new Error('Failed to fetch theses')
      }
      
      const data = await response.json()
      setTheses(data.results)
      setTotalCount(data.count)
    } catch (err) {
      console.error('Error fetching theses:', err)
      setError('Failed to load theses. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const fetchDepartments = async () => {
    // Check cache first (departments rarely change)
    const cacheKey = 'departments_cache'
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      try {
        const data = JSON.parse(cached)
        setDepartments(data)
        
        // Initialize department filters
        const deptFilters: Record<string, boolean> = {}
        data.forEach((dept: Department) => {
          deptFilters[dept.name] = false
        })
        setFilters(prev => ({ ...prev, departments: deptFilters }))
        return // Use cached data
      } catch (e) {
        // Cache invalid, fetch fresh data
      }
    }

    try {
      const response = await fetch('http://127.0.0.1:8000/api/departments', {
        cache: 'default', // Use browser cache
      })
      if (!response.ok) {
        throw new Error('Failed to fetch departments')
      }
      
      const data = await response.json()
      setDepartments(data)
      
      // Cache for 1 hour (departments rarely change)
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(data))
      } catch (e) {
        // Ignore storage errors
      }
      
      // Initialize department filters
      const deptFilters: Record<string, boolean> = {}
      data.forEach((dept: Department) => {
        deptFilters[dept.name] = false
      })
      setFilters(prev => ({ ...prev, departments: deptFilters }))
    } catch (err) {
      console.error('Error fetching departments:', err)
    }
  }

  useEffect(() => {
    fetchDepartments()
  }, [])

  // Check URL params for thesisId to restore modal after returning from viewer
  useEffect(() => {
    const hash = window.location.hash || ''
    const qIdx = hash.indexOf('?')
    if (qIdx >= 0) {
      const query = hash.substring(qIdx + 1)
      const params = new URLSearchParams(query)
      const thesisIdParam = params.get('thesisId')
      
      if (thesisIdParam) {
        const thesisId = parseInt(thesisIdParam, 10)
        if (!isNaN(thesisId)) {
          // Find the thesis in the current list
          const thesis = theses.find(t => t.id === thesisId)
          if (thesis) {
            // Clean up URL first to prevent re-triggering
            const newParams = new URLSearchParams(query)
            newParams.delete('thesisId')
            const newQuery = newParams.toString()
            const newHash = newQuery ? `${hash.substring(0, qIdx)}?${newQuery}` : hash.substring(0, qIdx)
            window.history.replaceState(null, '', newHash || '#/librarian/browse')
            
            // Use double requestAnimationFrame for smoother modal opening
            // Wait for page to be ready before opening modal
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                setTimeout(() => {
                  setSelected(thesis)
                  // Small delay to ensure page is fully rendered
                  setTimeout(() => {
                    setOpen(true)
                  }, 100) // Allow page to settle before modal opens
                }, 50)
              })
            })
          }
        }
      }
    }
  }, [theses])

  useEffect(() => {
    if (departments.length > 0) {
      fetchTheses()
    }
  }, [filters, departments, currentPage])

  const executeSearch = () => {
    setCurrentPage(1) // Reset to first page when searching
    fetchTheses()
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  const totalPages = Math.ceil(totalCount / pageSize)

  const toggleDept = (key: string) =>
    setFilters((prev) => ({
      ...prev,
      departments: { ...prev.departments, [key]: !prev.departments[key] },
    }))

  const openDrawer = (thesis: Thesis) => {
    setSelected(thesis)
    setOpen(true)
    // Do not record view counts in the librarian interface; only the main site tracks views.
  }

  return (
    <LibrarianLayout route={route}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-chocolate">Browse Repository</h1>
      </div>

      <div className="mt-4 rounded-xl border border-primary/10 bg-white shadow-sm overflow-hidden">
        <img src="/library-display.png" alt="Repository Display" className="w-full object-cover" style={{ height: '200px' }} />
      </div>

      <div className="mt-6 flex items-center gap-3">
        <div className="flex-1 flex items-center rounded-full border border-primary/20 bg-white pl-4 pr-2 py-2">
          <svg aria-hidden className="h-5 w-5 text-chocolate/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            value={filters.query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
            onKeyPress={(e) => e.key === 'Enter' && executeSearch()}
            placeholder="Search Thesis"
            className="ml-2 flex-1 bg-transparent outline-none text-sm text-chocolate/90"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            name="thesis-search"
            type="search"
          />
          <button className="ml-2 rounded-full bg-primary text-white px-4 py-2 text-sm font-semibold hover:bg-primary-dark" onClick={executeSearch}>Search</button>
        </div>
        <div className="rounded-full border border-primary/20 px-3 py-2 text-xs text-chocolate/70">
          Sort by
          <select 
            value={filters.sortBy}
            onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
            className="ml-2 border border-primary/20 rounded-md px-2 py-1 text-xs"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="title_asc">Title A-Z</option>
            <option value="title_desc">Title Z-A</option>
          </select>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6">
        <aside className="section-card p-4 h-max">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-chocolate">Filter</h2>
            <button
              className="text-xs text-primary hover:underline"
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  query: '',
                  departments: Object.fromEntries(Object.keys(prev.departments).map((k) => [k, false])) as Record<string, boolean>,
                  yearRange: [2015, CURRENT_YEAR],
                }))
              }
            >
              Clear All
            </button>
          </div>


          <div className="mt-6">
            <p className="text-sm font-semibold text-chocolate">College Department</p>
            <ul className="mt-2 space-y-2">
              {Object.keys(filters.departments).map((k) => (
                <li key={k} className="flex items-center gap-2">
                  <input
                    id={k}
                    type="checkbox"
                    className="h-4 w-4 rounded border-primary/30"
                    checked={filters.departments[k]}
                    onChange={() => toggleDept(k)}
                  />
                  <label htmlFor={k} className="text-sm text-chocolate/80">
                    {k}
                  </label>
                </li>
              ))}
            </ul>
          </div>

          {/* Submission Type filter removed */}

          <div className="mt-6">
            <p className="text-sm font-semibold text-chocolate">Year Range</p>
            <div className="mt-2 text-xs text-chocolate/60">{filters.yearRange[0]} - {filters.yearRange[1]}</div>
            <div className="mt-2">
              <input
                type="range"
                min={2015}
                max={CURRENT_YEAR}
                value={filters.yearRange[0]}
                onChange={(e) => setFilters(prev => ({ 
                  ...prev, 
                  yearRange: [Math.min(parseInt(e.target.value), prev.yearRange[1]), prev.yearRange[1]] 
                }))}
                className="w-full"
              />
              <input
                type="range"
                min={2015}
                max={CURRENT_YEAR}
                value={filters.yearRange[1]}
                onChange={(e) => setFilters(prev => ({ 
                  ...prev, 
                  yearRange: [prev.yearRange[0], Math.max(parseInt(e.target.value), prev.yearRange[0])] 
                }))}
                className="w-full -mt-2"
              />
            </div>
          </div>
        </aside>

        <section className="space-y-6">
          <div className="section-card p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-chocolate">Explore Theses</h3>
              <div className="text-xs text-chocolate/60">{`Results: ${totalCount}`}</div>
            </div>
            
            {error && (
              <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-red-800">{error}</p>
                    <button 
                      onClick={fetchTheses}
                      className="mt-2 text-sm text-red-600 hover:text-red-500 underline"
                    >
                      Try again
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {loading ? (
                Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="rounded-xl border border-primary/10 p-4">
                    <div className="h-28 rounded-lg bg-chocolate/10"></div>
                    <div className="mt-3 h-3 w-2/3 rounded bg-chocolate/10"></div>
                    <div className="mt-2 h-3 w-1/2 rounded bg-chocolate/10"></div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="h-6 w-20 rounded bg-chocolate/10"></div>
                      <div className="h-8 w-24 rounded bg-chocolate/10"></div>
                    </div>
                  </div>
                ))
              ) : theses.length === 0 ? (
                <div className="col-span-full text-center py-8 text-chocolate/60">
                  No theses found matching your criteria
                </div>
              ) : (
                theses.map((thesis) => (
                  <ThesisCard key={thesis.id} thesis={thesis} failedThumbIds={failedThumbIds} setFailedThumbIds={setFailedThumbIds} openDrawer={openDrawer} />
                ))
              )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-2">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-3 py-2 text-sm border border-primary/20 rounded-lg hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }
                    
                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        className={`px-3 py-2 text-sm rounded-lg ${
                          currentPage === pageNum
                            ? 'bg-primary text-white'
                            : 'border border-primary/20 hover:bg-accent'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                
                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-3 py-2 text-sm border border-primary/20 rounded-lg hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            )}

            {/* Page Info */}
            <div className="mt-4 text-center text-xs text-chocolate/60">
              Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} results
            </div>
          </div>
        </section>
      </div>

      <ThesisDetailsDrawer 
        open={open} 
        thesis={selected} 
        onClose={() => setOpen(false)}
        theses={theses}
        onThesisSelect={(thesis) => {
          setSelected(thesis)
          setOpen(true)
        }}
        onDelete={(_thesisId) => {
          // Close drawer first to prevent showing deleted thesis
          setOpen(false)
          setSelected(null)
          
          // Refresh the thesis list immediately
          fetchTheses()
          
          // Show success message after a brief delay
          setTimeout(() => {
            const message = document.createElement('div')
            message.className = 'fixed top-4 right-4 z-[100] bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-2'
            message.innerHTML = `
              <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
              </svg>
              <span>Thesis deleted successfully!</span>
            `
            document.body.appendChild(message)
            setTimeout(() => {
              message.style.transition = 'opacity 0.3s'
              message.style.opacity = '0'
              setTimeout(() => message.remove(), 300)
            }, 3000)
          }, 100)
        }}
      />
    </LibrarianLayout>
  )
}


