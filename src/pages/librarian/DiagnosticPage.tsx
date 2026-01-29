import { useEffect, useState } from 'react'
import LibrarianLayout from './LibrarianLayout'
import { API_BASE, buildApiUrl, apiGet } from '../../utils/api'

export default function DiagnosticPage() {
  const [results, setResults] = useState<any[]>([])
  const [authData, setAuthData] = useState<any>(null)

  useEffect(() => {
    runDiagnostics()
  }, [])

  const addResult = (test: string, status: 'success' | 'error' | 'info', message: string, details?: any) => {
    setResults(prev => [...prev, { test, status, message, details, timestamp: new Date().toISOString() }])
  }

  const runDiagnostics = async () => {
    setResults([])
    
    // Test 1: Check localStorage auth
    addResult('Authentication', 'info', 'Checking localStorage...')
    try {
      const authStr = localStorage.getItem('auth')
      if (!authStr) {
        addResult('Authentication', 'error', 'No auth data in localStorage', 'User is not logged in')
        setAuthData(null)
      } else {
        const auth = JSON.parse(authStr)
        setAuthData(auth)
        addResult('Authentication', 'success', 'Auth data found', auth)
      }
    } catch (e: any) {
      addResult('Authentication', 'error', 'Error parsing auth data', e.message)
    }

    // Test 2: Check API_BASE configuration
    addResult('API Configuration', 'info', 'Checking API_BASE...')
    addResult('API Configuration', 'info', `API_BASE = ${API_BASE}`)
    addResult('API Configuration', 'info', `Expected: http://127.0.0.1:8000/api`)
    
    if (API_BASE === 'http://127.0.0.1:8000/api' || API_BASE === 'http://localhost:8000/api') {
      addResult('API Configuration', 'success', 'API_BASE is correctly configured')
    } else {
      addResult('API Configuration', 'error', 'API_BASE may be incorrect', `Got: ${API_BASE}`)
    }

    // Test 3: Build sample URLs
    addResult('URL Building', 'info', 'Testing buildApiUrl...')
    const url1 = buildApiUrl('/librarian/access-codes')
    const url2 = buildApiUrl('/analytics/summary')
    addResult('URL Building', 'info', `Access Codes URL: ${url1}`)
    addResult('URL Building', 'info', `Analytics URL: ${url2}`)

    // Test 4: Test Access Codes endpoint
    addResult('API Endpoints', 'info', 'Testing /librarian/access-codes...')
    try {
      const response = await apiGet('/librarian/access-codes?page=1&page_size=1')
      if (response.ok) {
        const data = await response.json()
        addResult('API Endpoints', 'success', `Access Codes API: ${response.status} OK`, data)
      } else {
        const errorText = await response.text()
        addResult('API Endpoints', 'error', `Access Codes API: ${response.status} ${response.statusText}`, errorText)
      }
    } catch (e: any) {
      addResult('API Endpoints', 'error', 'Access Codes API: Network error', e.message)
    }

    // Test 5: Test Analytics endpoints
    addResult('API Endpoints', 'info', 'Testing /analytics/summary...')
    try {
      const response = await apiGet('/analytics/summary')
      if (response.ok) {
        const data = await response.json()
        addResult('API Endpoints', 'success', `Analytics Summary API: ${response.status} OK`, data)
      } else {
        const errorText = await response.text()
        addResult('API Endpoints', 'error', `Analytics Summary API: ${response.status} ${response.statusText}`, errorText)
      }
    } catch (e: any) {
      addResult('API Endpoints', 'error', 'Analytics Summary API: Network error', e.message)
    }

    addResult('API Endpoints', 'info', 'Testing /analytics/recent-activity...')
    try {
      const response = await apiGet('/analytics/recent-activity')
      if (response.ok) {
        const data = await response.json()
        addResult('API Endpoints', 'success', `Analytics Activity API: ${response.status} OK`, data)
      } else {
        const errorText = await response.text()
        addResult('API Endpoints', 'error', `Analytics Activity API: ${response.status} ${response.statusText}`, errorText)
      }
    } catch (e: any) {
      addResult('API Endpoints', 'error', 'Analytics Activity API: Network error', e.message)
    }

    // Test 6: Check Django backend
    addResult('Backend Server', 'info', 'Checking if Django backend is reachable...')
    try {
      const response = await fetch('http://127.0.0.1:8000/api/v1/health/', { method: 'GET' })
      if (response.ok) {
        addResult('Backend Server', 'success', 'Django backend is running on port 8000')
      } else {
        addResult('Backend Server', 'error', `Backend responded with: ${response.status}`)
      }
    } catch (e: any) {
      addResult('Backend Server', 'error', 'Cannot reach Django backend on port 8000', e.message)
    }

    addResult('Diagnostics Complete', 'info', 'All tests completed')
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success': return 'text-green-600 bg-green-50'
      case 'error': return 'text-red-600 bg-red-50'
      case 'info': return 'text-blue-600 bg-blue-50'
      default: return 'text-gray-600 bg-gray-50'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success': return '✓'
      case 'error': return '✗'
      case 'info': return 'ℹ'
      default: return '•'
    }
  }

  return (
    <LibrarianLayout route="/librarian/diagnostic">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold text-chocolate">Diagnostic Page</h1>
          <p className="mt-1 text-sm text-chocolate/70">
            This page runs comprehensive diagnostics on the API endpoints and configuration
          </p>
        </div>

        {authData && (
          <div className="section-card p-4 bg-blue-50 border border-blue-200">
            <h3 className="font-semibold text-blue-900">Logged in as:</h3>
            <div className="mt-2 text-sm space-y-1">
              <div><strong>Name:</strong> {authData.fullName || authData.username}</div>
              <div><strong>Role:</strong> {authData.role}</div>
              <div><strong>ID:</strong> {authData.id}</div>
              <div><strong>Email:</strong> {authData.email}</div>
            </div>
          </div>
        )}

        <div className="section-card p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-chocolate">Diagnostic Results</h2>
            <button
              onClick={runDiagnostics}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
            >
              Run Tests Again
            </button>
          </div>

          <div className="space-y-2">
            {results.length === 0 ? (
              <div className="text-center py-8 text-chocolate/60">
                Click "Run Tests Again" to start diagnostics
              </div>
            ) : (
              results.map((result, index) => (
                <div
                  key={index}
                  className={`p-3 rounded-lg border ${getStatusColor(result.status)}`}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-lg font-bold">{getStatusIcon(result.status)}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold">{result.test}</div>
                      <div className="text-sm mt-1">{result.message}</div>
                      {result.details && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-medium">
                            Show details
                          </summary>
                          <pre className="mt-2 text-xs bg-white/50 p-2 rounded overflow-x-auto">
                            {typeof result.details === 'string'
                              ? result.details
                              : JSON.stringify(result.details, null, 2)}
                          </pre>
                        </details>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="section-card p-4 bg-yellow-50 border border-yellow-200">
          <h3 className="font-semibold text-yellow-900">What to do with results:</h3>
          <ul className="mt-2 text-sm text-yellow-800 space-y-2 list-disc list-inside">
            <li><strong>All ✓ (success):</strong> Everything is working! If pages still fail, try hard refresh (Ctrl+Shift+R)</li>
            <li><strong>Authentication ✗:</strong> You need to login again</li>
            <li><strong>API Configuration ✗:</strong> Check src/utils/api.ts</li>
            <li><strong>Backend Server ✗:</strong> Django backend is not running on port 8000</li>
            <li><strong>API Endpoints ✗:</strong> Check Django backend window for errors</li>
          </ul>
        </div>

        <div className="section-card p-4">
          <h3 className="font-semibold text-chocolate mb-2">Open Browser Console</h3>
          <p className="text-sm text-chocolate/70 mb-3">
            Press F12 and check the Console tab for [API] log messages
          </p>
          <button
            onClick={() => {
              console.log('=== DIAGNOSTIC INFO ===');
              console.log('API_BASE:', API_BASE);
              console.log('Auth:', localStorage.getItem('auth'));
              console.log('Window location:', window.location.href);
              console.log('=====================');
            }}
            className="rounded-md border border-primary px-4 py-2 text-sm text-primary hover:bg-accent"
          >
            Log Info to Console
          </button>
        </div>
      </div>
    </LibrarianLayout>
  )
}

