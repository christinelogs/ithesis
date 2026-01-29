import { useState } from 'react'

export default function UploadAccessModal({ isOpen, onClose, onSuccess }: { 
  isOpen: boolean; 
  onClose: () => void; 
  onSuccess: (info?: { name?: string; srCode?: string; email?: string; accessCode?: string }) => void 
}) {
  const [fullName, setFullName] = useState('')
  const [srCode, setSrCode] = useState('')
  const [email, setEmail] = useState('')
  const [accessCode, setAccessCode] = useState('')
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [srCodeError, setSrCodeError] = useState('')

  // Validation functions
  const validateEmail = (email: string) => {
    const general = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    const institutional = /^[^@\s]+@g\.batstate-u\.edu\.ph$/i
    return general.test(email) || institutional.test(email)
  }

  // SR code must match YY-XXXXX (e.g., 22-37726)
  const validateSrCode = (code: string) => /^(\d{2})-(\d{5})$/.test(code.trim())

  const handleEmailChange = (value: string) => {
    setEmail(value)
    if (value.trim() !== '' && !validateEmail(value)) {
      setEmailError('Enter a valid email (e.g., name@g.batstate-u.edu.ph)')
    } else {
      setEmailError('')
    }
  }

  const handleSrCodeChange = (value: string) => {
    // Auto-format to YY-XXXXX while typing
    const digits = value.replace(/\D/g, '').slice(0, 7)
    const formatted = digits.length <= 2 ? digits : `${digits.slice(0,2)}-${digits.slice(2)}`
    setSrCode(formatted)
    if (formatted.trim() !== '' && !validateSrCode(formatted)) {
      setSrCodeError('Format: XX-XXXXX')
    } else {
      setSrCodeError('')
    }
  }

  const canContinue = fullName.trim() !== '' && srCode.trim() !== '' && email.trim() !== '' && accessCode.trim() !== '' && !emailError && !srCodeError

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[520px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft">
        <h2 className="text-center text-lg font-semibold text-chocolate">Thesis Upload Access</h2>
        <p className="mt-2 text-center text-sm italic text-chocolate/70">
          Please enter your details and access code provided by the library to continue.
        </p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-chocolate">Full Name</label>
            <input
              placeholder="Enter Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-chocolate">SR-Code</label>
            <input
              placeholder="Enter your SR-Code"
              value={srCode}
              onChange={(e) => handleSrCodeChange(e.target.value)}
              className={`mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 ${
                srCodeError ? 'focus:ring-red-500 border-red-300' : 'focus:ring-primary/30'
              }`}
            />
            {srCodeError && (
              <p className="mt-1 text-xs text-red-600">{srCodeError}</p>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-chocolate">Email</label>
            <input
              type="email"
              placeholder="Enter Email (e.g., example@gmail.com)"
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              className={`mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 ${
                emailError ? 'focus:ring-red-500 border-red-300' : 'focus:ring-primary/30'
              }`}
            />
            {emailError && (
              <p className="mt-1 text-xs text-red-600">Enter a valid email (e.g., XX-XXXXX@g.batstate-u.edu.ph)</p>
            )}
          </div>
          <div>
            <label className="text-sm font-semibold text-chocolate">Access Code</label>
            <input
              placeholder="Enter Access Code"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/50 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        {/* Access Code Help */}
        <div className="mt-3 rounded-md bg-blue-50 border border-blue-200 px-3 py-2.5">
          <div className="flex items-start gap-2">
            <svg className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
            <div className="flex-1">
              <p className="text-xs text-blue-900">
                <span className="font-semibold">Don't have an access code?</span> Visit the library office to request a one-time code for thesis upload. Each code is valid for single use only.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 text-center text-xs text-red-600 min-h-4">{error}</div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            disabled={!canContinue}
            className={`rounded-full px-6 py-2.5 text-sm font-semibold text-white ${canContinue ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
            onClick={() => {
              setError('')
              onSuccess({ 
                name: fullName.trim(), 
                srCode: srCode.trim(), 
                email: email.trim(), 
                accessCode: accessCode.trim() 
              })
            }}
          >
            Continue
          </button>
          <button 
            className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent" 
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
