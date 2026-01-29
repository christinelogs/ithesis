import { useState } from 'react'

interface CertificateRequestFormProps {
  thesis: any
  docType: 'certificate' | 'form'
  onClose: () => void
  onSuccess: (data: {
    requestor_name: string
    gender: string
    category: string
    course?: string
  }) => void
}

const COURSES = [
  "BS Information Technology",
  "BSBA Major in Human Resource Management",
  "BSBA Major in Marketing Management",
  "BSBA Major Operations Management",
  "Bachelor of Science in Management Accounting",
  "Bachelor in Public Administration",
  "BSED Major in English",
  "BSED Major in Mathematics",
  "BSED Major in Science",
  "BA Communication",
  "BS Psychology",
  "Bachelor of Computer Engineering Technology",
  "Bachelor of Electrical Engineering Technology",
  "Bachelor of Electronics Engineering Technology",
  "Bachelor of Instrumentation & Control",
]

export default function CertificateRequestForm({ thesis, docType, onClose, onSuccess }: CertificateRequestFormProps) {
  const [requestorName, setRequestorName] = useState('')
  const [gender, setGender] = useState<string>('')
  const [category, setCategory] = useState<string>('')
  const [course, setCourse] = useState<string>('')
  const [error, setError] = useState('')

  const canSubmit = requestorName.trim() !== '' && 
                    gender !== '' && 
                    category !== '' && 
                    (category !== 'Student' || course !== '')

  const handleSubmit = () => {
    if (!canSubmit) {
      setError('Please fill in all required fields')
      return
    }

    onSuccess({
      requestor_name: requestorName.trim(),
      gender,
      category,
      course: category === 'Student' ? course : undefined
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-chocolate">
            Requestor Information
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-xl"
          >
            ×
          </button>
        </div>
        
        <p className="text-sm text-chocolate/70 mb-6">
          Please provide the requestor information for the {docType === 'certificate' ? 'certificate' : 'form'} generation.
        </p>

        <div className="space-y-4">
          {/* Requestor Name */}
          <div>
            <label className="block text-sm font-semibold text-chocolate mb-2">
              Requestor Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={requestorName}
              onChange={(e) => setRequestorName(e.target.value)}
              placeholder="Enter requestor's full name"
              className="w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {/* Gender */}
          <div>
            <label className="block text-sm font-semibold text-chocolate mb-2">
              Gender <span className="text-red-500">*</span>
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full rounded-md bg-accent/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {/* Category */}
          <div>
            <label className="block text-sm font-semibold text-chocolate mb-2">
              Category <span className="text-red-500">*</span>
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value)
                if (e.target.value !== 'Student') {
                  setCourse('')
                }
              }}
              className="w-full rounded-md bg-accent/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Select Category</option>
              <option value="Student">Student</option>
              <option value="Faculty">Faculty/Non-Teaching</option>
              <option value="Outside Researcher">Outside Researcher</option>
            </select>
          </div>

          {/* Course (only if Student) */}
          {category === 'Student' && (
            <div>
              <label className="block text-sm font-semibold text-chocolate mb-2">
                Course <span className="text-red-500">*</span>
              </label>
              <select
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className="w-full rounded-md bg-accent/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">Select Course</option>
                {COURSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="text-sm text-red-600 bg-red-50 p-3 rounded-md">
              {error}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4">
            <button
              onClick={onClose}
              className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className={`rounded-full px-6 py-2.5 text-sm font-semibold text-white ${
                canSubmit
                  ? 'bg-primary hover:bg-primary-dark'
                  : 'bg-primary/60 cursor-not-allowed'
              }`}
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

