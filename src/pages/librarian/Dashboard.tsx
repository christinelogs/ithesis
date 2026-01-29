import { useState, useEffect } from 'react'
import LibrarianLayout from './LibrarianLayout'

interface DashboardSummary {
  pendingReviews: number
  approvedThisWeek: number
  totalTheses: number
  uniqueUsers: number
}

interface Submission {
  id: number
  student: string
  title: string
  submittedAt: string
  department: string
  status: string
  trackingCode: string
  submissionType?: 'new' | 'resubmission'
}


function StatCard({ label, value, loading }: { label: string; value: number; loading: boolean }) {
  return (
    <div className="section-card p-4">
      <p className="text-xs text-chocolate/70">{label}</p>
      {loading ? (
        <div className="mt-2 h-6 w-24 rounded bg-chocolate/10" />
      ) : (
        <p className="mt-2 text-2xl font-bold text-chocolate">{value}</p>
      )}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="section-card p-4">
      <div className="h-4 w-32 rounded bg-chocolate/10 mb-2" />
      <div className="h-6 w-24 rounded bg-chocolate/10" />
    </div>
  )
}

export default function Dashboard({ route = '/librarian' }: { route?: string }) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDashboardData = async (useCache = false) => {
    try {
      setLoading(true)
      setError(null)

      // Check cache first if requested
      if (useCache) {
        const cacheKey = 'dashboard_cache'
        const cached = sessionStorage.getItem(cacheKey)
        if (cached) {
          try {
            const cachedData = JSON.parse(cached)
            const cacheTime = cachedData.timestamp || 0
            const now = Date.now()
            // Use cache if less than 30 seconds old
            if (now - cacheTime < 30000) {
              setSummary(cachedData.summary)
              setSubmissions(cachedData.submissions)
              setLoading(false)
              return
            }
          } catch (e) {
            // Cache invalid, fetch fresh data
          }
        }
      }

      // Fetch dashboard data
      const [summaryRes, submissionsRes] = await Promise.all([
        fetch('http://localhost:8000/api/dashboard/summary', {
          cache: 'default',
        }),
        fetch('http://localhost:8000/api/dashboard/recent-submissions', {
          cache: 'default',
        })
      ])

      if (!summaryRes.ok || !submissionsRes.ok) {
        // Don't throw error on rate limit, just use cached data if available
        if (summaryRes.status === 429 || submissionsRes.status === 429) {
          const cacheKey = 'dashboard_cache'
          const cached = sessionStorage.getItem(cacheKey)
          if (cached) {
            try {
              const cachedData = JSON.parse(cached)
              setSummary(cachedData.summary)
              setSubmissions(cachedData.submissions)
              setLoading(false)
              return
            } catch (e) {
              // Cache invalid
            }
          }
        }
        throw new Error('Failed to fetch dashboard data')
      }

      const [summaryData, submissionsData] = await Promise.all([
        summaryRes.json(),
        submissionsRes.json()
      ])

      setSummary(summaryData)
      setSubmissions(submissionsData.submissions)
      
      // Cache the data
      try {
        sessionStorage.setItem('dashboard_cache', JSON.stringify({
          summary: summaryData,
          submissions: submissionsData.submissions,
          timestamp: Date.now()
        }))
      } catch (e) {
        // Ignore storage errors
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err)
      setError('Failed to load dashboard data. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboardData(true) // Try cache first
    
    // Auto-refresh every 60 seconds (reduced from 30)
    const interval = setInterval(() => fetchDashboardData(false), 60000)
    return () => clearInterval(interval)
  }, [])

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


  return (
    <LibrarianLayout route={route}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Librarian Dashboard</h1>
          <p className="mt-1 text-sm text-chocolate/70">Overview of repository activity and quick actions.</p>
        </div>
        <div className="flex items-center gap-2">
          <a href="#/librarian/review" className="rounded-full bg-primary text-white px-4 py-2 text-sm font-semibold hover:bg-primary-dark">Review Submissions</a>
          <a href="#/librarian/certifications" className="rounded-full border border-primary/20 px-4 py-2 text-sm font-semibold text-primary hover:bg-accent">Certificates & Forms</a>
        </div>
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
                onClick={fetchDashboardData}
                className="mt-2 text-sm text-red-600 hover:text-red-500 underline"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard 
          label="Pending Reviews" 
          value={summary?.pendingReviews || 0} 
          loading={loading} 
        />
        <StatCard 
          label="Approved This Week" 
          value={summary?.approvedThisWeek || 0} 
          loading={loading} 
        />
        <StatCard 
          label="Total Theses" 
          value={summary?.totalTheses || 0} 
          loading={loading} 
        />
        <StatCard 
          label="Unique Users (30d)" 
          value={summary?.uniqueUsers || 0} 
          loading={loading} 
        />
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-4 section-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-chocolate">Recent Submissions</h2>
            <a href="#/librarian/review" className="text-xs text-primary hover:underline">View All</a>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full table-fixed text-sm">
              <thead className="bg-accent/40 text-chocolate/80">
                <tr>
                  <th className="w-[22%] px-4 py-2 text-left font-semibold">Student</th>
                  <th className="w-[46%] px-4 py-2 text-left font-semibold">Title</th>
                  <th className="w-[14%] px-4 py-2 text-center font-semibold">Submitted</th>
                  <th className="w-[10%] px-4 py-2 text-center font-semibold">Status</th>
                  <th className="w-[8%] px-4 py-2 text-center font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-t border-primary/10">
                      <td className="px-4 py-3 align-middle"><div className="h-3 w-40 rounded bg-chocolate/10" /></td>
                      <td className="px-4 py-3 align-middle"><div className="h-3 w-72 rounded bg-chocolate/10" /></td>
                      <td className="px-4 py-3 align-middle"><div className="mx-auto h-3 w-24 rounded bg-chocolate/10" /></td>
                      <td className="px-4 py-3 align-middle"><div className="mx-auto h-6 w-16 rounded bg-chocolate/10" /></td>
                      <td className="px-4 py-3 align-middle"><div className="mx-auto h-6 w-12 rounded bg-chocolate/10" /></td>
                    </tr>
                  ))
                ) : submissions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-chocolate/60">
                      No recent submissions
                    </td>
                  </tr>
                ) : (
                  submissions.map((submission) => (
                    <tr key={submission.id} className="border-t border-primary/10 hover:bg-accent/20">
                      <td className="px-4 py-3 align-middle text-chocolate truncate">{submission.student}</td>
                      <td className="px-4 py-3 align-middle text-chocolate">
                        <div className="min-w-0">
                          <div className="leading-snug break-words">
                            {submission.title}
                          </div>
                          {submission.submissionType && (
                            <div className="mt-1">
                              <span className="inline-flex items-center rounded bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                                {submission.submissionType === 'resubmission' ? 'Resubmission' : 'New'}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle text-center text-chocolate/70 whitespace-nowrap">{submission.submittedAt}</td>
                      <td className="px-4 py-3 align-middle text-center">{getStatusBadge(submission.status)}</td>
                      <td className="px-4 py-3 align-middle text-center">
                        <a
                          href="#/librarian/review"
                          className="inline-flex items-center justify-center rounded-full border border-primary/20 px-3 py-1.5 text-xs hover:bg-accent"
                        >
                          Open
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </LibrarianLayout>
  )
}


