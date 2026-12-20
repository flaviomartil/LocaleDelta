import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {compare,delta} from './index.js'

test('variable order and whitespace', () => {
  assert.deepEqual(compare({a:'{{ x }} {{y}}'},{a:'{{y}} {{x}}'}),[])
})
test('repeated variables', () => {
  assert.deepEqual(compare({a:'{{x}}{{x}}'},{a:'{{x}}'})[0].expected,['x','x'])
})
test('nested keys and JSON Pointer escaping', () => {
  assert.deepEqual(compare({'a/b':{'~':''}},{}),[{path:'/a~1b',code:'missing'}])
  assert.equal(compare({'a/b':{'~':''}},{'a/b':{}})[0].path,'/a~1b/~0')
})
test('empty, extra, shape', () => {
  assert.deepEqual(compare({a:'a',c:{}},{a:' ',b:'b',c:'c'}).map(i=>i.code),['empty','extra','shape'])
})
test('invalid inputs', () => {
  for (const v of [[],null,'foo',{x:1},{x:[]}]) assert.throws(()=>compare({},v))
})
test('inherited names', () => {
  assert.equal(compare({constructor:'a'}, {})[0].code,'missing')
})
test('changed variable errors remain visible', () => {
  const old = compare({a:'{{id}}'},{a:'{{foo}}'})
  const now = compare({a:'{{id}}'},{a:'{{bar}}'})
  assert.deepEqual(delta(now,old),now)
})
function cli(...args) {
  return spawnSync(process.execPath,['cli.js','examples/en.json',...args],{encoding:'utf8',cwd:new URL('.',import.meta.url)})
}
test('CLI clean',()=>assert.equal(cli('examples/fixed.json').status,0))
test('CLI invalid file',()=>assert.equal(cli('absent.json').status,2))
test('CLI reports only new issues',()=>{
  const result = cli('examples/es.json','--base','examples/en.json','examples/previous.json','--json')
  assert.equal(result.status,1)
  const data = JSON.parse(result.stdout)
  assert.equal(data.ignored,1)
  assert.deepEqual(data.issues,[{path:'/account/hello',code:'variables',expected:['name'],actual:['nombre']}])
})
test('single braces, positional variables and unicode',()=>{
  assert.deepEqual(compare({x:'{0} {año}'},{x:'{año} {0}'},'single'),[])
  assert.deepEqual(compare({x:'{0} {año}'},{x:'{{0}}'},'single')[0].expected,['0','año'])
})
test('syntax isolation',()=>{
  assert.deepEqual(compare({x:'{id}'},{x:'hello'}),[])
  assert.throws(()=>compare({}, {}, 'unsupported'))
})
test('CLI baseline uses selected syntax',()=>{
  assert.equal(cli('examples/previous.json','--base','examples/en.json','examples/previous.json','--single').status,0)
})
const polish = {plural:{source:'en',target:'pl'}}
test('plural forms valid in the target locale are not extra',()=>{
  const en = {items_one:'One item',items_other:'{{count}} items'}
  const pl = {items_one:'Jeden element',items_few:'{{count}} elementy',items_many:'{{count}} elementow',items_other:'{{count}} elementu'}
  assert.deepEqual(compare(en,pl,polish),[])
  assert.deepEqual(compare(en,pl).map(i=>i.code),['extra','extra'])
})
test('a genuinely missing plural form is still reported',()=>{
  const en = {items_one:'One item',items_other:'{{count}} items'}
  const pl = {items_one:'Jeden element',items_other:'{{count}} elementu'}
  assert.deepEqual(compare(en,pl,polish).map(i=>i.path),['/items_few','/items_many'])
  assert.deepEqual(compare(en,pl,polish).map(i=>i.code),['missing','missing'])
})
test('plural categories invalid in the target locale are extra',()=>{
  const en = {items_one:'One item',items_other:'{{count}} items'}
  const pl = {items_one:'x',items_few:'x',items_many:'x',items_other:'{{count}} x',items_zero:'x'}
  assert.deepEqual(compare(en,pl,polish),[{path:'/items_zero',code:'extra'}])
})
test('locales are explicit and distinguish categories',()=>{
  const en = {items_one:'One item',items_other:'{{count}} items'}
  const ja = {items_other:'{{count}} ko'}
  assert.deepEqual(compare(en,ja,{plural:{source:'en',target:'ja'}}),[])
  assert.throws(()=>compare(en,ja,{plural:{source:'en',target:'not a locale%'}}))
})
test('ordinary keys ending in a plural suffix are untouched',()=>{
  assert.deepEqual(compare({weight_one:'w'},{weight_one:'w',weight_few:'x'},polish),[{path:'/weight_few',code:'extra'}])
  assert.deepEqual(compare({items_one:'x',items_other:'y',done:'d'},{items_one:'x',items_few:'y',items_many:'y',items_other:'y',done:' '},polish),[{path:'/done',code:'empty'}])
})
test('variables and empty values are checked inside plural forms',()=>{
  const en = {items_one:'One item',items_other:'{{count}} items'}
  const bad = {items_one:' ',items_few:'{{count}} elementy',items_many:'{{count}} elementow',items_other:'{{liczba}} elementu'}
  assert.deepEqual(compare(en,bad,polish).map(i=>i.code),['empty','variables'])
})
test('plural family absent from the source is not activated',()=>{
  const target = {title:'x',items_one:'x',items_few:'x',items_many:'x',items_other:'x'}
  assert.equal(compare({title:'x'},target,polish).filter(i=>i.code==='extra').length,4)
})
function cliPlural(...args) {
  return spawnSync(process.execPath,['cli.js',...args],{encoding:'utf8',cwd:new URL('.',import.meta.url)})
}
test('CLI compares plural forms across locales',()=>{
  const clean = cliPlural('examples/en-plural.json','examples/pl-plural.json','--plural','en:pl')
  assert.equal(clean.status,0)
  const missing = cliPlural('examples/en-plural.json','examples/pl-plural-missing.json','--plural','en:pl','--json')
  assert.equal(missing.status,1)
  assert.deepEqual(JSON.parse(missing.stdout).issues.map(i=>i.path),['/cart/items_few','/cart/items_many'])
  assert.equal(cliPlural('examples/en-plural.json','examples/pl-plural.json').status,1)
})
test('CLI rejects malformed plural locales',()=>{
  assert.equal(cliPlural('examples/en.json','examples/fixed.json','--plural','en').status,2)
})
