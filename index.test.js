import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {compare,delta} from './index.js'
import {renderMarkdown} from './markdown.js'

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
test('CLI markdown summary keeps translated strings out',()=>{
  const result = cli('examples/es.json','--base','examples/en.json','examples/previous.json','--markdown')
  assert.equal(result.status,1)
  assert.match(result.stdout,/\| `\/account\/hello` \| `variables` \| expected `name`, got `nombre` \|/)
  assert.match(result.stdout,/1 reported, 1 pre-existing ignored/)
  assert.ok(!result.stdout.includes('Hola'))
  assert.ok(!result.stdout.includes('Cerrar'))
})
test('CLI markdown clean run preserves exit code 0',()=>{
  const result = cli('examples/fixed.json','--markdown')
  assert.equal(result.status,0)
  assert.match(result.stdout,/0 reported, 0 pre-existing ignored/)
  assert.ok(!result.stdout.includes('| Path |'))
})
test('CLI default output preserves plain format',()=>{
  const result = cli('examples/es.json','--base','examples/en.json','examples/previous.json')
  assert.equal(result.status,1)
  assert.equal(result.stdout.trim(),'variables "/account/hello" expected ["name"] got ["nombre"]\n1 reported, 1 pre-existing ignored')
})
test('markdown escapes pipes, newlines, HTML and backticks',()=>{
  const out = renderMarkdown([
    {path:'/a|b',code:'variables',expected:[],actual:['y`z','w``z']},
    {path:'/line\r\nbreak',code:'<b>missing'},
    {path:'/`edge`',code:'missing'},
    {path:'`lead',code:'missing'}
  ],2)
  assert.match(out,/\| `\/a\\\|b` \| `variables` \| expected none, got ``y`z``, ```w``z``` \|/)
  assert.match(out,/\| `\/line break` \| `<b>missing` \|  \|/)
  assert.ok(out.includes('| `` /`edge` `` | `missing` |  |'))
  assert.ok(out.includes('| `` `lead `` | `missing` |  |'))
})
test('CLI markdown escapes special keys without leaking translations',()=>{
  const dir = mkdtempSync(join(tmpdir(),'locale-delta-'))
  try {
    const src = join(dir,'en.json')
    const tgt = join(dir,'es.json')
    writeFileSync(src,JSON.stringify({'a|b\nc<script>x</script>`d':'Hello {{name}}'}))
    writeFileSync(tgt,JSON.stringify({'a|b\nc<script>x</script>`d':'Secreto {{otro}}'}))
    const result = spawnSync(process.execPath,['cli.js',src,tgt,'--markdown'],{encoding:'utf8',cwd:new URL('.',import.meta.url)})
    assert.equal(result.status,1)
    assert.ok(result.stdout.includes('| ``/a\\|b c<script>x<~1script>`d`` | `variables` | expected `name`, got `otro` |'))
    assert.ok(!result.stdout.includes('Secreto'))
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
})
test('markdown and json are mutually exclusive',()=>{
  const both = cli('examples/es.json','--json','--markdown')
  assert.equal(both.status,2)
  assert.match(both.stderr,/cannot be combined/)
  assert.match(both.stderr,/node cli\.js SOURCE TARGET/)
})
