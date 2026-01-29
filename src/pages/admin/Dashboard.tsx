import { useState, useEffect } from 'react'
import AdminLayout from './AdminLayout'
import { apiGet } from '../../utils/api'

interface AdminSummary {
  activeLibrarians: number
  totalTheses: number
}

interface RecentActivity {
  id: number
  date: string
  user: string
  action: string
  details: any
}

interface QuickAction {
  title: string
  description: string
  url: string
  icon: string
}

function StatCard({ label, value, loading }: { label: string; value: number; loading: boolean }) {
  return (
    <div className="section-card p-4">
      <p className="text-xs text-chocolate/70">{label}</p>
      {loading ? (
        <div className="mt-2 h-6 w-24 rounded bg-chocolate/10" />
      ) : (
        <div className="mt-2 text-2xl font-bold text-chocolate">{value}</div>
      )}
    </div>
  )
}

function StatSkeleton({ label }: { label: string }) {
  return (
    <div className="section-card p-4">
      <p className="text-xs text-chocolate/70">{label}</p>
      <div className="mt-2 h-6 w-24 rounded bg-chocolate/10" />
    </div>
  )
}

export default function AdminDashboard({ route = '/admin' }: { route?: string }) {
  const [summary, setSummary] = useState<AdminSummary | null>(null)
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([])
  const [quickActions, setQuickActions] = useState<QuickAction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAdminData = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch all admin data in parallel
      const [summaryRes, activityRes, actionsRes] = await Promise.all([
        apiGet('http://localhost:8000/api/admin/dashboard/summary'),
        apiGet('http://localhost:8000/api/admin/dashboard/recent-activity'),
        apiGet('http://localhost:8000/api/admin/dashboard/quick-actions')
      ])

      if (!summaryRes.ok || !activityRes.ok || !actionsRes.ok) {
        throw new Error('Failed to fetch admin data')
      }

      const [summaryData, activityData, actionsData] = await Promise.all([
        summaryRes.json(),
        activityRes.json(),
        actionsRes.json()
      ])

      setSummary(summaryData)
      setRecentActivity(activityData)
      const filteredQuickActions = Array.isArray(actionsData)
        ? actionsData.filter((action: QuickAction) => action.url !== '/admin/access-codes')
        : []
      setQuickActions(filteredQuickActions)
    } catch (err) {
      console.error('Error fetching admin data:', err)
      setError('Failed to load admin data. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAdminData()
    
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchAdminData, 30000)
    return () => clearInterval(interval)
  }, [])

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-chocolate/70">Overview of system activity across students and librarians.</p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
          <p className="text-sm text-red-600">{error}</p>
          <button 
            onClick={fetchAdminData}
            className="mt-2 text-sm text-red-600 hover:text-red-800 underline"
          >
            Try Again
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
        <StatCard 
          label="Active Librarians" 
          value={summary?.activeLibrarians || 0} 
          loading={loading} 
        />
        <StatCard 
          label="Total Theses in Repository" 
          value={summary?.totalTheses || 0} 
          loading={loading} 
        />
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 section-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-chocolate">Recent Activity</h2>
            <a href="#/admin/logs" className="text-xs text-primary hover:underline">View Logs</a>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-accent/40 text-chocolate/80">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold">Date</th>
                  <th className="px-4 py-2 text-left font-semibold">User</th>
                  <th className="px-4 py-2 text-left font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-t border-primary/10">
                      <td className="px-4 py-3"><div className="h-3 w-24 rounded bg-chocolate/10" /></td>
                      <td className="px-4 py-3"><div className="h-3 w-32 rounded bg-chocolate/10" /></td>
                      <td className="px-4 py-3"><div className="h-3 w-48 rounded bg-chocolate/10" /></td>
                    </tr>
                  ))
                ) : (() => {
                  const userActivities = recentActivity.filter(activity => 
                    activity.user !== 'System' && 
                    activity.action !== 'SYSTEM_ERROR' &&
                    activity.user !== 'system'
                  );
                  
                  return userActivities.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-4 text-center text-chocolate/60 text-sm">
                        No recent user activity
                      </td>
                    </tr>
                  ) : (
                    userActivities.map((activity) => (
                      <tr key={activity.id} className="border-t border-primary/10 hover:bg-accent/20">
                        <td className="px-4 py-3 text-chocolate/80 text-xs">{activity.date}</td>
                        <td className="px-4 py-3 text-chocolate/80 text-xs">{activity.user}</td>
                        <td className="px-4 py-3 text-chocolate/80 text-xs">
                          {activity.action}
                          {activity?.details?.submissionType && (
                            <span className="ml-2 inline-block rounded bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                              {activity.details.submissionType === 'resubmission' ? 'Resubmission' : 'New'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="section-card p-6">
            <h2 className="font-semibold text-chocolate">Quick Actions</h2>
            <div className="mt-4 grid grid-cols-1 gap-3">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-primary/10 p-3">
                    <div className="h-4 w-32 rounded bg-chocolate/10" />
                    <div className="mt-2 h-3 w-24 rounded bg-chocolate/10" />
                  </div>
                ))
              ) : (
                quickActions.map((action, index) => (
                  <a 
                    key={index}
                    href={`#${action.url}`} 
                    className="rounded-xl border border-primary/10 p-3 hover:bg-accent/40 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{action.icon}</span>
                      <div>
                        <div className="font-medium text-chocolate text-sm">{action.title}</div>
                        <div className="text-xs text-chocolate/70">{action.description}</div>
                      </div>
                    </div>
                  </a>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}


