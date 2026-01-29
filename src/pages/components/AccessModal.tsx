import { useState } from 'react'

export default function AccessModal({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: (info?: { name?: string; email?: string; code?: string; gender?: string; category?: string; course?: string }) => void }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [gender, setGender] = useState<string>('')
  const [category, setCategory] = useState<string>('')
  const [course, setCourse] = useState<string>('')
  const [privacyConsent, setPrivacyConsent] = useState(false)
  const [error, setError] = useState('')

  const canContinue = firstName.trim() !== '' && lastName.trim() !== '' && gender !== '' && category !== '' && (category !== 'Student' || course !== '') && privacyConsent

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
        <h2 className="text-center text-lg font-semibold text-chocolate">Library Access Required</h2>
        <p className="mt-2 text-center text-sm italic text-chocolate/70">Please fill in your details before accessing this thesis.</p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-chocolate">First Name</label>
            <input
              placeholder="Enter First Name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-chocolate">Last Name</label>
            <input
              placeholder="Enter Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-chocolate">Gender</label>
            <select value={gender} onChange={(e)=>setGender(e.target.value)} className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
              <option value="">Select</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-semibold text-chocolate">Category</label>
            <select value={category} onChange={(e)=>setCategory(e.target.value)} className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
              <option value="">Select</option>
              <option value="Student">Student</option>
              <option value="Faculty">Faculty/Non-Teaching</option>
              <option value="Outside Researcher">Outside Researcher</option>
            </select>
          </div>
        </div>

        {category === 'Student' && (
          <div className="mt-6">
            <label className="text-sm font-semibold text-chocolate">Course</label>
            <select value={course} onChange={(e)=>setCourse(e.target.value)} className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
              <option value="">Select Course</option>
              <option value="BS Information Technology">BS Information Technology</option>
              <option value="BSBA Major in Human Resource Management">BSBA Major in Human Resource Management</option>
              <option value="BSBA Major in Marketing Management">BSBA Major in Marketing Management</option>
              <option value="BSBA Major in Operations Management">BSBA Major Operations Management</option>
              <option value="Bachelor of Science in Management Accounting">Bachelor of Science in Management Accounting</option>
              <option value="Bachelor in Public Administration">Bachelor in Public Administration</option>
              <option value="BSED Major in English">BSED Major in English</option>
              <option value="BSED Major in Mathematics">BSED Major in Mathematics</option>
              <option value="BSED Major in Science">BSED Major in Science</option>
              <option value="BA Communication">BA Communication</option>
              <option value="BS Psychology">BS Psychology</option>
              <option value="Bachelor of Computer Engineering Technology">Bachelor of Computer Engineering Technology</option>
              <option value="Bachelor of Electrical Engineering Technology">Bachelor of Electrical Engineering Technology</option>
              <option value="Bachelor of Electronics Engineering Technology">Bachelor of Electronics Engineering Technology</option>
              <option value="Bachelor of Instrumentation & Control">Bachelor of Instrumentation & Control</option>
            </select>
          </div>
        )}

        {/* Data Privacy Acknowledgement */}
        <div className="mt-6 rounded-lg bg-accent/30 px-4 py-4 border border-primary/10">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={privacyConsent}
              onChange={(e) => setPrivacyConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-chocolate/30 text-primary focus:ring-2 focus:ring-primary/30 cursor-pointer"
            />
            <span className="text-xs text-chocolate/80 leading-relaxed">
              I consent to the collection of my information for thesis access tracking and library analytics only.
              <br />
              <span className="text-chocolate/60">This data will be handled securely in compliance with RA 10173 (Data Privacy Act of 2012).</span>
            </span>
          </label>
        </div>

        <div className="mt-4 text-center text-xs text-red-600 min-h-4">{error}</div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            disabled={!canContinue}
            className={`rounded-full px-6 py-2.5 text-sm font-semibold text-white ${canContinue ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
            onClick={()=>{
              setError('')
              onSuccess({ 
                name: `${firstName} ${lastName}`.trim(),
                gender: gender,
                category: category,
                course: category === 'Student' ? course : undefined
              })
            }}
          >Continue</button>
          <button className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}


