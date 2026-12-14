import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, relative, resolve } from 'node:path'
import { inspectSource } from '../src/lib/secretPolicy.js'

const target = resolve(process.argv[2] || '.')
let files
if (process.argv[2]) {
  if (statSync(target).isFile()) {
    files = [[target, basename(target)]]
  } else {
    files = []
    const visit = directory => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = resolve(directory, entry.name)
        if (entry.isDirectory()) visit(path)
        else if (entry.isFile()) files.push([path, relative(target, path)])
      }
    }
    visit(target)
  }
} else {
  files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .map(file => [resolve(file), file])
}

const violations = []
for (const [path, fileName] of files) {
  const source = readFileSync(path)
  if (source.includes(0)) continue
  violations.push(...inspectSource(fileName, source.toString('utf8')))
}
if (violations.length) {
  console.error(`Secret policy violations (${violations.length}):`)
  for (const violation of violations) console.error(violation)
  process.exit(1)
}
console.log(`No targeted credential literals found in ${files.length} source files.`)
