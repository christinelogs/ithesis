import { useState, useEffect, useMemo, useRef } from 'react'
import AdminLayout from './AdminLayout'

interface ErrorLog {
  id: number
  date: string
  time: string
  user: string
  action: string
  description: string
  details: any
  severity: 'error' | 'warning' | 'info'
}

export default function ErrorLogs({ route = '/admin/error-logs' }: { route?: string }) {
  const [logs, setLogs] = useState<ErrorLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [days, setDays] = useState('14')
  const [filterOpen, setFilterOpen] = useState(false)
  const [daysOpen, setDaysOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const filterRef = useRef<HTMLDivElement | null>(null)
  const daysRef = useRef<HTMLDivElement | null>(null)

  const fetchErrorLogs = async () => {
    try {
      setLoading(true)
      setError('')
      
      const auth = localStorage.getItem('auth')
      if (!auth) {
        setError('Not authenticated')
        return
      }

      const authData = JSON.parse(auth)
      const params = new URLSearchParams({
        days: days,
        page: currentPage.toString(),
        page_size: pageSize.toString()
      })
      
      const response = await fetch(`http://127.0.0.1:8000/api/admin/error-logs?${params}`, {
        headers: {
          'Authorization': `Bearer ${authData.token}`,
          'X-User': authData.username,
          'X-User-Role': authData.role,
          'X-User-Id': authData.id.toString(),
        }
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      const data = await response.json()
      // Handle new API response format with pagination
      let logs = data.logs || data // Handle both new and old formats
      
      // Filter to only show error logs
      const errorLogs = logs.filter((log: ErrorLog) => 
        log.action.includes('ERROR') || log.severity === 'error'
      )
      
      // Handle pagination from API response
      if (data.pagination) {
        setTotalPages(data.pagination.total_pages || 1)
      } else {
        // Fallback for old format
        const totalItems = errorLogs.length
        const totalPages = Math.ceil(totalItems / pageSize)
        setTotalPages(totalPages)
      }
      
      // Apply client-side pagination for now (since backend doesn't support it yet)
      const startIndex = (currentPage - 1) * pageSize
      const endIndex = startIndex + pageSize
      const paginatedLogs = errorLogs.slice(startIndex, endIndex)
      
      setLogs(paginatedLogs)
    } catch (err: any) {
      setError(err.message || 'Failed to fetch error logs')
      console.error('Error fetching logs:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchErrorLogs()
  }, [days, currentPage, pageSize])

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [days, filter])

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setFilterOpen(false)
      }
      if (daysRef.current && !daysRef.current.contains(event.target as Node)) {
        setDaysOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const filterLabel = filter === 'all' ? 'All Severity' : filter.charAt(0).toUpperCase() + filter.slice(1)
  const daysLabel = days === 'all' ? 'All Time' : `Last ${days} Days`



  const filteredLogs = logs.filter(log => {
    if (filter === 'all') return true
    return log.severity === filter
  })

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-chocolate">Error Logs</h1>
          <p className="text-sm text-chocolate/70 mt-1">
            Monitor system errors, API failures, and validation issues
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative" ref={filterRef}>
            <button 
              onClick={() => { setFilterOpen((v) => !v); setDaysOpen(false) }} 
              className="rounded-full border border-primary/20 px-4 py-2 text-sm text-chocolate/80 hover:bg-accent"
            >
              {filterLabel} ▾
            </button>
            {filterOpen && (
              <div className="absolute right-0 mt-2 w-44 section-card p-1 bg-white z-50">
                {['all', 'error', 'warning', 'info'].map((f) => (
                  <button 
                    key={f} 
                    className={`w-full text-left px-3 py-2 text-sm rounded ${filter === f ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft'}`} 
                    onClick={() => { setFilter(f as any); setFilterOpen(false) }}
                  >
                    {f === 'all' ? 'All Severity' : f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="relative" ref={daysRef}>
            <button 
              onClick={() => { setDaysOpen((v) => !v); setFilterOpen(false) }} 
              className="rounded-full border border-primary/20 px-4 py-2 text-sm text-chocolate/80 hover:bg-accent"
            >
              {daysLabel} ▾
            </button>
            {daysOpen && (
              <div className="absolute right-0 mt-2 w-44 section-card p-1 bg-white z-50">
                {[7, 14, 30].map((d) => (
                  <button 
                    key={d} 
                    className={`w-full text-left px-3 py-2 text-sm rounded ${days === d ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft'}`} 
                    onClick={() => { setDays(d as any); setDaysOpen(false) }}
                  >
                    Last {d} Days
                  </button>
                ))}
                <button 
                  className={`w-full text-left px-3 py-2 text-sm rounded ${days === 'all' ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft'}`} 
                  onClick={() => { setDays('all'); setDaysOpen(false) }}
                >
                  All Time
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
          <p className="text-sm text-red-600">{error}</p>
          <button 
            onClick={fetchErrorLogs}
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
                <th className="px-6 py-3 text-left font-semibold">Severity</th>
                <th className="px-6 py-3 text-left font-semibold">Date & Time</th>
                <th className="px-6 py-3 text-left font-semibold">User/Source</th>
                <th className="px-6 py-3 text-left font-semibold">Action</th>
                <th className="px-6 py-3 text-left font-semibold">Description</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-t border-primary/10">
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-16 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-24 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-20 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-16 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4"><div className="h-3 w-3/4 rounded bg-chocolate/10" /></td>
                  </tr>
                ))
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-chocolate/60 text-sm">
                    No error logs found for the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="border-t border-primary/10 hover:bg-accent/20">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        log.severity === 'error' ? 'text-red-600 bg-red-50' :
                        log.severity === 'warning' ? 'text-yellow-600 bg-yellow-50' :
                        'text-blue-600 bg-blue-50'
                      }`}>
                        {log.severity.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-chocolate/80 text-xs">
                      <div>
                        <div className="font-medium">{log.date}</div>
                        <div className="text-chocolate/60">{log.time}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-chocolate/80 text-xs">
                      {log.user}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-chocolate/80 text-xs">
                      <span className="font-mono bg-gray-100 px-2 py-1 rounded text-[10px]">
                        {log.action}
                      </span>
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
            <div className="flex items-center gap-2">
              <span className="text-sm text-chocolate/70">Show</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="px-2 py-1 text-sm border border-primary/20 rounded focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span className="text-sm text-chocolate/70">per page</span>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="px-3 py-1 text-sm border border-primary/20 rounded hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                First
              </button>
              <button
                onClick={() => setCurrentPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-3 py-1 text-sm border border-primary/20 rounded hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              
              <span className="px-3 py-1 text-sm text-chocolate/80">
                Page {currentPage} of {totalPages}
              </span>
              
              <button
                onClick={() => setCurrentPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-3 py-1 text-sm border border-primary/20 rounded hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="px-3 py-1 text-sm border border-primary/20 rounded hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
