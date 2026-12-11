import sanitizeHtml from 'npm:sanitize-html@2.17.0'
import { PROBLEM_HTML_TAGS } from '../_shared/htmlPolicy.mjs'

export function sanitizeGeneratedHtml(html: string): string {
  return sanitizeHtml(html.replace(/```(?:html)?\s*/g, ''), {
    allowedTags: [...PROBLEM_HTML_TAGS],
    allowedAttributes: {},
  })
}
