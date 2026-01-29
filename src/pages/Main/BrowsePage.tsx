import { useState, useEffect, useRef } from 'react'
import { getDocumentUrlWithFallback } from '../../utils/signedUrls'
import RateLimitModal from '../components/RateLimitModal'
import { useRateLimit } from '../../hooks/useRateLimit'
import { fetchWithRateLimitHandling, type RateLimitError } from '../../utils/enhancedFetch'
import RecommendationPanel from '../components/RecommendationPanel'
import { useAITags } from '../../hooks/useAITags'
import { isWithinLastDays, MANILA_OFFSET_MINUTES } from '../../utils/dateHelpers'

// Shared helper so both components can use it safely
function getGuestNameSafe(): string {
  try {
    const raw = localStorage.getItem('guest_session')
    if (raw) {
      const guest = JSON.parse(raw)
      if (guest && typeof guest.name === 'string' && guest.name.trim() !== '') {
        return guest.name
      }
    }
  } catch {}
  return 'Guest'
}

/**
 * Get the unique session ID for the current guest session.
 * This ID ensures accurate view counting - each unique guest session = +1 view per thesis.
 * If the session doesn't have a uniqueSessionId, generates one and saves it.
 * 
 * View Count Logic:
 * - Each unique guest user session counts as +1 view per thesis
 * - Same guest session viewing the same thesis multiple times = still +1 (not counted again)
 * - When User 1 ends session and User 2 (new unique guest) views same thesis = +1 again
 */
function getGuestSessionId(): string | null {
  try {
    const raw = localStorage.getItem('guest_session')
    if (!raw) return null
    
    const guestSession = JSON.parse(raw)
    
    // Check if session is expired
    if (guestSession?.expiresAt && Date.now() > guestSession.expiresAt) {
      localStorage.removeItem('guest_session')
      return null
    }
    
    // If uniqueSessionId exists, return it
    if (guestSession?.uniqueSessionId) {
      return guestSession.uniqueSessionId
    }
    
    // If session exists but doesn't have uniqueSessionId, generate one
    // This handles edge cases where old sessions might not have the ID
    const uniqueSessionId = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
    const updatedSession = {
      ...guestSession,
      uniqueSessionId
    }
    localStorage.setItem('guest_session', JSON.stringify(updatedSession))
    console.log('[VIEW COUNT] Generated missing uniqueSessionId for guest session:', uniqueSessionId)
    
    return uniqueSessionId
  } catch (e) {
    console.error('[VIEW COUNT] Failed to get guest session ID:', e)
    return null
  }
}

const CURRENT_YEAR = new Date().getFullYear()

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
  yearRange: [number, number]
  sortBy: string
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
        <h4 className="font-semibold text-chocolate text-sm leading-tight line-clamp-2 mb-2 group-hover:text-primary transition-colors">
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

function ThesisDetailsDrawer({ open, thesis, onClose, onSimilar }: { open: boolean; thesis: Thesis | null; onClose: () => void; onSimilar: (thesisId: number) => void }) {
  const { tags: hookTags, loading: tagsLoading } = useAITags(
    thesis ? thesis.id : null,
    thesis?.title || '',
    thesis?.abstract || '',
    thesis?.keywords || ''
  )
  const aiTags = hookTags && hookTags.length ? hookTags : null
  if (!thesis) return null;
  const uploadedAt = (thesis as any).uploadedAt || (thesis as any).submittedAt
  const isNewUpload = isWithinLastDays(uploadedAt, 7, MANILA_OFFSET_MINUTES)

  return (
    <>
      <div
        className={`${open ? 'fixed' : 'hidden'} inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${open ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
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
                      onSimilar(thesisId)
                    }}
                  />
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <button
                  className="w-full group relative overflow-hidden rounded-xl bg-gradient-to-r from-primary to-primary-dark px-6 py-3.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center gap-2"
                  onClick={async () => {
                    if (!thesis?.id) return
                    try {
                      const pdfUrl = await getDocumentUrlWithFallback(thesis.id, 'guest', 1)
                      // Add parameters to force iframe viewing and include return info
                      const urlWithParams = `${pdfUrl}&embedded=true&viewer=true`
                      const returnUrl = encodeURIComponent('/browse')
                      const thesisId = thesis.id.toString()
                      const viewerHash = `#/view?url=${encodeURIComponent(urlWithParams)}&return=${returnUrl}&thesisId=${thesisId}`
                      window.location.hash = viewerHash
                    } catch (error) {
                      console.error('Error getting document URL:', error)
                      // Fallback to regular URL
                      const fallbackUrl = `http://127.0.0.1:8000/api/theses/${thesis.id}/document?user=${encodeURIComponent(getGuestNameSafe())}&role=guest&embedded=true&viewer=true`
                      const returnUrl = encodeURIComponent('/browse')
                      const thesisId = thesis.id.toString()
                      const viewerHash = `#/view?url=${encodeURIComponent(fallbackUrl)}&return=${returnUrl}&thesisId=${thesisId}`
                      window.location.hash = viewerHash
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
                    if (!thesis?.id) return
                    try {
                      const executiveSummaryUrl = `http://127.0.0.1:8000/api/theses/${thesis.id}/executive-summary?user=${encodeURIComponent(getGuestNameSafe())}&role=guest&embedded=true&viewer=true`
                      const returnUrl = encodeURIComponent('/browse')
                      const thesisId = thesis.id.toString()
                      const viewerHash = `#/view?url=${encodeURIComponent(executiveSummaryUrl)}&return=${returnUrl}&thesisId=${thesisId}`
                      window.location.hash = viewerHash
                    } catch (error) {
                      console.error('Error getting executive summary URL:', error)
                      alert('Executive summary not available for this thesis.')
                    }
                  }}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>View Executive Summary</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

function TrackStatusModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null
  const [code, setCode] = useState('')
  const [status, setStatus] = useState<'idle' | 'rejected' | 'approved' | 'pending'>('idle')
  const [error, setError] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')

  const onCheck = async () => {
    setError('')
    setRejectionReason('')
    const value = code.trim()
    if (!value) return
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/theses/track?code=${encodeURIComponent(value)}`)
      const data = await res.json().catch(()=>({}))
      if (!res.ok) {
        setError(data?.error === 'not_found' ? 'Tracking code not found' : (data?.error || 'Unable to check status'))
        setStatus('idle')
        return
      }
      const st = (data.status as string) || ''
      if (st === 'approved') setStatus('approved')
      else if (st === 'pending' || st === 'revision') setStatus('pending')
      else {
        setStatus('rejected')
        setRejectionReason(data.rejectionReason || 'No specific reason provided')
      }
    } catch {
      setError('Network error')
      setStatus('idle')
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
        <h2 className="text-center text-[16px] font-semibold text-chocolate leading-tight">
          <span>Thesis Submission</span><br />
          <span>Status Checker</span>
        </h2>
        <div className="mt-4">
          <label className="text-sm font-semibold text-chocolate">Tracking Code</label>
          <div className="mt-2 flex items-center gap-2">
            <input
              placeholder="Enter your Tracking Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="flex-1 rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark" onClick={onCheck}>Check Status</button>
          </div>
        </div>

        {error && (
          <div className="mt-4 text-center text-xs text-red-600">{error}</div>
        )}

        {status === 'rejected' && !error && (
          <div className="mt-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white text-2xl">✕</div>
            <p className="mt-3 text-xs text-chocolate"><span className="font-semibold">Result:</span> Rejected</p>
            <p className="mt-2 text-xs text-chocolate">
              <span className="font-semibold">Reason:</span> {rejectionReason}
            </p>
            <p className="mt-2 text-xs text-chocolate">
              <span className="font-semibold">Action:</span> Please revise and resubmit
            </p>
          </div>
        )}

        {status === 'approved' && !error && (
          <div className="mt-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-600 text-white text-2xl">✓</div>
            <p className="mt-3 text-xs text-chocolate"><span className="font-semibold">Result:</span> Approved</p>
            <p className="mt-2 text-xs text-chocolate">Your thesis has been accepted and is now part of the repository</p>
          </div>
        )}

        {status === 'pending' && !error && (
          <div className="mt-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-primary text-primary text-2xl bg-white">⌛</div>
            <p className="mt-3 text-xs text-chocolate"><span className="font-semibold">Result:</span> Pending</p>
            <p className="mt-2 text-xs text-chocolate">Your thesis is under review by the librarian. Please check again later.</p>
          </div>
        )}

        <div className="mt-6 flex justify-center">
          <button className="rounded-full border border-primary px-6 py-2 text-sm font-semibold text-primary hover:bg-accent" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

export default function BrowsePage() {
  const [theses, setTheses] = useState<Thesis[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [failedThumbIds, setFailedThumbIds] = useState<Set<number>>(new Set())
  const [filters, setFilters] = useState<FilterState>(() => ({
    query: '',
    departments: {},
    yearRange: [2015, CURRENT_YEAR],
    sortBy: 'newest',
  }))
  // Pagination state
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<12 | 24 | 48>(12)

  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Thesis | null>(null)
  const [trackOpen, setTrackOpen] = useState(false)
  const [similarOpen, setSimilarOpen] = useState(false)
  const [similarThesisId, setSimilarThesisId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState(0)
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false)
  const controllerRef = useRef<AbortController | null>(null)
  const cacheRef = useRef<Map<string, { results: Thesis[]; count: number }>>(new Map())
const FILTER_STORAGE_KEY = 'browse_filters_v1'

  // Rate limit handling
  const { rateLimitInfo, hideRateLimitModal, handleApiError } = useRateLimit()

  // Check if welcome modal should be shown (per unique user/session + access level)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('guest_session')
      if (!raw) return
      
      const session = JSON.parse(raw)
      const sessionId = session.uniqueSessionId || session.name || 'default'
      const accessLevel = session.accessLevel || 'browse'
      
      // Create unique key combining sessionId and accessLevel
      // This ensures welcome shows again when user upgrades from browse to upload access
      const welcomeSeenKey = `browse_welcome_seen_${sessionId}_${accessLevel}`
      
      const hasSeenWelcome = localStorage.getItem(welcomeSeenKey)
      if (!hasSeenWelcome) {
        // Small delay to ensure smooth page load before showing modal
        const timer = setTimeout(() => {
          setWelcomeModalOpen(true)
        }, 300)
        return () => clearTimeout(timer)
      }
    } catch {}
  }, [])

  // Load filters from storage on first mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(FILTER_STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as Partial<FilterState>
        setFilters((prev) => ({ ...prev, ...saved }))
      }
    } catch {}
  }, [])

  // Persist filters so page refresh keeps them
  useEffect(() => {
    try { localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters)) } catch {}
  }, [filters])

  const fetchTheses = async (override?: FilterState, deptOverride?: Department[]) => {
    try {
      setRefreshing(theses.length > 0)
      if (theses.length === 0) setLoading(true)
      setError(null)
      // cancel any in-flight request
      if (controllerRef.current) {
        controllerRef.current.abort()
      }
      const controller = new AbortController()
      controllerRef.current = controller
      const activeFilters = override || filters
      const deptList = deptOverride || departments
      const selectedDepts = Object.entries(activeFilters.departments)
        .filter(([_, selected]) => selected)
        .map(([deptName, _]) => {
          const dept = deptList.find(d => d.name === deptName)
          return dept?.code
        })
        .filter(Boolean)

      const params = new URLSearchParams({
        q: activeFilters.query,
        sort_by: activeFilters.sortBy,
        page: String(page),
        page_size: String(pageSize)
      })

      selectedDepts.forEach((code) => params.append('department', code as string))

      if (activeFilters.yearRange[0] > 2015) {
        params.append('year_min', activeFilters.yearRange[0].toString())
      }
      if (activeFilters.yearRange[1] < CURRENT_YEAR) {
        params.append('year_max', activeFilters.yearRange[1].toString())
      }

      // Removed submission type filtering

      const key = params.toString()
      const cached = cacheRef.current.get(key)
      if (cached) {
        setTheses(cached.results)
        setTotalCount(cached.count)
        // Remove overlay immediately when serving from cache
        setRefreshing(false)
      }

      const response = await fetchWithRateLimitHandling(
        `http://127.0.0.1:8000/api/theses/browse?${params}`,
        { signal: controller.signal },
        (rateLimitError: RateLimitError) => {
          // Handle rate limit error
          handleApiError(rateLimitError);
        }
      )
      if (!response.ok) {
        throw new Error('Failed to fetch theses')
      }
      
      const data = await response.json()
      setTheses(data.results)
      setTotalCount(data.count)
      cacheRef.current.set(key, { results: data.results, count: data.count })
    } catch (err) {
      const e = err as any
      if (e?.name === 'AbortError') {
        // ignore expected aborts (filter changes, tab throttle) – don't surface error state
        return
      }
      console.error('Error fetching theses:', err)
      setError('Failed to load theses. Please try again.')
    } finally {
      setLoading(false)
      setRefreshing(false)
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
        
        // Initialize department filters while preserving existing selections
        const deptFilters: Record<string, boolean> = {}
        data.forEach((dept: Department) => {
          const current = filters.departments[dept.name]
          deptFilters[dept.name] = current || false
        })
        const nextFilters: FilterState = { ...filters, departments: deptFilters }
        setFilters(nextFilters)
        fetchTheses(nextFilters, data)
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
      
      // Initialize department filters while preserving existing selections
      const deptFilters: Record<string, boolean> = {}
      data.forEach((dept: Department) => {
        const current = filters.departments[dept.name]
        deptFilters[dept.name] = current || false
      })
      // Prime filters and trigger initial fetch once departments are ready
      const nextFilters: FilterState = { ...filters, departments: deptFilters }
      setFilters(nextFilters)
      // Use freshly fetched department list for code lookups to avoid a race
      fetchTheses(nextFilters, data)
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
            window.history.replaceState(null, '', newHash || '#/browse')
            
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
    if (departments.length === 0) return
    // Debounce all filter/page changes - increased to 500ms for search typing
    const t = setTimeout(() => fetchTheses(), 500)
    return () => clearTimeout(t)
  }, [filters, departments, page, pageSize])

  // Reset to first page whenever filters change meaningfully
  useEffect(() => {
    setPage(1)
  }, [filters.query, filters.sortBy, JSON.stringify(filters.departments), filters.yearRange[0], filters.yearRange[1]])

  const executeSearch = () => {
    setPage(1)
    fetchTheses()
  }

  

  const toggleDept = (key: string) => {
    setFilters((prev) => ({
      ...prev,
      departments: { ...prev.departments, [key]: !prev.departments[key] },
    }))
  }

  const setMinYear = (val: number) =>
    setFilters((prev) => ({ ...prev, yearRange: [Math.min(val, prev.yearRange[1]), prev.yearRange[1]] }))
  const setMaxYear = (val: number) =>
    setFilters((prev) => ({ ...prev, yearRange: [prev.yearRange[0], Math.max(val, prev.yearRange[0])] }))

  const openDrawer = async (thesis: Thesis) => {
    setSelected(thesis)
    setOpen(true)
    
    // Record view count when "View Details" is clicked
    // View Count Logic: Each unique guest user session = +1 view per thesis
    // - Same guest session viewing same thesis multiple times = still +1 (not counted again)
    // - When User 1 ends session and User 2 (new unique guest) views same thesis = +1 again
    try {
      // Get unique session ID for the current guest user
      // This ensures accurate tracking: each unique guest session counts as one unique viewer
      const uniqueSessionId = getGuestSessionId()
      
      if (uniqueSessionId) {
        console.log('[VIEW COUNT] Recording view for thesis', thesis.id, 'with guest session:', uniqueSessionId.substring(0, 20) + '...')
      } else {
        console.log('[VIEW COUNT] Recording view for thesis', thesis.id, 'without guest session (may use IP+UA fallback)')
      }
      
      // Get guest session data for analytics
      let gender: string | undefined
      let category: string | undefined
      let course: string | undefined
      try {
        const guestSessionRaw = localStorage.getItem('guest_session')
        if (guestSessionRaw) {
          const guestSession = JSON.parse(guestSessionRaw)
          gender = guestSession.gender
          category = guestSession.category
          course = guestSession.course
        }
      } catch (e) {
        console.error('Failed to parse guest session for analytics:', e)
      }
      
      const response = await fetch(`http://127.0.0.1:8000/api/theses/${thesis.id}/record-view`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Send guest session ID to backend for accurate unique view tracking
          // Backend uses this to ensure each unique guest session = +1 view per thesis
          ...(uniqueSessionId && { 'X-Guest-Session': uniqueSessionId })
        },
        body: JSON.stringify({
          gender: gender || '',
          category: category || '',
          course: course || ''
        })
      })
      
      // Check response status
      if (!response.ok) {
        // Try to get error message from response
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`
        try {
          const errorData = await response.json()
          errorMessage = errorData.error || errorMessage
        } catch (e) {
          // If response is not JSON, use status text
        }
        console.error('[VIEW COUNT] Failed to record view:', errorMessage)
        console.error('[VIEW COUNT] Response status:', response.status, response.statusText)
        return // Exit early if request failed
      }
      
      // Parse response JSON
      let data
      try {
        data = await response.json()
      } catch (parseError) {
        console.error('[VIEW COUNT] Failed to parse response JSON:', parseError)
        return // Exit early if JSON parsing fails
      }
      
      // Validate response data structure
      if (!data || typeof data.viewCount === 'undefined') {
        console.error('[VIEW COUNT] Invalid response data:', data)
        return // Exit early if response doesn't have expected structure
      }
      
      // Log the result with detailed information
      const oldCount = thesis.viewCount
      const newCount = data.viewCount
      if (data.isNewView) {
        console.log(`[VIEW COUNT] ✅ NEW VIEW recorded - Thesis ${thesis.id}: ${oldCount} → ${newCount}`)
        console.log(`[VIEW COUNT] Guest Session: ${uniqueSessionId ? uniqueSessionId.substring(0, 30) + '...' : 'None'}`)
      } else {
        console.log(`[VIEW COUNT] ℹ️ REPEAT VIEW (not counted) - Thesis ${thesis.id}: ${newCount} (same as before)`)
      }
      
      // Update state with the actual view count from server
      // This ensures the UI reflects the accurate count from the backend
      setTheses(prev => {
        const updated = prev.map(t => 
          t.id === thesis.id ? { ...t, viewCount: data.viewCount } : t
        )
        console.log(`[VIEW COUNT] Updated theses state - Thesis ${thesis.id} viewCount: ${updated.find(t => t.id === thesis.id)?.viewCount}`)
        return updated
      })
      
      setSelected(prev => {
        if (prev && prev.id === thesis.id) {
          const updated = { ...prev, viewCount: data.viewCount }
          console.log(`[VIEW COUNT] Updated selected thesis viewCount: ${updated.viewCount}`)
          return updated
        }
        return prev
      })
      
    } catch (error) {
      // Network errors, CORS issues, etc.
      console.error('[VIEW COUNT] ❌ Error recording view:', error)
      if (error instanceof TypeError && error.message.includes('fetch')) {
        console.error('[VIEW COUNT] Network error - check if backend server is running at http://127.0.0.1:8000')
      }
    }
  }

  const clearAllFilters = () => {
    const deptFilters: Record<string, boolean> = {}
    departments.forEach(dept => {
      deptFilters[dept.name] = false
    })
    setFilters(prev => ({
      ...prev,
      query: '',
      departments: deptFilters,
      yearRange: [2015, CURRENT_YEAR],
    }))
  }

  const handleWelcomeClose = () => {
    setWelcomeModalOpen(false)
    try {
      const raw = localStorage.getItem('guest_session')
      if (raw) {
        const session = JSON.parse(raw)
        const sessionId = session.uniqueSessionId || session.name || 'default'
        const accessLevel = session.accessLevel || 'browse'
        
        // Store with both sessionId and accessLevel
        // This allows re-showing when access level changes
        const welcomeSeenKey = `browse_welcome_seen_${sessionId}_${accessLevel}`
        localStorage.setItem(welcomeSeenKey, 'true')
      }
    } catch {}
  }

  return (
    <main className="w-full mx-auto px-32 sm:px-32 lg:px-32 xl:px-40 py-6">
      {/* Welcome Modal - First Time Access */}
      {welcomeModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity duration-300">
          <div className="w-[90vw] max-w-[600px] rounded-3xl bg-gradient-to-br from-white via-accent/10 to-primary/5 border-2 border-primary/20 shadow-2xl p-8 relative overflow-hidden transform transition-all duration-400">
            {/* Decorative background elements */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-accent/20 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2"></div>
            
            <div className="relative z-10">
              {/* Icon/Emoji */}
              <div className="flex justify-center mb-6">
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center shadow-lg animate-bounce">
                  <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                </div>
              </div>

              {/* Welcome Title */}
              <h2 className="text-3xl font-extrabold text-chocolate text-center mb-3">
                Welcome to the Thesis Repository! 📚
              </h2>
              
              {/* Welcome Message */}
              <div className="space-y-4 text-center mb-8">
                <p className="text-lg text-chocolate/80 leading-relaxed">
                  Discover and explore a vast collection of research theses from Batangas State University.
                </p>
                <div className="bg-white/60 rounded-xl p-4 border border-primary/10">
                  <p className="text-sm text-chocolate/70 mb-2">
                    <span className="font-semibold text-primary">✨ What you can do:</span>
                  </p>
                  <ul className="text-sm text-chocolate/70 space-y-1 text-left list-disc list-inside">
                    <li>Search through approved theses</li>
                    <li>Filter by department, year, and keywords</li>
                    <li>View detailed thesis information and abstracts</li>
                    <li>Track your thesis submission status</li>
                  </ul>
                </div>
              </div>

              {/* CTA Button */}
              <div className="flex justify-center">
                <button
                  onClick={handleWelcomeClose}
                  className="group relative px-8 py-4 bg-gradient-to-r from-primary to-primary-dark text-white font-bold text-lg rounded-full shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-300 overflow-hidden"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    Start Browsing!
                    <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                    </svg>
                  </span>
                  <div className="absolute inset-0 bg-gradient-to-r from-primary-dark to-primary opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="mt-4 rounded-xl border border-primary/10 bg-white shadow-sm overflow-hidden">
        <img src="/library-display.png" alt="Repository Display" className="w-full object-cover" style={{ height: '220px' }} />
      </div>

      <div className="mt-6 flex items-center gap-3">
        <div className="flex-1 flex items-center rounded-full border border-primary/20 bg-white pl-4 pr-2 py-2">
          <svg aria-hidden className="h-5 w-5 text-chocolate/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            value={filters.query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
            placeholder="Search Thesis"
            className="ml-2 flex-1 bg-transparent outline-none text-sm text-chocolate/90"
            onKeyPress={(e) => e.key === 'Enter' && executeSearch()}
          />
          <button 
            onClick={executeSearch}
            className="ml-2 rounded-full bg-primary text-white px-4 py-2 text-sm font-semibold hover:bg-primary-dark"
          >
            Search
          </button>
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
        <button className="rounded-full border border-primary/20 px-4 py-2 text-sm text-primary hover:bg-accent" onClick={() => setTrackOpen(true)}>Track Thesis Submission</button>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6">
        <aside className="section-card p-4 h-max">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-chocolate">Filter</h2>
            <button
              className="text-xs text-primary hover:underline"
              onClick={clearAllFilters}
            >
              Clear All
            </button>
          </div>
          {/* Removed duplicate Search Thesis input (top search bar remains) */}

          <div className="mt-6">
            <p className="text-sm font-semibold text-chocolate">College Department</p>
            <ul className="mt-2 space-y-2">
              {departments.map((dept) => (
                <li key={dept.id} className="flex items-center gap-2">
                  <input
                    id={`dept-${dept.id}`}
                    type="checkbox"
                    className="h-4 w-4 rounded border-primary/30"
                    checked={filters.departments[dept.name] || false}
                    onChange={() => toggleDept(dept.name)}
                  />
                  <label htmlFor={`dept-${dept.id}`} className="text-sm text-chocolate/80">
                    {dept.name}
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6">
            <p className="text-sm font-semibold text-chocolate">Year Range</p>
            <div className="mt-2 text-xs text-chocolate/60">{filters.yearRange[0]} - {filters.yearRange[1]}</div>
            <div className="mt-2">
              <input
                type="range"
                min={2015}
                max={CURRENT_YEAR}
                value={filters.yearRange[0]}
                onChange={(e) => setMinYear(parseInt(e.target.value))}
                className="w-full"
              />
              <input
                type="range"
                min={2015}
                max={CURRENT_YEAR}
                value={filters.yearRange[1]}
                onChange={(e) => setMaxYear(parseInt(e.target.value))}
                className="w-full -mt-2"
              />
            </div>
          </div>

          
        </aside>

        <section className="space-y-6">
          <div className="section-card p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-chocolate">Explore Theses</h3>
              <div className="text-xs text-chocolate/60">
                Results: {totalCount}
              </div>
            </div>
            
            {theses.length === 0 && loading ? (
              <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="rounded-xl border border-primary/10 p-4">
                    <div className="h-28 rounded-lg bg-chocolate/10"></div>
                    <div className="mt-3 h-3 w-2/3 rounded bg-chocolate/10"></div>
                    <div className="mt-2 h-3 w-1/2 rounded bg-chocolate/10"></div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="h-6 w-20 rounded bg-chocolate/10"></div>
                      <div className="h-6 w-24 rounded bg-chocolate/10"></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="mt-4 text-center py-8">
                <p className="text-chocolate/60">{error}</p>
                <button 
                  onClick={() => fetchTheses()}
                  className="mt-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
                >
                  Try Again
                </button>
              </div>
            ) : theses.length === 0 ? (
              <div className="mt-4 text-center py-8">
                <p className="text-chocolate/60">No theses found matching your criteria.</p>
              </div>
            ) : (
              <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4 relative">
                {theses.map((thesis) => (
                  <ThesisCard key={thesis.id} thesis={thesis} failedThumbIds={failedThumbIds} setFailedThumbIds={setFailedThumbIds} openDrawer={openDrawer} />
                ))}
                {refreshing && (
                  <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center">
                    <div className="text-xs text-chocolate/70">Refreshing…</div>
                  </div>
                )}
              </div>
            )}
          </div>
          {/* Pagination controls */}
          <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 px-2">
            <div className="text-xs text-chocolate/60">
              {totalCount > 0 && (
                <span>
                  Showing {Math.min((page - 1) * pageSize + 1, totalCount)}–{Math.min(page * pageSize, totalCount)} of {totalCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-chocolate/70">Per page</label>
              <select
                aria-label="Results per page"
                className="border border-primary/20 rounded-md px-2 py-1 text-sm"
                value={pageSize}
                onChange={(e) => setPageSize(parseInt(e.target.value) as 12 | 24 | 48)}
              >
                <option value={12}>12</option>
                <option value={24}>24</option>
                <option value={48}>48</option>
              </select>
              <nav className="ml-2 flex items-center gap-1" aria-label="Pagination">
                <button
                  className="px-3 py-1.5 rounded border border-primary/20 text-sm disabled:opacity-50"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  Prev
                </button>
                {/* Simple pages: show up to 5 around current */}
                {Array.from({ length: Math.max(1, Math.ceil(totalCount / pageSize)) })
                  .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
                  .map((_, idx) => {
                    const start = Math.max(1, page - 2)
                    const pageNum = start + idx
                    return (
                      <button
                        key={pageNum}
                        className={`px-3 py-1.5 rounded border text-sm ${pageNum === page ? 'bg-primary text-white border-primary' : 'border-primary/20'}`}
                        onClick={() => setPage(pageNum)}
                        aria-current={pageNum === page ? 'page' : undefined}
                      >
                        {pageNum}
                      </button>
                    )
                  })}
                <button
                  className="px-3 py-1.5 rounded border border-primary/20 text-sm disabled:opacity-50"
                  onClick={() => setPage((p) => Math.min(Math.max(1, Math.ceil(totalCount / pageSize)), p + 1))}
                  disabled={page >= Math.max(1, Math.ceil(totalCount / pageSize))}
                >
                  Next
                </button>
              </nav>
            </div>
          </div>
        </section>
      </div>

      <ThesisDetailsDrawer
        open={open}
        thesis={selected}
        onClose={() => setOpen(false)}
        onSimilar={(id) => { setSimilarThesisId(id); setSimilarOpen(true) }}
      />
      <TrackStatusModal open={trackOpen} onClose={() => setTrackOpen(false)} />
      {/* Similar Thesis Modal (guest info) */}
      {similarOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
            <h2 className="text-center text-[16px] font-semibold text-chocolate">Similar Thesis</h2>
            <div className="mt-3 text-sm text-chocolate/80">
              <p><span className="font-semibold">Similar thesis ID:</span> {similarThesisId}</p>
              <p className="mt-3 text-[13px] text-chocolate/70">
                Note: As a guest, you can only view the current thesis. Please use the search to find other theses.
              </p>
            </div>
            <div className="mt-6 flex justify-center">
              <button
                className="rounded-full bg-primary px-6 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={() => setSimilarOpen(false)}
                autoFocus
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Rate Limit Modal */}
      <RateLimitModal
        isOpen={rateLimitInfo.isOpen}
        onClose={hideRateLimitModal}
        retryAfter={rateLimitInfo.retryAfter}
        limitType={rateLimitInfo.limitType}
        current={rateLimitInfo.current}
        limit={rateLimitInfo.limit}
      />
    </main>
  )
}
