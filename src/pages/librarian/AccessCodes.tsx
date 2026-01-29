import { useEffect, useMemo, useRef, useState } from 'react'
import LibrarianLayout from './LibrarianLayout'
import { apiGet, apiPost, apiDelete } from '../../utils/api'

type CodeStatus = 'unused' | 'used' | 'expired'

type AccessCode = {
  id: string
  code: string
  status: CodeStatus
  usedBy?: string
  date: string
}

// Local code generator removed (server generates real codes)

// Removed mock row generator to avoid showing non-existent server data

// Remove mock fallback to avoid confusing users with non-existent codes

export default function AccessCodes({ route = '/librarian/access-codes' }: { route?: string }) {
  const [codes, setCodes] = useState<AccessCode[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [numPages, setNumPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string>('')
  const [batchSize, setBatchSize] = useState<number>(() => {
    const saved = localStorage.getItem('ac_batchSize')
    return saved ? Number(saved) : 10
  })
  const [statusFilter, setStatusFilter] = useState<'all' | CodeStatus>(() => {
    const saved = localStorage.getItem('ac_statusFilter') as any
    return saved === 'unused' || saved === 'used' || saved === 'expired' ? saved : 'all'
  })
  const [newCodes, setNewCodes] = useState<string[] | null>(null)
  const liveRefreshRef = useRef<number | null>(null)

  useEffect(() => {
    // persist preferences
    localStorage.setItem('ac_batchSize', String(batchSize))
  }, [batchSize])

  useEffect(() => {
    // persist preferences
    localStorage.setItem('ac_statusFilter', statusFilter)
  }, [statusFilter])

  useEffect(() => {
    // Load from backend with pagination
    console.log('[AccessCodes] Loading data...', { page, statusFilter });
    const params = new URLSearchParams()
    if (statusFilter !== 'all') params.append('status', statusFilter)
    params.append('page', String(page))
    params.append('page_size', '10')
    setLoading(true)
    setLoadError('')
    console.log('[AccessCodes] API URL:', `/librarian/access-codes?${params}`);
    apiGet(`/librarian/access-codes?${params}`)
      .then(async r => {
        if (r.ok) {
          return r.json()
        } else {
          // Parse error message from backend
          const errorData = await r.json().catch(() => ({}))
          const errorMsg = errorData.error || `Server error: ${r.status} ${r.statusText}`
          setLoadError(errorMsg)
          console.error('Access codes API error:', errorMsg, errorData)
          return null
        }
      })
      .then((data)=> {
        if (data && Array.isArray(data.results)) {
          setCodes(data.results)
          setTotal(data.count || 0)
          setNumPages(data.num_pages || 1)
        } else if (!data) {
          setCodes([])
        }
      })
      .catch((err)=> { 
        setCodes([])
        const errorMsg = err.message || 'Failed to load access codes'
        setLoadError(errorMsg)
        console.error('Access codes fetch error:', err)
      })
      .finally(()=> setLoading(false))
  }, [statusFilter, page])

  // Live auto-refresh every 10 seconds
  useEffect(() => {
    if (liveRefreshRef.current) window.clearInterval(liveRefreshRef.current)
    liveRefreshRef.current = window.setInterval(() => {
      const params = new URLSearchParams()
      if (statusFilter !== 'all') params.append('status', statusFilter)
      params.append('page', String(page))
      params.append('page_size', '10')
      apiGet(`/librarian/access-codes?${params}`)
        .then(async r => {
          if (r.ok) {
            return r.json()
          } else {
            const errorData = await r.json().catch(() => ({}))
            console.error('Auto-refresh error:', errorData.error || r.statusText)
            return null
          }
        })
        .then((data)=> {
          if (data && Array.isArray(data.results)) {
            setCodes(data.results)
            setTotal(data.count || 0)
            setNumPages(data.num_pages || 1)
          }
        })
        .catch((err)=>{
          console.error('Auto-refresh fetch error:', err)
        })
    }, 10000)
    return () => {
      if (liveRefreshRef.current) window.clearInterval(liveRefreshRef.current)
    }
  }, [statusFilter, page])

  const filtered = useMemo(() => codes, [codes])

  const statusBadge = (status: CodeStatus) => {
    const map = {
      unused: 'bg-green-100 text-green-800',
      used: 'bg-primary/10 text-primary',
      expired: 'bg-gray-200 text-gray-600',
    } as const
    const label = status === 'unused' ? 'Unused' : status === 'used' ? 'Used' : 'Expired'
    return <span className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${map[status]}`}>{label}</span>
  }

  const handleGenerate = async () => {
    try {
      const res = await apiPost('/librarian/access-codes/generate', { count: batchSize })
      if (res.ok) {
        const genData = await res.json().catch(()=>({created:[]}))
        const createdCodes = Array.isArray(genData?.created) ? genData.created.map((c:any)=>c.code) : []
        if (createdCodes.length) setNewCodes(createdCodes)
        // Force immediate reload of the codes list
        const params = new URLSearchParams()
        if (statusFilter !== 'all') params.append('status', statusFilter)
        params.append('page', '1')
        params.append('page_size', '10')
        
        const refreshRes = await apiGet(`/librarian/access-codes?${params}`)
        if (refreshRes.ok) {
          const data = await refreshRes.json()
          if (data && Array.isArray(data.results)) {
            setCodes(data.results)
            setTotal(data.count || 0)
            setNumPages(data.num_pages || 1)
            setPage(1)
          }
        }
        return
      }
      const data = await res.json().catch(()=>({}))
      alert(data?.error || 'Failed to generate codes')
    } catch (e) {
      alert('Network error while generating codes')
    }
  }

  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to clear all access codes? This action cannot be undone.')) {
      return
    }
    
    try {
      const res = await apiDelete('/librarian/access-codes/clear')
      if (res.ok) {
        // Force immediate reload of the codes list
        const params = new URLSearchParams()
        if (statusFilter !== 'all') params.append('status', statusFilter)
        params.append('page', '1')
        params.append('page_size', '10')
        
        const refreshRes = await apiGet(`/librarian/access-codes?${params}`)
        if (refreshRes.ok) {
          const data = await refreshRes.json()
          if (data && Array.isArray(data.results)) {
            setCodes(data.results)
            setTotal(data.count || 0)
            setNumPages(data.num_pages || 1)
            setPage(1)
          }
        }
        alert('All access codes have been cleared successfully.')
        return
      }
      const data = await res.json().catch(()=>({}))
      alert(data?.error || 'Failed to clear access codes')
    } catch (err) {
      console.error('Error clearing codes:', err)
      alert('Network error')
    }
  }

  return (
    <LibrarianLayout route={route}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Access Code Management</h1>
          <p className="mt-1 text-sm text-chocolate/70">Assess and provide feedback on thesis submissions from your devices</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-chocolate/70">Batch Size</span>
            <select
              className="rounded-md border border-primary/20 bg-white px-2 py-1 text-sm"
              value={batchSize}
              onChange={(e)=>setBatchSize(Number(e.target.value))}
            >
              {[5,10,20,50].map(n=> <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              onClick={handleClearAll}
            >Clear All Codes</button>
            <button
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
              onClick={handleGenerate}
            >Generate New Codes</button>
          </div>
        </div>
      </div>

      <div className="mt-4 section-card p-0 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="text-xs text-red-600">{loadError}</div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-chocolate/60">Status</span>
            <select
              className="rounded-md border border-primary/20 bg-white px-2 py-1"
              value={statusFilter}
              onChange={(e)=>{ setStatusFilter(e.target.value as any); setPage(1); }}
            >
              <option value="all">All</option>
              <option value="unused">Unused</option>
              <option value="used">Used</option>
              <option value="expired">Expired</option>
            </select>
            <button
              className="rounded-full border border-primary/20 px-3 py-1 hover:bg-accent"
              onClick={()=>{
                const params = new URLSearchParams()
                if (statusFilter !== 'all') params.append('status', statusFilter)
                params.append('page', String(page))
                params.append('page_size', '10')
                setLoading(true)
                setLoadError('')
                apiGet(`/librarian/access-codes?${params}`)
                  .then(async r => {
                    if (r.ok) {
                      return r.json()
                    } else {
                      const errorData = await r.json().catch(() => ({}))
                      const errorMsg = errorData.error || `Server error: ${r.status} ${r.statusText}`
                      setLoadError(errorMsg)
                      console.error('Refresh error:', errorMsg, errorData)
                      return null
                    }
                  })
                  .then((data)=> {
                    if (data && Array.isArray(data.results)) {
                      setCodes(data.results)
                      setTotal(data.count || 0)
                      setNumPages(data.num_pages || 1)
                    }
                  })
                  .catch((err)=>{
                    const errorMsg = err.message || 'Failed to refresh'
                    setLoadError(errorMsg)
                    console.error('Refresh fetch error:', err)
                  })
                  .finally(()=> setLoading(false))
              }}
            >
              Refresh
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-accent/40 text-chocolate/80">
              <tr>
                <th className="px-6 py-3 text-left font-semibold">Code</th>
                <th className="px-6 py-3 text-left font-semibold">Status</th>
                <th className="px-6 py-3 text-left font-semibold">Used By</th>
                <th className="px-6 py-3 text-left font-semibold">Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-6 py-6 text-center text-chocolate/60" colSpan={4}>Loading…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td className="px-6 py-6 text-center text-chocolate/60" colSpan={4}>No access codes found</td></tr>
              ) : filtered.map((row)=> (
                <tr key={row.id} className="border-t border-primary/10">
                  <td className="px-6 py-4 whitespace-nowrap text-chocolate">{row.code}</td>
                  <td className="px-6 py-4 whitespace-nowrap">{statusBadge(row.status)}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-chocolate/80">{row.usedBy || '-'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-chocolate/70">{row.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 text-xs text-chocolate/70">
          <div>Page {page} of {numPages} ({total} total)</div>
          <div className="flex items-center gap-2">
            <button disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))} className={`rounded-full border px-3 py-1 ${page<=1?'opacity-50 cursor-not-allowed':'hover:bg-accent'}`}>Prev</button>
            <button disabled={page>=numPages} onClick={()=>setPage(p=>Math.min(numPages,p+1))} className={`rounded-full border px-3 py-1 ${page>=numPages?'opacity-50 cursor-not-allowed':'hover:bg-accent'}`}>Next</button>
          </div>
        </div>
      </div>

      {/* Modal to show newly generated codes */}
      {newCodes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
            <h3 className="text-lg font-semibold text-chocolate">New Access Codes</h3>
            <p className="mt-1 text-sm text-chocolate/70">Provide these codes to students for upload access.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {newCodes.map((c, i)=> (
                <div key={i} className="flex items-center justify-between rounded-md border border-primary/20 px-3 py-2 text-sm">
                  <span className="font-mono tracking-wide">{c}</span>
                  <button
                    onClick={() => navigator.clipboard.writeText(c)}
                    className="text-primary hover:underline text-xs"
                  >
                    Copy
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className="rounded-full border border-primary px-4 py-2 text-sm text-primary hover:bg-accent" onClick={()=>setNewCodes(null)}>Close</button>
              <button
                className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={()=>{
                  navigator.clipboard.writeText(newCodes.join(', '))
                }}
              >
                Copy All
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 section-card p-4">
        <p className="text-sm font-semibold text-chocolate">Notes</p>
        <ul className="mt-2 list-disc pl-6 text-xs text-chocolate/70 space-y-1">
          <li>Each code is single-use.</li>
          <li>Expired codes cannot be used.</li>
          <li>Batch generation creates multiple unique codes.</li>
        </ul>
      </div>
    </LibrarianLayout>
  )
}


