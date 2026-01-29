import { useState, useEffect } from 'react'
import LibrarianLayout from './LibrarianLayout'
import CertificateGenerator from '../components/CertificateGenerator'
import FormGenerator from '../components/FormGenerator'
import { buildApiUrl } from '../../utils/api'

interface ApprovedThesis {
  id: number
  title: string
  authors: string[]
  department: string
  submittedAt: string
  approvedAt: string
  trackingCode: string
  hasCertificate: boolean
  hasForm: boolean
}

// Shared CTA styling to keep certificate/form buttons aligned but visually distinct
const actionButtonBase =
  'inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/70'
const certificateButtonClasses = `${actionButtonBase} bg-primary text-white shadow-sm hover:bg-primary-dark`
const formButtonClasses = `${actionButtonBase} border border-primary/40 bg-white text-primary shadow-sm hover:bg-primary/10`

export default function CertificationsForms({ route = '/librarian/certifications' }: { route?: string }) {
  const [theses, setTheses] = useState<ApprovedThesis[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showCertificateGenerator, setShowCertificateGenerator] = useState(false)
  const [selectedThesis, setSelectedThesis] = useState<ApprovedThesis | null>(null)
  const [showFormGenerator, setShowFormGenerator] = useState(false)
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [pageSize] = useState(10)

  const fetchApprovedTheses = async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({ status: 'approved', page: currentPage.toString(), page_size: pageSize.toString() })
      const response = await fetch(buildApiUrl(`/theses/browse?${params}`))
      if (!response.ok) throw new Error('Failed to fetch approved theses')
      const data = await response.json()
      setTotalCount(data.count || 0)
      const results: ApprovedThesis[] = []
      for (const t of data.results) {
        let hasCertificate = false
        let hasForm = false
        try {
          const certRes = await fetch(buildApiUrl(`/generated-docs?thesis=${t.id}&type=certificate`))
          const certJson = await certRes.json().catch(()=>({results:[]}))
          hasCertificate = (certJson.results||[]).length>0
          if (hasCertificate) console.log(`Found certificate for thesis ${t.id}`)
          const formRes = await fetch(buildApiUrl(`/generated-docs?thesis=${t.id}&type=form`))
          const formJson = await formRes.json().catch(()=>({results:[]}))
          hasForm = (formJson.results||[]).length>0
          if (hasForm) console.log(`Found form for thesis ${t.id}`)
        } catch (err) {
          console.error(`Error checking docs for thesis ${t.id}:`, err)
        }
        results.push({
          id: t.id,
          title: t.title,
          authors: Array.isArray(t.authors) ? t.authors : [],
          department: t.department,
          submittedAt: t.submittedAt,
          approvedAt: t.approvedAt,
          trackingCode: t.trackingCode,
          hasCertificate,
          hasForm,
        })
      }
      setTheses(results)
    } catch (err) {
      console.error('Error fetching approved theses:', err)
      setError('Failed to load approved theses. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchApprovedTheses() }, [currentPage])

  const handleGenerateCertificate = async (thesis: ApprovedThesis) => {
    // Directly show the certificate generator; it will auto-generate and download
    setSelectedThesis(thesis)
    setShowCertificateGenerator(true)
  }

  const handleGenerateForm = async (thesis: ApprovedThesis) => {
    // Directly show the form generator; it will auto-generate and download
    setSelectedThesis(thesis)
    setShowFormGenerator(true)
  }

  const handleDocumentGenerated = () => {
    // Refresh the data to update hasCertificate/hasForm flags
    fetchApprovedTheses()
  }
  // Single page view: pagination handlers not used

  return (
    <LibrarianLayout route={route}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Certificates and Forms</h1>
          <p className="mt-1 text-sm text-chocolate/70">Generate and print certificates or request forms instantly after thesis approval</p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
          <div className="flex">
            <div className="ml-3">
              <p className="text-sm text-red-800">{error}</p>
              <button onClick={fetchApprovedTheses} className="mt-2 text-sm text-red-600 hover:text-red-500 underline">Try again</button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 section-card p-0">
        <div className="w-full">
          <table className="w-full text-sm table-fixed">
            <thead className="bg-accent/40 text-chocolate/80">
              <tr>
                <th className="px-3 py-3 text-left font-semibold w-[25%] whitespace-normal break-words">Student Name</th>
                <th className="px-3 py-3 text-left font-semibold w-[35%] whitespace-normal break-words">Title</th>
                <th className="px-3 py-3 text-left font-semibold w-[15%]">Submitted</th>
                <th className="px-3 py-3 text-left font-semibold w-[12.5%]">Certificate</th>
                <th className="px-3 py-3 text-left font-semibold w-[12.5%]">Form</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-t border-primary/10">
                    <td className="px-3 py-4"><div className="h-3 w-24 rounded bg-chocolate/10" /></td>
                    <td className="px-3 py-4"><div className="h-3 w-32 rounded bg-chocolate/10" /></td>
                    <td className="px-3 py-4"><div className="h-3 w-16 rounded bg-chocolate/10" /></td>
                    <td className="px-3 py-4"><div className="h-9 w-20 rounded-full bg-chocolate/10" /></td>
                    <td className="px-3 py-4"><div className="h-9 w-20 rounded-full bg-chocolate/10" /></td>
                  </tr>
                ))
              ) : theses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-chocolate/60">No approved theses found</td>
                </tr>
              ) : (
                theses.map((thesis) => (
                  <tr key={thesis.id} className="border-t border-primary/10 hover:bg-accent/20">
                  <td className="px-3 py-4 text-chocolate whitespace-normal break-words">
                    {(thesis.authors || []).join(', ')}
                  </td>
                  <td className="px-3 py-4 text-chocolate whitespace-normal break-words">
                    {thesis.title}
                  </td>
                    <td className="px-3 py-4 text-chocolate/70 text-xs">
                      {new Date(thesis.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex justify-center">
                        <button onClick={() => handleGenerateCertificate(thesis)} className={certificateButtonClasses}>
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5 3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          Generate Certificate
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex justify-center">
                        <button onClick={() => handleGenerateForm(thesis)} className={formButtonClasses}>
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v8m4-4H8m11 6H5a2 2 0 01-2-2V6a2 2 0 012-2h8l6 6v8a2 2 0 01-2 2z" />
                          </svg>
                          Generate Form
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        {totalCount > 0 && (
          <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-primary/10">
            <div className="text-xs text-chocolate/60">
              Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} theses
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="rounded-full border border-primary/20 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-xs text-chocolate/70">
                Page {currentPage} of {Math.ceil(totalCount / pageSize)}
              </span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(Math.ceil(totalCount / pageSize), prev + 1))}
                disabled={currentPage >= Math.ceil(totalCount / pageSize)}
                className="rounded-full border border-primary/20 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {showCertificateGenerator && selectedThesis && (
        <CertificateGenerator
          thesis={selectedThesis}
          autoGenerate={false}
          onGenerated={() => {
            setTheses(prev => prev.map(t => t.id === selectedThesis.id ? { ...t, hasCertificate: true } : t))
            handleDocumentGenerated()
          }}
          onClose={() => {
            setShowCertificateGenerator(false)
            setSelectedThesis(null)
            // Refresh data to ensure consistency
            handleDocumentGenerated()
          }}
        />
      )}
      {showFormGenerator && selectedThesis && (
        <FormGenerator
          thesis={selectedThesis}
          onGenerated={() => {
            setTheses(prev => prev.map(t => t.id === selectedThesis.id ? { ...t, hasForm: true } : t))
            handleDocumentGenerated()
          }}
          onClose={() => {
            setShowFormGenerator(false)
            setSelectedThesis(null)
            // Refresh data to ensure consistency
            handleDocumentGenerated()
          }}
        />
      )}
    </LibrarianLayout>
  )
}


