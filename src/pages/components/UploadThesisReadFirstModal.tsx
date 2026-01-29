import { useEffect, useRef } from 'react'

export default function UploadThesisReadFirstModal({
  isOpen,
  onContinue,
}: {
  isOpen: boolean
  onContinue: () => void
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    // Focus the only action to support keyboard + screen readers.
    btnRef.current?.focus()
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-readfirst-title"
      aria-describedby="upload-readfirst-desc"
      onKeyDown={(e) => {
        // Keep focus on the single button. This prevents tabbing into the page underneath.
        if (e.key === 'Tab') {
          e.preventDefault()
          btnRef.current?.focus()
        }
      }}
    >
      <div className="w-[720px] max-w-[95vw] rounded-2xl bg-white shadow-soft border border-primary/10">
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700 border border-red-200">
              READ FIRST
            </span>
            <h2 id="upload-readfirst-title" className="text-lg sm:text-xl font-extrabold text-chocolate">
              Upload Thesis Guide
            </h2>
          </div>

          <p id="upload-readfirst-desc" className="mt-3 text-sm text-chocolate/70 leading-relaxed">
            Please review these reminders before you proceed. They help prevent errors and reduce the need for re-uploading.
          </p>

          <ol className="mt-5 space-y-4 text-sm text-chocolate/80 leading-relaxed list-decimal pl-5">
            <li>
              Some fields are <strong>auto-filled</strong> after you upload your thesis PDF. If any field stays blank or incomplete,
              simply type the missing information manually. PDF extraction is helpful, but it may not detect everything perfectly.
            </li>
            <li>
              Before submitting, carefully review the following sections for accuracy:
              <div className="mt-2 grid sm:grid-cols-2 gap-2">
                <div className="rounded-lg bg-accent/25 border border-primary/10 px-3 py-2">
                  <strong>Authors</strong>: include <strong>Mr./Ms.</strong>, check spelling, and confirm all names are complete.
                </div>
                <div className="rounded-lg bg-accent/25 border border-primary/10 px-3 py-2">
                  <strong>Department</strong>: make sure it matches the correct college/department.
                </div>
                <div className="rounded-lg bg-accent/25 border border-primary/10 px-3 py-2">
                  <strong>Thesis Title</strong>: ensure the full title appears and is spelled correctly.
                </div>
                <div className="rounded-lg bg-accent/25 border border-primary/10 px-3 py-2">
                  <strong>Adviser & Abstract</strong>: verify names, fix spelling, and clean up unnecessary spaces for a clear layout.
                </div>
              </div>
            </li>
            <li>
              <strong>Sample step-by-step</strong>: Upload your <strong>Manuscript</strong> first, then upload your <strong>Executive Summary</strong>.
              The system will attempt to auto-fill the fields. Review and correct the details, then submit only if everything follows the required format.
            </li>
          </ol>

          <div className="mt-7 flex justify-end">
            <button
              ref={btnRef}
              type="button"
              className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary/30"
              onClick={onContinue}
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}


