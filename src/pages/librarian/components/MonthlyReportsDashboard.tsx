import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, buildApiUrl } from '../../../utils/api'
import { Chart, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import { Bar } from 'react-chartjs-2'

Chart.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend)

type DailyRow = { department: string; daily_counts: number[]; subtotal: number }

interface UsageSummary {
  male_users?: number
  female_users?: number
  male_requestors?: number
  female_requestors?: number
  total_unique_users?: number
  total_requests?: number
}

interface ThesisUsage {
  year: number
  month: number
  month_name: string
  daily_data: DailyRow[]
  course_breakdown?: Array<{ course: string; display_name: string; user_count: number }>
  summary: UsageSummary
}

interface CertificateRequests {
  year: number
  month: number
  month_name: string
  daily_data: DailyRow[]
  summary: {
    male_requestors: number
    female_requestors: number
    total_requests: number
    delivered_on_time: number
    unserved: number
  }
}

interface RequestorDistribution {
  year: number
  month: number
  month_name: string
  total_submissions: number
  course_breakdown: Array<{ course: string; count: number }>
  summary: {
    total_submissions: number
    delivered_on_time: number
    delivered_over_time: number
    unserved: number
  }
}

interface DashboardPayload {
  thesisUsage: ThesisUsage
  certificateRequests: CertificateRequests
  requestorDistribution: RequestorDistribution
  anomalies?: Array<{ day: number; value: number; mean: number; std: number; zScore: number; type: 'spike' | 'dip' }>
  insights?: Array<{ title: string; detail: string }>
  lastUpdated: string
}

type ReportType = 'thesis-usage' | 'certificate-requests' | 'thesis-submissions'

export default function MonthlyReportsDashboard() {
  const now = new Date()
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState<DashboardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [realtime, setRealtime] = useState(true)
  const abortRef = useRef<AbortController | null>(null)
  const intervalRef = useRef<number | null>(null)
  const [exportTarget, setExportTarget] = useState<ReportType>('thesis-usage')

  const stopPolling = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  const cleanupAbort = () => {
    try {
      abortRef.current?.abort()
    } catch {}
    abortRef.current = null
  }

  const fetchAll = useCallback(async () => {
    cleanupAbort()
    const controller = new AbortController()
    abortRef.current = controller
    try {
      setLoading(true)
      setError(null)
      // Try unified dashboard first (use authenticated request)
      const aggUrl = buildApiUrl(`/analytics/monthly-dashboard?year=${selectedYear}&month=${selectedMonth}`)
      const aggRes = await apiGet(aggUrl)
      if (aggRes.ok) {
        const payload = (await aggRes.json()) as DashboardPayload
        setData(payload)
        return
      }
      // Fallback: fetch three endpoints in parallel
      const base = '/analytics'
      const [usageRes, certRes, reqRes] = await Promise.all([
        apiGet(`${base}/thesis-usage-monthly?year=${selectedYear}&month=${selectedMonth}`),
        apiGet(`${base}/certificate-requests-monthly?year=${selectedYear}&month=${selectedMonth}`),
        apiGet(`${base}/thesis-submissions-monthly?year=${selectedYear}&month=${selectedMonth}`)
      ])
      const [usage, cert, req] = await Promise.all([usageRes.json(), certRes.json(), reqRes.json()])
      const payload: DashboardPayload = {
        thesisUsage: usage,
        certificateRequests: cert,
        requestorDistribution: req,
        anomalies: computeAnomalies(usage?.daily_data || []),
        insights: computeInsights(usage, req),
        lastUpdated: new Date().toISOString()
      }
      setData(payload)
    } catch (err: any) {
      if (err?.name === 'AbortError') return
      setError('Failed to load monthly reports. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [selectedYear, selectedMonth])

  useEffect(() => {
    fetchAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchAll])

  // Real-time polling with visibility awareness
  useEffect(() => {
    stopPolling()
    if (!realtime) return
    const start = () => {
      if (intervalRef.current) return
      intervalRef.current = window.setInterval(() => {
        fetchAll()
      }, 30000)
    }
    const onVisibility = () => {
      if (document.hidden) {
        stopPolling()
      } else {
        fetchAll()
        start()
      }
    }
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      stopPolling()
      cleanupAbort()
    }
  }, [realtime, fetchAll])

  // Normalize incoming payload and create safe views for all three report blocks
  const rawData: any = (data && typeof data === 'object') ? data : {}
  const usageRaw: any = rawData.thesisUsage || {}
  const requestsRaw: any = rawData.certificateRequests || {}
  const requestorRaw: any = rawData.requestorDistribution || {}

  const safeUsage: ThesisUsage = useMemo(() => {
    const monthName = usageRaw?.month_name || new Date(selectedYear, selectedMonth - 1).toLocaleString('default', { month: 'long' }).toUpperCase()
    return {
      year: usageRaw?.year ?? selectedYear,
      month: usageRaw?.month ?? selectedMonth,
      month_name: monthName,
      daily_data: Array.isArray(usageRaw?.daily_data) ? usageRaw.daily_data : [],
      course_breakdown: Array.isArray(usageRaw?.course_breakdown) ? usageRaw.course_breakdown : [],
      summary: {
        male_users: usageRaw?.summary?.male_users ?? usageRaw?.summary?.male_requestors ?? 0,
        female_users: usageRaw?.summary?.female_users ?? usageRaw?.summary?.female_requestors ?? 0,
        total_unique_users: usageRaw?.summary?.total_unique_users ?? usageRaw?.summary?.total_requests ?? 0,
        total_requests: usageRaw?.summary?.total_requests ?? usageRaw?.summary?.total_unique_users ?? 0
      }
    }
  }, [usageRaw, selectedYear, selectedMonth])

  const safeRequests: CertificateRequests = useMemo(() => {
    const monthName = requestsRaw?.month_name || new Date(selectedYear, selectedMonth - 1).toLocaleString('default', { month: 'long' }).toUpperCase()
    return {
      year: requestsRaw?.year ?? selectedYear,
      month: requestsRaw?.month ?? selectedMonth,
      month_name: monthName,
      daily_data: Array.isArray(requestsRaw?.daily_data) ? requestsRaw.daily_data : [],
      summary: {
        male_requestors: requestsRaw?.summary?.male_requestors ?? 0,
        female_requestors: requestsRaw?.summary?.female_requestors ?? 0,
        total_requests: requestsRaw?.summary?.total_requests ?? 0,
        delivered_on_time: requestsRaw?.summary?.delivered_on_time ?? 0,
        unserved: requestsRaw?.summary?.unserved ?? 0
      }
    }
  }, [requestsRaw, selectedYear, selectedMonth])

  const safeRequestor: RequestorDistribution = useMemo(() => {
    const monthName = requestorRaw?.month_name || new Date(selectedYear, selectedMonth - 1).toLocaleString('default', { month: 'long' }).toUpperCase()
    return {
      year: requestorRaw?.year ?? selectedYear,
      month: requestorRaw?.month ?? selectedMonth,
      month_name: monthName,
      total_submissions: requestorRaw?.total_submissions || 0,
      course_breakdown: Array.isArray(requestorRaw?.course_breakdown) ? requestorRaw.course_breakdown : [],
      summary: {
        total_submissions: requestorRaw?.summary?.total_submissions || 0,
        delivered_on_time: requestorRaw?.summary?.delivered_on_time || 0,
        delivered_over_time: requestorRaw?.summary?.delivered_over_time || 0,
        unserved: requestorRaw?.summary?.unserved || 0
      }
    }
  }, [requestorRaw, selectedYear, selectedMonth])

  const daysInMonth = useMemo(() => {
    const first = safeUsage.daily_data?.[0]
    if (!first?.daily_counts?.length) return 31
    return first.daily_counts.length
  }, [safeUsage])

  const exportUrl = (format: 'pdf' | 'csv' | 'xlsx') => {
    const path =
      format === 'pdf'
        ? '/analytics/export-monthly-pdf'
        : format === 'csv'
        ? '/analytics/export-monthly-csv'
        : '/analytics/export-monthly-xlsx'
    return `${buildApiUrl(path)}?type=${exportTarget}&year=${selectedYear}&month=${selectedMonth}`
  }

  const handleExport = async (format: 'pdf' | 'csv' | 'xlsx') => {
    try {
      const url = exportUrl(format)
      window.open(url, '_blank')
    } catch (e) {
      console.error('Export failed', e)
      alert('Export failed. Please try again.')
    }
  }

  // Declare chart-related hooks unconditionally to keep hook order stable across renders
  const requestorChart = useMemo(() => {
    const labels = safeRequestor?.course_breakdown?.map(c => (c.course.length > 15 ? `${c.course.slice(0, 12)}...` : c.course)) || []
    const values = safeRequestor?.course_breakdown?.map(c => c.count) || []
    return {
      labels,
      datasets: [{
        label: 'Number of Requestor',
        data: values,
        backgroundColor: 'rgba(139, 69, 19, 0.85)',
        borderColor: 'rgba(139, 69, 19, 1)',
        borderWidth: 1
      }]
    }
  }, [safeRequestor])

  const requestorOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    scales: { y: { beginAtZero: true } },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(0,0,0,0.9)',
        titleColor: 'white',
        bodyColor: 'white'
      }
    }
  }), [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        <div className="text-chocolate/60 text-sm">Loading monthly analytics...</div>
      </div>
    )
  }

  // If no payload yet, we still render the shell with empty values (safe* cover this)


  const totalUsers = safeUsage?.summary?.total_unique_users ?? safeUsage?.summary?.total_requests ?? 0

  return (
    <div className="space-y-6">
      {/* Filters and Export */}
      <div className="section-card p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2">
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(Number(e.target.value))}
              className="rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm font-medium text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>{new Date(selectedYear, m - 1).toLocaleString('default', { month: 'long' })}</option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm font-medium text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
            >
              {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-sm text-chocolate/80 cursor-pointer select-none">
              <input type="checkbox" checked={realtime} onChange={e => setRealtime(e.target.checked)} />
              Real‑time updates (30s)
            </label>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={exportTarget}
              onChange={e => setExportTarget(e.target.value as ReportType)}
              className="rounded-lg border border-primary/20 bg-white px-2 py-2 text-sm text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
            >
              <option value="thesis-usage">Thesis Usage</option>
              <option value="certificate-requests">Certificate Requests</option>
              <option value="thesis-submissions">Total Requestor</option>
            </select>
            <button onClick={() => handleExport('pdf')} className="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors">PDF</button>
            <button onClick={() => handleExport('csv')} className="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors">CSV</button>
            <button onClick={() => handleExport('xlsx')} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark transition-colors">XLSX</button>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-chocolate/60">
          <span>
            Last updated:{' '}
            {(() => {
              try {
                const dt = new Date((data as any)?.lastUpdated || Date.now())
                return isNaN(dt.getTime()) ? '—' : dt.toLocaleString()
              } catch {
                return '—'
              }
            })()}
          </span>
          {error && <span className="text-red-600">{error}</span>}
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="section-card p-4 bg-gradient-to-br from-primary/10 to-primary/5">
          <p className="text-xs text-chocolate/60 uppercase mb-1">Total Users</p>
          <p className="text-2xl font-bold text-chocolate">{totalUsers}</p>
        </div>
        <div className="section-card p-4 bg-gradient-to-br from-green-50 to-green-100/50">
          <p className="text-xs text-chocolate/60 uppercase mb-1">Delivered on Time (Cert.)</p>
          <p className="text-2xl font-bold text-green-700">{safeRequests?.summary?.delivered_on_time ?? 0}</p>
        </div>
        <div className="section-card p-4 bg-gradient-to-br from-yellow-50 to-yellow-100/50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-chocolate/60 uppercase mb-1">Anomalies</p>
              <p className="text-2xl font-bold text-yellow-700">{data?.anomalies?.length ?? 0}</p>
            </div>
            <div className="text-xl" title="Anomaly detection via z-score ≥ 2.5 and Δ≥5">⚠️</div>
          </div>
        </div>
      </div>

      {/* Use of Thesis table and course distribution */}
      <div className="section-card p-6">
        <h3 className="text-xl font-bold text-chocolate mb-4">USE of Thesis for the Month of {safeUsage.month_name} {safeUsage.year}</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Course distribution beside table (optional from usage) */}
          <div className="bg-white p-4 border border-primary/20 rounded-lg order-2 lg:order-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-primary/10 border-b border-primary/20">
                  <th className="px-4 py-3 text-left font-semibold text-chocolate">Course</th>
                  <th className="px-4 py-3 text-right font-semibold text-chocolate">No. of Users</th>
                </tr>
              </thead>
              <tbody>
                {(safeUsage.course_breakdown || []).map((c, idx) => (
                  <tr key={idx} className="border-b border-primary/10 hover:bg-accent/10">
                    <td className="px-4 py-3 text-chocolate">{c.display_name || c.course}</td>
                    <td className="px-4 py-3 text-chocolate/70 text-right font-medium">{c.user_count}</td>
                  </tr>
                ))}
                <tr className="bg-primary/10 font-semibold">
                  <td className="px-4 py-3 text-chocolate">TOTAL</td>
                  <td className="px-4 py-3 text-chocolate text-right">
                    {(safeUsage.course_breakdown || []).reduce((s, x) => s + (x.user_count || 0), 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Daily usage heat table */}
          <div className="order-1 lg:order-2">
            <h4 className="text-sm font-semibold text-chocolate mb-2">Daily usage breakdown</h4>
            <div className="overflow-x-auto border border-primary/20 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-primary/10">
                    <th className="border border-primary/20 px-4 py-3 text-left font-semibold text-chocolate sticky left-0 bg-primary/10 z-10 shadow-sm">
                      College/Department/Office
                    </th>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => (
                      <th key={day} className="border border-primary/20 px-2 py-2 text-center font-semibold text-chocolate min-w-[32px] bg-primary/5">{day}</th>
                    ))}
                    <th className="border border-primary/20 px-4 py-3 text-center font-semibold text-chocolate bg-primary/20">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {(safeUsage.daily_data || []).map((row, idx) => (
                    <tr key={idx} className={`border-b border-primary/10 hover:bg-accent/20 ${row.department === 'OVERALL TOTAL' ? 'bg-primary/10 font-semibold border-t-2 border-primary/30' : ''}`}>
                      <td className="border border-primary/20 px-4 py-3 text-chocolate sticky left-0 bg-white z-10 shadow-sm">{row.department}</td>
                      {row.daily_counts.map((count, i) => (
                        <td key={i} className={`border border-primary/20 px-2 py-2 text-center text-chocolate/70 ${count > 0 ? 'bg-green-50/50 font-medium' : ''}`}>
                          {count > 0 ? count : '-'}
                        </td>
                      ))}
                      <td className="border border-primary/20 px-4 py-3 text-center text-chocolate font-semibold bg-primary/5">{row.subtotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Total Number of Requestor (chart + table + summary) */}
      <div className="section-card p-6">
        <h3 className="text-xl font-bold text-chocolate mb-4">Total Number of Requestor of Thesis for the Month of {safeRequestor.month_name} {safeRequestor.year}</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64">
            {safeRequestor.course_breakdown && safeRequestor.course_breakdown.length > 0 ? (
              <Bar data={requestorChart} options={requestorOptions as any} />
            ) : (
              <div className="flex items-center justify-center h-full text-chocolate/60 text-sm">No chart data available</div>
            )}
          </div>
          <div className="rounded-lg border border-primary/20 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-primary/10">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-chocolate">Course</th>
                  <th className="px-4 py-3 text-right font-semibold text-chocolate">No. of Requestor</th>
                </tr>
              </thead>
              <tbody>
                {safeRequestor.course_breakdown.map((c, idx) => (
                  <tr key={idx} className="border-t border-primary/10 hover:bg-accent/20">
                    <td className="px-4 py-3 text-chocolate">{c.course}</td>
                    <td className="px-4 py-3 text-chocolate/70 text-right font-medium">{c.count}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-primary/30 bg-primary/10 font-semibold">
                  <td className="px-4 py-3 text-chocolate">TOTAL</td>
                  <td className="px-4 py-3 text-chocolate text-right">{safeRequestor.total_submissions}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="mt-6 rounded-lg border border-primary/20 overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate w-1/2">Total Number of Thesis Submission</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{safeRequestor.summary.total_submissions}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate">No. of Delivered Thesis on Time</td>
                <td className="px-6 py-4 text-green-700 bg-green-50 font-medium text-right">{safeRequestor.summary.delivered_on_time}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate">No. of Delivered Thesis over Time</td>
                <td className="px-6 py-4 text-yellow-700 bg-yellow-50 font-medium text-right">{safeRequestor.summary.delivered_over_time}</td>
              </tr>
              <tr className="bg-white">
                <td className="px-6 py-4 font-semibold text-chocolate">Unserved</td>
                <td className="px-6 py-4 text-red-700 bg-red-50 font-medium text-right">{safeRequestor.summary.unserved}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Certificate Requests Table + Summary */}
      <div className="section-card p-6">
        <h3 className="text-xl font-bold text-chocolate mb-4">REQUEST FOR Certificate for the Month of {safeRequests.month_name} {safeRequests.year}</h3>
        <div className="overflow-x-auto border border-primary/20 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-primary/10">
                <th className="border border-primary/20 px-4 py-3 text-left font-semibold text-chocolate sticky left-0 bg-primary/10 z-10 shadow-sm">
                  College/Department/Office
                </th>
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => (
                  <th key={day} className="border border-primary/20 px-2 py-2 text-center font-semibold text-chocolate min-w-[32px] bg-primary/5">{day}</th>
                ))}
                <th className="border border-primary/20 px-4 py-3 text-center font-semibold text-chocolate bg-primary/20">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {(safeRequests.daily_data || []).map((row, idx) => (
                <tr key={idx} className={`border-b border-primary/10 hover:bg-accent/20 ${row.department === 'OVERALL TOTAL' ? 'bg-primary/10 font-semibold border-t-2 border-primary/30' : ''}`}>
                  <td className="border border-primary/20 px-4 py-3 text-chocolate sticky left-0 bg-white z-10 shadow-sm">{row.department}</td>
                  {row.daily_counts.map((count, i) => (
                    <td key={i} className={`border border-primary/20 px-2 py-2 text-center text-chocolate/70 ${count > 0 ? 'bg-green-50/50 font-medium' : ''}`}>
                      {count > 0 ? count : '-'}
                    </td>
                  ))}
                  <td className="border border-primary/20 px-4 py-3 text-center text-chocolate font-semibold bg-primary/5">{row.subtotal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 rounded-lg border border-primary/20 overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate w-1/2">Number of Male Requestor</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{safeRequests.summary.male_requestors}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate">Number of Female Requestor</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{safeRequests.summary.female_requestors}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate">Total Number of Certification Request</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{safeRequests.summary.total_requests}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10">
                <td className="px-6 py-4 font-semibold text-chocolate">No. of Delivered Certification on Time</td>
                <td className="px-6 py-4 text-green-700 bg-green-50 font-medium text-right">{safeRequests.summary.delivered_on_time}</td>
              </tr>
              <tr className="bg-white">
                <td className="px-6 py-4 font-semibold text-chocolate">Unserved</td>
                <td className="px-6 py-4 text-red-700 bg-red-50 font-medium text-right">{safeRequests.summary.unserved}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Insights */}
      {((data?.insights?.length || data?.anomalies?.length) ? (
        <div className="section-card p-6">
          <h3 className="text-lg font-bold text-chocolate mb-3">Insights</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {((data?.insights || []) as any[]).map((ins, idx) => (
              <div key={idx} className="rounded-lg border border-primary/20 p-4 bg-accent/20">
                <p className="text-sm font-semibold text-chocolate">{ins.title}</p>
                <p className="text-sm text-chocolate/80 mt-1">{ins.detail}</p>
              </div>
            ))}
            {((data?.anomalies || []) as any[]).map((a, idx) => (
              <div key={idx} className="rounded-lg border border-yellow-300 bg-yellow-50 p-4">
                <p className="text-sm font-semibold text-yellow-800">Day {a.day}: {a.type === 'spike' ? 'Spike' : 'Dip'}</p>
                <p className="text-xs text-yellow-800/80 mt-1">Value {a.value} vs mean {a.mean} (z={a.zScore})</p>
              </div>
            ))}
          </div>
        </div>
      ) : null)}
    </div>
  )
}

function computeAnomalies(daily: DailyRow[]) {
  const overall = daily.find(r => r.department === 'OVERALL TOTAL')
  if (!overall || !overall.daily_counts?.length) return []
  const xs = overall.daily_counts
  const n = xs.length
  const mean = xs.reduce((a, b) => a + b, 0) / n
  const variance = xs.reduce((a, x) => a + Math.pow(x - mean, 2), 0) / n
  const std = Math.sqrt(variance)
  const thresholdZ = 2.5
  const minDelta = 5
  const out = []
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i]
    const delta = Math.abs(v - mean)
    const z = std > 0 ? delta / std : 0
    if (z >= thresholdZ && delta >= minDelta) {
      out.push({ day: i + 1, value: v, mean: round2(mean), std: round2(std), zScore: round2(z), type: v > mean ? 'spike' as const : 'dip' as const })
    }
  }
  return out
}

function computeInsights(usage?: ThesisUsage, requestor?: RequestorDistribution) {
  const arr: Array<{ title: string; detail: string }> = []
  try {
    const totalUsers = usage?.summary?.total_unique_users ?? usage?.summary?.total_requests ?? 0
    if (totalUsers) arr.push({ title: 'Active Usage', detail: `${totalUsers} unique users accessed theses.` })
    const top = usage?.course_breakdown && usage.course_breakdown.length > 0
      ? usage.course_breakdown.reduce((m, c) => (c.user_count > (m?.user_count || 0) ? c : m), usage.course_breakdown[0])
      : null
    if (top) arr.push({ title: 'Top Course', detail: `${top.display_name} led usage with ${top.user_count} users.` })
    if ((requestor?.total_submissions || 0) > 0) {
      arr.push({ title: 'Request Activity', detail: `${requestor?.total_submissions} total requestors this month.` })
    }
  } catch {}
  return arr
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}


