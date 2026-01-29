import { useMemo, useState, useEffect } from 'react'
import AdminLayout from './AdminLayout'
import { apiGet, apiPost, apiPut, apiDelete } from '../../utils/api'

interface Librarian {
  id: number
  username: string
  firstName: string
  lastName: string
  email: string
  fullName: string
  department: string
  isActive: boolean
  dateJoined: string
  lastLogin: string
}

export default function ManageLibrarians({ route = '/admin/librarians' }: { route?: string }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [successOpen, setSuccessOpen] = useState(false)
  const [librarians, setLibrarians] = useState<Librarian[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editingLibrarian, setEditingLibrarian] = useState<Librarian | null>(null)

  const fetchLibrarians = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const params = new URLSearchParams()
      if (query.trim()) {
        params.append('q', query.trim())
      }
      
      const response = await apiGet(`http://127.0.0.1:8000/api/admin/librarians?${params}`)
      if (!response.ok) {
        throw new Error('Failed to fetch librarians')
      }
      
      const data = await response.json()
      setLibrarians(data)
    } catch (err) {
      console.error('Error fetching librarians:', err)
      setError('Failed to load librarians. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLibrarians()
  }, [])

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchLibrarians()
    }, 500) // Debounce search

    return () => clearTimeout(timeoutId)
  }, [query])

  const handleToggleStatus = async (librarian: Librarian) => {
    try {
      const response = await apiPut(`http://127.0.0.1:8000/api/admin/librarians/${librarian.id}`, {
        isActive: !librarian.isActive
      })

      if (!response.ok) {
        throw new Error('Failed to update librarian status')
      }

      // Refresh the list
      fetchLibrarians()
    } catch (err) {
      console.error('Error updating librarian:', err)
      setError('Failed to update librarian status. Please try again.')
    }
  }

  const handleDeleteLibrarian = async (librarian: Librarian) => {
    if (!confirm(`Are you sure you want to delete ${librarian.fullName}?`)) {
      return
    }

    try {
      const response = await apiDelete(`http://127.0.0.1:8000/api/admin/librarians/${librarian.id}/delete`)

      if (!response.ok) {
        throw new Error('Failed to delete librarian')
      }

      // Refresh the list
      fetchLibrarians()
    } catch (err) {
      console.error('Error deleting librarian:', err)
      setError('Failed to delete librarian. Please try again.')
    }
  }

  const handleEditLibrarian = (librarian: Librarian) => {
    setEditingLibrarian(librarian)
    setEditOpen(true)
  }

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Manage Librarians</h1>
          <p className="mt-1 text-sm text-chocolate/70">Assess and provide feedback on thesis submissions from your devices</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center rounded-full border border-primary/20 bg-white pl-4 pr-2 py-2">
            <svg aria-hidden className="h-5 w-5 text-chocolate/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search librarians"
              className="ml-2 w-56 bg-transparent outline-none text-sm text-chocolate/90"
            />
          </div>
          <button onClick={() => setOpen(true)} className="rounded-full bg-primary text-white px-4 py-2 text-sm font-semibold hover:bg-primary-dark">Add Librarian</button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
          <p className="text-sm text-red-600">{error}</p>
          <button 
            onClick={fetchLibrarians}
            className="mt-2 text-sm text-red-600 hover:text-red-800 underline"
          >
            Try Again
          </button>
        </div>
      )}

      <div className="mt-4 section-card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-accent/40 text-chocolate/80">
              <tr>
                <th className="px-6 py-3 text-left font-semibold">Name</th>
                <th className="px-6 py-3 text-left font-semibold">Status</th>
                <th className="px-6 py-3 text-left font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-t border-primary/10">
                    <td className="px-6 py-4 whitespace-nowrap"><div className="h-3 w-40 rounded bg-chocolate/10" /></td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="h-6 w-16 rounded bg-chocolate/10" />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-16 rounded bg-chocolate/10" />
                        <div className="h-8 w-20 rounded bg-chocolate/10" />
                        <div className="h-8 w-16 rounded bg-chocolate/10" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : librarians.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-6 py-8 text-center text-chocolate/60 text-sm">
                    {query ? 'No librarians found matching your search.' : 'No librarians found.'}
                  </td>
                </tr>
              ) : (
                librarians.map((librarian) => (
                  <tr key={librarian.id} className="border-t border-primary/10 hover:bg-accent/20">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="font-medium text-chocolate">{librarian.fullName}</div>
                        <div className="text-xs text-chocolate/60">{librarian.email}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] font-semibold ${
                        librarian.isActive 
                          ? 'bg-green-100 text-green-700' 
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {librarian.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button 
                          className="rounded-full bg-primary/10 text-primary px-4 py-2 text-xs hover:bg-primary/20"
                          onClick={() => handleEditLibrarian(librarian)}
                        >
                          Edit
                        </button>
                        {librarian.isActive ? (
                          <button 
                            className="rounded-full bg-red-100 text-red-700 px-4 py-2 text-xs hover:bg-red-200"
                            onClick={() => handleToggleStatus(librarian)}
                          >
                            Deactivate
                          </button>
                        ) : (
                          <button 
                            className="rounded-full bg-green-100 text-green-700 px-4 py-2 text-xs hover:bg-green-200"
                            onClick={() => handleToggleStatus(librarian)}
                          >
                            Activate
                          </button>
                        )}
                        <button 
                          className="rounded-full bg-red-100 text-red-700 px-4 py-2 text-xs hover:bg-red-200"
                          onClick={() => handleDeleteLibrarian(librarian)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AddLibrarianModal
        open={open}
        onClose={() => setOpen(false)}
        onSuccess={() => {
          setOpen(false)
          setSuccessOpen(true)
          fetchLibrarians() // Refresh the list
        }}
      />

      <EditLibrarianModal
        open={editOpen}
        librarian={editingLibrarian}
        onClose={() => {
          setEditOpen(false)
          setEditingLibrarian(null)
        }}
        onSuccess={() => {
          setEditOpen(false)
          setEditingLibrarian(null)
          fetchLibrarians() // Refresh the list
        }}
      />

      {successOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[480px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-green-100 text-green-600 text-4xl">✓</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Librarian account successfully created.</p>
            <p className="mt-1 text-xs text-chocolate/70">The librarian can now log in using the credentials provided.</p>
            <div className="mt-6 flex items-center justify-center">
              <button
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark"
                onClick={() => setSuccessOpen(false)}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}

function AddLibrarianModal({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: () => void }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [requireChange, setRequireChange] = useState(false)
  const [errors, setErrors] = useState<{first?: string; last?: string; email?: string; username?: string; password?: string; form?: string}>({})

  const canCreate = useMemo(() => {
    return firstName.trim() !== '' && lastName.trim() !== '' && username.trim() !== '' && /.+@.+\..+/.test(email.trim()) && password.trim().length >= 8
  }, [firstName, lastName, email, username, password])

  const generatePassword = () => {
    // Use Name or Username as base for password generation
    const fName = firstName.trim()
    const lName = lastName.trim()
    const uName = username.trim()
    
    // Safe characters only (no &, $, %, etc.) - only letters, numbers, and simple symbols
    const safeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    const numbers = '23456789'
    
    let pwd = ''
    
    // Priority 1: Use first and last name initials if available
    if (fName && lName) {
      pwd += fName[0].toUpperCase()
      pwd += lName[0].toUpperCase()
      
      // Add a few more letters from the names
      if (fName.length >= 2) {
        pwd += fName[1].toLowerCase()
      }
      if (lName.length >= 2) {
        pwd += lName[1].toLowerCase()
      }
    }
    // Priority 2: Use username if available
    else if (uName) {
      const usernamePart = uName.substring(0, Math.min(4, uName.length))
      // Capitalize first letter, lowercase the rest
      pwd += usernamePart[0].toUpperCase()
      if (usernamePart.length > 1) {
        pwd += usernamePart.substring(1).toLowerCase()
      }
    }
    // Priority 3: Use first name or last name
    else if (fName) {
      const namePart = fName.substring(0, Math.min(4, fName.length))
      pwd += namePart[0].toUpperCase()
      if (namePart.length > 1) {
        pwd += namePart.substring(1).toLowerCase()
      }
    } else if (lName) {
      const namePart = lName.substring(0, Math.min(4, lName.length))
      pwd += namePart[0].toUpperCase()
      if (namePart.length > 1) {
        pwd += namePart.substring(1).toLowerCase()
      }
    }
    
    // Add current year (last 2 digits) for relevance
    const year = new Date().getFullYear().toString().substring(2)
    pwd += year
    
    // Add 2-3 random numbers to ensure uniqueness
    for (let i = 0; i < 2; i++) {
      pwd += numbers[Math.floor(Math.random() * numbers.length)]
    }
    
    // Ensure minimum length of 8 characters with safe random characters
    while (pwd.length < 8) {
      pwd += safeChars[Math.floor(Math.random() * safeChars.length)]
    }
    
    // Ensure we have at least one lowercase, one uppercase, and one number
    if (!/[a-z]/.test(pwd)) {
      pwd = pwd.substring(0, pwd.length - 1) + 'a'
    }
    if (!/[A-Z]/.test(pwd)) {
      pwd = 'A' + pwd.substring(1)
    }
    if (!/[0-9]/.test(pwd)) {
      pwd = pwd.substring(0, pwd.length - 1) + '2'
    }
    
    setPassword(pwd)
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // Client-side validation
    const nextErr: any = {}
    // Validate school email domain
    const validateSchoolEmail = (email: string) => {
      const emailPattern = /^[a-zA-Z0-9._%+-]+@g\.batstate-u\.edu\.ph$/i
      return emailPattern.test(email.trim())
    }
    
    if (!firstName.trim()) nextErr.first = 'First name is required'
    if (!lastName.trim()) nextErr.last = 'Last name is required'
    if (!email.trim()) {
      nextErr.email = 'Email address is required'
    } else if (!validateSchoolEmail(email.trim())) {
      nextErr.email = 'Only school email addresses (@g.batstate-u.edu.ph) are allowed'
    }
    if (!username.trim()) nextErr.username = 'Username is required'
    if (password.trim().length < 8) nextErr.password = 'Password must be at least 8 characters'
    if (username.trim().toLowerCase() === password.trim().toLowerCase() && !['admin','librarian'].includes(username.trim().toLowerCase())) {
      nextErr.password = 'Password cannot match the username'
    }
    setErrors(nextErr)
    if (Object.keys(nextErr).length) return

    try {
      const response = await apiPost('http://127.0.0.1:8000/api/admin/librarians/create', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        username: username.trim(),
        password: password,
      })

      if (!response.ok) {
        const errorData = await response.json().catch(()=>({}))
        setErrors({ form: errorData?.error || 'Failed to create librarian' })
        return
      }

      onSuccess()
    } catch (err:any) {
      setErrors({ form: err?.message || 'Failed to create librarian' })
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[720px] max-w-[95vw] rounded-2xl bg-white p-6 sm:p-8 shadow-soft">
        <h2 className="text-center text-lg font-semibold text-chocolate">Add Librarian Account</h2>
        <p className="mt-2 text-center text-sm text-chocolate/70 max-w-xl mx-auto">
          Administrator, please provide the librarian’s details to set up their account. Only
          authorized librarians will be granted access
        </p>

        <form onSubmit={onSubmit} className="mt-6">
          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <label className="text-sm font-semibold text-chocolate">First Name</label>
              <input
                placeholder="Enter First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {errors.first && <p className="mt-1 text-xs text-red-600">{errors.first}</p>}
            </div>
            <div>
              <label className="text-sm font-semibold text-chocolate">Last Name</label>
              <input
                placeholder="Enter Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {errors.last && <p className="mt-1 text-xs text-red-600">{errors.last}</p>}
            </div>
          </div>

          <div className="mt-6 grid sm:grid-cols-2 gap-6">
            <div>
              <label className="text-sm font-semibold text-chocolate">Email Address</label>
              <input
                type="email"
                placeholder="name@g.batstate-u.edu.ph"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              {!errors.email && email.trim() && !/^[a-zA-Z0-9._%+-]+@g\.batstate-u\.edu\.ph$/i.test(email.trim()) && (
                <p className="mt-1 text-xs text-amber-600">Only school email addresses (@g.batstate-u.edu.ph) are allowed</p>
              )}
            </div>
            <div>
              <label className="text-sm font-semibold text-chocolate">Username</label>
              <input
                placeholder="Enter Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {errors.username && <p className="mt-1 text-xs text-red-600">{errors.username}</p>}
            </div>
          </div>

          <div className="mt-6 grid sm:grid-cols-[1fr_auto] gap-6 items-end">
            <div>
              <label className="text-sm font-semibold text-chocolate">Password</label>
              <input
                type="text"
                placeholder="Enter Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
            </div>
            <div>
              <button type="button" onClick={generatePassword} className="rounded-md bg-primary text-white px-4 py-2 text-sm font-semibold hover:bg-primary-dark">Generate Password</button>
              <div className="mt-3 text-xs text-chocolate/80">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={requireChange} onChange={(e) => setRequireChange(e.target.checked)} />
                  <span>Require password change on first login</span>
                </label>
              </div>
            </div>
          </div>

          {errors.form && <div className="mt-4 p-3 text-xs rounded-md bg-red-50 text-red-700 border border-red-200">{errors.form}</div>}

          <div className="mt-6 flex items-center justify-between gap-4">
            <button
              type="submit"
              disabled={!canCreate}
              className={`rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft ${canCreate ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'}`}
            >
              Create Account
            </button>
            <button type="button" onClick={onClose} className="rounded-full border border-primary px-6 py-3 text-sm font-semibold text-primary hover:bg-accent">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EditLibrarianModal({ open, librarian, onClose, onSuccess }: { 
  open: boolean; 
  librarian: Librarian | null; 
  onClose: () => void; 
  onSuccess: () => void; 
}) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [password, setPassword] = useState('')
  const [pwdError, setPwdError] = useState('')

  // Update form when librarian changes
  useEffect(() => {
    if (librarian) {
      setFirstName(librarian.firstName)
      setLastName(librarian.lastName)
      setEmail(librarian.email)
      setIsActive(librarian.isActive)
    }
  }, [librarian])

  const canUpdate = useMemo(() => {
    const base = firstName.trim() !== '' && lastName.trim() !== '' && /.+@.+\..+/.test(email.trim())
    if (!password) return base
    return base && password.trim().length >= 8
  }, [firstName, lastName, email, password])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canUpdate || !librarian) return

    try {
      const response = await apiPut(`http://127.0.0.1:8000/api/admin/librarians/${librarian.id}`, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        isActive: isActive,
        ...(password ? { password } : {}),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update librarian')
      }

      onSuccess()
    } catch (err) {
      console.error('Error updating librarian:', err)
      alert(`Failed to update librarian: ${err instanceof Error ? err.message : 'Unknown error'}`)
    }
  }

  if (!open || !librarian) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[720px] max-w-[95vw] rounded-2xl bg-white p-6 sm:p-8 shadow-soft">
        <h2 className="text-center text-lg font-semibold text-chocolate">Edit Librarian Account</h2>
        <p className="mt-2 text-center text-sm text-chocolate/70 max-w-xl mx-auto">
          Update the librarian's information and account status
        </p>

        <form onSubmit={onSubmit} className="mt-6">
          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <label className="text-sm font-semibold text-chocolate">First Name</label>
              <input
                placeholder="Enter First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-chocolate">Last Name</label>
              <input
                placeholder="Enter Last Name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div className="mt-6">
            <label className="text-sm font-semibold text-chocolate">Email Address</label>
            <input
              type="email"
              placeholder="name@g.batstate-u.edu.ph"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="mt-6">
            <label className="text-sm font-semibold text-chocolate">New Password (optional)</label>
            <input
              type="text"
              placeholder="Leave blank to keep current password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-md bg-accent-soft px-4 py-2.5 text-sm placeholder:text-chocolate/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            {password && password.length < 8 && (
              <p className="mt-1 text-xs text-red-600">Password must be at least 8 characters.</p>
            )}
          </div>

          <div className="mt-6">
            <label className="text-sm font-semibold text-chocolate">Account Status</label>
            <div className="mt-3 flex items-center gap-4">
              <label className="inline-flex items-center gap-2">
                <input 
                  type="radio" 
                  name="status" 
                  checked={isActive} 
                  onChange={() => setIsActive(true)}
                  className="text-primary"
                />
                <span className="text-sm text-chocolate">Active</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input 
                  type="radio" 
                  name="status" 
                  checked={!isActive} 
                  onChange={() => setIsActive(false)}
                  className="text-primary"
                />
                <span className="text-sm text-chocolate">Inactive</span>
              </label>
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between gap-4">
            <button
              type="submit"
              disabled={!canUpdate}
              className={`rounded-full px-6 py-3 text-sm font-semibold text-white shadow-soft ${
                canUpdate ? 'bg-primary hover:bg-primary-dark' : 'bg-primary/60 cursor-not-allowed'
              }`}
            >
              Update Account
            </button>
            <button type="button" onClick={onClose} className="rounded-full border border-primary px-6 py-3 text-sm font-semibold text-primary hover:bg-accent">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}


