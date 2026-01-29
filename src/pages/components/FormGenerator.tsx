import { useEffect, useState } from 'react'
import CertificateRequestForm from './CertificateRequestForm'
import { buildApiUrl } from '../../utils/api'
import { sanitizeFilenamePart, triggerBlobDownload } from '../../utils/download'

interface ThesisLike {
  id: number
  title: string
  authors: string[]
  department: string
  yearSubmitted?: number
  trackingCode?: string
}

interface FormGeneratorProps {
  thesis: ThesisLike
  onClose: () => void
  onGenerated?: () => void
}

export default function FormGenerator({ thesis, onClose, onGenerated }: FormGeneratorProps) {
  const [studentNames, setStudentNames] = useState<string[]>([...thesis?.authors || [], ''])
  const [department, setDepartment] = useState<string>(thesis?.department || '')
  const [title, setTitle] = useState<string>(thesis?.title || '')
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [chapters, setChapters] = useState<{ [key: string]: boolean }>({
    chapter_1: false,
    chapter_2: false,
    chapter_3: false,
    chapter_4: false,
    chapter_5: false,
  })
  const [isGenerating, setIsGenerating] = useState(false)
  const [showRequestForm, setShowRequestForm] = useState(true)
  const [requestorData, setRequestorData] = useState<any>(null)

  useEffect(() => {
    if (!thesis) return
    setStudentNames([...thesis.authors || [], ''])
    setDepartment(thesis.department || '')
    setTitle(thesis.title || '')
    setDate(new Date().toISOString().split('T')[0])
  }, [thesis])

  const handleRequestFormSuccess = (data: any) => {
    setRequestorData(data);
    setShowRequestForm(false);
    // Librarian will review fields and click Generate manually
  };

  const generatePdf = async (requestorInfo?: any) => {
    setIsGenerating(true)
    try {
      if (!thesis?.id) {
        alert('No thesis ID provided.');
        setIsGenerating(false);
        return;
      }

      const selected = Object.entries(chapters).filter(([, v]) => v).map(([k]) => k)
      if (selected.length !== 1) {
        alert('Please select exactly one chapter to generate the form.')
        setIsGenerating(false)
        return
      }

      // Build URL with requestor info and form data as query params
      const params = new URLSearchParams({
        thesis: thesis.id.toString(),
        type: 'form'
      });
      
      // Add custom form data (authors, department, title, date)
      const validStudentNames = studentNames.filter(name => name.trim() !== "");
      if (validStudentNames.length > 0) {
        params.append('authors', validStudentNames.join(','));
      }
      if (department) {
        params.append('department', department);
      }
      if (title) {
        params.append('title', title);
      }
      if (date) {
        params.append('date', date);
      }
      
      // Add chapter selections
      Object.keys(chapters).forEach(key => {
        params.append(key, chapters[key] ? 'true' : 'false');
      });
      
      if (requestorInfo || requestorData) {
        const info = requestorInfo || requestorData;
        if (info.requestor_name) params.append('requestor_name', info.requestor_name);
        if (info.gender) params.append('gender', info.gender);
        if (info.category) params.append('category', info.category);
        if (info.course) params.append('course', info.course);
      }

      const url = buildApiUrl(`/generate-document-from-library?${params.toString()}`);
      const response = await fetch(url, { method: 'GET' });
      
      if (!response.ok) {
        const text = await response.text();
        console.error('Backend PDF fetch error:', text);
        throw new Error('Failed to generate consent form on backend');
      }

      const blob = await response.blob();

      const chapterKey = selected[0]
      const chapterNum = chapterKey.replace('chapter_', '')
      const chapterLabel = `Chapter${chapterNum}`
      const tracking = sanitizeFilenamePart(thesis?.trackingCode || 'UNKNOWN')
      const filename = `Form_${tracking}_${chapterLabel}.pdf`
      triggerBlobDownload(blob, filename)

      if (onGenerated) onGenerated()
      alert('Form generated and downloaded successfully!')
      onClose()
    } catch (error) {
      console.error('❌ Error generating PDF:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
      alert(`Failed to generate PDF: ${errorMessage}`)
    } finally {
      setIsGenerating(false)
    }
  }

  // Show request form first
  if (showRequestForm) {
    return (
      <CertificateRequestForm
        thesis={thesis}
        docType="form"
        onClose={onClose}
        onSuccess={handleRequestFormSuccess}
      />
    );
  }

  return (
    <div className="fixed inset-0 bg-gray-400 bg-opacity-20 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold">Generate Form</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="bg-blue-50 p-4 rounded-lg">
            <p className="text-sm text-blue-800">
              <strong>Consent Form:</strong> This generates a publicity consent form for thesis/dissertation scanning services, allowing selective sharing of academic work through the library's online document delivery system.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Author(s) Name(s)</label>
            <div className="space-y-2">
              {studentNames.map((name, i) => (
                <input
                  key={i}
                  value={name}
                  onChange={(e) => setStudentNames(prev => prev.map((n, idx) => idx === i ? e.target.value : n))}
                  placeholder={`Author ${i + 1} Name`}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Thesis/Dissertation Title</label>
            <textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter the complete title of your thesis/dissertation"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Department</label>
            <input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Department/College"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Chapter Selection (check chapters you allow to be shared)
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chapters.chapter_1}
                  onChange={(e) => setChapters(prev => ({ ...prev, chapter_1: e.target.checked }))}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Chapter 1 - Introduction</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chapters.chapter_2}
                  onChange={(e) => setChapters(prev => ({ ...prev, chapter_2: e.target.checked }))}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Chapter 2 - Review of Related Literature</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chapters.chapter_3}
                  onChange={(e) => setChapters(prev => ({ ...prev, chapter_3: e.target.checked }))}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Chapter 3 - Methodology</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chapters.chapter_4}
                  onChange={(e) => setChapters(prev => ({ ...prev, chapter_4: e.target.checked }))}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Chapter 4 - Results and Discussion</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer md:col-span-2">
                <input
                  type="checkbox"
                  checked={chapters.chapter_5}
                  onChange={(e) => setChapters(prev => ({ ...prev, chapter_5: e.target.checked }))}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Chapter 5 - Summary, Conclusion, and Recommendations</span>
              </label>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Note: Only one chapter will be delivered per request. Full copies will not be provided.
            </p>
          </div>
        </div>
        <div className="flex justify-end items-center gap-3 p-6 border-t border-gray-200">
          <button onClick={onClose} className="px-4 py-2 text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300">Cancel</button>
          <button
            onClick={() => generatePdf()}
            disabled={isGenerating}
            className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary-dark disabled:opacity-50"
          >
            {isGenerating ? 'Generating…' : 'Generate Form'}
          </button>
        </div>
      </div>
    </div>
  )
}
