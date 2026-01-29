export function sanitizeFilenamePart(part: string): string {
  // Remove characters forbidden on Windows/macOS and collapse whitespace.
  return (part || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = sanitizeFilenamePart(filename) || 'download.pdf'
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = safeName
  a.rel = 'noopener'
  a.style.display = 'none'

  document.body.appendChild(a)
  a.click()
  a.remove()

  // Give the browser a tick to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}


