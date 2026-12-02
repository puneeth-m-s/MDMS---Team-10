function escapeHtml(value: unknown) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

export function printHtmlAsPdf(title: string, headers: string[], rows: unknown[][]) {
  const popup = window.open('', '_blank', 'noopener,noreferrer')
  if (!popup) throw new Error('Allow pop-ups to print or save this report as PDF.')
  const headerHtml = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')
  const bodyHtml = rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')
  popup.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>@page{size:landscape;margin:16mm}body{font:12px Arial,sans-serif;color:#172b25}h1{font-size:20px;margin:0 0 7px}p{color:#52645e;font-size:11px}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{text-align:left;padding:7px;border:1px solid #d8e1dc}th{background:#eef4f0}tr{break-inside:avoid}@media screen{body{padding:24px}}</style></head><body><h1>${escapeHtml(title)}</h1><p>Generated ${escapeHtml(new Date().toLocaleString())}</p><table><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),200))</script></body></html>`)
  popup.document.close()
}
