import { useEffect, useMemo, useRef, useState } from 'react'
import AdminLayout from './AdminLayout'
import { apiGet } from '../../utils/api'
import { enhancedFetch } from '../../utils/enhancedFetch'

type UserType = 'authenticated' | 'guest'

interface LogItem {
  id: number
  date: string
  time: string
  user: string
  action: string
  description: string
  details: any
  severity: 'info' | 'warning' | 'error'
}

export default function SystemLogs({ route = '/admin/logs' }: { route?: string }) {
  const [userType, setUserType] = useState<'all' | UserType>('all')
  const [days, setDays] = useState<'all' | 7 | 14 | 30>(14)
  const [typeOpen, setTypeOpen] = useState(false)
  const [daysOpen, setDaysOpen] = useState(false)
  const [logs, setLogs] = useState<LogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const typeRef = useRef<HTMLDivElement | null>(null)
  const daysRef = useRef<HTMLDivElement | null>(null)

  const fetchLogs = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const params = new URLSearchParams()
      if (userType !== 'all') {
        params.append('user_type', userType)
      }
      if (days !== 'all') {
        params.append('days', days.toString())
      }
      params.append('page', currentPage.toString())
      params.append('page_size', pageSize.toString())
      
      const response = await apiGet(`http://localhost:8000/api/admin/system-logs?${params}`)
      if (!response.ok) {
        throw new Error('Failed to fetch user activity logs')
      }
      
      const data = await response.json()
      
      // Handle new API response format with pagination
      if (data.logs) {
        setLogs(data.logs)
        if (data.pagination) {
          setTotalPages(data.pagination.total_pages || 1)
        }
      } else {
        setLogs(data) // Fallback for old format
      }
    } catch (err) {
      console.error('Error fetching user activity logs:', err)
      setError('Failed to load user activity logs. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const clearLogs = async () => {
    if (!window.confirm('Are you sure you want to clear ALL activity logs? This action cannot be undone.')) {
      return
    }

    try {
      setLoading(true)
      setError(null)
      
      const response = await enhancedFetch('http://localhost:8000/api/admin/clear-logs', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-User': localStorage.getItem('auth') ? JSON.parse(localStorage.getItem('auth')!).fullName || JSON.parse(localStorage.getItem('auth')!).username : '',
          'X-User-Role': localStorage.getItem('auth') ? JSON.parse(localStorage.getItem('auth')!).role : '',
          'X-User-ID': localStorage.getItem('auth') ? JSON.parse(localStorage.getItem('auth')!).id.toString() : ''
        },
        body: JSON.stringify({ confirm: true })
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to clear logs')
      }
      
      const data = await response.json()
      alert(`Successfully cleared ${data.logs_cleared} activity logs`)
      
      // Refresh the logs
      await fetchLogs()
    } catch (err) {
      console.error('Error clearing logs:', err)
      setError(`Failed to clear logs: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setCurrentPage(1) // Reset to first page when filters change
    fetchLogs()
  }, [userType, days])

  useEffect(() => {
    fetchLogs()
  }, [currentPage])

  useEffect(() => {
    const onClickAway = (e: MouseEvent) => {
      const t = e.target as Node
      if (typeRef.current && !typeRef.current.contains(t) && daysRef.current && !daysRef.current.contains(t)) {
        setTypeOpen(false)
        setDaysOpen(false)
      }
    }
    document.addEventListener('click', onClickAway)
    return () => document.removeEventListener('click', onClickAway)
  }, [])

  const daysLabel = days === 'all' ? 'All Time' : `Last ${days} Days`

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">User Activity Logs</h1>
          <p className="mt-1 text-sm text-chocolate/70">Track user actions and activities in the system</p>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3">
          {/* Active filters indicator */}
          {(userType !== 'all' || days !== 14) && (
            <div className="flex items-center gap-2 text-sm text-chocolate/60">
              <span>Filters active:</span>
              {userType !== 'all' && (
                <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs">
                  {userType === 'authenticated' ? 'Authenticated Users' : 'Guest Users'}
                </span>
              )}
              {days !== 14 && (
                <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs">
                  {days === 'all' ? 'All Time' : `Last ${days} Days`}
                </span>
              )}
              <button
                onClick={() => { setUserType('all'); setDays(14); }}
                className="text-red-600 hover:text-red-800 text-xs underline"
              >
                Clear filters
              </button>
            </div>
          )}
          <button 
            onClick={clearLogs}
            disabled={loading}
            className="rounded-full border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Clearing...' : 'Clear All Logs'}
          </button>
          <div className="relative" ref={typeRef}>
            <button onClick={() => { setTypeOpen((v) => !v); setDaysOpen(false) }} className="rounded-full border border-primary/20 px-4 py-2 text-sm text-chocolate/80 hover:bg-accent">
              {userType === 'all' ? 'All Users' : 
               userType === 'authenticated' ? 'Authenticated Users' : 
               'Guest Users'} ▾
            </button>
            {typeOpen && (
              <div className="absolute right-0 mt-2 w-40 section-card p-1 bg-white z-50">
                {['all', 'authenticated', 'guest'].map((t) => (
                  <button
                    key={t}
                    className={`w-full text-left px-3 py-2 text-sm rounded ${userType === (t as any) ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft'}`}
                    onClick={() => { setUserType(t as any); setTypeOpen(false) }}
                  >
                    {t === 'all' ? 'All Users' : 
                     t === 'authenticated' ? 'Authenticated Users' : 
                     'Guest Users'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="relative" ref={daysRef}>
            <button onClick={() => { setDaysOpen((v) => !v); setTypeOpen(false) }} className="rounded-full border border-primary/20 px-4 py-2 text-sm text-chocolate/80 hover:bg-accent">{daysLabel} ▾</button>
            {daysOpen && (
              <div className="absolute right-0 mt-2 w-44 section-card p-1 bg-white z-50">
                {[7, 14, 30].map((d) => (
                  <button key={d} className={`w-full text-left px-3 py-2 text-sm rounded ${days === d ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft'}`} onClick={() => { setDays(d as any); setDaysOpen(false) }}>
                    Last {d} Days
                  </button>
                ))}
                <button className={`w-full text-left px-3 py-2 text-sm rounded ${days === 'all' ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft'}`} onClick={() => { setDays('all'); setDaysOpen(false) }}>All Time</button>
              </div>
            )}
          </div>
          <button 
            onClick={() => setDays('all')} 
            className={`rounded-full px-4 py-2 text-sm ${days === 'all' ? 'bg-red-600 text-white' : 'border border-primary/20 text-chocolate/80 hover:bg-accent'}`}
          >
            All Time
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
          <p className="text-sm text-red-600">{error}</p>
          <button 
            onClick={fetchLogs}
            className="mt-2 text-sm text-red-600 hover:text-red-800 underline"
          >
            Try Again
          </button>
        </div>
      )}

      <div className="mt-4 section-card p-0">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-sm table-auto min-w-max">
            <thead className="bg-accent/40 text-chocolate/80">
              <tr>
                <th className="px-6 py-3 text-left font-semibold">Date</th>
                <th className="px-6 py-3 text-left font-semibold">Time</th>
                <th className="px-6 py-3 text-left font-semibold">User</th>
                <th className="px-6 py-3 text-left font-semibold">Description</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-t border-primary/10">
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-24 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-16 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-20 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4"><div className="h-3 w-3/4 rounded bg-chocolate/10" /></td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-chocolate/60 text-sm">
                    {userType !== 'all' || days !== 14 ? 
                      `No user activity logs found for the selected filters. Try adjusting your filters or clearing them.` :
                      'No user activity logs found.'
                    }
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="border-t border-primary/10 hover:bg-accent/20">
                    <td className="px-6 py-4 whitespace-nowrap text-chocolate/80 text-xs">
                      {log.date}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-chocolate/80 text-xs">
                      {log.time}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-chocolate/80 text-xs">
                      {log.user}
                    </td>
                    <td className="px-6 py-4 text-chocolate/80 text-xs">
                      {log.description}
                      {log?.details && Object.keys(log.details).length > 0 && (
                        <details className="mt-1">
                          <summary className="text-chocolate/60 cursor-pointer hover:text-chocolate/80">
                            View details
                          </summary>
                          <pre className="mt-2 text-[10px] bg-gray-50 p-2 rounded overflow-x-auto">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </details>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        
        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-primary/10">
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 text-sm border border-primary/20 rounded hover:bg-accent/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-sm text-chocolate/60">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 text-sm border border-primary/20 rounded hover:bg-accent/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}


