import { useState } from 'react'
import AdminLayout from './AdminLayout'

export default function AddLibrarian({ route = '/admin/librarians/new' }: { route?: string }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<'active' | 'inactive'>('active')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [successOpen, setSuccessOpen] = useState(false)

  const canSubmit =
    firstName.trim() !== '' &&
    lastName.trim() !== '' &&
    /.+@.+\..+/.test(email.trim()) &&
    password.trim().length >= 6

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setConfirmOpen(true)
  }

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-chocolate">Add Librarian</h1>
        <a href="#/admin/librarians" className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-accent">Exit</a>
      </div>

      <form onSubmit={onSubmit} className="mt-6 section-card p-6 max-w-2xl">
        <div className="grid sm:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-chocolate">First Name ★</label>
            <input
              placeholder="Enter first name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-chocolate">Last Name ★</label>
            <input
              placeholder="Enter last name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        <div className="mt-6 grid sm:grid-cols-2 gap-6">
          <div>
            <label className="text-sm font-semibold text-chocolate">Email ★</label>
            <input
              type="email"
              placeholder="librarian@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-chocolate">Temporary Password ★</label>
            <input
              type="password"
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent/40 px-3 py-2 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        <div className="mt-6">
          <label className="text-sm font-semibold text-chocolate">Status</label>
          <div className="mt-2 flex items-center gap-4 text-sm text-chocolate/80">
            <label className="flex items-center gap-2"><input type="radio" name="status" checked={status==='active'} onChange={() => setStatus('active')} /> Active</label>
            <label className="flex items-center gap-2"><input type="radio" name="status" checked={status==='inactive'} onChange={() => setStatus('inactive')} /> Inactive</label>
          </div>
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button
            type="submit"
            disabled={!canSubmit}
            className={`rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft ${canSubmit ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
          >
            Create Account
          </button>
          <a href="#/admin/librarians" className="rounded-full border border-primary px-6 py-3 text-sm font-semibold text-primary hover:bg-accent">Cancel</a>
        </div>
      </form>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-primary/10 text-primary text-4xl">!</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Create librarian account?</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={() => { setConfirmOpen(false); setSuccessOpen(true) }}
              >
                Confirm
              </button>
              <button className="rounded-full border border-primary px-6 py-2.5 text-sm font-semibold text-primary hover:bg-accent" onClick={() => setConfirmOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {successOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-green-100 text-green-600 text-4xl">✓</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Librarian account created</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <a href="#/admin/librarians" className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark">Return to List</a>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}


