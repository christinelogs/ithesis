import { useMemo, useRef, useState } from 'react'
import {
  ABSTRACT_MAX_WORDS,
  countWords,
  extractThesisFieldsFromPdf,
  limitWords,
  normalizeExtractedAbstract,
  splitAuthorsIfCommaSeparated,
} from '../../utils/uploadThesisAutofill'
import UploadThesisReadFirstModal from '../components/UploadThesisReadFirstModal'

export default function UploadThesis() {
  // Authors array - single format for all submissions
  const [authors, setAuthors] = useState<string[]>([''])
  const [department, setDepartment] = useState('')
  const [title, setTitle] = useState('')
  const [keywords, setKeywords] = useState('')
  const [adviser, setAdviser] = useState('')
  const [abstract, setAbstract] = useState('')
  const [submissionType, setSubmissionType] = useState<'new' | 'resubmission'>('new')
  const [file, setFile] = useState<File | null>(null)
  const [executiveSummaryFile, setExecutiveSummaryFile] = useState<File | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [successOpen, setSuccessOpen] = useState(false)
  const [trackingCode, setTrackingCode] = useState<string>('')
  const [validationMessage, setValidationMessage] = useState<string>('')
  const [executiveSummaryMessage, setExecutiveSummaryMessage] = useState<string>('')
  const [isValidating, setIsValidating] = useState(false)
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false)
  const [duplicateInfo, setDuplicateInfo] = useState<any>(null)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [readFirstOpen, setReadFirstOpen] = useState(true)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const executiveSummaryInputRef = useRef<HTMLInputElement | null>(null)

  const departments = useMemo(
    () => [
      { code: 'CABE', name: 'College of Accountancy, Business, and Economics (CABE)' },
      { code: 'CAS',  name: 'College of Arts and Sciences (CAS)' },
      { code: 'CICS', name: 'College of Informatics and Computing Sciences (CICS)' },
      { code: 'CET',  name: 'College of Engineering Technology (CET)' },
      { code: 'CTE',  name: 'College of Teacher Education (CTE)' },
    ],
    [],
  )

  const abstractWordCount = countWords(abstract)
  const isAbstractValid = abstractWordCount <= ABSTRACT_MAX_WORDS && abstractWordCount > 0
  
  const canSubmit =
    authors.some(author => author.trim() !== '') &&
    department.trim() !== '' &&
    title.trim() !== '' &&
    abstract.trim() !== '' &&
    isAbstractValid &&
    file !== null &&
    executiveSummaryFile !== null

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setConfirmOpen(true)
  }

  const generateTrackingCode = () => {
    const year = new Date().getFullYear()
    const randomFive = Math.floor(10000 + Math.random() * 90000)
    return `THS-${year}-${String(randomFive).padStart(5, '0')}`
  }

  const applyAutoFilledFields = (
    extracted: {
      authors: string
      authors_list?: string[]
      title: string
      abstract: string
      adviser: string
      department_code: string
    },
    opts: { allowAbstract: boolean; allowTitle: boolean },
  ) => {
    // Only fill if the user hasn't already provided values.
    if ((extracted.authors_list && extracted.authors_list.length) || extracted.authors.trim()) {
      setAuthors((prev) => {
        const allEmpty = prev.every((a) => a.trim() === '')
        if (!allEmpty) return prev
        const fromList = (extracted.authors_list || []).map((a) => a.toUpperCase()).filter(Boolean)
        if (fromList.length) return fromList
        const parsed = splitAuthorsIfCommaSeparated(extracted.authors.toUpperCase())
        return parsed.length ? parsed : prev
      })
    }
    if (opts.allowTitle && extracted.title.trim()) {
      setTitle((prev) => (prev.trim() ? prev : extracted.title.toUpperCase()))
    }
    if (opts.allowAbstract && extracted.abstract.trim()) {
      setAbstract((prev) => (prev.trim() ? prev : normalizeExtractedAbstract(extracted.abstract)))
    }
    if (extracted.adviser.trim()) {
      setAdviser((prev) => (prev.trim() ? prev : extracted.adviser.toUpperCase()))
    }
    if (extracted.department_code.trim()) {
      setDepartment((prev) => (prev.trim() ? prev : extracted.department_code.toUpperCase()))
    }
  }

  const finalizeSubmit = async () => {
    setConfirmOpen(false)
    if (!file) return

    setIsValidating(true)
    setValidationMessage('🔄 Validating PDF file...')

    const form = new FormData()
    
    // Send authors as JSON array
    const validAuthors = authors.filter(author => author.trim() !== '')
    form.append('authors', JSON.stringify(validAuthors))
    
    form.append('department_code', department)
    form.append('title', title)
    form.append('keywords', keywords)
    form.append('adviser', adviser)
    form.append('abstract', abstract)
    form.append('submissionType', submissionType)
    form.append('file', file)
    form.append('executive_summary', executiveSummaryFile)

    try {
      const { enhancedFetch } = await import('../../utils/enhancedFetch')
      const { buildApiUrl } = await import('../../utils/api')
      const res = await enhancedFetch(buildApiUrl('/theses/submit'), { method: 'POST', body: form })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        
        // Handle duplicate thesis errors
        if (res.status === 409 && err.error === 'Duplicate thesis detected') {
          setDuplicateInfo(err.duplicate_info)
          setDuplicateModalOpen(true)
          setIsValidating(false)
          return
        }
        
        
        // Handle detailed validation errors
        if (err.message) {
          setValidationMessage(err.message)
          setIsValidating(false)
          return
        }
        
        throw new Error(err.error || 'Failed to submit thesis')
      }
      const data = await res.json()
      setValidationMessage(data.message || '✅ Thesis submitted successfully!')
      setTrackingCode(data.trackingCode || '')
      
      // Reset form state after successful submission
      setAuthors([''])
      setDepartment('')
      setTitle('')
      setKeywords('')
      setAdviser('')
      setAbstract('')
      setSubmissionType('new')
      setFile(null)
      setExecutiveSummaryFile(null)
      setValidationMessage('')
      setExecutiveSummaryMessage('')
      
      // Reset file inputs
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      if (executiveSummaryInputRef.current) {
        executiveSummaryInputRef.current.value = ''
      }
      
      setSuccessOpen(true)
    } catch (e: any) {
      setValidationMessage(`❌ ${e?.message || 'Submission failed'}`)
    } finally {
      setIsValidating(false)
    }
  }

  return (
    <main className="bg-white">
      <UploadThesisReadFirstModal isOpen={readFirstOpen} onContinue={() => setReadFirstOpen(false)} />
      <div className="container-page max-w-full lg:max-w-[1440px] mx-auto px-4 py-6">
        <div className="rounded-[28px] bg-white border border-primary/10 shadow-soft">
          <div className="px-6 sm:px-8 pt-6 pb-4">
            <h1 className="text-3xl font-extrabold text-chocolate">Upload Thesis</h1>
            <p className="mt-1 text-[12px] text-chocolate/70">
              Please provide the required details and upload your document. Fields marked with ★ are required.
            </p>
          </div>

          <form onSubmit={onSubmit} className="px-6 sm:px-8 pb-8">
            <div className="grid sm:grid-cols-2 gap-8">
              <section>
                <p className="text-sm font-semibold text-chocolate">Student Info</p>
                
                {/* Authors - Multiple authors format */}
                <div className="mt-3 space-y-3">
                  <label className="block text-xs font-semibold text-chocolate">Author/s Information ★</label>
                  
                  {/* Author Information Guidelines */}
                  <div className="bg-accent/20 border border-primary/20 rounded-lg p-4 mb-3">
                    <h4 className="text-sm font-semibold text-chocolate mb-2">Author/s Information</h4>
                    <p className="text-xs text-chocolate/80 mb-2">
                      (please <strong>UPPERCASE LETTERS</strong> with Ms./Mr. - <strong>FIRST NAME</strong> * <strong>MIDDLE INITIAL.</strong> <strong>LAST NAME</strong>, <strong>NAME SUFFIX</strong>)
                    </p>
                    <p className="text-xs text-chocolate/80 mb-2">
                      eg. <strong>Mr. JUAN C. DELA CRUZ, JR.</strong>, <strong>Mr. APOLINARIO R. APACIBLE</strong>, and <strong>Ms. GREGORIA A. DE JESUS</strong>
                    </p>
                    <p className="text-xs text-chocolate/80">
                      Please ensure accurateness of the spelling of the NAME/S as this will be placed in your certificate. Separate names with comma.
                    </p>
                  </div>
                  
                  <p className="text-xs text-chocolate/60 mb-2">Add all authors for this thesis. At least one author is required.</p>
                  {authors.map((author, index) => (
                    <div key={index} className="flex gap-2">
                      <input
                        placeholder={`Author ${index + 1} Full Name`}
                        value={author}
                        onChange={(e) => {
                          const newAuthors = [...authors]
                          newAuthors[index] = e.target.value
                          setAuthors(newAuthors)
                        }}
                        className="flex-1 rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                      {authors.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const newAuthors = authors.filter((_, i) => i !== index)
                            setAuthors(newAuthors)
                          }}
                          className="px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md border border-red-200 hover:border-red-300"
                          title="Remove this author"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAuthors([...authors, ''])}
                    className="text-sm text-primary hover:underline flex items-center gap-1"
                  >
                    <span>+</span> Add Another Author
                  </button>
                </div>

                <div className="mt-6">
                  <label className="block text-sm font-semibold text-chocolate">Department ★</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </section>

              <section>
                <p className="text-sm font-semibold text-chocolate">Thesis Details</p>
                <div className="mt-3">
                  <label className="block text-sm font-semibold text-chocolate">Thesis Title ★</label>
                  <p className="mt-1 text-xs text-chocolate/70">
                    Please ensure accurateness of the spelling of the <strong>TITLE OF YOUR STUDY</strong> in a <strong>CAPITALIZE FORMAT</strong> as this will be placed in your certificate.
                  </p>
                  <input
                    placeholder="Enter Thesis Title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                {/* Keywords removed: AI will derive tags on view; kept internally via autoFill before submit */}
                <div className="mt-4">
                  <label className="block text-sm font-semibold text-chocolate">Adviser ★</label>
                  <input
                    placeholder="Enter Name of Adviser"
                    value={adviser}
                    onChange={(e) => setAdviser(e.target.value)}
                    className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div className="mt-4">
                  <label className="block text-sm font-semibold text-chocolate">Submission Type ★</label>
                  <div className="mt-2 flex items-center gap-6 text-sm text-chocolate">
                    <label className="inline-flex items-center gap-2">
                      <input type="radio" checked={submissionType==='new'} onChange={()=>setSubmissionType('new')} />
                      <span>New Thesis</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="radio" checked={submissionType==='resubmission'} onChange={()=>setSubmissionType('resubmission')} />
                      <span>Resubmission</span>
                    </label>
                  </div>
                </div>
              </section>
            </div>

            <div className="mt-8 grid sm:grid-cols-2 gap-8">
              <section>
                <h3 className="text-sm font-semibold text-chocolate">Full Manuscript with signed approval sheet (in PDF) *</h3>
                
                <div className="mt-2 mb-3">
                  <p className="text-sm text-chocolate/80">
                    Kindly upload your Full Manuscript with signed approval sheet. You can only submit <strong>ONCE</strong>.
                  </p>
                  <p className="text-sm text-chocolate/80 mt-1">
                    Make sure that the uploaded file is the <strong>FINAL COPY</strong>.
                  </p>
                </div>
                
                <p className="text-xs text-chocolate/60 mb-4">
                  Upload 1 supported file: PDF.
                </p>

                <div className="border-2 border-dashed border-primary/20 bg-accent/20 rounded-lg p-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const selectedFile = e.target.files?.[0] ?? null
                      setFile(selectedFile)
                      setValidationMessage('')
                      
                      if (selectedFile) {
                        // Basic client-side validation
                        if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
                          setValidationMessage('❌ Please select a PDF file')
                          return
                        }

                        // Backend-only extraction for auto-fill (authors/title/abstract)
                        setValidationMessage('🔄 Uploading PDF & extracting details...')
                        try {
                          const extracted = await extractThesisFieldsFromPdf(selectedFile)
                          // Manuscript upload: DO NOT auto-fill abstract (abstract comes from Executive Summary)
                          applyAutoFilledFields(extracted, { allowAbstract: false, allowTitle: true })
                          setValidationMessage('✅ PDF uploaded - details extracted')
                        } catch (err: any) {
                          setValidationMessage(`⚠️ PDF uploaded, but extraction failed: ${err?.message || 'Unknown error'}`)
                        }
                      }
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-chocolate/70">
                      {file ? (
                        <span>Selected: {file.name}</span>
                      ) : (
                        <span>No file selected. PDF only.</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2"
                    >
                      <span>↑</span> Add file
                    </button>
                  </div>
                </div>
                
                {/* Validation Message Display */}
                {validationMessage && (
                  <div className={`mt-3 p-3 rounded-lg text-sm ${
                    validationMessage.includes('❌') 
                      ? 'bg-red-50 text-red-700 border border-red-200' 
                      : validationMessage.includes('✅') 
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : validationMessage.includes('🔄')
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-gray-50 text-gray-700 border border-gray-200'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{validationMessage.split(' ')[0]}</span>
                      <span>{validationMessage.substring(validationMessage.indexOf(' ') + 1)}</span>
                    </div>
                  </div>
                )}
              </section>
              <section>
                <label className="block text-sm font-semibold text-chocolate">Abstract ★</label>
                <textarea
                  placeholder={`Enter Abstract (maximum ${ABSTRACT_MAX_WORDS} words)`}
                  value={abstract}
                  onChange={(e) => {
                    setAbstract(limitWords(e.target.value, ABSTRACT_MAX_WORDS))
                  }}
                  rows={7}
                  className={`mt-2 w-full rounded-md px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 ${
                    abstractWordCount > ABSTRACT_MAX_WORDS 
                      ? 'bg-red-50 border-2 border-red-300 focus:ring-red-300' 
                      : abstractWordCount > 0
                      ? 'bg-green-50 border-2 border-green-300 focus:ring-green-300'
                      : 'bg-accent/40 focus:ring-primary/30'
                  }`}
                />
                <div className={`mt-2 text-xs ${
                  abstractWordCount > ABSTRACT_MAX_WORDS 
                    ? 'text-red-600' 
                    : abstractWordCount > 0
                    ? 'text-green-600'
                    : 'text-chocolate/60'
                }`}>
                  {abstractWordCount > ABSTRACT_MAX_WORDS 
                    ? `Too many words! Maximum ${ABSTRACT_MAX_WORDS} words allowed. Current: ${abstractWordCount} words`
                    : abstractWordCount > 0
                    ? `Good! ${abstractWordCount} words (maximum ${ABSTRACT_MAX_WORDS})`
                    : `Enter your abstract (maximum ${ABSTRACT_MAX_WORDS} words)`
                  }
                </div>
              </section>
            </div>

            {/* Executive Summary Upload Section */}
            <div className="mt-8">
              <div className="bg-accent/20 border border-primary/20 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-chocolate mb-4">Executive Summary Upload ★</h3>
                
                <div className="mb-4">
                  <p className="text-sm text-chocolate/80 mb-2">
                    <strong>Instructions:</strong> 10-page executive summary in PDF format (prescribed format: 
                    <a href="https://bit.ly/batstateuresearchformat" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline ml-1">
                      https://bit.ly/batstateuresearchformat
                    </a>)
                  </p>
                  <p className="text-sm text-chocolate/80 mb-3">
                    <strong>Important:</strong> Kindly upload your 10-page executive summary. You can only submit ONCE. Make sure that the uploaded file is the FINAL COPY.
                  </p>
                  <p className="text-xs text-chocolate/60">
                    Upload 1 supported file: PDF. Max 100 MB.
                  </p>
                </div>

                <div className="rounded-xl border-2 border-dashed border-primary/20 bg-accent/20 p-4">
                  <input
                    ref={executiveSummaryInputRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const selectedFile = e.target.files?.[0] ?? null
                      setExecutiveSummaryFile(selectedFile)
                      setExecutiveSummaryMessage('')
                      
                      if (selectedFile) {
                        // Basic client-side validation
                        if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
                          setExecutiveSummaryMessage('❌ Please select a PDF file')
                          return
                        }
                        if (selectedFile.size > 100 * 1024 * 1024) {
                          setExecutiveSummaryMessage('❌ File size exceeds 100MB limit')
                          return
                        }

                        // Backend-only extraction for auto-fill (authors/title/abstract)
                        setExecutiveSummaryMessage('🔄 Uploading PDF & extracting details...')
                        try {
                          const extracted = await extractThesisFieldsFromPdf(selectedFile)
                          // Executive Summary upload: allow abstract auto-fill
                          applyAutoFilledFields(extracted, { allowAbstract: true, allowTitle: false })
                          setExecutiveSummaryMessage('✅ PDF uploaded - details extracted')
                        } catch (err: any) {
                          setExecutiveSummaryMessage(`⚠️ PDF uploaded, but extraction failed: ${err?.message || 'Unknown error'}`)
                        }
                      }
                    }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs text-chocolate/70">
                      {executiveSummaryFile ? (
                        <span>Selected: {executiveSummaryFile.name}</span>
                      ) : (
                        <span>No file selected. PDF only.</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => executiveSummaryInputRef.current?.click()}
                      className="rounded-full border border-primary px-4 py-2 text-xs font-semibold text-primary hover:bg-accent"
                    >
                      Click to upload
                    </button>
                  </div>
                </div>
                
                {/* Executive Summary Validation Message Display */}
                {executiveSummaryMessage && (
                  <div className={`mt-3 p-3 rounded-lg text-sm ${
                    executiveSummaryMessage.includes('❌') 
                      ? 'bg-red-50 text-red-700 border border-red-200' 
                      : executiveSummaryMessage.includes('✅') 
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : executiveSummaryMessage.includes('🔄')
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-gray-50 text-gray-700 border border-gray-200'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{executiveSummaryMessage.split(' ')[0]}</span>
                      <span>{executiveSummaryMessage.substring(executiveSummaryMessage.indexOf(' ') + 1)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 flex items-center gap-4">
              <button
                type="submit"
                disabled={!canSubmit}
                className={`rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft ${canSubmit ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
              >
                Submit
              </button>
              <button
                type="button"
                className="rounded-full border border-primary px-6 py-3 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => setCancelConfirmOpen(true)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
            <div className="flex flex-col items-center text-center">
              <div className="h-16 w-16 flex items-center justify-center rounded-full bg-primary/10 text-primary text-4xl">!</div>
              <h2 className="mt-4 text-lg font-semibold text-chocolate">Submit thesis?</h2>
              <p className="mt-2 text-sm text-chocolate/70">
                You can’t edit or delete after this. Librarian will review for approval.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={finalizeSubmit}
              >
                Submit
              </button>
              <button
                className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {successOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-green-100 text-green-600 text-4xl">✓</div>
            <h2 className="mt-4 text-lg font-semibold text-chocolate">Your thesis has been submitted successfully!</h2>
            <div className="mt-3 text-xs text-chocolate">
              <span className="font-semibold">Tracking Code:</span> {trackingCode}
            </div>
            <p className="mt-2 text-sm text-chocolate/70">
              Save this code to track your submission. Check status anytime via the
              <a className="ml-1 text-primary hover:underline" href="#/browse">Track Thesis Submission</a>
              <span> button on the Thesis page.</span>
            </p>
            <div className="mt-6 flex justify-center">
              <button
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={() => {
                  setSuccessOpen(false)
                  // Reset upload access so user must go through access modal again
                  try {
                    const raw = localStorage.getItem('guest_session')
                    if (raw) {
                      const session = JSON.parse(raw)
                      const sessionId = session.uniqueSessionId || session.name || 'default'
                      
                      // Change access level back to 'browse' so upload modal shows again
                      session.accessLevel = 'browse'
                      localStorage.setItem('guest_session', JSON.stringify(session))
                      
                      // Mark browse welcome as seen to prevent showing it again
                      // Since the user already accessed the system (via upload), they shouldn't see welcome modal
                      const welcomeSeenKey = `browse_welcome_seen_${sessionId}_browse`
                      localStorage.setItem(welcomeSeenKey, 'true')
                    }
                  } catch (e) {
                    // Ignore errors
                  }
                  // Navigate to Browse Repository page after successful submission
                  window.location.hash = '/browse'
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
            <div className="flex flex-col items-center text-center">
              <div className="h-16 w-16 flex items-center justify-center rounded-full bg-yellow-100 text-yellow-600 text-4xl">⚠</div>
              <h2 className="mt-4 text-lg font-semibold text-chocolate">Cancel Upload?</h2>
              <p className="mt-2 text-sm text-chocolate/70">
                If you cancel now, you will not be able to upload again unless you get another access code from the librarian.
              </p>
              <p className="mt-2 text-sm text-chocolate/70 font-medium">
                Your current access code will be invalidated and you'll need to request a new one.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                onClick={() => setCancelConfirmOpen(false)}
              >
                Go Back
              </button>
              <button
                className="rounded-full bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                onClick={() => {
                  // Reset form
                  setAuthors([''])
                  setDepartment('')
                  setTitle('')
                  setKeywords('')
                  setAdviser('')
                  setAbstract('')
                  setSubmissionType('new')
                  setFile(null)
                  setExecutiveSummaryFile(null)
                  setValidationMessage('')
                  setExecutiveSummaryMessage('')
                  
                  // Reset file inputs
                  if (fileInputRef.current) {
                    fileInputRef.current.value = ''
                  }
                  if (executiveSummaryInputRef.current) {
                    executiveSummaryInputRef.current.value = ''
                  }
                  
                  // Clear upload access - reset to browse level so user must get new access code
                  try {
                    const raw = localStorage.getItem('guest_session')
                    if (raw) {
                      const session = JSON.parse(raw)
                      const sessionId = session.uniqueSessionId || session.name || 'default'
                      
                      session.accessLevel = 'browse'
                      localStorage.setItem('guest_session', JSON.stringify(session))
                      
                      // Mark browse welcome as seen to prevent showing it again
                      // Since the user already accessed the system (via upload), they shouldn't see welcome modal
                      const welcomeSeenKey = `browse_welcome_seen_${sessionId}_browse`
                      localStorage.setItem(welcomeSeenKey, 'true')
                    }
                  } catch (e) {
                    // Ignore errors
                  }
                  
                  setCancelConfirmOpen(false)
                  // Navigate to browse page - this will trigger the access modal if they try to upload again
                  window.location.hash = '/browse'
                }}
              >
                Yes, Cancel Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Thesis Modal */}
      {duplicateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-chocolate">Duplicate Thesis Detected</h2>
                <p className="text-sm text-chocolate/70">A thesis with this title already exists</p>
              </div>
            </div>
            
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
              <p className="text-sm text-red-800">
                A thesis with the title "{title}" already exists in the system.
              </p>
            </div>

            {duplicateInfo && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-4">
                <h3 className="text-sm font-semibold text-chocolate mb-2">Existing Thesis Details:</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-chocolate/70">Tracking Code:</span>
                    <span className="font-medium text-chocolate">{duplicateInfo.existing_tracking_code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-chocolate/70">Status:</span>
                    <span className={`font-medium ${
                      duplicateInfo.existing_status === 'approved' ? 'text-green-600' : 
                      duplicateInfo.existing_status === 'pending' ? 'text-yellow-600' : 'text-red-600'
                    }`}>
                      {duplicateInfo.existing_status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-chocolate/70">Submitted:</span>
                    <span className="font-medium text-chocolate">
                      {new Date(duplicateInfo.existing_submitted_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-chocolate/70">Department:</span>
                    <span className="font-medium text-chocolate">
                      {duplicateInfo.existing_department}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-chocolate/70">Authors:</span>
                    <span className="font-medium text-chocolate text-right">
                      {duplicateInfo.existing_authors.join(', ')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setDuplicateModalOpen(false)}
                className="flex-1 px-4 py-2 text-sm font-medium text-chocolate border border-chocolate/20 rounded-lg hover:bg-chocolate/5 transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setDuplicateModalOpen(false)
                  setTitle('')
                  setAbstract('')
                  setKeywords('')
                  setAuthors([''])
                }}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary/90 transition-colors"
              >
                Start Over
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}



