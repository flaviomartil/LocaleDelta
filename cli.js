#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { compare, delta } from './index.js'
import { renderMarkdown } from './markdown.js'

const usage = 'node cli.js SOURCE TARGET [--base OLD_SOURCE OLD_TARGET] [--single] [--json | --markdown]'
function read(file) {
  try {
    return JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new Error(file + ': ' + error.message)
  }
}
function run(args) {
  if (args.includes('--help')) return console.log(usage)
  const json = args.includes('--json')
  const markdown = args.includes('--markdown')
  if (json && markdown) throw new Error('--json and --markdown cannot be combined\n' + usage)
  const syntax = args.includes('--single') ? 'single' : 'double'
  const files = args.filter(arg => !['--json','--markdown','--single'].includes(arg))
  if (!(files.length === 2 || (files.length === 5 && files[2] === '--base')) ||
      files.some((arg,i) => i !== 2 && arg.startsWith('--'))) throw new Error(usage)
  const [source,target,,oldSource,oldTarget] = files
  const all = compare(read(source),read(target),syntax)
  const issues = oldSource ? delta(all,compare(read(oldSource),read(oldTarget),syntax)) : all
  const ignored = all.length - issues.length
  if (json) console.log(JSON.stringify({issues,ignored},null,2))
  else if (markdown) console.log(renderMarkdown(issues, ignored))
  else {
    for (const item of issues) {
      const detail = item.expected ? ' expected ' + JSON.stringify(item.expected) + ' got ' + JSON.stringify(item.actual) : ''
      console.log(item.code + ' ' + JSON.stringify(item.path) + detail)
    }
    console.log(issues.length + ' reported, ' + ignored + ' pre-existing ignored')
  }
  process.exitCode = issues.length ? 1 : 0
}
try { run(process.argv.slice(2)) }
catch (error) { console.error(error.message); process.exitCode = 2 }
