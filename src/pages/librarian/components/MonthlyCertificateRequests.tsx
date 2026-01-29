import { useState, useEffect } from 'react'
import { apiGet, buildApiUrl } from '../../../utils/api'

interface DailyData {
  department: string
  daily_counts: number[]
  subtotal: number
}

interface MonthlyData {
  year: number
  month: number
  month_name: string
  daily_data: DailyData[]
  summary: {
    male_requestors: number
    female_requestors: number
    total_requests: number
    delivered_on_time: number
    unserved: number
  }
}

export default function MonthlyCertificateRequests() {
  const [data, setData] = useState<MonthlyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1)

  useEffect(() => {
    fetchData()
  }, [selectedYear, selectedMonth])

  const fetchData = async () => {
    try {
      setLoading(true)
      const response = await apiGet(`/analytics/certificate-requests-monthly?year=${selectedYear}&month=${selectedMonth}`)
      if (!response.ok) throw new Error('Failed to fetch data')
      const result = await response.json()
      setData(result)
    } catch (error) {
      console.error('Error fetching monthly certificate requests:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleExportPDF = async () => {
    try {
      const url = `${buildApiUrl('/analytics/export-monthly-pdf')}?type=certificate-requests&year=${selectedYear}&month=${selectedMonth}`
      window.open(url, '_blank')
    } catch (error) {
      console.error('Error exporting PDF:', error)
    }
  }

  const handleExportCSV = async () => {
    try {
      const url = `${buildApiUrl('/analytics/export-monthly-csv')}?type=certificate-requests&year=${selectedYear}&month=${selectedMonth}`
      window.open(url, '_blank')
    } catch (error) {
      console.error('Error exporting CSV:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        <div className="text-chocolate/60 text-sm">Loading monthly certificate requests data...</div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="text-4xl">📋</div>
        <div className="text-chocolate/60 text-sm">No data available for the selected period</div>
      </div>
    )
  }

  const daysInMonth = data.daily_data[0]?.daily_counts.length || 31

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="section-card p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-chocolate mb-2">
              REQUEST FOR Certificate for the Month of {data.month_name} {data.year}
            </h2>
            <p className="text-sm text-chocolate/60">Daily certificate requests breakdown by department</p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="rounded-lg border border-primary/20 bg-white px-4 py-2 text-sm font-medium text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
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
                className="rounded-lg border border-primary/20 bg-white px-4 py-2 text-sm font-medium text-chocolate focus:outline-none focus:ring-2 focus:ring-primary/30 shadow-sm"
              >
                {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportPDF}
                className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors flex items-center gap-2"
              >
                <span>📄</span> Export PDF
              </button>
              <button
                onClick={handleExportCSV}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark transition-colors flex items-center gap-2"
              >
                <span>📥</span> Download CSV
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="section-card p-4 bg-gradient-to-br from-primary/10 to-primary/5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-chocolate/60 uppercase tracking-wide mb-1">Total Requests</p>
              <p className="text-2xl font-bold text-chocolate">{data.summary.total_requests}</p>
            </div>
            <div className="text-3xl opacity-50">📋</div>
          </div>
        </div>
        <div className="section-card p-4 bg-gradient-to-br from-green-50 to-green-100/50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-chocolate/60 uppercase tracking-wide mb-1">Delivered on Time</p>
              <p className="text-2xl font-bold text-green-700">{data.summary.delivered_on_time}</p>
            </div>
            <div className="text-3xl opacity-50">✅</div>
          </div>
        </div>
        <div className="section-card p-4 bg-gradient-to-br from-yellow-50 to-yellow-100/50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-chocolate/60 uppercase tracking-wide mb-1">Unserved</p>
              <p className="text-2xl font-bold text-yellow-700">{data.summary.unserved}</p>
            </div>
            <div className="text-3xl opacity-50">⏳</div>
          </div>
        </div>
      </div>

      {/* Daily Requests Table */}
      <div className="section-card p-0 overflow-x-auto shadow-sm">
        <div className="min-w-max">
          <div className="bg-primary/5 px-4 py-3 border-b border-primary/20">
            <h3 className="text-lg font-semibold text-chocolate">Daily Requests Breakdown</h3>
            <p className="text-xs text-chocolate/60 mt-1">Certificate requests per department for each day of the month</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-primary/10">
                  <th className="border border-primary/20 px-4 py-3 text-left font-semibold text-chocolate sticky left-0 bg-primary/10 z-10 shadow-sm">
                    College/Department/Office
                  </th>
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => (
                    <th key={day} className="border border-primary/20 px-2 py-2 text-center font-semibold text-chocolate min-w-[35px] bg-primary/5">
                      {day}
                    </th>
                  ))}
                  <th className="border border-primary/20 px-4 py-3 text-center font-semibold text-chocolate bg-primary/20">
                    Subtotal
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.daily_data.map((row, idx) => (
                  <tr 
                    key={idx} 
                    className={`border-b border-primary/10 hover:bg-accent/20 transition-colors ${
                      row.department === 'OVERALL TOTAL' 
                        ? 'bg-primary/10 font-semibold border-t-2 border-primary/30' 
                        : ''
                    }`}
                  >
                    <td className="border border-primary/20 px-4 py-3 text-chocolate sticky left-0 bg-white z-10 shadow-sm font-medium">
                      {row.department}
                    </td>
                    {row.daily_counts.map((count, dayIdx) => (
                      <td 
                        key={dayIdx} 
                        className={`border border-primary/20 px-2 py-2 text-center text-chocolate/70 ${
                          count > 0 ? 'bg-green-50/50 font-medium' : ''
                        }`}
                      >
                        {count > 0 ? count : '-'}
                      </td>
                    ))}
                    <td className={`border border-primary/20 px-4 py-3 text-center text-chocolate font-semibold ${
                      row.department === 'OVERALL TOTAL' ? 'bg-primary/20' : 'bg-primary/5'
                    }`}>
                      {row.subtotal}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Summary Table */}
      <div className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-bold text-chocolate mb-1">SUMMARY</h3>
          <p className="text-sm text-chocolate/60">Comprehensive statistics for the selected month</p>
        </div>
        <div className="rounded-lg border border-primary/20 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <tbody>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate w-1/2">Number of Male Requestor</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{data.summary.male_requestors}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate">Number of Female Requestor</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{data.summary.female_requestors}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate">Total Number of Certification Request</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{data.summary.total_requests}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate">No. of Delivered Certification on Time</td>
                <td className="px-6 py-4 text-green-700 bg-green-50 font-medium text-right">{data.summary.delivered_on_time}</td>
              </tr>
              <tr className="bg-white hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate">Unserved</td>
                <td className="px-6 py-4 text-red-700 bg-red-50 font-medium text-right">{data.summary.unserved}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

