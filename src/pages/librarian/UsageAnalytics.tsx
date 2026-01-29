import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Chart, ArcElement, BarElement, CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Legend, Filler } from 'chart.js'
import { Line, Bar, Doughnut } from 'react-chartjs-2'
import { apiGet, buildApiUrl, authenticatedFetch } from '../../utils/api'
// Enhanced Chart.js registration for advanced analytics
Chart.register(ArcElement, BarElement, CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Legend, Filler)
import LibrarianLayout from './LibrarianLayout'

// Monthly Reports and Predictive sections removed per requirements

type DaysFilter = 'all' | 7 | 14 | 30

interface SeriesData {
  labels: string[]
  data: number[]
}

interface AnalyticsSeries {
  monthly?: SeriesData
  topViewed?: SeriesData
  deptShare?: SeriesData
}

interface AnalyticsDemographics {
  maleUsers?: number
  femaleUsers?: number
  studentUsers?: number
  facultyNonTeachingUsers?: number
  outsideResearchers?: number
}

interface AnalyticsSummary {
  totalViews?: number
  totalTheses?: number
  viewedTheses?: number
  uniqueUsers?: number
  avgReads?: number
  topDept?: string
  demographics?: AnalyticsDemographics
  series?: AnalyticsSeries
}

interface RecentActivityItem {
  id: number
  title: string
  views: number
  reads?: number
  department: string
}

function StatCard({ label, value, trend, subtitle, icon }: { 
  label: string; 
  value: string; 
  trend?: { value: number; direction: 'up' | 'down' | 'neutral' };
  subtitle?: string;
  icon?: string;
}) {
  const getTrendColor = () => {
    if (!trend) return 'text-white/70'
    if (trend.direction === 'up') return 'text-green-300'
    if (trend.direction === 'down') return 'text-red-300'
    return 'text-white/70'
  }

  const getTrendIcon = () => {
    if (!trend) return ''
    if (trend.direction === 'up') return '↗'
    if (trend.direction === 'down') return '↘'
    return '→'
  }

  return (
    <div className="rounded-2xl bg-primary text-white p-4 shadow-soft">
      <div className="flex items-start justify-between">
        <div className="text-xs opacity-90 leading-tight max-w-[65%] whitespace-normal">
          {label}
        </div>
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/15">
          {icon || '•'}
        </span>
      </div>
      <div className="mt-2 text-2xl font-extrabold tracking-tight break-words whitespace-nowrap overflow-hidden text-ellipsis" title={value}>
        {value}
      </div>
      {subtitle && (
        <div className="mt-1 text-xs opacity-75">
          {subtitle}
        </div>
      )}
      {trend && (
        <div className={`mt-2 text-xs flex items-center gap-1 ${getTrendColor()}`}>
          <span>{getTrendIcon()}</span>
          <span>{Math.abs(trend.value)}% vs last period</span>
        </div>
      )}
    </div>
  )
}

function AdvancedStatCard({ 
  title, 
  value, 
  subtitle, 
  trend, 
  benchmark, 
  status = 'normal',
  icon 
}: { 
  title: string; 
  value: string | number; 
  subtitle?: string; 
  trend?: { value: number; direction: 'up' | 'down' | 'neutral' };
  benchmark?: { value: number; label: string };
  status?: 'excellent' | 'good' | 'normal' | 'warning' | 'critical';
  icon?: string;
}) {
  const getStatusColor = () => {
    switch (status) {
      case 'excellent': return 'border-green-200 bg-green-50'
      case 'good': return 'border-blue-200 bg-blue-50'
      case 'normal': return 'border-gray-200 bg-gray-50'
      case 'warning': return 'border-yellow-200 bg-yellow-50'
      case 'critical': return 'border-red-200 bg-red-50'
      default: return 'border-gray-200 bg-gray-50'
    }
  }

  const getTrendColor = () => {
    if (!trend) return 'text-gray-600'
    if (trend.direction === 'up') return 'text-green-600'
    if (trend.direction === 'down') return 'text-red-600'
    return 'text-gray-600'
  }

  return (
    <div className={`rounded-lg border p-4 ${getStatusColor()}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            {icon && <span className="text-lg">{icon}</span>}
            <h3 className="font-semibold text-gray-900">{title}</h3>
          </div>
          <div className="mt-1 text-2xl font-bold text-gray-900">
            {typeof value === 'number' ? value.toLocaleString() : value}
          </div>
          {subtitle && (
            <div className="mt-1 text-sm text-gray-600">
              {subtitle}
            </div>
          )}
          {trend && (
            <div className={`mt-2 text-sm flex items-center gap-1 ${getTrendColor()}`}>
              <span>{trend.direction === 'up' ? '↗' : trend.direction === 'down' ? '↘' : '→'}</span>
              <span>{Math.abs(trend.value)}% vs last period</span>
            </div>
          )}
          {benchmark && (
            <div className="mt-2 text-xs text-gray-500">
              Benchmark: {benchmark.value} {benchmark.label}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function UsageAnalytics({ route = '/librarian/analytics' }: { route?: string }) {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null)
  const [recentActivity, setRecentActivity] = useState<RecentActivityItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [days, setDays] = useState<DaysFilter>('all')
  const daysOpenRef = useRef<HTMLDivElement | null>(null)
  const [daysOpen, setDaysOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1)
  const [analyticsView, setAnalyticsView] = useState<'overview' | 'advanced'>('overview')

  const formatOneDecimal = (value: number) => {
    if (!Number.isFinite(value)) return '0.0'
    return value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  }

  const dayOptions: Exclude<DaysFilter, 'all'>[] = [7, 14, 30]

  const fetchAnalyticsData = async () => {
    try {
      console.log('[UsageAnalytics] Fetching analytics data...');
      setLoading(true)
      setError(null)
      
      console.log('[UsageAnalytics] Calling API endpoints...');
      // Best-effort reconciliation to keep demographics precise. Safe/idempotent.
      try {
        await authenticatedFetch(buildApiUrl('/analytics/reconcile-guest-sessions'), { method: 'POST' })
      } catch (e) {
        console.warn('[UsageAnalytics] Reconcile guest sessions failed (non-blocking):', e)
      }
      const params = days === 'all' ? '' : `?days=${days}`
      const [summaryResponse, activityResponse] = await Promise.all([
        apiGet(`/analytics/summary${params}`),
        apiGet(`/analytics/recent-activity${params}`)
      ])
      console.log('[UsageAnalytics] API responses:', { 
        summaryStatus: summaryResponse.status, 
        activityStatus: activityResponse.status 
      });
      
      if (!summaryResponse.ok || !activityResponse.ok) {
        throw new Error('Failed to fetch analytics data')
      }
      
      const summaryData = await summaryResponse.json() as AnalyticsSummary
      const activityData = await activityResponse.json() as RecentActivityItem[]
      
      setSummary(summaryData)
      setRecentActivity(Array.isArray(activityData) ? activityData : [])
    } catch (err) {
      console.error('Error fetching analytics data:', err)
      setError('Failed to load analytics data. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Advanced Analytics Calculations
  const calculateTrends = useMemo(() => {
    if (!summary?.series?.monthly) return null
    
    const data = summary.series.monthly.data
    if (data.length < 2) return null
    
    const current = data[data.length - 1]
    const previous = data[data.length - 2]
    const growthRate = previous > 0 ? ((current - previous) / previous) * 100 : 0
    
    return {
      growthRate: Math.round(growthRate * 10) / 10,
      direction: (growthRate > 0 ? 'up' : growthRate < 0 ? 'down' : 'neutral') as 'up' | 'down' | 'neutral'
    }
  }, [summary])

  const repositoryMetrics = useMemo(() => {
    const totalViews = Number(summary?.totalViews || 0)
    const totalTheses = Number(summary?.totalTheses || 0)
    const viewedTheses = Number(summary?.viewedTheses || 0)
    
    const averageThesisView = totalTheses > 0
      ? Number((totalViews / totalTheses).toFixed(1))
      : 0
    const engagementRate = totalTheses > 0
      ? Number(((Math.min(viewedTheses, totalTheses) / totalTheses) * 100).toFixed(1))
      : 0
    
    return {
      totalViews,
      totalTheses,
      viewedTheses,
      averageThesisView,
      engagementRate,
    }
  }, [summary])

  const calculatePerformanceIndicators = useMemo(() => {
    if (!summary) return null
    
    const totalViews = summary.totalViews || 0
    
    // Performance benchmarks (these would be configurable in a real system)
    const benchmarks = {
      views: { excellent: 1000, good: 500, normal: 200, warning: 100, critical: 50 }
    }
    
    const getPerformanceStatus = (value: number, benchmark: typeof benchmarks.views): 'excellent' | 'good' | 'normal' | 'warning' | 'critical' => {
      if (value >= benchmark.excellent) return 'excellent'
      if (value >= benchmark.good) return 'good'
      if (value >= benchmark.normal) return 'normal'
      if (value >= benchmark.warning) return 'warning'
      return 'critical'
    }
    
    return {
      viewsStatus: getPerformanceStatus(totalViews, benchmarks.views),
      viewsBenchmark: benchmarks.views
    }
  }, [summary])

  const demographics = useMemo(() => {
    const d = summary?.demographics || {}
    return {
      male: Number(d?.maleUsers || 0),
      female: Number(d?.femaleUsers || 0),
      student: Number(d?.studentUsers || 0),
      facultyNonTeaching: Number(d?.facultyNonTeachingUsers || 0),
      outsideResearchers: Number(d?.outsideResearchers || 0),
      labels: ['Male', 'Female', 'Student', 'Faculty/Non-Teaching', 'Outside Researcher'],
      values: [
        Number(d?.maleUsers || 0),
        Number(d?.femaleUsers || 0),
        Number(d?.studentUsers || 0),
        Number(d?.facultyNonTeachingUsers || 0),
        Number(d?.outsideResearchers || 0)
      ]
    }
  }, [summary])

  useEffect(() => {
    fetchAnalyticsData()
    
    // Auto-refresh every 30 seconds
    const interval = setInterval(() => {
      fetchAnalyticsData()
    }, 30000)
    
    return () => clearInterval(interval)
  }, [])

  // Refetch when days filter changes so demographics and charts stay in sync
  useEffect(() => {
    fetchAnalyticsData()
  }, [days])

  useEffect(() => {
    const onClickAway = (e: MouseEvent) => {
      const t = e.target as Node
      if (daysOpenRef.current && !daysOpenRef.current.contains(t)) setDaysOpen(false)
    }
    document.addEventListener('click', onClickAway)
    return () => document.removeEventListener('click', onClickAway)
  }, [])

  const filteredMonthly = useMemo(() => {
    const m = summary?.series?.monthly
    if (!m) return null
    if (days === 'all') return m
    const monthsToShow = days === 7 ? 1 : days === 14 ? 2 : 3
    return {
      labels: m.labels.slice(-monthsToShow),
      data: m.data.slice(-monthsToShow),
    }
  }, [summary, days])

  const deptShareData = useMemo(() => {
    const d = summary?.series?.deptShare
    if (!d) return null
    return d
  }, [summary])

  const handleExportReport = async () => {
    try {
      setIsExporting(true)
      const params = new URLSearchParams()
      params.append('year', String(selectedYear))
      params.append('month', String(selectedMonth))

      const url = `${buildApiUrl('/analytics/export-official-usage-report')}?${params}`
      const resp = await authenticatedFetch(url, { method: 'GET' })
      if (!resp.ok) {
        const msg = await resp.text()
        throw new Error(msg || 'Failed to export report')
      }
      const blob = await resp.blob()
      const cd = resp.headers.get('Content-Disposition') || ''
      const match = cd.match(/filename="?([^"]+)"?/i)
      const filename = match?.[1] || `Usage_Analytics_Official_Report_${selectedYear}-${String(selectedMonth).padStart(2, '0')}.pdf`
      const blobUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(blobUrl)
    } catch (err) {
      console.error('Error exporting report:', err)
      alert('Failed to export report. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleDownloadCSV = async () => {
    try {
      setIsExporting(true)
      const params = new URLSearchParams()
      if (days !== 'all') params.append('days', days.toString())
      params.append('view', 'advanced') // export full analytics
      params.append('template', 'true') // match sheet structure
      
      const url = `${buildApiUrl('/analytics/export-csv')}?${params}`
      const resp = await authenticatedFetch(url, { method: 'GET' })
      if (!resp.ok) {
        const msg = await resp.text()
        throw new Error(msg || 'Failed to download CSV')
      }
      const blob = await resp.blob()
      const cd = resp.headers.get('Content-Disposition') || ''
      const match = cd.match(/filename="?([^"]+)"?/i)
      const filename = match?.[1] || `July_Use-of-Theses_FS_export_${Date.now()}.csv`
      const blobUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(blobUrl)
    } catch (err) {
      console.error('Error downloading CSV:', err)
      alert('Failed to download CSV. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <LibrarianLayout route={route}>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Usage Analytics</h1>
          <p className="mt-1 text-sm text-chocolate/70">Comprehensive thesis usage analytics with descriptive statistics and trends.</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Desktop View */}
          <div className="hidden md:flex rounded-lg border border-primary/20 overflow-hidden min-w-max">
            {(['overview', 'advanced'] as const).map((view) => (
              <button
                key={view}
                onClick={() => setAnalyticsView(view)}
                className={`px-4 py-2 text-sm font-medium capitalize transition-colors whitespace-nowrap ${
                  analyticsView === view
                    ? 'bg-primary text-white'
                    : 'text-chocolate/80 hover:bg-accent'
                }`}
              >
                {view}
              </button>
            ))}
          </div>
          
          {/* Mobile View */}
          <div className="md:hidden">
            <select
              value={analyticsView}
              onChange={(e) => setAnalyticsView(e.target.value as 'overview' | 'advanced')}
              className="rounded-lg border border-primary/20 px-3 py-2 text-sm text-chocolate/80 bg-white"
            >
              <option value="overview">Overview</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <button
            onClick={fetchAnalyticsData}
            className="rounded-full border border-primary/20 px-4 py-2 text-sm text-chocolate/80 hover:bg-accent flex items-center gap-2"
            title="Refresh data"
          >
            🔄 Refresh
          </button>
          <div className="relative" ref={daysOpenRef}>
            <button onClick={() => { setDaysOpen(v=>!v); }} className="rounded-full border border-primary/20 px-4 py-2 text-sm text-chocolate/80 hover:bg-accent">
              {days==='all'?'All Time':`Last ${days} Days`} ▾
            </button>
            {daysOpen && (
              <div className="absolute right-0 mt-2 w-44 section-card p-1 bg-white z-50">
                {dayOptions.map((d)=> (
                  <button key={d} className={`w-full text-left px-3 py-2 text-sm rounded ${days===d?'bg-accent-soft text-primary-dark':'hover:bg-accent-soft'}`} onClick={()=>{ setDays(d); setDaysOpen(false) }}>
                    Last {d} Days
                  </button>
                ))}
                <button className={`w-full text-left px-3 py-2 text-sm rounded ${days==='all'?'bg-accent-soft text-primary-dark':'hover:bg-accent-soft'}`} onClick={()=>{ setDays('all'); setDaysOpen(false) }}>All Time</button>
              </div>
            )}
          </div>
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
                onClick={fetchAnalyticsData}
                className="mt-2 text-sm text-red-600 hover:text-red-500 underline"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* Overview Analytics */}
          {analyticsView === 'overview' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard 
                  label="Total Repository Views" 
                  value={loading ? '—' : repositoryMetrics.totalViews.toLocaleString()}
                  trend={calculateTrends ? { value: calculateTrends.growthRate, direction: calculateTrends.direction } : undefined}
                  icon="📊"
                />
                <StatCard 
                  label="Avg. Views / Thesis" 
                  value={loading ? '—' : formatOneDecimal(repositoryMetrics.averageThesisView)}
                  subtitle="Average views per thesis"
                  icon="📖"
                />
                <StatCard 
                  label="Engagement Rate" 
                  value={loading ? '—' : `${formatOneDecimal(repositoryMetrics.engagementRate)}%`}
                  subtitle="Active thesis coverage"
                  icon="⚡"
                />
                <StatCard 
                  label="Top Dept" 
                  value={loading ? '—' : (summary?.topDept || '—')}
                  icon="🏆"
                />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-4">
                <StatCard 
                  label="Male Users" 
                  value={loading ? '—' : String(demographics.male)}
                  icon="♂"
                />
                <StatCard 
                  label="Female Users" 
                  value={loading ? '—' : String(demographics.female)}
                  icon="♀"
                />
                <StatCard 
                  label="Student Users" 
                  value={loading ? '—' : String(demographics.student)}
                  icon="🎓"
                />
                <StatCard 
                  label="Faculty/Non-Teaching" 
                  value={loading ? '—' : String(demographics.facultyNonTeaching)}
                  icon="🏫"
                />
                <StatCard 
                  label="Outside Researchers" 
                  value={loading ? '—' : String(demographics.outsideResearchers)}
                  icon="🔬"
                />
              </div>
            </>
          )}

          {/* Advanced Analytics */}
          {analyticsView === 'advanced' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <AdvancedStatCard
                  title="Total Repository Views"
                  value={loading ? 0 : repositoryMetrics.totalViews}
                  subtitle="Repository access count"
                  trend={calculateTrends ? { value: calculateTrends.growthRate, direction: calculateTrends.direction } : undefined}
                  status={calculatePerformanceIndicators?.viewsStatus || 'normal'}
                  benchmark={calculatePerformanceIndicators?.viewsBenchmark?.excellent ? { value: calculatePerformanceIndicators.viewsBenchmark.excellent, label: 'excellent' } : undefined}
                  icon="📊"
                />
                <AdvancedStatCard
                  title="Avg. Views / Thesis"
                  value={loading ? 0 : Number(repositoryMetrics.averageThesisView.toFixed(1))}
                  subtitle="Average views per thesis"
                  icon="📖"
                />
                <AdvancedStatCard
                  title="Engagement Rate"
                  value={loading ? '0%' : `${repositoryMetrics.engagementRate.toFixed(1)}%`}
                  subtitle="Views engagement ratio"
                  icon="💡"
                />
                <AdvancedStatCard
                  title="Average Thesis View"
                  value={loading ? 0 : repositoryMetrics.averageThesisView}
                  subtitle={loading ? 'Loading...' : `${repositoryMetrics.viewedTheses.toLocaleString()} active theses`}
                  icon="📈"
                />
                <AdvancedStatCard
                  title="Top Department"
                  value={loading ? '—' : (summary?.topDept || '—')}
                  subtitle="Highest performing dept"
                  icon="🏆"
                />
              </div>
            </>
          )}

          {/* Charts Section - Show for Overview and Advanced views */}
          {(analyticsView === 'overview' || analyticsView === 'advanced') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="section-card p-6 min-h-[160px]">
                <p className="font-semibold text-chocolate">
                  {analyticsView === 'advanced' ? '📈 Trend Analysis' : 'Monthly Repository Usage'}
                </p>
                <div className="mt-4">
                  {filteredMonthly ? (
                    <Line
                      role="img"
                      aria-label={analyticsView === 'advanced' ? 'Trend Analysis line chart' : 'Monthly Repository Usage line chart'}
                      data={{
                        labels: filteredMonthly.labels,
                        datasets: [{
                          label: 'Repository Views',
                          data: filteredMonthly.data,
                          borderColor: '#731B2A',
                          backgroundColor: analyticsView === 'advanced' ? 'rgba(115,27,42,0.3)' : 'rgba(115,27,42,0.2)',
                          fill: analyticsView === 'advanced',
                          tension: analyticsView === 'advanced' ? 0.4 : 0
                        }]
                      }}
                      options={{
                        plugins: { 
                          legend: { display: analyticsView === 'advanced' },
                          tooltip: { 
                            mode: 'index',
                            intersect: false,
                            backgroundColor: 'rgba(0,0,0,0.9)',
                            titleColor: 'white',
                            bodyColor: 'white',
                            padding: 12,
                            titleFont: { size: 14, weight: 'bold' },
                            bodyFont: { size: 13 },
                            callbacks: {
                              title: (context) => {
                                return `Month: ${context[0].label}`;
                              },
                              label: (context) => {
                                const value = context.parsed.y || context.raw;
                                return `Repository Views: ${value.toLocaleString()}`;
                              },
                              afterLabel: (context) => {
                                const value = context.parsed.y || context.raw;
                                const totalMonthly = filteredMonthly?.data.reduce((a: number, b: number) => a + b, 0) || 1;
                                const percentage = totalMonthly > 0 
                                  ? ((value / totalMonthly) * 100).toFixed(1)
                                  : '0';
                                return `Percentage: ${percentage}% of monthly total`;
                              }
                            }
                          }
                        },
                        scales: { 
                          x: { ticks: { color: '#6b4b4f' } }, 
                          y: { ticks: { color: '#6b4b4f' } } 
                        },
                        maintainAspectRatio: false,
                        interaction: {
                          intersect: false,
                          mode: 'index'
                        }
                      }}
                      height={140}
                    />
                  ) : (
                    <div className="h-24 rounded-lg bg-chocolate/10" />
                  )}
                </div>
              </div>
              
              <div className="section-card p-6 min-h-[160px]">
                <p className="font-semibold text-chocolate">
                  {analyticsView === 'advanced' ? '📊 Performance Distribution' : 'Top 4 Most Viewed Theses'}
                </p>
                <div className="mt-4">
                  {summary?.series?.topViewed ? (
                    <Bar
                      role="img"
                      aria-label={analyticsView === 'advanced' ? 'Performance Distribution bar chart' : 'Top 4 Most Viewed Theses bar chart'}
                      data={{
                        labels: summary.series.topViewed.labels,
                        datasets: [{
                          label: 'Thesis Views',
                          data: summary.series.topViewed.data,
                          backgroundColor: analyticsView === 'advanced' ? 
                            ['#731B2A', '#A34B5D', '#E9C6CC', '#2A0C0F'] : 
                            '#E9C6CC'
                        }]
                      }}
                      options={{ 
                        plugins: { 
                          legend: { display: analyticsView === 'advanced' },
                          tooltip: {
                            backgroundColor: 'rgba(0,0,0,0.9)',
                            titleColor: 'white',
                            bodyColor: 'white',
                            padding: 12,
                            titleFont: { size: 14, weight: 'bold' },
                            bodyFont: { size: 13 },
                            callbacks: {
                              title: (context) => {
                                const label = context[0].label || '';
                                return `Thesis: ${label.length > 30 ? label.substring(0, 30) + '...' : label}`;
                              },
                              label: (context) => {
                                const value = context.parsed.y || context.raw;
                                return `Thesis Views: ${value.toLocaleString()}`;
                              },
                              afterLabel: (context) => {
                                const value = context.parsed.y || context.raw;
                                const total = summary?.totalViews || 1;
                                const percentage = ((value / total) * 100).toFixed(1);
                                return `Percentage: ${percentage}% of repository views`;
                              }
                            }
                          }
                        }, 
                        maintainAspectRatio: false,
                        scales: analyticsView === 'advanced' ? {
                          y: {
                            beginAtZero: true,
                            ticks: { color: '#6b4b4f' }
                          },
                          x: {
                            ticks: { color: '#6b4b4f' }
                          }
                        } : {}
                      }}
                      height={140}
                    />
                  ) : (
                    <div className="h-24 rounded-lg bg-chocolate/10" />
                  )}
                </div>
              </div>
              
              <div className="section-card p-6 min-h-[240px]">
                <p className="font-semibold text-chocolate">
                  {analyticsView === 'advanced' ? '🎯 Department Performance' : 'Usage per Department'}
                </p>
                <div className="mt-4 flex flex-col gap-4">
                  {deptShareData ? (
                    <>
                      <div className="w-full max-w-[360px] mx-auto">
                        <Doughnut
                          role="img"
                          aria-label={analyticsView === 'advanced' ? 'Department Performance doughnut chart' : 'Usage per Department doughnut chart'}
                          data={{
                            labels: deptShareData.labels,
                            datasets: [{
                              data: deptShareData.data,
                              backgroundColor: ['#731B2A','#A34B5D','#E9C6CC','#2A0C0F','#F3DADF'],
                              borderWidth: analyticsView === 'advanced' ? 2 : 0,
                              borderColor: analyticsView === 'advanced' ? '#fff' : undefined
                            }]
                          }}
                          options={{ 
                            plugins: { 
                              legend: { display: false },
                              tooltip: {
                                backgroundColor: 'rgba(0,0,0,0.9)',
                                titleColor: 'white',
                                bodyColor: 'white',
                                padding: 12,
                                titleFont: { size: 14, weight: 'bold' },
                                bodyFont: { size: 13 },
                                callbacks: {
                                  title: (context) => {
                                    return `Department: ${context[0].label}`;
                                  },
                                  label: (context) => {
                                    const value = typeof context.parsed === 'number' ? context.parsed : (context.raw as number);
                                    const total = deptShareData?.data.reduce((a: number, b: number) => a + b, 0) || 1;
                                    const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0';
                                    return [
                                      `View Count: ${value.toLocaleString()}`,
                                      `Percentage: ${percentage}% of repository views`
                                    ];
                                  }
                                }
                              }
                            }, 
                            maintainAspectRatio: false 
                          }}
                          height={180}
                        />
                      </div>
                      <div className="flex flex-wrap gap-3 text-sm text-chocolate/80">
                        {deptShareData.labels.map((label, idx) => (
                          <div key={label} className="flex items-center gap-2">
                            <span
                              className="inline-block h-3 w-6 rounded-sm"
                              style={{ backgroundColor: ['#731B2A','#A34B5D','#E9C6CC','#2A0C0F','#F3DADF'][idx % 5] }}
                              aria-hidden="true"
                            />
                            <span className="whitespace-normal">{label}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="h-24 rounded-lg bg-chocolate/10" />
                  )}
                </div>
              </div>

              <div className="section-card p-6 min-h-[160px]">
                <p className="font-semibold text-chocolate">Demographics &amp; User Categories</p>
                <div className="mt-4">
                  {analyticsView === 'advanced' ? (
                    <Bar
                      role="img"
                      aria-label="Demographics and user categories bar chart"
                      data={{
                        labels: demographics.labels,
                        datasets: [{
                          label: 'Users',
                          data: demographics.values,
                          backgroundColor: ['#731B2A', '#A34B5D', '#E9C6CC', '#2A0C0F', '#F3DADF']
                        }]
                      }}
                      options={{
                        plugins: {
                          legend: { display: false },
                          tooltip: {
                            backgroundColor: 'rgba(0,0,0,0.9)',
                            titleColor: 'white',
                            bodyColor: 'white',
                            padding: 12,
                            titleFont: { size: 14, weight: 'bold' },
                            bodyFont: { size: 13 }
                          }
                        },
                        maintainAspectRatio: false,
                        scales: {
                          y: { beginAtZero: true, ticks: { color: '#6b4b4f' } },
                          x: { ticks: { color: '#6b4b4f' } }
                        }
                      }}
                      height={140}
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-accent/40 text-chocolate/80">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold">Metric</th>
                            <th className="px-3 py-2 text-right font-semibold">Count</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-t border-primary/10">
                            <td className="px-3 py-2">Total Male Users</td>
                            <td className="px-3 py-2 text-right">{demographics.male.toLocaleString()}</td>
                          </tr>
                          <tr className="border-t border-primary/10">
                            <td className="px-3 py-2">Total Female Users</td>
                            <td className="px-3 py-2 text-right">{demographics.female.toLocaleString()}</td>
                          </tr>
                          <tr className="border-t border-primary/10">
                            <td className="px-3 py-2">Student Users</td>
                            <td className="px-3 py-2 text-right">{demographics.student.toLocaleString()}</td>
                          </tr>
                          <tr className="border-t border-primary/10">
                            <td className="px-3 py-2">Faculty/Non-Teaching Users</td>
                            <td className="px-3 py-2 text-right">{demographics.facultyNonTeaching.toLocaleString()}</td>
                          </tr>
                          <tr className="border-t border-primary/10">
                            <td className="px-3 py-2">Outside Researchers</td>
                            <td className="px-3 py-2 text-right">{demographics.outsideResearchers.toLocaleString()}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded-md border border-primary/20 bg-white px-3 py-2 text-xs font-semibold text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30"
                aria-label="Select month for official report export"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(selectedYear, m - 1).toLocaleString('default', { month: 'long' })}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="rounded-md border border-primary/20 bg-white px-3 py-2 text-xs font-semibold text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30"
                aria-label="Select year for official report export"
              >
                {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button 
              onClick={handleExportReport}
              disabled={isExporting}
              className={`rounded-md px-4 py-2 text-xs font-semibold ${
                isExporting 
                  ? 'bg-primary/60 cursor-not-allowed' 
                  : 'bg-primary text-white hover:bg-primary-dark'
              }`}
            >
              {isExporting ? 'Exporting...' : 'Export Report'}
            </button>
            <button 
              onClick={handleDownloadCSV}
              disabled={isExporting}
              className={`rounded-md px-4 py-2 text-xs font-semibold ${
                isExporting 
                  ? 'bg-primary/60 cursor-not-allowed' 
                  : 'bg-primary text-white hover:bg-primary-dark'
              }`}
            >
              {isExporting ? 'Downloading...' : 'Download CSV ⬇'}
            </button>
          </div>
        </div>

        <aside className="section-card p-0">
          <div className="border-b border-primary/10 p-4 flex items-center gap-2 text-chocolate">
            <span className="text-lg">⏺</span>
            <span className="font-semibold">Recent Activity</span>
          </div>
          <div className="p-4">
            <div className="rounded-lg border border-primary/10">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-xs table-auto min-w-max">
                <thead className="bg-accent/40 text-chocolate/80">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Thesis Title</th>
                    <th className="px-3 py-2 text-left font-semibold">Views</th>
                    <th className="px-3 py-2 text-left font-semibold">Dept.</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 9 }).map((_, i) => (
                      <tr key={i} className="border-t border-primary/10">
                        <td className="px-3 py-2"><div className="h-3 w-44 rounded bg-chocolate/10" /></td>
                        <td className="px-3 py-2"><div className="h-3 w-10 rounded bg-chocolate/10" /></td>
                        <td className="px-3 py-2"><div className="h-3 w-10 rounded bg-chocolate/10" /></td>
                      </tr>
                    ))
                  ) : recentActivity.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-4 text-center text-chocolate/60 text-xs">
                        No recent activity
                      </td>
                    </tr>
                  ) : (
                    recentActivity.map((activity) => (
                      <tr key={activity.id} className="border-t border-primary/10 hover:bg-accent/20">
                        <td className="px-3 py-2 text-chocolate text-xs">
                          <div className="max-w-44 truncate" title={activity.title}>
                            {activity.title}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-chocolate/70 text-xs text-center">
                          {activity.views}
                        </td>
                        <td className="px-3 py-2 text-chocolate/70 text-xs text-center">
                          {activity.department}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                </table>
              </div>
            </div>
          </div>
        </aside>
      </div>

    </LibrarianLayout>
  )
}


