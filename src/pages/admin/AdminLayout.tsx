import { ReactNode, useMemo } from 'react'

type AdminLayoutProps = {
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

export default function AdminLayout({ route, children }: AdminLayoutProps) {
  const current = useMemo(() => route.replace(/^\/admin\/?/, ''), [route])

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-primary/10 shadow-sm">
        <div className="w-full mx-auto px-6 sm:px-8 lg:px-12 xl:px-24 flex items-center justify-between py-4">
          <div className="flex items-center gap-3">
            <img src="/logo.jpg" alt="iThesis logo" className="h-8 w-8 rounded-md object-cover" />
            <span className="brand-name text-lg sm:text-xl text-primary">Batangas State University TNEU Lipa - Library</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-sm text-chocolate/70">Admin</div>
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
            <nav className="flex flex-col gap-1">
              <SidebarItem 
                href="#/admin" 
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
                href="#/admin/librarians" 
                label="Manage Librarians" 
                icon={
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                  </svg>
                }
                active={current === 'librarians'} 
              />
              <SidebarItem 
                href="#/admin/logs" 
                label="System Logs" 
                icon={
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                }
                active={current === 'logs'} 
              />
              <SidebarItem 
                href="#/admin/error-logs" 
                label="Error Logs" 
                icon={
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                }
                active={current === 'error-logs'} 
              />
              <SidebarItem 
                href="#/admin/settings" 
                label="Settings" 
                icon={
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                }
                active={current === 'settings'} 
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


