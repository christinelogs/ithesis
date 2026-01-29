import { useEffect, useState, useMemo } from 'react'
import LibrarianLayout from './LibrarianLayout'
import { apiGet } from '../../utils/api'

type TrackingRow = {
  id: number
  student: string
  title: string
  trackingCode: string
  submittedAt: string
}

export default function TrackingCodes({ route = '/librarian/tracking-codes' }: { route?: string }) {
  const [rows, setRows] = useState<TrackingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(r =>
      r.student.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.trackingCode.toLowerCase().includes(q)
    )
  }, [rows, query])

  const fetchData = async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await apiGet('http://localhost:8000/api/dashboard/recent-submissions')
      if (!res.ok) throw new Error('Failed to fetch tracking codes')
      const data = await res.json()
      const mapped: TrackingRow[] = (data?.submissions || []).map((s: any) => ({
        id: s.id,
        student: (s.student || (Array.isArray(s.authors) ? s.authors[0] : '')) || 'Unknown',
        title: s.title || 'Untitled',
        trackingCode: s.trackingCode || '',
        submittedAt: s.submittedAt || ''
      }))
      setRows(mapped)
    } catch (e: any) {
      setError(e?.message || 'Failed to load tracking codes')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  return (
    <LibrarianLayout route={route}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Tracking Codes</h1>
          <p className="mt-1 text-sm text-chocolate/70">List of thesis submissions and their generated tracking codes.</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            aria-label="Search tracking codes"
            placeholder="Search by name, title, or code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full sm:w-72 rounded-md bg-accent-soft px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            onClick={fetchData}
            className="shrink-0 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4" role="alert">
          <div className="flex items-start gap-2">
            <svg className="h-5 w-5 text-red-500" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.257 3.099c.366-.446 1.12-.446 1.486 0l6.518 7.952c.36.439.036 1.099-.743 1.099H2.482c-.779 0-1.103-.66-.743-1.099l6.518-7.952z" clipRule="evenodd"/></svg>
            <div>
              <p className="text-sm text-red-800">{error}</p>
              <button onClick={fetchData} className="mt-2 text-sm text-red-600 hover:text-red-500 underline">Try again</button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 section-card p-0 overflow-x-auto">
        <table className="w-full text-sm table-auto min-w-[720px]" role="table">
          <thead className="bg-accent/40 text-chocolate/80">
            <tr>
              <th className="px-6 py-3 text-left font-semibold">Date</th>
              <th className="px-6 py-3 text-left font-semibold">Student</th>
              <th className="px-6 py-3 text-left font-semibold">Tracking Code</th>
              <th className="px-6 py-3 text-left font-semibold">Thesis Title</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-t border-primary/10">
                  <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-28 rounded bg-chocolate/10"/></td>
                  <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-48 rounded bg-chocolate/10"/></td>
                  <td className="px-6 py-4 whitespace-nowrap"><div className="h-6 w-36 rounded-full bg-chocolate/10"/></td>
                  <td className="px-6 py-4"><div className="h-3 w-96 rounded bg-chocolate/10"/></td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-chocolate/60">No tracking codes found</td>
              </tr>
            ) : (
              filtered.map(row => (
                <tr key={row.id} className="border-t border-primary/10">
                  <td className="px-6 py-4 whitespace-nowrap text-chocolate/70">{row.submittedAt}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-chocolate">{row.student}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs text-primary" aria-label={`Tracking code ${row.trackingCode}`}>{row.trackingCode}</span>
                  </td>
                  <td className="px-6 py-4 text-chocolate">
                    <div className="max-w-2xl truncate" title={row.title}>{row.title}</div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </LibrarianLayout>
  )
}


