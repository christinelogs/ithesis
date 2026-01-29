$ErrorActionPreference = 'Stop'

try {
  $browse = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/theses/browse?page_size=100'
} catch {
  Write-Error "Failed to call browse endpoint: $($_.Exception.Message)"
  exit 1
}

$ids = @()
foreach ($r in $browse.results) { $ids += $r.id }

$report = @()
foreach ($id in $ids) {
  $url = "http://127.0.0.1:8000/api/theses/$id/document"
  $code = -1
  try {
    $resp = Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing
    $code = $resp.StatusCode
  } catch {
    if ($_.Exception.Response) { $code = $_.Exception.Response.StatusCode.value__ } else { $code = -1 }
  }
  $report += [pscustomobject]@{ id = $id; status = $code; url = $url }
}

$report | ConvertTo-Json -Depth 3

