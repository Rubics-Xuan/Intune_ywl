// Run from the unzipped project with Node.js 22. No package installation required.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {execFileSync} = require('node:child_process')
const base = path.resolve(__dirname, '..')
const client = path.join(base, 'miniapps/wechat-native')
const config = require(path.join(client, 'project.config.json'))
const app = require(path.join(client, 'app.json'))
assert.equal(config.appid, 'wxfdec2a64057c1ba7', '请核对 InTune 的 AppID')
assert.equal(config.compileType, 'miniprogram')
if(process.argv.includes('--original')){
  const lines=fs.readFileSync(path.join(base,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/)
  for (const line of lines) {
    const [,sum,name]=/^([a-f\d]{64})  (.+)$/.exec(line)
    const file=path.resolve(base,name)
    assert(file.startsWith(base+path.sep))
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),sum,name+' 已更改')
  }
  console.log('Verified',lines.length,'original files')
}
const asset = file => {
  const absolute=path.resolve(client,file)
  assert(absolute.startsWith(client+path.sep) && fs.statSync(absolute).isFile(),file)
}
for(const page of app.pages) for(const suffix of ['.js','.json','.wxml','.wxss']) asset(page+suffix)
for(const item of app.tabBar.list) {
  assert(app.pages.includes(item.pagePath))
  asset(item.iconPath)
  asset(item.selectedIconPath)
}
for (const name of fs.readdirSync(client,{recursive:true})) {
  if(!/\.(?:js|json|wxml|wxs|wxss)$/.test(name)||name.includes('node_modules')||name.endsWith('project.private.config.json')) continue
  const file=path.join(client,name)
  const body=fs.readFileSync(file,'utf8')
  const rel=target=>target.startsWith('/')?target.slice(1):path.join(path.dirname(name),target)
  if(name.endsWith('.json')){
    for(const ref of Object.values(JSON.parse(body).usingComponents||{})) {
      for(const suffix of ['.js','.json','.wxml'])asset(rel(ref)+suffix)
    }
  }else if(name.endsWith('.js')){
    execFileSync(process.execPath,['--check',file])
    for(const [,ref] of body.matchAll(/require\(['"]([^'"]+)['"]\)/g)){
      const resolved=require.resolve(path.resolve(path.dirname(file),ref))
      asset(path.relative(client,resolved))
    }
  }else if(name.endsWith('.wxml')){
    for(const [,ref] of body.matchAll(/\bsrc="([^"]+)"/g)){
      if(!ref.includes('{{')&&!ref.startsWith('data:'))asset(rel(ref))
    }
  }
}
console.log('Checked',app.pages.length,'pages and local dependencies')
for (const suite of ['size','native','motion','launch','codes','wallet','cloud','floor','onsite']) {
  execFileSync(process.execPath,[path.join(__dirname,'wechat-'+suite+'.cjs')],{
    stdio:'inherit',cwd:base,env:{...process.env,TZ:'Asia/Shanghai'}
  })
}
console.log('InTune WeChat checks passed')
