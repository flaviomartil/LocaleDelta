#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { compare, delta } from './index.js'

const usage = 'node cli.js SOURCE TARGET [--base OLD_SOURCE OLD_TARGET] [--single] [--plural SOURCE_LOCALE:TARGET_LOCALE] [--json]'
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
  const syntax = args.includes('--single') ? 'single' : 'double'
  const pair = args.indexOf('--plural')
  const plural = pair === -1 ? null : args[pair + 1]
  const files = args.filter((arg,index) => !['--json','--single','--plural'].includes(arg) && (pair === -1 || index !== pair + 1))
  if (!(files.length === 2 || (files.length === 5 && files[2] === '--base')) ||
      files.some((arg,i) => i !== 2 && arg.startsWith('--'))) throw new Error(usage)
  if (pair !== -1 && !(plural && /^[^\s:]+:[^\s:]+$/.test(plural))) throw new Error(usage)
  const pluralOptions = plural ? {plural: {source: plural.split(':')[0],target: plural.split(':')[1]}} : {}
  const [source,target,,oldSource,oldTarget] = files
  const all = compare(read(source),read(target),{syntax,...pluralOptions})
  const issues = oldSource ? delta(all,compare(read(oldSource),read(oldTarget),{syntax,...pluralOptions})) : all
  const ignored = all.length - issues.length
  if (json) console.log(JSON.stringify({issues,ignored},null,2))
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
