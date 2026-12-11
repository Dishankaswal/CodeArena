import createDOMPurify from 'dompurify'
import { PROBLEM_HTML_TAGS } from '../../supabase/functions/_shared/htmlPolicy.mjs'

export function sanitizeDescription(html, browserWindow = globalThis.window) {
  if (!browserWindow) throw new Error('A browser DOM is required to sanitize descriptions')
  return createDOMPurify(browserWindow).sanitize(html || '', {
    ALLOWED_TAGS: PROBLEM_HTML_TAGS,
    ALLOWED_ATTR: [],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  })
}
