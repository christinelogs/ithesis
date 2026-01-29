import React, { useState, useEffect, useRef, useCallback } from 'react'
import { apiGet, buildApiUrl } from '../../../utils/api'
import { Bar } from 'react-chartjs-2'
import { Chart, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'

// Register Chart.js components
Chart.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend)

interface DailyData {
  department: string
  daily_counts: number[]
  subtotal: number
}

interface CourseBreakdown {
  course: string
  display_name: string
  user_count: number
}

interface MonthlyData {
  year: number
  month: number
  month_name: string
  daily_data: DailyData[]
  user_counts_by_dept?: Record<string, number>
  course_breakdown?: CourseBreakdown[]
  dept_course_breakdown?: Record<string, CourseBreakdown[]>
  summary: {
    male_users?: number
    female_users?: number
    male_requestors: number
    female_requestors: number
    total_unique_users?: number
    total_requests: number
    delivered_on_time: number
    delivered_over_time: number
    unserved: number
  }
}

export default function MonthlyThesisUsage() {
  const [data, setData] = useState<MonthlyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1)
  const [isExporting, setIsExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Refs for export
  const graphRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  const reportRef = useRef<HTMLDivElement>(null)
  
  // Ref to track if fetch is in progress (prevent multiple simultaneous requests)
  const isFetchingRef = useRef(false)
  
  // Ref to track consecutive errors (prevent hammering backend on persistent errors)
  const consecutiveErrorsRef = useRef(0)

  const fetchData = useCallback(async (silentRefresh = false) => {
    // Prevent multiple simultaneous requests
    if (isFetchingRef.current) {
      return
    }
    
    try {
      isFetchingRef.current = true
      
      // Only show loading spinner on initial load or manual refresh
      if (!silentRefresh) {
        setLoading(true)
      }
      
      const response = await apiGet(`/analytics/thesis-usage-monthly?year=${selectedYear}&month=${selectedMonth}`)
      
      if (!response.ok) {
        const errorText = await response.text()
        console.error('API Error Response:', errorText)
        throw new Error(`Failed to fetch data: ${response.status} ${response.statusText}`)
      }
      
      const result = await response.json()
      
      // Check if response has error flag
      if (result.error || result.partial) {
        const errorMsg = result.error_message || result.error || 'Unknown error occurred'
        console.warn('API returned partial/error data:', errorMsg)
        setError(errorMsg)
        consecutiveErrorsRef.current += 1
      } else {
        setError(null)
        consecutiveErrorsRef.current = 0 // Reset error counter on success
      }
      
      // Ensure data structure is valid
      if (!result.daily_data) result.daily_data = []
      if (!result.course_breakdown) result.course_breakdown = []
      if (!result.dept_course_breakdown) result.dept_course_breakdown = {}
      if (!result.summary) {
        result.summary = {
          male_users: 0,
          female_users: 0,
          male_requestors: 0,
          female_requestors: 0,
          total_unique_users: 0,
          total_requests: 0
        }
      }
      
      setData(result)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to fetch analytics data'
      console.error('Error fetching monthly thesis usage:', error)
      
      // Only show error on initial load or manual refresh, not on silent auto-refresh
      if (!silentRefresh) {
        setError(errorMessage)
      }
      
      consecutiveErrorsRef.current += 1
      
      // Set empty data structure to prevent crashes (only on initial load)
      if (!silentRefresh && !data) {
        setData({
          year: selectedYear,
          month: selectedMonth,
          month_name: new Date(selectedYear, selectedMonth - 1).toLocaleString('default', { month: 'long' }).toUpperCase(),
          daily_data: [],
          course_breakdown: [],
          dept_course_breakdown: {},
          summary: {
            male_users: 0,
            female_users: 0,
            male_requestors: 0,
            female_requestors: 0,
            total_unique_users: 0,
            total_requests: 0
          }
        })
      }
    } finally {
      setLoading(false)
      isFetchingRef.current = false
    }
  }, [selectedYear, selectedMonth])

  useEffect(() => {
    fetchData()
  }, [fetchData])
  
  // Auto-refresh active session data every 45 seconds
  // This provides real-time updates for course breakdown (active guest sessions)
  useEffect(() => {
    // Only auto-refresh if component is mounted and not currently loading/exporting
    if (loading || isExporting) {
      return
    }
    
    // Skip auto-refresh if there are too many consecutive errors (prevent backend overload)
    if (consecutiveErrorsRef.current >= 3) {
      console.warn('[ANALYTICS] Too many consecutive errors, pausing auto-refresh')
      return
    }
    
    const refreshInterval = setInterval(() => {
      // Prevent multiple simultaneous requests
      if (isFetchingRef.current) {
        console.log('[ANALYTICS] Fetch already in progress, skipping refresh')
        return
      }
      
      // Silently refresh data (don't show loading spinner for auto-refresh)
      fetchData(true)
    }, 45000) // 45 seconds - good balance between real-time feel and backend load
    
    return () => {
      clearInterval(refreshInterval)
    }
  }, [loading, isExporting, fetchData])

  // Prepare chart data - show courses/programs
  const getChartData = () => {
    if (!data?.course_breakdown || !Array.isArray(data.course_breakdown) || data.course_breakdown.length === 0) {
      return null
    }

    // Separate courses from Faculty/Non-Teaching and Outside Researcher
    const courses: Array<{ display_name: string; user_count: number }> = []
    const faculty: Array<{ display_name: string; user_count: number }> = []
    const outside: Array<{ display_name: string; user_count: number }> = []

    data.course_breakdown.forEach(course => {
      const displayName = course.display_name.replace('BSEd', 'BSED')
      const courseData = { display_name: displayName, user_count: course.user_count }
      
      if (displayName === 'Faculty/Non-Teaching') {
        faculty.push(courseData)
      } else if (displayName === 'Outside Researcher') {
        outside.push(courseData)
      } else {
        courses.push(courseData)
      }
    })

    // Sort courses by user count descending
    courses.sort((a, b) => b.user_count - a.user_count)
    
    // Combine: courses first, then Faculty/Non-Teaching, then Outside Researcher
    const allData = [...courses, ...faculty, ...outside]

    const labels: string[] = []
    const values: number[] = []

    allData.forEach(course => {
      labels.push(course.display_name)
      values.push(course.user_count)
    })

    // If no data at all, return null
    if (labels.length === 0) return null

    return {
      labels,
      datasets: [{
        label: 'Number of Users',
        data: values,
        backgroundColor: '#4472C4',
        borderColor: '#4472C4',
        borderWidth: 1
      }]
    }
  }

  // Get table data for courses/users
  const getTableData = () => {
    if (!data?.course_breakdown || !Array.isArray(data.course_breakdown) || data.course_breakdown.length === 0) {
      return []
    }

    // Separate courses from Faculty/Non-Teaching and Outside Researcher
    const courses: Array<{ display_name: string; user_count: number }> = []
    const faculty: Array<{ display_name: string; user_count: number }> = []
    const outside: Array<{ display_name: string; user_count: number }> = []

    data.course_breakdown.forEach(course => {
      const displayName = course.display_name.replace('BSEd', 'BSED')
      const courseData = { display_name: displayName, user_count: course.user_count }
      
      if (displayName === 'Faculty/Non-Teaching') {
        faculty.push(courseData)
      } else if (displayName === 'Outside Researcher') {
        outside.push(courseData)
      } else {
        courses.push(courseData)
      }
    })

    // Sort courses by user count descending
    courses.sort((a, b) => b.user_count - a.user_count)
    
    // Combine: courses first, then Faculty/Non-Teaching, then Outside Researcher
    const allData = [...courses, ...faculty, ...outside]

    return allData.map(course => ({
      course: course.display_name,
      users: course.user_count
    }))
  }

  // Get summary by department with courses
  const getSummaryByDept = () => {
    if (!data?.dept_course_breakdown || typeof data.dept_course_breakdown !== 'object') {
      return []
    }
    
    const deptOrder = ['CABE', 'CAS', 'CET', 'CICS', 'CTE']
    const deptNames: Record<string, string> = {
      'CABE': 'College of Accountancy, Business and Economics',
      'CAS': 'College of Arts and Sciences',
      'CET': 'College of Engineering Technology',
      'CICS': 'College of Informatics and Computing Sciences',
      'CTE': 'College of Teacher Education'
    }
    
    // Course display name mapping for summary table
    const summaryDisplayNames: Record<string, string> = {
      'BSBA HRM': 'BS BA',
      'BSBA MM': 'BS BA',
      'BSBA OM': 'BS BA',
      'BS MA': 'BS MA',
      'BS PA': 'BS PA',
      'BIT ELT': 'BEET',
      'BIT ELX': 'BSEET',
      'BIT I&C': 'ISCET',
      'BSEd English': 'BSED English',
      'BSEd Mathematics': 'BSED Mathematics',
      'BSEd Science': 'BSED Science',
    }
    
    // Map course to department for grouping
    const courseToDept: Record<string, string> = {
      'BSBA HRM': 'CABE',
      'BSBA MM': 'CABE',
      'BSBA OM': 'CABE',
      'BS MA': 'CABE',
      'BS PA': 'CABE',
      'BIT ELT': 'CET',
      'BIT ELX': 'CET',
      'BIT I&C': 'CET',
    }
    
    const summary: Array<{ dept: string; courses: Array<{ name: string; count: number }> }> = []
    
    deptOrder.forEach(deptCode => {
      const courses = data.dept_course_breakdown[deptCode] || []
      
      if (deptCode === 'CABE') {
        // For CABE: Group BSBA courses into "BS BA" and show BS MA, BS PA separately
        const bsbaCourses: Array<{ name: string; count: number }> = []
        const otherCourses: Array<{ name: string; count: number }> = []
        
        courses.forEach(c => {
          const displayName = c.display_name
          if (displayName === 'BSBA HRM' || displayName === 'BSBA MM' || displayName === 'BSBA OM') {
            bsbaCourses.push({ name: displayName, count: c.user_count })
          } else {
            otherCourses.push({ name: summaryDisplayNames[displayName] || displayName, count: c.user_count })
          }
        })
        
        const summaryCourses: Array<{ name: string; count: number }> = []
        
        // Add BS BA (sum of all BSBA courses)
        if (bsbaCourses.length > 0) {
          const bsbaTotal = bsbaCourses.reduce((sum, c) => sum + c.count, 0)
          summaryCourses.push({ name: 'BS BA', count: bsbaTotal })
        }
        
        // Add other courses (BS MA, BS PA)
        otherCourses.forEach(c => {
          summaryCourses.push(c)
        })
        
        if (summaryCourses.length > 0) {
          summary.push({
            dept: deptNames[deptCode],
            courses: summaryCourses
          })
        }
      } else if (deptCode === 'CET') {
        // For CET: Map to BSEET, BEET, BCET, ISCET
        const cetCourses: Array<{ name: string; count: number }> = []
        
        courses.forEach(c => {
          const displayName = c.display_name
          let summaryName = summaryDisplayNames[displayName] || displayName
          
          // Map BIT ELX to BSEET, BIT ELT to BEET, BCET stays BCET, BIT I&C to ISCET
          if (displayName === 'BIT ELX') {
            summaryName = 'BSEET'
          } else if (displayName === 'BIT ELT') {
            summaryName = 'BEET'
          } else if (displayName === 'BCET') {
            summaryName = 'BCET'
          } else if (displayName === 'BIT I&C') {
            summaryName = 'ISCET'
          } else if (c.course === 'Bachelor of Computer Engineering Technology') {
            // Handle full course name from backend
            summaryName = 'BCET'
          }
          
          cetCourses.push({ name: summaryName, count: c.user_count })
        })
        
        if (cetCourses.length > 0) {
          summary.push({
            dept: deptNames[deptCode],
            courses: cetCourses
          })
        }
      } else if (deptCode === 'CTE') {
        // For CTE: Make BSED all caps
        const cteCourses = courses.map(c => ({
          name: c.display_name.replace('BSEd', 'BSED'),
          count: c.user_count
        }))
        
        if (cteCourses.length > 0) {
          summary.push({
            dept: deptNames[deptCode],
            courses: cteCourses
          })
        }
      } else {
        // For other departments, show courses as-is
        if (courses.length > 0) {
          summary.push({
            dept: deptNames[deptCode] || deptCode,
            courses: courses.map(c => ({ name: c.display_name, count: c.user_count }))
          })
        }
      }
    })
    
    return summary
  }

  const handleExportGraph = async () => {
    if (!graphRef.current) return
    
    try {
      setIsExporting(true)
      const canvas = await html2canvas(graphRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true
      })
      
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('landscape', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = canvas.width
      const imgHeight = canvas.height
      const ratio = Math.min(pdfWidth / imgWidth, pdfHeight / imgHeight)
      const imgScaledWidth = imgWidth * ratio
      const imgScaledHeight = imgHeight * ratio
      
      // Add header with logo
      await addHeaderToPDF(pdf)
      
      pdf.addImage(imgData, 'PNG', (pdfWidth - imgScaledWidth) / 2, 50, imgScaledWidth, imgScaledHeight)
      pdf.save(`Total_System_Usage_${data?.month_name}_${data?.year}.pdf`)
    } catch (error) {
      console.error('Error exporting graph:', error)
      alert('Failed to export graph. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportTable = async () => {
    if (!tableRef.current) return
    
    try {
      setIsExporting(true)
      const canvas = await html2canvas(tableRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true
      })
      
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('landscape', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = canvas.width
      const imgHeight = canvas.height
      const ratio = Math.min(pdfWidth / imgWidth, pdfHeight / imgHeight)
      const imgScaledWidth = imgWidth * ratio
      const imgScaledHeight = imgHeight * ratio
      
      // Add header with logo
      await addHeaderToPDF(pdf)
      
      pdf.addImage(imgData, 'PNG', (pdfWidth - imgScaledWidth) / 2, 50, imgScaledWidth, imgScaledHeight)
      pdf.save(`Thesis_Usage_Table_${data?.month_name}_${data?.year}.pdf`)
    } catch (error) {
      console.error('Error exporting table:', error)
      alert('Failed to export table. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportFullReport = async () => {
    if (!reportRef.current) return
    
    try {
      setIsExporting(true)
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        height: reportRef.current.scrollHeight,
        windowHeight: reportRef.current.scrollHeight
      })
      
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('landscape', 'mm', 'a4')
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = canvas.width
      const imgHeight = canvas.height
      const ratio = pdfWidth / imgWidth
      const imgScaledWidth = pdfWidth
      const imgScaledHeight = imgHeight * ratio
      
      // Add header with logo
      await addHeaderToPDF(pdf)
      
      // Handle multi-page if content is too long
      let heightLeft = imgScaledHeight
      let position = 50
      
      pdf.addImage(imgData, 'PNG', 0, position, imgScaledWidth, imgScaledHeight)
      heightLeft -= pdfHeight - 50
      
      while (heightLeft > 0) {
        position = heightLeft - imgScaledHeight
        pdf.addPage()
        pdf.addImage(imgData, 'PNG', 0, position, imgScaledWidth, imgScaledHeight)
        heightLeft -= pdfHeight
      }
      
      pdf.save(`USE_of_Thesis_${data?.month_name}_${data?.year}.pdf`)
    } catch (error) {
      console.error('Error exporting full report:', error)
      alert('Failed to export report. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportOfficialPDF = async () => {
    try {
      setIsExporting(true)
      const url = `${buildApiUrl('/analytics/export-monthly-pdf')}?type=thesis-usage&year=${selectedYear}&month=${selectedMonth}`
      window.open(url, '_blank')
    } catch (error) {
      console.error('Error exporting official PDF:', error)
      alert('Failed to export official PDF. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportOfficialCSV = async () => {
    try {
      setIsExporting(true)
      const url = `${buildApiUrl('/analytics/export-monthly-csv')}?type=thesis-usage&year=${selectedYear}&month=${selectedMonth}`
      window.open(url, '_blank')
    } catch (error) {
      console.error('Error exporting CSV:', error)
      alert('Failed to download CSV. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  const addHeaderToPDF = async (pdf: jsPDF) => {
    try {
      // Load logo
      const logoImg = new Image()
      logoImg.src = '/batstate-u_logo.png'
      
      await new Promise((resolve) => {
        logoImg.onload = () => {
          const pdfWidth = pdf.internal.pageSize.getWidth()
          const logoWidth = 20
          const logoHeight = (logoImg.height / logoImg.width) * logoWidth
          
          // Add logo
          pdf.addImage(logoImg.src, 'PNG', 15, 10, logoWidth, logoHeight)
          
          // Add header text
          pdf.setFontSize(12)
          pdf.setFont('helvetica', 'bold')
          pdf.text('Republic of the Philippines', pdfWidth / 2, 15, { align: 'center' })
          pdf.text('BATANGAS STATE UNIVERSITY', pdfWidth / 2, 20, { align: 'center' })
          pdf.text('The National Engineering University', pdfWidth / 2, 25, { align: 'center' })
          pdf.text('Lipa Campus', pdfWidth / 2, 30, { align: 'center' })
          
          pdf.setFontSize(9)
          pdf.setFont('helvetica', 'normal')
          pdf.text('A Tanco Drive, Brgy. Marawoy Lipa City, Batangas, Philippines 4217', pdfWidth / 2, 35, { align: 'center' })
          pdf.text('(+63 43) 980-0385; 980-0387; 980-0392 to 94 loc. 3110', pdfWidth / 2, 40, { align: 'center' })
          pdf.text('library.lipa@g.batstate-u.edu.ph', pdfWidth / 2, 45, { align: 'center' })
          pdf.text('http://www.library.batstate-u.edu.ph', pdfWidth / 2, 50, { align: 'center' })
          
          resolve(null)
        }
        logoImg.onerror = () => resolve(null) // Continue even if logo fails
      })
    } catch (error) {
      console.error('Error adding header:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        <div className="text-chocolate/60 text-sm">Loading monthly thesis usage data...</div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <div className="text-4xl">📊</div>
        <div className="text-chocolate/60 text-sm">No data available for the selected period</div>
      </div>
    )
  }

  const daysInMonth = data.daily_data[0]?.daily_counts.length || 31
  const chartData = getChartData()
  const tableData = getTableData()
  const summaryByDept = getSummaryByDept()
  // Use backend's total unique users (more accurate than summing course breakdown)
  const totalUsers = data.summary.total_unique_users ?? data.summary.total_requests ?? 0
  const maleUsers = data.summary.male_users ?? data.summary.male_requestors
  const femaleUsers = data.summary.female_users ?? data.summary.female_requestors

  return (
    <div className="space-y-6">
      {/* Error Banner */}
      {error && (
        <div className="section-card p-4 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-center gap-3">
            <span className="text-red-600 text-xl">⚠️</span>
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-800">Error Loading Analytics</p>
              <p className="text-xs text-red-600 mt-1">{error}</p>
            </div>
            <button
              onClick={() => {
                setError(null)
                fetchData()
              }}
              className="text-xs px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      )}
      
      {/* Header Section */}
      <div className="section-card p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-chocolate mb-2">
              USE of Thesis for the Month of {data.month_name} {data.year}
            </h2>
            <p className="text-sm text-chocolate/60">Daily usage breakdown by department</p>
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
                onClick={handleExportGraph}
                disabled={isExporting}
                className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <span>📊</span> Export Graph
              </button>
              <button
                onClick={handleExportTable}
                disabled={isExporting}
                className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <span>📄</span> Export Table
              </button>
              <button
                onClick={handleExportFullReport}
                disabled={isExporting}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <span>📑</span> {isExporting ? 'Exporting...' : 'Export Full Report'}
              </button>
              <button
                onClick={handleExportOfficialPDF}
                disabled={isExporting}
                className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <span>🖨</span> Export Official PDF
              </button>
              <button
                onClick={handleExportOfficialCSV}
                disabled={isExporting}
                className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <span>⬇️</span> Download CSV
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Graph and Table Section */}
      <div className="section-card p-6" ref={reportRef}>
        <div className="mb-6">
          <h3 className="text-xl font-bold text-chocolate mb-2">
            Total System Usage for the Month of {data.month_name} {data.year}
          </h3>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Bar Chart */}
          <div ref={graphRef} className="bg-white p-4 border border-primary/20 rounded-lg">
            {chartData ? (
              <Bar
                key={`chart-${data?.year}-${data?.month}-${chartData.labels.length}`}
                data={chartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: true,
                  plugins: {
                    legend: {
                      display: false
                    },
                    tooltip: {
                      backgroundColor: 'rgba(0,0,0,0.8)',
                      titleColor: 'white',
                      bodyColor: 'white'
                    },
                    title: {
                      display: true,
                      text: `Total System Usage for the Month of ${data.month_name} ${data.year}`,
                      font: {
                        size: 14,
                        weight: 'bold'
                      },
                      padding: {
                        bottom: 20
                      }
                    }
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      ticks: {
                        stepSize: 5,
                        max: Math.max(...chartData.datasets[0].data, 20) + 5
                      },
                      title: {
                        display: true,
                        text: 'Number of Users'
                      }
                    },
                    x: {
                      ticks: {
                        maxRotation: 45,
                        minRotation: 45
                      }
                    }
                  }
                }}
                height={300}
              />
            ) : (
              <div className="flex items-center justify-center h-[300px] text-chocolate/60">
                No chart data available
            </div>
            )}
          </div>

          {/* Table beside chart */}
          <div className="bg-white p-4 border border-primary/20 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-primary/10 border-b border-primary/20">
                  <th className="px-4 py-3 text-left font-semibold text-chocolate">Course</th>
                  <th className="px-4 py-3 text-right font-semibold text-chocolate">No. of Users</th>
                </tr>
              </thead>
              <tbody>
                {tableData.length > 0 ? (
                  <>
                    {tableData.map((row, idx) => (
                      <tr key={idx} className="border-b border-primary/10 hover:bg-accent/10 transition-colors">
                        <td className="px-4 py-3 text-chocolate">{row.course}</td>
                        <td className="px-4 py-3 text-chocolate/70 font-medium text-right">{row.users}</td>
                      </tr>
                    ))}
                    <tr className="bg-primary/10 font-semibold">
                      <td className="px-4 py-3 text-chocolate">TOTAL</td>
                      <td className="px-4 py-3 text-chocolate font-medium text-right">{totalUsers}</td>
                    </tr>
                  </>
                ) : (
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-center text-chocolate/60">No course data available</td>
                  </tr>
                )}
              </tbody>
            </table>
        </div>
      </div>

      {/* Daily Usage Table */}
        <div ref={tableRef} className="mb-6">
          <h3 className="text-lg font-semibold text-chocolate mb-3">Daily Usage Breakdown</h3>
          <div className="overflow-x-auto border border-primary/20 rounded-lg">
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

      {/* Summary Table */}
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-chocolate mb-3">SUMMARY</h3>
          <div className="border border-primary/20 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                  <td className="px-6 py-4 font-semibold text-chocolate w-1/2">Number of Male Users</td>
                  <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{maleUsers}</td>
              </tr>
              <tr className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                  <td className="px-6 py-4 font-semibold text-chocolate">Number of Female Users</td>
                  <td className="px-6 py-4 text-chocolate/70 bg-accent/30 font-medium text-right">{femaleUsers}</td>
              </tr>
                {summaryByDept.map((deptItem, deptIdx) => (
                  <React.Fragment key={deptIdx}>
                    <tr className="bg-primary/5 border-b border-primary/10">
                      <td colSpan={2} className="px-6 py-3 font-bold text-chocolate text-base">
                        {deptItem.dept}
                      </td>
              </tr>
                    {deptItem.courses.map((course, courseIdx) => (
                      <tr key={courseIdx} className="bg-white border-b border-primary/10 hover:bg-accent/10 transition-colors">
                        <td className="px-6 py-2 pl-12 text-chocolate text-sm">{course.name}</td>
                        <td className="px-6 py-2 text-chocolate/70 bg-accent/30 font-medium text-right">{course.count}</td>
              </tr>
                    ))}
                  </React.Fragment>
                ))}
                <tr className="bg-primary/10 font-semibold">
                  <td className="px-6 py-4 text-chocolate">Total Number of Users</td>
                  <td className="px-6 py-4 text-chocolate font-medium text-right">
                    {(() => {
                      // Calculate total from course breakdown (sum of all courses + faculty + outside)
                      const courseTotal = data.course_breakdown?.reduce((sum, course) => sum + (course.user_count || 0), 0) || 0
                      // Use the calculated total from course breakdown for accuracy
                      // This ensures the total matches the sum of all individual counts
                      return courseTotal
                    })()}
                  </td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </div>
  )
}
