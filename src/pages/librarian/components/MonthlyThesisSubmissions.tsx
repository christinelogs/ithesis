import { useState, useEffect } from 'react'
import { apiGet, buildApiUrl } from '../../../utils/api'
import { Bar } from 'react-chartjs-2'

interface CourseBreakdown {
  course: string
  count: number
}

interface MonthlyData {
  year: number
  month: number
  month_name: string
  total_submissions: number
  course_breakdown: CourseBreakdown[]
  summary: {
    total_submissions: number
    delivered_on_time: number
    delivered_over_time: number
    unserved: number
  }
}

export default function MonthlyThesisSubmissions() {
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
      const response = await apiGet(`/analytics/thesis-submissions-monthly?year=${selectedYear}&month=${selectedMonth}`)
      if (!response.ok) throw new Error('Failed to fetch data')
      const result = await response.json()
      setData(result)
    } catch (error) {
      console.error('Error fetching monthly thesis submissions:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleExportPDF = async () => {
    try {
      const url = `${buildApiUrl('/analytics/export-monthly-pdf')}?type=thesis-submissions&year=${selectedYear}&month=${selectedMonth}`
      window.open(url, '_blank')
    } catch (error) {
      console.error('Error exporting PDF:', error)
    }
  }

  const handleExportCSV = async () => {
    try {
      const url = `${buildApiUrl('/analytics/export-monthly-csv')}?type=thesis-submissions&year=${selectedYear}&month=${selectedMonth}`
      window.open(url, '_blank')
    } catch (error) {
      console.error('Error exporting CSV:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        <div className="text-chocolate/60 text-sm">Loading monthly thesis submissions data...</div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="text-4xl">📝</div>
        <div className="text-chocolate/60 text-sm">No data available for the selected period</div>
      </div>
    )
  }

  // Prepare chart data
  const chartData = {
    labels: data.course_breakdown.map(c => {
      // Shorten course names for display
      if (c.course.length > 15) {
        return c.course.substring(0, 12) + '...'
      }
      return c.course
    }),
    datasets: [{
      label: 'Number of Requestor',
      data: data.course_breakdown.map(c => c.count),
      backgroundColor: 'rgba(139, 69, 19, 0.8)',
      borderColor: 'rgba(139, 69, 19, 1)',
      borderWidth: 1
    }]
  }

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          stepSize: 5,
          max: Math.max(20, Math.max(...data.course_breakdown.map(c => c.count)) + 5)
        }
      }
    },
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        backgroundColor: 'rgba(0,0,0,0.9)',
        titleColor: 'white',
        bodyColor: 'white',
        padding: 12,
        titleFont: { size: 14, weight: 'bold' },
        bodyFont: { size: 13 },
        callbacks: {
          title: (context) => {
            const index = context[0].dataIndex;
            const fullCourseName = data.course_breakdown[index]?.course || '';
            return `Course: ${fullCourseName}`;
          },
          label: (context) => {
            const value = context.parsed.y || context.raw;
            const total = data.course_breakdown.reduce((sum, c) => sum + c.count, 0);
            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0';
            return [
              `Number of Requestors: ${value.toLocaleString()}`,
              `Percentage: ${percentage}% of total`
            ];
          }
        }
      }
    }
  }

  const totalRequestors = data.course_breakdown.reduce((sum, c) => sum + c.count, 0)

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="section-card p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-chocolate mb-2">
              Total Number of Requestor of Thesis for the Month of {data.month_name} {data.year}
            </h2>
            <p className="text-sm text-chocolate/60">Thesis submission statistics by course</p>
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="section-card p-4 bg-gradient-to-br from-primary/10 to-primary/5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-chocolate/60 uppercase tracking-wide mb-1">Total Submissions</p>
              <p className="text-2xl font-bold text-chocolate">{data.summary.total_submissions}</p>
            </div>
            <div className="text-3xl opacity-50">📝</div>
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
              <p className="text-xs text-chocolate/60 uppercase tracking-wide mb-1">Delivered Over Time</p>
              <p className="text-2xl font-bold text-yellow-700">{data.summary.delivered_over_time}</p>
            </div>
            <div className="text-3xl opacity-50">⏰</div>
          </div>
        </div>
        <div className="section-card p-4 bg-gradient-to-br from-red-50 to-red-100/50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-chocolate/60 uppercase tracking-wide mb-1">Unserved</p>
              <p className="text-2xl font-bold text-red-700">{data.summary.unserved}</p>
            </div>
            <div className="text-3xl opacity-50">⏳</div>
          </div>
        </div>
      </div>

      {/* Chart and Course Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bar Chart */}
        <div className="section-card p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-chocolate mb-1">
              Requestor Distribution by Course
            </h3>
            <p className="text-xs text-chocolate/60">Visual breakdown of thesis requestors</p>
          </div>
          <div className="h-64">
            <Bar data={chartData} options={chartOptions} />
          </div>
        </div>

        {/* Course Breakdown Table */}
        <div className="section-card p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-chocolate mb-1">Course Breakdown</h3>
            <p className="text-xs text-chocolate/60">Detailed requestor count per course</p>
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
                {data.course_breakdown.map((course, idx) => (
                  <tr key={idx} className="border-t border-primary/10 hover:bg-accent/20 transition-colors">
                    <td className="px-4 py-3 text-chocolate font-medium">{course.course}</td>
                    <td className="px-4 py-3 text-chocolate/70 text-right font-medium">{course.count}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-primary/30 bg-primary/10 font-semibold">
                  <td className="px-4 py-3 text-chocolate">TOTAL</td>
                  <td className="px-4 py-3 text-chocolate text-right">{totalRequestors}</td>
                </tr>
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
                <td className="px-6 py-4 font-semibold text-chocolate w-1/2">Total Number of Thesis Submission</td>
                <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{data.summary.total_submissions}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate">No. of Delivered Thesis on Time</td>
                <td className="px-6 py-4 text-green-700 bg-green-50 font-medium text-right">{data.summary.delivered_on_time}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                <td className="px-6 py-4 font-semibold text-chocolate">No. of Delivered Thesis over Time</td>
                <td className="px-6 py-4 text-yellow-700 bg-yellow-50 font-medium text-right">{data.summary.delivered_over_time}</td>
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

