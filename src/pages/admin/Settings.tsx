import { useState } from 'react'
import AdminLayout from './AdminLayout'

type SettingsState = {
  requireApproval: boolean
  allowGuestUploads: boolean
  allowGuestBrowse: boolean
  requireAccessCode: boolean
}

export default function Settings({ route = '/admin/settings' }: { route?: string }) {
  const [settings, setSettings] = useState<SettingsState>({
    requireApproval: true,
    allowGuestUploads: true,
    allowGuestBrowse: true,
    requireAccessCode: true,
  })

  const [savedOpen, setSavedOpen] = useState(false)

  const set = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) =>
    setSettings((s) => ({ ...s, [key]: value }))

  const onSave = (e: React.FormEvent) => {
    e.preventDefault()
    // Stub: Persist to backend in the future
    setSavedOpen(true)
  }

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-chocolate">Access Control Settings</h1>
      </div>

      <form onSubmit={onSave} className="mt-6 grid gap-6">
        <div className="grid sm:grid-cols-2 gap-6">
          <section className="section-card p-6">
            <h2 className="font-semibold text-chocolate">Submission Control</h2>
            <div className="mt-4 space-y-4">
              <label className="inline-flex items-center gap-2 text-sm text-chocolate/80">
                <input type="checkbox" checked={settings.allowGuestUploads} onChange={(e) => set('allowGuestUploads', e.target.checked)} />
                <span>Allow guest users to upload theses</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-chocolate/80">
                <input type="checkbox" checked={settings.requireApproval} onChange={(e) => set('requireApproval', e.target.checked)} />
                <span>Require librarian approval for guest submissions</span>
              </label>
            </div>
          </section>

          <section className="section-card p-6">
            <h2 className="font-semibold text-chocolate">Repository Access</h2>
            <div className="mt-4 space-y-4">
              <label className="inline-flex items-center gap-2 text-sm text-chocolate/80">
                <input type="checkbox" checked={settings.allowGuestBrowse} onChange={(e) => set('allowGuestBrowse', e.target.checked)} />
                <span>Allow guest users to browse the repository</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-chocolate/80">
                <input type="checkbox" checked={settings.requireAccessCode} onChange={(e) => set('requireAccessCode', e.target.checked)} />
                <span>Require access code for guest users</span>
              </label>
            </div>
          </section>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primary-dark">Save Changes</button>
          <a href="#/admin" className="rounded-full border border-primary px-6 py-3 text-sm font-semibold text-primary hover:bg-accent">Cancel</a>
        </div>
      </form>

      {savedOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-6 shadow-soft text-center">
            <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-green-100 text-green-600 text-4xl">✓</div>
            <p className="mt-4 text-sm font-medium text-chocolate">Settings updated</p>
            <div className="mt-6 flex items-center justify-center">
              <button className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark" onClick={() => setSavedOpen(false)}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}



