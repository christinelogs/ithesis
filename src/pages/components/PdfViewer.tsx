import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/esm/Page/AnnotationLayer.css'
import 'react-pdf/dist/esm/Page/TextLayer.css'

pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`

// Suppress specific PDF.js warnings for corrupted files
const originalConsoleWarn = console.warn
console.warn = (...args) => {
  const message = args[0]
  if (typeof message === 'string' && (
    message.includes('getHexString') || 
    message.includes('InvalidPDFException') ||
    message.includes('Indexing all PDF objects')
  )) {
    // Suppress these specific warnings
    return
  }
  originalConsoleWarn.apply(console, args)
}

type PdfViewerProps = {
  url: string
  watermarkText?: string
  userLabel?: string // e.g., "John Doe · john@example.com"
  tiledWatermark?: boolean
  animateWatermark?: boolean
  renderAsImages?: boolean // When true, render pages to images via PDF.js
}

export default function PdfViewer({
  url,
  watermarkText = 'iThesis — Library Copy',
  userLabel,
  tiledWatermark = true,
  animateWatermark = true,
  renderAsImages = false,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [currentUrl, setCurrentUrl] = useState<string>(url)
  const [numPages, setNumPages] = useState<number | null>(null)
  const [pageNumber, setPageNumber] = useState<number>(1)
  const [loadingKey, setLoadingKey] = useState<number>(0)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [usedFallback, setUsedFallback] = useState<boolean>(false)
  const [preflightOk, setPreflightOk] = useState<boolean>(false)
  const [imagePages, setImagePages] = useState<string[]>([])

  // Resolve if blob URL and ensure validity
  const isBlobUrl = useMemo(() => currentUrl?.startsWith('blob:'), [currentUrl])
  
  // Memoize file object to prevent unnecessary re-renders
  const fileObject = useMemo(() => currentUrl, [currentUrl])

  // Validate PDF before loading
  const validatePdf = useCallback(async (url: string) => {
    try {
      const response = await fetch(url, { 
        method: 'GET', 
        headers: { 'Range': 'bytes=0-1023' },
        signal: AbortSignal.timeout(5000) // 5 second timeout
      })
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      
      const buffer = await response.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      
      // Check PDF header
      const header = String.fromCharCode(...bytes.slice(0, 4))
      if (header !== '%PDF') {
        throw new Error('Invalid PDF header')
      }
      
      // Check for PDF version
      const fullHeader = String.fromCharCode(...bytes.slice(0, 8))
      if (!fullHeader.includes('%PDF-')) {
        throw new Error('Invalid PDF version')
      }
      
      return true
    } catch (error) {
      console.warn('PDF validation failed:', error)
      return false
    }
  }, [])

  useEffect(() => {
    setCurrentUrl(url)
    setErrorMessage(null)
    setUsedFallback(false)
    setPreflightOk(true)
    setLoadingKey((k) => k + 1)
  }, [url])

  // Preflight PDF validation
  useEffect(() => {
    let cancelled = false
    
    const checkPdf = async () => {
      if (!currentUrl || isBlobUrl) {
        setPreflightOk(true)
        return
      }
      
      try {
        const isValid = await validatePdf(currentUrl)
        if (!cancelled) {
          if (isValid) {
            setPreflightOk(true)
          } else {
            setPreflightOk(false)
            setErrorMessage('Invalid PDF file. The file may be corrupted or not a valid PDF.')
          }
        }
      } catch (error) {
        if (!cancelled) {
          setPreflightOk(false)
          setErrorMessage('Failed to validate PDF file.')
        }
      }
    }
    
    checkPdf()
    return () => { cancelled = true }
  }, [currentUrl, isBlobUrl, validatePdf])

  // Cleanup any blob URL if ever used
  useEffect(() => {
    return () => {
      try {
        if (isBlobUrl) URL.revokeObjectURL(currentUrl)
      } catch {}
    }
  }, [currentUrl, isBlobUrl])

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
  }, [])

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const isCtrlLike = e.ctrlKey || e.metaKey
    if (isCtrlLike && (e.key.toLowerCase() === 'p' || e.key.toLowerCase() === 's')) {
      e.preventDefault()
      e.stopPropagation()
    }
  }, [])

  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    node.addEventListener('keydown', handleKeyDown)
    return () => node.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  useEffect(() => {
    // Also add a window-level blocker while viewer is mounted
    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true } as any)
  }, [handleKeyDown])

  const onLoadSuccess = ({ numPages: totalPages }: { numPages: number }) => {
    setNumPages(totalPages)
    setErrorMessage(null)
    setPageNumber(1)
  }

  const onLoadError = (err: Error) => {
    const message = String(err?.message || err)
    let friendly = 'Failed to load PDF.'
    
    // Handle specific PDF errors
    if (message.includes('InvalidPDF') || message.includes('Invalid PDF') || message.includes('Invalid PDF header')) {
      friendly = 'This PDF file is corrupted or has an invalid structure. Please try uploading a different PDF file.'
    } else if (message.includes('getHexString')) {
      friendly = 'PDF contains invalid characters. The file may be corrupted.'
    } else if (message.includes('404')) {
      friendly = 'PDF not found (404).'
    } else if (message.includes('403')) {
      friendly = 'Access to PDF is forbidden (403).'
    } else if (message.includes('500')) {
      friendly = 'Server error occurred while loading PDF. Please try again.'
    }
    
    setErrorMessage(friendly)
    setPreflightOk(false)

    // Don't auto-fallback to sample PDF for corrupted files
    // Let user decide what to do
  }

  const retry = () => {
    setErrorMessage(null)
    setPreflightOk(true)
    setLoadingKey((k) => k + 1)
  }

  // Preflight: ensure the URL looks like a real PDF to avoid InvalidPDF from HTML error pages
  useEffect(() => {
    let aborted = false
    async function check() {
      if (!currentUrl) return
      if (isBlobUrl) {
        if (!aborted) setPreflightOk(true)
        return
      }
      try {
        const res = await fetch(currentUrl, { method: 'HEAD' })
        const ct = res.headers.get('content-type') || ''
        // Accept typical PDF content types
        const looksPdf = ct.includes('application/pdf') || currentUrl.toLowerCase().endsWith('.pdf')
        if (!aborted) setPreflightOk(res.ok && looksPdf)
        if (!res.ok && !aborted) setErrorMessage(`Failed to load PDF. HTTP ${res.status}`)
        if (res.ok && !looksPdf && !aborted) setErrorMessage('The provided URL did not return a PDF file.')
      } catch {
        if (!aborted) {
          setPreflightOk(false)
          setErrorMessage('Failed to reach the PDF URL. Check network or CORS.')
        }
      }
    }
    check()
    return () => { aborted = true }
  }, [currentUrl, isBlobUrl, loadingKey])

  const documentOptions = useMemo(() => ({
    cMapUrl: `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/standard_fonts/`,
    disableAutoFetch: true,
    disableStream: true,
    disableRange: true,
    withCredentials: false,
    // Add error handling for invalid PDFs
    stopAtErrors: false,
    maxImageSize: 1024 * 1024, // 1MB limit
    isEvalSupported: false,
    disableFontFace: true,
  }), [])

  // Compute watermark label text
  const computedWatermark = useMemo(() => {
    const ts = new Date().toLocaleString()
    return userLabel ? `${userLabel} • ${ts}` : watermarkText
  }, [userLabel, watermarkText])

  // Render pages to images when requested
  useEffect(() => {
    let cancelled = false
    async function renderToImages() {
      if (!renderAsImages || !preflightOk || !currentUrl) return
      try {
        setImagePages([])
        const doc = await pdfjs.getDocument(currentUrl).promise
        const total = doc.numPages
        const dataUrls: string[] = []
        for (let i = 1; i <= total; i++) {
          const page = await doc.getPage(i)
          const viewport = page.getViewport({ scale: 1.25 })
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          canvas.width = viewport.width
          canvas.height = viewport.height
          await page.render({ canvasContext: ctx, viewport }).promise
          if (cancelled) return
          dataUrls.push(canvas.toDataURL('image/png'))
        }
        if (!cancelled) setImagePages(dataUrls)
      } catch (e) {
        if (!cancelled) onLoadError(e as Error)
      }
    }
    renderToImages()
    return () => { cancelled = true }
  }, [renderAsImages, preflightOk, currentUrl, loadingKey])

  const canPrev = pageNumber > 1
  const canNext = numPages ? pageNumber < numPages : false

  return (
    <div
      ref={containerRef}
      className="section-card p-4 relative select-none"
      onContextMenu={handleContextMenu}
      tabIndex={0}
    >
      {/* Minimal Controls */}
      <div className="mb-3 flex items-center justify-between text-sm">
        <div className="text-chocolate/70 truncate max-w-[70%]" title={currentUrl}>{currentUrl}</div>
        <div className="flex items-center gap-2">
          <button
            className={`px-2 py-1 rounded border ${canPrev ? 'text-chocolate border-chocolate/30 hover:bg-chocolate/5' : 'text-gray-400 border-gray-200 cursor-not-allowed'}`}
            onClick={() => canPrev && setPageNumber((p) => p - 1)}
            disabled={!canPrev}
          >Prev</button>
          <span className="min-w-[120px] text-center">Page {pageNumber}{numPages ? ` / ${numPages}` : ''}</span>
          <button
            className={`px-2 py-1 rounded border ${canNext ? 'text-chocolate border-chocolate/30 hover:bg-chocolate/5' : 'text-gray-400 border-gray-200 cursor-not-allowed'}`}
            onClick={() => canNext && setPageNumber((p) => p + 1)}
            disabled={!canNext}
          >Next</button>
        </div>
      </div>

      {/* PDF Container */}
      <div className="relative overflow-hidden">
        {/* Tiled Watermark */}
        {tiledWatermark ? (
          <div className={`pointer-events-none absolute inset-0 ${animateWatermark ? 'animate-[watermarkMove_20s_linear_infinite]' : ''}`} style={{ backgroundImage: `repeating-linear-gradient(45deg, rgba(128,0,0,0.06) 0 30px, transparent 30px 60px)`, }} />
        ) : (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="text-5xl font-bold text-chocolate/10 rotate-[-20deg] select-none whitespace-nowrap">
              {computedWatermark}
            </div>
          </div>
        )}

        {renderAsImages ? (
          imagePages.length ? (
            <div className="flex flex-col items-center gap-4">
              {imagePages.map((src, idx) => (
                <div key={idx} className="relative">
                  <img src={src} alt={`Page ${idx+1}`} className="max-w-full h-auto" />
                  {/* Overlay dynamic watermark label */}
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <div className="text-xl font-bold text-chocolate/20 rotate-[-20deg] select-none whitespace-nowrap">
                      {computedWatermark}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-chocolate/60">Rendering pages…</div>
          )
        ) : preflightOk ? (
          <Document
            key={loadingKey}
            file={fileObject}
            loading={<div className="text-sm text-chocolate/60">Loading PDF…</div>}
            onLoadSuccess={onLoadSuccess}
            onLoadError={onLoadError}
            onSourceError={onLoadError as any}
            options={documentOptions}
          >
            <Page pageNumber={pageNumber} width={800} renderAnnotationLayer={false} renderTextLayer={false} />
          </Document>
        ) : (
          <div className="text-sm text-chocolate/60">Preparing viewer…</div>
        )}
      </div>

      {errorMessage && (
        <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700 text-sm">
          <div className="flex items-center justify-between mb-2">
            <span>{errorMessage}</span>
            <button className="px-2 py-1 rounded bg-red-600 text-white text-xs" onClick={retry}>Retry</button>
          </div>
          <div className="text-xs text-red-600">
            <p>This PDF file appears to be corrupted or has an invalid structure.</p>
            <p>Possible solutions:</p>
            <ul className="list-disc list-inside ml-2 mt-1">
              <li>Try downloading the file and opening it in a PDF reader</li>
              <li>Contact the document owner to re-upload a valid PDF</li>
              <li>Check if the file was properly uploaded</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}


