import { useState, useEffect } from 'react'
import AdminLayout from './AdminLayout'
import { apiGet, apiPost } from '../../utils/api'

interface AccessCode {
  id: number
  code: string
  status: 'unused' | 'used' | 'revoked'
  used_at: string | null
  used_by_name: string
  used_by_email: string
  created_at: string
  display_date: string
}

interface AccessCodeData {
  codes: AccessCode[]
  can_generate_new: boolean
  total_codes: number
  used_codes: number
  unused_codes: number
}

export default function AccessCodeManagement({ route = '/admin/access-codes' }: { route?: string }) {
  const [data, setData] = useState<AccessCodeData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [count, setCount] = useState(10)

  const fetchAccessCodes = async () => {
    try {
      setLoading(true)
      setError(null)
      
      // Fetch a page of codes for the table
      const listRes = await apiGet('/librarian/access-codes?page=1&page_size=100')
      const listJson = await listRes.json().catch(()=>({results:[], count:0}))

      // Fetch counts efficiently using filters
      const [totalRes, usedRes, unusedRes] = await Promise.all([
        apiGet('/librarian/access-codes?page=1&page_size=1'),
        apiGet('/librarian/access-codes?status=used&page=1&page_size=1'),
        apiGet('/librarian/access-codes?status=unused&page=1&page_size=1'),
      ])
      const totalJson = await totalRes.json().catch(()=>({count:0}))
      const usedJson = await usedRes.json().catch(()=>({count:0}))
      const unusedJson = await unusedRes.json().catch(()=>({count:0}))

      const mappedCodes = (listJson.results || []).map((c: any) => ({
        id: c.id,
        code: c.code,
        status: c.status,
        used_at: c.usedAt || null,
        used_by_name: c.usedBy || '',
        used_by_email: '', // not provided by this endpoint
        created_at: c.date, // date string (YYYY-MM-DD)
        display_date: c.usedAt ? c.usedAt : (c.date || '-'),
      })) as AccessCode[]

      const result: AccessCodeData = {
        codes: mappedCodes,
        can_generate_new: (unusedJson.count || 0) === 0,
        total_codes: totalJson.count || 0,
        used_codes: usedJson.count || 0,
        unused_codes: unusedJson.count || 0,
      }

      setData(result)
    } catch (err) {
      console.error('Error fetching access codes:', err)
      setError('Failed to load access codes. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const generateNewCodes = async () => {
    try {
      setGenerating(true)
      setError(null)
      
      const response = await apiPost('/librarian/access-codes/generate', { count })
      if (!response.ok) {
        const errorData = await response.json().catch(()=>({}))
        throw new Error(errorData.error || 'Failed to generate codes')
      }
      
      // Refresh the list
      await fetchAccessCodes()
    } catch (err: any) {
      console.error('Error generating codes:', err)
      setError(err.message || 'Failed to generate access codes. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  useEffect(() => {
    fetchAccessCodes()
  }, [])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'used': return 'bg-green-100 text-green-800'
      case 'unused': return 'bg-blue-100 text-blue-800'
      case 'revoked': return 'bg-red-100 text-red-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'used': return 'Used'
      case 'unused': return 'Unused'
      case 'revoked': return 'Revoked'
      default: return 'Unknown'
    }
  }

  return (
    <AdminLayout route={route}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Access Code Management</h1>
          <p className="mt-1 text-sm text-chocolate/70">Generate and manage access codes for guest thesis uploads</p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <p className="text-sm text-red-800">{error}</p>
              <button 
                onClick={fetchAccessCodes}
                className="mt-2 text-sm text-red-600 hover:text-red-500 underline"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      {data && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-lg border border-gray-200">
            <div className="text-2xl font-bold text-chocolate">{data.total_codes}</div>
            <div className="text-sm text-chocolate/70">Total Codes</div>
          </div>
          <div className="bg-white p-4 rounded-lg border border-gray-200">
            <div className="text-2xl font-bold text-green-600">{data.used_codes}</div>
            <div className="text-sm text-chocolate/70">Used</div>
          </div>
          <div className="bg-white p-4 rounded-lg border border-gray-200">
            <div className="text-2xl font-bold text-blue-600">{data.unused_codes}</div>
            <div className="text-sm text-chocolate/70">Unused</div>
          </div>
          <div className="bg-white p-4 rounded-lg border border-gray-200">
            <div className={`text-2xl font-bold ${data.can_generate_new ? 'text-green-600' : 'text-red-600'}`}>
              {data.can_generate_new ? 'Yes' : 'No'}
            </div>
            <div className="text-sm text-chocolate/70">Can Generate</div>
          </div>
        </div>
      )}

      {/* Generate New Codes Section */}
      <div className="mt-6 bg-white p-6 rounded-lg border border-gray-200">
        <h3 className="text-lg font-semibold text-chocolate mb-4">Generate New Access Codes</h3>
        
        {data?.can_generate_new ? (
          <div className="flex items-center gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Number of codes to generate</label>
              <input
                type="number"
                min="1"
                max="50"
                value={count}
                onChange={(e) => setCount(parseInt(e.target.value) || 10)}
                className="w-32 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <button
              onClick={generateNewCodes}
              disabled={generating}
              className={`px-6 py-2 rounded-md font-semibold text-white ${
                generating 
                  ? 'bg-gray-400 cursor-not-allowed' 
                  : 'bg-primary hover:bg-primary-dark'
              }`}
            >
              {generating ? 'Generating...' : 'Generate Codes'}
            </button>
          </div>
        ) : (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <p className="text-sm text-yellow-800">
                  Cannot generate new codes. All existing codes must be used first.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Access Codes Table */}
      <div className="mt-6 bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-chocolate">Current Access Codes</h3>
        </div>
        
        {loading ? (
          <div className="p-6">
            <div className="animate-pulse space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-4 bg-gray-200 rounded w-full"></div>
              ))}
            </div>
          </div>
        ) : data?.codes.length === 0 ? (
          <div className="p-6 text-center text-chocolate/60">
            No access codes found. Generate some codes to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Code</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Used Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Used By</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {data?.codes.map((code) => (
                  <tr key={code.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <code className="text-sm font-mono text-chocolate">{code.code}</code>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(code.status)}`}>
                        {getStatusText(code.status)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-chocolate">
                      {code.display_date}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-chocolate">
                      {code.used_by_name || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-chocolate/70">
                      {new Date(code.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
