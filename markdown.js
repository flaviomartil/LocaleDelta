// Markdown summary for CI job reports: paths, codes and variable names only,
// never the translated strings, and nothing a key contains can break the table.

export function mdCell(value) {
  const text = String(value)
    .replace(/\|/g, '\\|')
    .replace(/\r\n|\r|\n/g, ' ')
  if (!text) return ''
  // Use a fence longer than any backtick run in text so keys cannot break out of code spans or inject HTML.
  const maxTicks = Math.max(0, ...Array.from(text.matchAll(/`+/g), match => match[0].length))
  const fence = '`'.repeat(maxTicks + 1)
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : ''
  return fence + pad + text + pad + fence
}

const formatVars = list => (list && list.length ? list.map(mdCell).join(', ') : 'none')

export function renderMarkdown(issues, ignored) {
  const lines = ['## Locale delta', '', issues.length + ' reported, ' + ignored + ' pre-existing ignored']
  if (issues.length) {
    lines.push('', '| Path | Category | Variables |', '| --- | --- | --- |')
    for (const item of issues) {
      const names = item.expected || item.actual
        ? 'expected ' + formatVars(item.expected) + ', got ' + formatVars(item.actual)
        : ''
      lines.push('| ' + mdCell(item.path) + ' | ' + mdCell(item.code) + ' | ' + names + ' |')
    }
  }
  return lines.join('\n')
}
