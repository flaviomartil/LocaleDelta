// Markdown summary for CI job reports: paths, codes and variable names only,
// never the translated strings, and nothing a key contains can break the table.

export function mdCell(value) {
  const text = String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
  const fence = text.includes('`') ? '``' : '`'
  return fence + text + fence
}

export function renderMarkdown(issues, ignored) {
  const lines = ['## Locale delta', '', issues.length + ' reported, ' + ignored + ' pre-existing ignored']
  if (issues.length) {
    lines.push('', '| Path | Category | Variables |', '| --- | --- | --- |')
    for (const item of issues) {
      const names = item.expected || item.actual
        ? 'expected ' + mdCell((item.expected || []).join(', ')) + ', got ' + mdCell((item.actual || []).join(', '))
        : ''
      lines.push('| ' + mdCell(item.path) + ' | ' + mdCell(item.code) + ' | ' + names + ' |')
    }
  }
  return lines.join('\n')
}
