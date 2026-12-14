import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { transform } from 'esbuild'

export async function resolve(specifier, context, nextResolve) {
  if (/^\.\.?(?:\/.*)?\/supabaseClient(?:\.js)?$/.test(specifier)) {
    return { url: new URL('./supabaseStub.js', import.meta.url).href, shortCircuit: true }
  }
  if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
    for (const extension of ['.js', '.jsx']) {
      const candidate = new URL(specifier + extension, context.parentURL)
      if (existsSync(candidate)) return { url: candidate.href, shortCircuit: true }
    }
  }
  return nextResolve(specifier, context)
}

export async function load(url, context, nextLoad) {
  if (url.endsWith('.jsx')) {
    const source = await readFile(new URL(url), 'utf8')
    const transformed = await transform(source, {
      loader: 'jsx',
      format: 'esm',
      jsx: 'automatic',
      sourcefile: new URL(url).pathname,
    })
    return { format: 'module', source: transformed.code, shortCircuit: true }
  }
  if (url.endsWith('.css')) {
    return { format: 'module', source: 'export default {}', shortCircuit: true }
  }
  return nextLoad(url, context)
}
