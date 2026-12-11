import { sanitizeGeneratedHtml } from './sanitize.ts'

Deno.test('server formatter removes scripts, handlers, styles and unsafe links', () => {
  const payload = '<h3>Problem</h3><script>bad()</script><img src=x onerror="bad()"><p style="color:red" onclick="bad()">Text</p><a href="javascript:bad()">link</a>'
  const result = sanitizeGeneratedHtml(payload)
  if (/<script|<img|onerror|onclick|style=|javascript:/i.test(result)) throw new Error('Unsafe HTML remained')
  if (!result.includes('<h3>Problem</h3>')) throw new Error('Allowed formatting was lost')
})
