import { useState, useEffect, useRef } from 'react'
import LibrarianLayout from './LibrarianLayout'
import EnhancedPdfViewer from '../components/EnhancedPdfViewer'
import ExecutiveSummaryViewer from '../components/ExecutiveSummaryViewer'
import { apiGet, apiPost } from '../../utils/api'

interface Submission {
  id: number
  student?: string
  title: string
  submittedAt: string
  department: string
  status: string
  trackingCode: string
  authors: string[]
  adviserName: string
  abstract: string
  keywords: string
  thesisType?: string
  yearSubmitted?: number
  documentUrl?: string
  submissionType?: string
}

// Timer component - Clean and minimal design
function ReviewTimer({ elapsedSeconds, isPaused }: { elapsedSeconds: number; isPaused: boolean }) {
  const minutes = Math.floor(elapsedSeconds / 60)
  const seconds = elapsedSeconds % 60
  const isWarning = elapsedSeconds >= 600 // 10 minutes = 600 seconds
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  
  return (
    <div className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border transition-all duration-200 ${
      isWarning 
        ? 'bg-red-50 border-red-200 text-red-700 shadow-sm' 
        : isPaused
        ? 'bg-gray-50 border-gray-200 text-gray-500'
        : 'bg-blue-50 border-blue-200 text-blue-700 shadow-sm'
    }`}>
      <div className={`relative ${isPaused ? 'opacity-40' : ''}`}>
        <svg className={`w-5 h-5 ${isWarning && !isPaused ? 'animate-pulse' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        {!isPaused && (
          <div className={`absolute inset-0 ${isWarning ? 'text-red-500' : 'text-blue-500'} animate-ping opacity-20`}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        )}
      </div>
      <div className="flex flex-col">
        <span className={`text-base font-bold tracking-wider leading-none ${isWarning ? 'text-red-700' : ''}`}>
          {formattedTime}
        </span>
        {isPaused && (
          <span className="text-[10px] font-medium text-gray-400 mt-0.5 leading-none">PAUSED</span>
        )}
      </div>
    </div>
  )
}

function ReviewDrawer({ open, onClose, onApprove, onReject, onViewDocument, onViewExecutiveSummary, submission, elapsedSeconds, isPaused }: { 
  open: boolean; 
  onClose: () => void; 
  onApprove: () => void; 
  onReject: () => void;
  onViewDocument: (url: string) => void;
  onViewExecutiveSummary: (thesisId: number) => void;
  submission: Submission | null;
  elapsedSeconds: number;
  isPaused: boolean;
}) {
  if (!submission) return null;

  const primaryAuthor = submission.authors?.[0] || 'N/A'
  const coAuthors = (submission.authors || []).slice(1)

  return (
    <>
      <div className={`${open ? 'fixed' : 'hidden'} inset-0 z-40 bg-black/40`} onClick={onClose} />
      <aside
        className={`fixed right-0 top-0 z-50 h-full w-[360px] sm:w-[420px] bg-white border-l border-primary/10 shadow-soft transform transition-transform duration-300 pointer-events-auto ${open ? 'translate-x-0' : 'translate-x-full'}`}
        aria-hidden={!open}
      >
        <div className="h-full overflow-y-auto p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src="/logo.jpg" alt="logo" className="h-9 w-9 rounded-full object-cover" />
              <div>
                <h2 className="font-semibold text-chocolate leading-tight">
                  <span>THESIS SUBMISSION</span><br />
                  <span>REVIEW</span>
                </h2>
              </div>
              <ReviewTimer elapsedSeconds={elapsedSeconds} isPaused={isPaused} />
            </div>
            <button onClick={onClose} aria-label="Close" className="text-chocolate/60 hover:text-primary">✕</button>
          </div>

          <div className="mt-6 space-y-6">
            <section>
              <p className="text-xs font-semibold text-primary">STUDENT INFORMATION</p>
              <div className="mt-3 space-y-2">
                <div className="text-sm text-chocolate">
                  <strong>Primary Author:</strong> {primaryAuthor}
                </div>
                {coAuthors.length > 0 && (
                  <div className="text-sm text-chocolate">
                    <strong>Co-Authors:</strong> {coAuthors.join(', ')}
                  </div>
                )}
              </div>
            </section>

            <section>
              <p className="text-xs font-semibold text-primary">THESIS DETAILS</p>
              <div className="mt-3 space-y-2">
                <div className="text-sm text-chocolate">
                  <strong>Title:</strong> {submission.title}
                </div>
                {submission.thesisType && (
                  <div className="text-sm text-chocolate">
                    <strong>Type:</strong> {submission.thesisType}
                  </div>
                )}
              <div className="text-sm text-chocolate">
                <strong>Submission:</strong> {submission.submissionType === 'resubmission' ? 'Resubmission' : 'New Thesis'}
              </div>
                <div className="text-sm text-chocolate">
                  <strong>Department:</strong> {submission.department}
                </div>
                {submission.adviserName && (
                  <div className="text-sm text-chocolate">
                    <strong>Adviser:</strong> {submission.adviserName}
                  </div>
                )}
                {submission.yearSubmitted && (
                  <div className="text-sm text-chocolate">
                    <strong>Year:</strong> {submission.yearSubmitted}
                  </div>
                )}
                <div className="mt-2 text-sm text-chocolate">
                  <strong>Abstract:</strong>
                  <p className="mt-1 text-xs text-chocolate/70 leading-relaxed whitespace-pre-wrap break-words">{submission.abstract}</p>
                </div>
                {submission.keywords && (
                  <div className="text-sm text-chocolate">
                    <strong>Keywords:</strong> {submission.keywords}
                  </div>
                )}
              </div>
            </section>

            <section>
              <p className="text-xs font-semibold text-primary">DOCUMENT</p>
              <div className="mt-3 space-y-3">
                <div className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                  {submission.trackingCode}
                </div>
                <button
                  className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
                  onClick={() => onViewDocument(submission.documentUrl || '')}
                >
                  View Document
                </button>
                <button
                  className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
                  onClick={() => onViewExecutiveSummary(submission.id)}
                >
                  View Executive Summary
                </button>
              </div>
            </section>

            <section>
              <p className="text-xs font-semibold text-primary">ACTIONS</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" className="rounded-full bg-green-600 px-4 py-2 text-xs font-semibold text-white" onClick={onApprove}>APPROVE</button>
                <button type="button" className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white" onClick={onReject}>REJECT</button>
              </div>
            </section>
          </div>
        </div>
      </aside>
    </>
  )
}

// localStorage key for timer persistence
const TIMER_STORAGE_KEY = 'thesis_review_timer_state'

// Load timer state from localStorage
const loadTimerState = () => {
  try {
    const saved = localStorage.getItem(TIMER_STORAGE_KEY)
    if (saved) {
      const state = JSON.parse(saved)
      return {
        elapsedSeconds: state.elapsedSeconds || 0,
        currentSubmissionId: state.currentSubmissionId || null,
        hasShownWarning: state.hasShownWarning || false
      }
    }
  } catch (error) {
    console.error('Error loading timer state:', error)
  }
  return {
    elapsedSeconds: 0,
    currentSubmissionId: null,
    hasShownWarning: false
  }
}

// Save timer state to localStorage
const saveTimerState = (elapsedSeconds: number, currentSubmissionId: number | null, hasShownWarning: boolean) => {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify({
      elapsedSeconds,
      currentSubmissionId,
      hasShownWarning
    }))
  } catch (error) {
    console.error('Error saving timer state:', error)
  }
}

// Clear timer state from localStorage
const clearTimerState = () => {
  try {
    localStorage.removeItem(TIMER_STORAGE_KEY)
  } catch (error) {
    console.error('Error clearing timer state:', error)
  }
}

export default function ReviewSubmissions({ route = '/librarian/review' }: { route?: string }) {
  // Get librarian name from localStorage or use default
  const getLibrarianName = () => {
    try {
      const auth = JSON.parse(localStorage.getItem('auth') || '{}')
      return auth.fullName || localStorage.getItem('librarianName') || 'Librarian'
    } catch {
      return localStorage.getItem('librarianName') || 'Librarian'
    }
  }
  
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null)
  const [open, setOpen] = useState(false)
  const [showPdf, setShowPdf] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string>('')
  const [pdfViewerUserName, setPdfViewerUserName] = useState<string>('')
  const [showExecutiveSummary, setShowExecutiveSummary] = useState(false)
  const [executiveSummaryThesisId, setExecutiveSummaryThesisId] = useState<number | null>(null)
  const [executiveSummaryUserName, setExecutiveSummaryUserName] = useState<string>('')
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false)
  const [approveSuccessOpen, setApproveSuccessOpen] = useState(false)
  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false)
  const [rejectSuccessOpen, setRejectSuccessOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Initialize timer state from localStorage on mount (only once)
  const [timerInitialized, setTimerInitialized] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [isTimerRunning, setIsTimerRunning] = useState(false)
  const [isTimerPaused, setIsTimerPaused] = useState(false)
  const [hasShownWarning, setHasShownWarning] = useState(false)
  const [currentSubmissionId, setCurrentSubmissionId] = useState<number | null>(null)
  const [reviewStartTime, setReviewStartTime] = useState<Date | null>(null)
  
  // Refs to avoid stale closures and unnecessary re-renders
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const elapsedSecondsRef = useRef<number>(0)
  const currentSubmissionIdRef = useRef<number | null>(null)
  const hasShownWarningRef = useRef<boolean>(false)
  const isTimerPausedRef = useRef<boolean>(false)
  const reviewStartTimeRef = useRef<Date | null>(null)
  
  // Sync refs with state
  useEffect(() => {
    elapsedSecondsRef.current = elapsedSeconds
  }, [elapsedSeconds])
  
  useEffect(() => {
    currentSubmissionIdRef.current = currentSubmissionId
  }, [currentSubmissionId])
  
  useEffect(() => {
    hasShownWarningRef.current = hasShownWarning
  }, [hasShownWarning])
  
  useEffect(() => {
    isTimerPausedRef.current = isTimerPaused
  }, [isTimerPaused])

  const fetchSubmissions = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await apiGet('http://127.0.0.1:8000/api/dashboard/recent-submissions')
      if (!response.ok) throw new Error('Failed to fetch submissions')
      const data = await response.json()
      const rawSubmissions = Array.isArray(data.submissions) ? data.submissions : []
      const normalized: Submission[] = rawSubmissions.map((submission: Submission) => {
        const fallbackStudent = submission.authors?.[0] || 'Unknown Student'
        const cleanedStudent = submission.student?.trim()
        return {
          ...submission,
          student: cleanedStudent && cleanedStudent.length > 0 ? cleanedStudent : fallbackStudent
        }
      })
      setSubmissions(normalized)
    } catch (err) {
      console.error('Error fetching submissions:', err)
      setError('Failed to load submissions. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSubmissions()
  }, [])

  // Initialize timer state from localStorage on mount (only once)
  useEffect(() => {
    if (!timerInitialized) {
      const savedState = loadTimerState()
      if (savedState.currentSubmissionId !== null) {
        setElapsedSeconds(savedState.elapsedSeconds)
        setCurrentSubmissionId(savedState.currentSubmissionId)
        setHasShownWarning(savedState.hasShownWarning)
        elapsedSecondsRef.current = savedState.elapsedSeconds
        currentSubmissionIdRef.current = savedState.currentSubmissionId
        hasShownWarningRef.current = savedState.hasShownWarning
      }
      setTimerInitialized(true)
    }
  }, [timerInitialized])

  // Save timer state when component unmounts or page is about to unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      // Use refs to get latest values without dependencies
      if (currentSubmissionIdRef.current !== null) {
        saveTimerState(
          elapsedSecondsRef.current,
          currentSubmissionIdRef.current,
          hasShownWarningRef.current
        )
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
      // Save on component unmount using refs
      if (currentSubmissionIdRef.current !== null) {
        saveTimerState(
          elapsedSecondsRef.current,
          currentSubmissionIdRef.current,
          hasShownWarningRef.current
        )
      }
    }
  }, []) // Empty deps - only set up once

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      pending: { label: 'Pending', className: 'bg-yellow-100 text-yellow-800' },
      approved: { label: 'Approved', className: 'bg-green-100 text-green-800' },
      rejected: { label: 'Rejected', className: 'bg-red-100 text-red-800' },
      revision: { label: 'Needs Revision', className: 'bg-blue-100 text-blue-800' }
    }
    const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.pending
    return (
      <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-medium ${config.className}`}>
        {config.label}
      </span>
    )
  }

  // Timer management - use refs to avoid dependency issues
  useEffect(() => {
    // Clear any existing interval first
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current)
      timerIntervalRef.current = null
    }

    if (isTimerRunning && !isTimerPaused) {
      // Start new interval
      timerIntervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const newTime = prev + 1
          elapsedSecondsRef.current = newTime
          
          // Show warning at 10 minutes (600 seconds)
          if (newTime >= 600 && !hasShownWarningRef.current) {
            hasShownWarningRef.current = true
            setHasShownWarning(true)
            alert('⏰ Review Time Alert: You have been reviewing this thesis for 10 minutes. Please complete your review efficiently.')
          }
          
          // Save timer state periodically (every 5 seconds to reduce localStorage writes)
          if (newTime % 5 === 0 && currentSubmissionIdRef.current !== null) {
            saveTimerState(
              newTime,
              currentSubmissionIdRef.current,
              hasShownWarningRef.current
            )
          }
          
          return newTime
        })
      }, 1000)
    } else {
      // Timer is paused or stopped - save state immediately
      if (currentSubmissionIdRef.current !== null) {
        saveTimerState(
          elapsedSecondsRef.current,
          currentSubmissionIdRef.current,
          hasShownWarningRef.current
        )
      }
    }
    
    return () => {
      // Cleanup: clear interval and save state
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current)
        timerIntervalRef.current = null
      }
      
      // Save state on cleanup if there's an active submission
      if (currentSubmissionIdRef.current !== null && isTimerPausedRef.current) {
        saveTimerState(
          elapsedSecondsRef.current,
          currentSubmissionIdRef.current,
          hasShownWarningRef.current
        )
      }
    }
  }, [isTimerRunning, isTimerPaused]) // Only depend on running/paused state

  // Handle modal open/close for timer pause/resume
  useEffect(() => {
    if (open && selectedSubmission) {
      // Check if this is a new submission (different ID)
      const isNewSubmission = selectedSubmission.id !== currentSubmissionIdRef.current
      
      if (isNewSubmission) {
        // New submission - reset timer and clear old state
        // Clear interval first
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current)
          timerIntervalRef.current = null
        }
        
        clearTimerState()
        setCurrentSubmissionId(selectedSubmission.id)
        currentSubmissionIdRef.current = selectedSubmission.id
        setElapsedSeconds(0)
        elapsedSecondsRef.current = 0
        setHasShownWarning(false)
        hasShownWarningRef.current = false
        setIsTimerPaused(false)
        isTimerPausedRef.current = false
        setIsTimerRunning(true)
        // Track review start time for analytics
        const startTime = new Date()
        setReviewStartTime(startTime)
        reviewStartTimeRef.current = startTime
      } else {
        // Same submission - restore timer state from localStorage
        const savedState = loadTimerState()
        if (savedState.currentSubmissionId === selectedSubmission.id) {
          // Restore saved timer state
          setElapsedSeconds(savedState.elapsedSeconds)
          elapsedSecondsRef.current = savedState.elapsedSeconds
          setHasShownWarning(savedState.hasShownWarning)
          hasShownWarningRef.current = savedState.hasShownWarning
        }
        // Resume timer
        setIsTimerPaused(false)
        isTimerPausedRef.current = false
        setIsTimerRunning(true)
      }
    } else if (!open) {
      // Modal closed - pause timer and save state
      if (currentSubmissionIdRef.current !== null) {
        setIsTimerPaused(true)
        isTimerPausedRef.current = true
        setIsTimerRunning(false)
        // Save state using refs to get latest values
        saveTimerState(
          elapsedSecondsRef.current,
          currentSubmissionIdRef.current,
          hasShownWarningRef.current
        )
      }
    }
  }, [open, selectedSubmission]) // Only depend on open state and selectedSubmission

  // Stop timer when approve/reject is confirmed
  const stopTimer = () => {
    // Clear interval first
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current)
      timerIntervalRef.current = null
    }
    
    setIsTimerRunning(false)
    setIsTimerPaused(false)
    isTimerPausedRef.current = false
    setElapsedSeconds(0)
    elapsedSecondsRef.current = 0
    setHasShownWarning(false)
    hasShownWarningRef.current = false
    setCurrentSubmissionId(null)
    currentSubmissionIdRef.current = null
    setReviewStartTime(null)
    reviewStartTimeRef.current = null
    clearTimerState() // Clear localStorage when submission is approved/rejected
  }

  const handleViewSubmission = (submission: Submission) => {
    setSelectedSubmission(submission)
    setOpen(true)
    // Timer will start via useEffect when modal opens
  }

  return (
    <LibrarianLayout route={route}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Review Submissions</h1>
          <p className="mt-1 text-sm text-chocolate/70">Assess and provide feedback on thesis submissions from your devices</p>
        </div>
        <a href="#/librarian/upload" className="rounded-full bg-primary text-white px-4 py-2 text-sm font-semibold hover:bg-primary-dark">Upload Thesis</a>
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
                onClick={fetchSubmissions}
                className="mt-2 text-sm text-red-600 hover:text-red-500 underline"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 section-card p-0">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-sm table-auto min-w-max">
            <thead className="bg-accent/40 text-chocolate/80">
              <tr>
                <th className="px-6 py-3 text-left font-semibold">Student Name</th>
                <th className="px-6 py-3 text-left font-semibold">Title</th>
                <th className="px-6 py-3 text-left font-semibold">Status</th>
                <th className="px-6 py-3 text-left font-semibold">Submitted</th>
                <th className="px-6 py-3 text-left font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-t border-primary/10">
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-40 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4"><div className="h-3 w-80 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-6 w-28 rounded-full bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-28 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-8 w-16 rounded bg-chocolate/10" /></td>
                  </tr>
                ))
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-chocolate/60">
                    No submissions found
                  </td>
                </tr>
              ) : (
                submissions.map((submission) => {
                  const studentName = submission.student || submission.authors?.[0] || 'Unknown Student'
                  return (
                    <tr key={submission.id} className="border-t border-primary/10">
                      <td className="px-6 py-4 whitespace-nowrap text-chocolate">
                        {studentName}
                      </td>
                      <td className="px-6 py-4 text-chocolate">
                        <div className="max-w-xs truncate" title={submission.title}>
                          {submission.title}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(submission.status)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-chocolate/70">
                        {submission.submittedAt}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          className="rounded-full border border-primary/20 px-4 py-2 text-xs hover:bg-accent"
                          onClick={() => handleViewSubmission(submission)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ReviewDrawer
        open={open}
        onClose={() => setOpen(false)}
        onApprove={() => setApproveConfirmOpen(true)}
        onReject={() => setRejectConfirmOpen(true)}
        elapsedSeconds={elapsedSeconds}
        isPaused={isTimerPaused}
        onViewDocument={async (url) => {
          try {
            console.log('🔍 View Document clicked with URL:', url);
            if (!url) {
              alert('No document URL provided.');
              return;
            }
            // Add user parameters to the URL
            const separator = url.includes('?') ? '&' : '?'
            const absolute = url.startsWith('http') ? `${url}${separator}user=${encodeURIComponent(getLibrarianName())}&role=librarian` : `http://127.0.0.1:8000${url}${separator}user=${encodeURIComponent(getLibrarianName())}&role=librarian`
            console.log('📄 Absolute URL:', absolute);
            const head = await fetch(absolute, { method: 'HEAD' })
            console.log('📡 HEAD response:', head.status, head.statusText);
            if (!head.ok) {
              const status = head.status
              const reason = head.statusText || 'Unknown error'
              alert(`Unable to open document. HTTP ${status} ${reason}`)
              return
            }
            console.log('✅ Setting PDF URL and showing viewer');
            // Memoize userName with timestamp when opening viewer to prevent continuous re-renders
            setPdfViewerUserName(getLibrarianName() + ' • ' + new Date().toLocaleString());
            setPdfUrl(absolute)
            setShowPdf(true)
          } catch (e: any) {
            console.error('❌ Error opening document:', e);
            alert(`Failed to open document: ${e?.message || e}`)
          }
        }}
        onViewExecutiveSummary={(thesisId) => {
          console.log('🔍 View Executive Summary clicked for thesis ID:', thesisId);
          // Memoize userName with timestamp when opening viewer to prevent continuous re-renders
          setExecutiveSummaryUserName(getLibrarianName() + ' • ' + new Date().toLocaleString());
          setExecutiveSummaryThesisId(thesisId);
          setShowExecutiveSummary(true);
        }}
        submission={selectedSubmission}
      />

      {showPdf && (
        <>
          {console.log('🎬 Rendering PDF viewer with URL:', pdfUrl)}
          <EnhancedPdfViewer
            pdfUrl={pdfUrl || 'https://mozilla.github.io/pdf.js/web/compressed.tracemonkey-pldi-09.pdf'}
            onClose={() => {
              console.log('🚪 Closing PDF viewer');
              setShowPdf(false);
              setPdfViewerUserName(''); // Clear memoized userName
              // Don't close the review modal, just close the PDF viewer
            }}
            title={selectedSubmission?.title || 'Document Viewer'}
            userRole="librarian"
            userName={pdfViewerUserName || getLibrarianName() + ' • ' + new Date().toLocaleString()}
            elapsedSeconds={elapsedSeconds}
            isPaused={isTimerPaused}
          />
        </>
      )}

      {showExecutiveSummary && executiveSummaryThesisId && (
        <>
          {console.log('🎬 Rendering Executive Summary viewer for thesis ID:', executiveSummaryThesisId)}
          <ExecutiveSummaryViewer
            thesisId={executiveSummaryThesisId}
            onClose={() => {
              console.log('🚪 Closing Executive Summary viewer');
              setShowExecutiveSummary(false);
              setExecutiveSummaryThesisId(null);
              setExecutiveSummaryUserName(''); // Clear memoized userName
              // Don't close the review modal, just close the executive summary viewer
            }}
            title={selectedSubmission?.title || 'Executive Summary'}
            userRole="librarian"
            userName={executiveSummaryUserName || getLibrarianName() + ' • ' + new Date().toLocaleString()}
            elapsedSeconds={elapsedSeconds}
            isPaused={isTimerPaused}
          />
        </>
      )}

      {approveConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-primary/10 text-primary text-4xl">!</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Approve Thesis?</p>
            <p className="mt-2 text-xs text-chocolate/70">Author(s) and details shown on the right will be recorded.</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={async () => {
                  if (!selectedSubmission) return; 
                  try {
                    stopTimer() // Stop timer when approving
                    // Send review start time for analytics
                    const reviewStartTimeISO = reviewStartTimeRef.current?.toISOString() || new Date().toISOString()
                    const res = await apiPost(`http://127.0.0.1:8000/api/theses/${selectedSubmission.id}/approve`, {
                      review_start_time: reviewStartTimeISO
                    })
                    if (!res.ok) throw new Error('Approve failed')
                    setApproveConfirmOpen(false); 
                    setApproveSuccessOpen(true); 
                    setReviewStartTime(null)
                    reviewStartTimeRef.current = null
                    fetchSubmissions()
                  } catch (e) {
                    alert('Failed to approve thesis')
                  }
                }}
              >
                Approve
              </button>
              <button
                className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => setApproveConfirmOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {approveSuccessOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-green-100 text-green-600 text-4xl">✓</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Thesis Approved</p>
            <p className="mt-1 text-xs text-chocolate/70">The thesis has been successfully approved.</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={() => { setApproveSuccessOpen(false); window.location.hash = '/librarian/certifications' }}
              >
                Generate Certificate
              </button>
              <button
                className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => setApproveSuccessOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[560px] max-w-[92vw] rounded-2xl bg-white p-8 shadow-soft text-center">
            <div className="mx-auto h-20 w-20 flex items-center justify-center rounded-full bg-primary/10 text-primary text-5xl">!</div>
            <p className="mt-4 text-base font-semibold text-chocolate">Reject Thesis?</p>
            <p className="mt-1 text-xs text-chocolate/70">Are you sure you want to reject this thesis? Please provide a reason for rejection.</p>
            <div className="mt-5 text-left">
              <label className="text-xs font-semibold text-chocolate">Reason for rejection (required)</label>
              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Type reason for rejection"
                className="mt-2 w-full rounded-md bg-accent-soft px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                className={`rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-soft ${rejectReason.trim() ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
                disabled={!rejectReason.trim()}
                onClick={async () => { 
                  if (!selectedSubmission) return; 
                  try {
                    stopTimer() // Stop timer when rejecting
                    // Send review start time for analytics
                    const reviewStartTimeISO = reviewStartTimeRef.current?.toISOString() || new Date().toISOString()
                    const res = await apiPost(`http://127.0.0.1:8000/api/theses/${selectedSubmission.id}/reject`, { 
                      reason: rejectReason,
                      review_start_time: reviewStartTimeISO
                    })
                    if (!res.ok) throw new Error('Reject failed')
                    setRejectConfirmOpen(false); 
                    setRejectSuccessOpen(true); 
                    setRejectReason('');
                    setReviewStartTime(null)
                    reviewStartTimeRef.current = null
                    fetchSubmissions()
                  } catch (e) {
                    alert('Failed to reject thesis')
                  }
                }}
              >
                Reject
              </button>
              <button
                className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => { setRejectConfirmOpen(false); setRejectReason(''); }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectSuccessOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-primary text-white text-3xl">✕</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Thesis Rejected</p>
            <div className="mt-6 flex items-center justify-center">
              <button
                className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => setRejectSuccessOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </LibrarianLayout>
  )
}


