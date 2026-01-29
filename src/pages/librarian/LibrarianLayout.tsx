import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'

type LibrarianLayoutProps = {
  route: string
  children: ReactNode
}

function SidebarItem({ href, label, icon, active }: { href: string; label: string; icon: React.ReactNode; active: boolean }) {
  return (
    <a
      href={href}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl transition ${
        active ? 'bg-accent-soft text-primary-dark' : 'hover:bg-accent-soft text-chocolate/80'
      }`}
      aria-current={active ? 'page' : undefined}
    >
      <div className="h-5 w-5 flex items-center justify-center">
        {icon}
      </div>
      <span className="text-sm font-medium">{label}</span>
    </a>
  )
}

export default function LibrarianLayout({ route, children }: LibrarianLayoutProps) {
  const current = useMemo(() => route.replace(/^\/(admin|librarian)\/?/, ''), [route])
  const [librarianName] = useState(() => {
    const auth = JSON.parse(localStorage.getItem('auth') || '{}')
    return auth.fullName || localStorage.getItem('librarianName') || 'Librarian'
  })

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-primary/10 shadow-sm">
        <div className="w-full mx-auto px-6 sm:px-8 lg:px-12 xl:px-24 flex items-center justify-between py-4">
          <div className="flex items-center gap-3">
            <img src="/logo.jpg" alt="iThesis logo" className="h-8 w-8 rounded-md object-cover" />
            <span className="brand-name text-lg sm:text-xl text-primary">Batangas State University TNEU Lipa - Library</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-sm text-chocolate/70">Librarian</div>
            <button
              onClick={() => {
                localStorage.removeItem('auth');
                localStorage.removeItem('guest_session');
                window.location.hash = '#/login';
              }}
              className="px-3 py-1.5 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
              title="Logout"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="w-full mx-auto px-6 sm:px-8 lg:px-12 xl:px-24 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] xl:grid-cols-[300px_1fr] 2xl:grid-cols-[320px_1fr] gap-4 lg:gap-6">
          <aside className="section-card p-4 h-fit lg:sticky lg:top-24 self-start">
            {/* Librarian Profile Section */}
            <div className="mb-6 pb-4 border-b border-primary/10">
              <div className="w-full flex items-center gap-3 p-2 rounded-lg">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <svg className="h-5 w-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
                <div className="flex-1 text-left">
                  <div className="text-sm font-semibold text-chocolate">{librarianName}</div>
                  <div className="text-xs text-chocolate/70">Library Services</div>
                </div>
              </div>
              
              <div className="text-xs text-chocolate/60 ml-13 mb-2">
                <div>Batangas State University</div>
                <div>TNEU Lipa Campus</div>
              </div>
            </div>

            <nav className="flex flex-col gap-1">
            <SidebarItem
              href="#/librarian"
              label="Dashboard"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2H5a2 2 0 00-2-2z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5a2 2 0 012-2h4a2 2 0 012 2v6H8V5z" />
                </svg>
              }
              active={current === ''}
            />
            <SidebarItem
              href="#/librarian/review"
              label="Review Submissions"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              }
              active={current === 'review'}
            />
            <SidebarItem
              href="#/librarian/browse"
              label="Browse Repository"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
              }
              active={current === 'browse'}
            />
            <SidebarItem
              href="#/librarian/certifications"
              label="Certifications & Forms"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                </svg>
              }
              active={current === 'certifications'}
            />
            <SidebarItem
              href="#/librarian/tracking-codes"
              label="Tracking Codes"
              icon={
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <rect x="3" y="4" width="18" height="16" rx="2" ry="2" strokeWidth="2" />
                  <path d="M7 8h10M7 12h6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              }
              active={current === 'tracking-codes'}
            />
            <SidebarItem
              href="#/librarian/analytics"
              label="Usage Analytics"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              }
              active={current === 'analytics'}
            />
            <SidebarItem
              href="#/librarian/access-codes"
              label="Access Codes"
              icon={
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  {/* Lock */}
                  <path d="M7 10V8a5 5 0 0 1 10 0v2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="5" y="10" width="14" height="10" rx="2" ry="2" strokeWidth="2" />
                  {/* Code brackets */}
                  <path d="M10 16l-2 2 2 2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M14 16l2 2-2 2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              }
              active={current === 'access-codes'}
            />
            <SidebarItem
              href="#/librarian/deleted-theses"
              label="Deleted Theses"
              icon={
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              }
              active={current === 'deleted-theses'}
            />
            <SidebarItem
              href="#/librarian/faq"
              label="FAQ"
              icon={
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M8 10a4 4 0 118 0c0 2-2 3-2 3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="12" cy="17" r="1" />
                </svg>
              }
              active={current === 'faq'}
            />
          </nav>
          </aside>

          <main className="min-h-[60vh] w-full overflow-hidden">
            <div className="w-full">
              {children}
            </div>
          </main>
        </div>
      </div>

    </div>
  )
}


