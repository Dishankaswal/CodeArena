import createDOMPurify from 'dompurify'
const PROBLEM_HTML_TAGS = Object.freeze([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li',
  'pre', 'code', 'strong', 'em', 'br', 'table', 'thead', 'tbody',
  'tfoot', 'tr', 'th', 'td',
])
const purifiers = new WeakMap()

export function sanitizeDescription(html, browserWindow = globalThis.window) {
  if (!browserWindow) throw new Error('A browser DOM is required to sanitize descriptions')
  if (!purifiers.has(browserWindow)) purifiers.set(browserWindow, createDOMPurify(browserWindow))
  return purifiers.get(browserWindow).sanitize(html || '', {
    ALLOWED_TAGS: PROBLEM_HTML_TAGS,
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  })
}
