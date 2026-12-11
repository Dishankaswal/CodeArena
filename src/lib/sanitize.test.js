import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { sanitizeDescription } from './sanitize.js'

const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'dangerously' })
const sanitize = input => sanitizeDescription(input, dom.window)

for (const [name, payload] of [
  ['image event', '<img src=x onerror="window.__xss=1">'],
  ['script', '<script>window.__xss=1</script>'],
  ['javascript link', '<a href="javascript:window.__xss=1">link</a>'],
  ['svg event', '<svg onload="window.__xss=1"></svg>'],
  ['styled event', '<p style="color:red" onclick="window.__xss=1">hello</p>'],
  ['iframe', '<iframe src="javascript:window.__xss=1"></iframe>'],
]) {
  test(`removes ${name} payload`, () => {
    const container = dom.window.document.createElement('div')
    container.innerHTML = sanitize(payload)
    dom.window.document.body.append(container)
    assert.equal(dom.window.__xss, undefined)
    assert.equal(container.querySelector('script, img, svg, iframe, a, [style], [onclick], [onerror]'), null)
    container.remove()
  })
}

test('preserves supported problem formatting without attributes', () => {
  const output = sanitize('<h3>Task</h3><p><strong>Input</strong></p><pre><code>x</code></pre><table><tr><td>1</td></tr></table>')
  assert.match(output, /<h3>Task<\/h3>/)
  assert.match(output, /<strong>Input<\/strong>/)
  assert.match(output, /<pre><code>x<\/code><\/pre>/)
  assert.match(output, /<td>1<\/td>/)
})
