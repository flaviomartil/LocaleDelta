const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
function validate(value, path = '') {
  if (record(value)) {
    for (const [key, child] of Object.entries(value)) validate(child, pointer(path,key))
  } else if (!path || typeof value !== 'string') {
    throw new Error('Expected an object with string leaves at ' + (path || 'root'))
  }
}
const pointer = (parent,key) => parent + '/' + key.replaceAll('~','~0').replaceAll('/','~1')

function tokens(message, syntax) {
  if (syntax === 'single') {
    return Array.from(message.matchAll(/(?<!\{)\{([\p{L}_0-9][\p{L}\p{N}_.-]*)\}(?!\})/gu), match => match[1]).sort()
  }
  return Array.from(message.matchAll(/(?<!\{)\{\{\s*([\p{L}_][\p{L}\p{N}_.-]*)\s*\}\}(?!\})/gu), match => match[1]).sort()
}

function pluralRules({source,target}) {
  const sourceCategories = new Intl.PluralRules(source).resolvedOptions().pluralCategories
  const targetCategories = new Intl.PluralRules(target).resolvedOptions().pluralCategories
  return {
    known: [...new Set([...sourceCategories,...targetCategories])],
    target: new Set(targetCategories),
    valid: key => targetCategories.includes(key.slice(key.lastIndexOf('_') + 1))
  }
}

export function compare(source, translation, options = 'double') {
  options = typeof options === 'string' ? {syntax: options} : options
  const syntax = options.syntax || 'double'
  if (!['single','double'].includes(syntax)) throw new Error('Unknown variable syntax')
  const plurals = options.plural ? pluralRules(options.plural) : null
  validate(source)
  validate(translation)
  const issues = []
  function families(keys,a) {
    const bases = keys.filter(key => key.endsWith('_other') && key.length > 6).map(key => key.slice(0,-6))
    const grouped = new Map()
    for (const base of bases) {
      const members = keys.filter(key => {
        if (key === base || !key.startsWith(base + '_')) return false
        return plurals.known.includes(key.slice(base.length + 1))
      })
      if (members.length && members.some(key => Object.hasOwn(a,key))) grouped.set(base,members)
    }
    return grouped
  }
  function walk(a,b,path) {
    if (record(a) !== record(b)) {
      issues.push({path,code:'shape'})
    } else if (record(a)) {
      const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
      const grouped = plurals ? families(keys,a) : new Map()
      const members = new Set([...grouped.values()].flat())
      const handled = new Set()
      for (const key of keys) {
        if (handled.has(key)) continue
        if (members.has(key)) {
          const base = key.slice(0,key.lastIndexOf('_'))
          if (grouped.has(base) && !handled.has(base)) {
            handled.add(base)
            for (const sibling of grouped.get(base)) handled.add(sibling)
            for (const category of [...plurals.target].sort()) {
              if (!Object.hasOwn(b,base + '_' + category))
                issues.push({path:pointer(path,base + '_' + category),code:'missing'})
            }
            for (const member of grouped.get(base)) {
              if (Object.hasOwn(a,member) && Object.hasOwn(b,member)) walk(a[member],b[member],pointer(path,member))
              else if (!Object.hasOwn(a,member) && !plurals.valid(member))
                issues.push({path:pointer(path,member),code:'extra'})
            }
          }
          continue
        }
        if (!Object.hasOwn(a,key)) issues.push({path:pointer(path,key),code:'extra'})
        else if (!Object.hasOwn(b,key)) issues.push({path:pointer(path,key),code:'missing'})
        else walk(a[key],b[key],pointer(path,key))
      }
    } else if (a.trim() && !b.trim()) {
      issues.push({path,code:'empty'})
    } else {
      const expected = tokens(a,syntax), actual = tokens(b,syntax)
      if (JSON.stringify(expected) !== JSON.stringify(actual))
        issues.push({path,code:'variables',expected,actual})
    }
  }
  walk(source,translation,'')
  return issues
}

export function delta(current, previous) {
  const known = new Set(previous.map(issue => JSON.stringify(issue)))
  return current.filter(issue => !known.has(JSON.stringify(issue)))
}
