import { useState, useEffect } from 'react'
import LibrarianLayout from './LibrarianLayout'

interface DeletedThesis {
  id: number
  title: string
  abstract: string
  keywords: string
  authors: string[]
  adviserName: string
  department: string
  departmentCode: string
  status: string
  submittedAt: string
  approvedAt: string | null
  trackingCode: string
  viewCount: number
  downloadCount: number
  submissionType: string
  deletedAt: string
  deletedBy: string
  deletedByName: string
}

export default function DeletedTheses({ route = '/librarian/deleted-theses' }: { route?: string }) {
  const [theses, setTheses] = useState<DeletedThesis[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [recoveringId, setRecoveringId] = useState<number | null>(null)
  const [showRecoverModal, setShowRecoverModal] = useState(false)
  const [selectedThesis, setSelectedThesis] = useState<DeletedThesis | null>(null)

  const fetchDeletedTheses = async (page: number = 1, query: string = '') => {
    setLoading(true)
    setError('')
    
    try {
      const auth = JSON.parse(localStorage.getItem('auth') || '{}')
      const librarianName = auth.fullName || auth.username || 'Librarian'
      const librarianId = auth.id || auth.userId || '1'

      const params = new URLSearchParams({
        page: page.toString(),
        page_size: '20',
      })
      
      if (query) {
        params.append('q', query)
      }

      const response = await fetch(`http://127.0.0.1:8000/api/theses/deleted?${params}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-User': librarianName,
          'X-User-Role': 'librarian',
          'X-User-ID': librarianId.toString()
        }
      })

      if (!response.ok) {
        if (response.status === 403) {
          setError('Unauthorized. Only librarians can view deleted theses.')
        } else {
          setError('Failed to load deleted theses. Please try again.')
        }
        setLoading(false)
        return
      }

      const data = await response.json()
      setTheses(data.results || [])
      setTotalPages(data.num_pages || 1)
      setCurrentPage(data.current_page || 1)
      setTotalCount(data.count || 0)
      
      // Check if there's a message about feature not being enabled
      if (data.message) {
        setError(data.message)
      }
    } catch (err) {
      console.error('Error fetching deleted theses:', err)
      setError('Network error. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDeletedTheses(1, searchQuery)
  }, [searchQuery])

  const handleRecover = async (thesis: DeletedThesis) => {
    setRecoveringId(thesis.id)
    setError('')

    try {
      const auth = JSON.parse(localStorage.getItem('auth') || '{}')
      const librarianName = auth.fullName || auth.username || 'Librarian'
      const librarianId = auth.id || auth.userId || '1'

      const response = await fetch(`http://127.0.0.1:8000/api/theses/${thesis.id}/recover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User': librarianName,
          'X-User-Role': 'librarian',
          'X-User-ID': librarianId.toString()
        }
      })

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setError(data?.error || 'Failed to recover thesis. Please try again.')
        setRecoveringId(null)
        return
      }

      // Success - show notification and refresh list
      const message = document.createElement('div')
      message.className = 'fixed top-4 right-4 z-[100] bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-2'
      message.innerHTML = `
        <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
        </svg>
        <span>Thesis "${thesis.title}" recovered successfully!</span>
      `
      document.body.appendChild(message)
      setTimeout(() => {
        message.style.transition = 'opacity 0.3s'
        message.style.opacity = '0'
        setTimeout(() => message.remove(), 300)
      }, 3000)

      setRecoveringId(null)
      setShowRecoverModal(false)
      setSelectedThesis(null)
      
      // Refresh the list
      fetchDeletedTheses(currentPage, searchQuery)
    } catch (err) {
      console.error('Error recovering thesis:', err)
      setError('Network error. Please check your connection and try again.')
      setRecoveringId(null)
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setCurrentPage(1)
    fetchDeletedTheses(1, searchQuery)
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A'
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <LibrarianLayout route={route}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-chocolate">Deleted Theses</h1>
            <p className="text-sm text-chocolate/70 mt-1">
              View and recover recently deleted theses
            </p>
          </div>
          <div className="text-sm text-chocolate/70">
            {totalCount > 0 && (
              <span>Total: {totalCount} deleted {totalCount === 1 ? 'thesis' : 'theses'}</span>
            )}
          </div>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="flex-1 relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, authors, keywords, tracking code..."
              className="w-full px-4 py-2.5 pl-10 border border-primary/20 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm"
            />
            <svg 
              className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-chocolate/40" 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 bg-primary text-white rounded-xl hover:bg-primary-dark transition-colors text-sm font-medium"
          >
            Search
          </button>
        </form>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        )}

        {/* Empty State */}
        {!loading && theses.length === 0 && !error && (
          <div className="text-center py-12 bg-accent/30 rounded-xl border border-primary/10">
            <svg 
              className="mx-auto h-12 w-12 text-chocolate/40 mb-4" 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            <p className="text-chocolate/70 text-sm">
              {searchQuery ? 'No deleted theses found matching your search.' : 'No deleted theses found.'}
            </p>
          </div>
        )}

        {/* Feature Not Enabled Message */}
        {error && error.includes('not yet enabled') && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <svg className="h-6 w-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-blue-900 mb-2">Feature Setup Required</h3>
                <p className="text-blue-800 mb-4">
                  The deleted theses recovery feature requires database setup. This is a one-time setup that enables the ability to recover accidentally deleted theses.
                </p>
                <div className="bg-white rounded-lg p-4 border border-blue-200">
                  <p className="text-sm font-medium text-blue-900 mb-2">To enable this feature, please contact your system administrator to run:</p>
                  <code className="block bg-blue-50 px-3 py-2 rounded text-sm text-blue-800 font-mono">
                    python manage.py migrate
                  </code>
                </div>
                <p className="text-sm text-blue-700 mt-4">
                  Once enabled, all future thesis deletions will be recoverable. Theses deleted before enabling this feature cannot be recovered.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Theses List */}
        {!loading && theses.length > 0 && (
          <div className="space-y-4">
            {theses.map((thesis) => (
              <div
                key={thesis.id}
                className="bg-white border border-primary/10 rounded-xl p-5 hover:shadow-md transition-shadow"
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <h3 className="text-lg font-semibold text-chocolate flex-1">
                        {thesis.title}
                      </h3>
                      <span className="px-2 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full whitespace-nowrap">
                        Deleted
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-chocolate/70 mb-3">
                      <div>
                        <span className="font-medium text-chocolate/80">Authors:</span>{' '}
                        {thesis.authors.length > 0 ? thesis.authors.join(', ') : 'N/A'}
                      </div>
                      <div>
                        <span className="font-medium text-chocolate/80">Department:</span>{' '}
                        {thesis.department}
                      </div>
                      <div>
                        <span className="font-medium text-chocolate/80">Tracking Code:</span>{' '}
                        <span className="font-mono">{thesis.trackingCode}</span>
                      </div>
                      <div>
                        <span className="font-medium text-chocolate/80">Status:</span>{' '}
                        <span className="capitalize">{thesis.status}</span>
                      </div>
                    </div>

                    {thesis.abstract && (
                      <p className="text-sm text-chocolate/70 mb-3 line-clamp-2">
                        {thesis.abstract}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-4 text-xs text-chocolate/60">
                      <div>
                        <span className="font-medium">Deleted:</span> {formatDate(thesis.deletedAt)}
                      </div>
                      <div>
                        <span className="font-medium">By:</span> {thesis.deletedByName}
                      </div>
                      {thesis.submittedAt && (
                        <div>
                          <span className="font-medium">Submitted:</span> {new Date(thesis.submittedAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 lg:w-auto w-full">
                    <button
                      onClick={() => {
                        setSelectedThesis(thesis)
                        setShowRecoverModal(true)
                      }}
                      disabled={recoveringId === thesis.id}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {recoveringId === thesis.id ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          <span>Recovering...</span>
                        </>
                      ) : (
                        <>
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                          </svg>
                          <span>Recover</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-center gap-2">
            <button
              onClick={() => {
                const newPage = currentPage - 1
                setCurrentPage(newPage)
                fetchDeletedTheses(newPage, searchQuery)
              }}
              disabled={currentPage === 1}
              className="px-4 py-2 border border-primary/20 rounded-lg hover:bg-accent/50 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="px-4 py-2 text-sm text-chocolate/70">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => {
                const newPage = currentPage + 1
                setCurrentPage(newPage)
                fetchDeletedTheses(newPage, searchQuery)
              }}
              disabled={currentPage === totalPages}
              className="px-4 py-2 border border-primary/20 rounded-lg hover:bg-accent/50 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Recover Confirmation Modal */}
      {showRecoverModal && selectedThesis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => {
          if (!recoveringId) {
            setShowRecoverModal(false)
            setSelectedThesis(null)
          }
        }}>
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-chocolate">Recover Thesis</h2>
            </div>

            <p className="text-sm text-chocolate/70 mb-4">
              Are you sure you want to recover this thesis? It will be restored to the repository and will be visible again.
            </p>

            <div className="bg-accent/30 rounded-lg p-4 mb-4">
              <p className="text-sm font-medium text-chocolate mb-1">Title:</p>
              <p className="text-sm text-chocolate/80">{selectedThesis.title}</p>
              <p className="text-xs text-chocolate/60 mt-2">
                Deleted on {formatDate(selectedThesis.deletedAt)} by {selectedThesis.deletedByName}
              </p>
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setShowRecoverModal(false)
                  setSelectedThesis(null)
                }}
                disabled={!!recoveringId}
                className="px-4 py-2 border border-gray-300 text-chocolate rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRecover(selectedThesis)}
                disabled={!!recoveringId}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {recoveringId === selectedThesis.id ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    <span>Recovering...</span>
                  </>
                ) : (
                  'Recover Thesis'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </LibrarianLayout>
  )
}

