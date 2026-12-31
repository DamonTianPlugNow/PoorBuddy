import fs from 'node:fs'
import assert from 'node:assert/strict'
const port=fs.readFileSync('browser/DevToolsActivePort','utf8').split('\n')[0]
const pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())
const ws=new WebSocket(pages.find(p=>p.type=='page').webSocketDebuggerUrl)
await new Promise(r=>ws.onopen=r)
let id=0,calls=0,loadCount=0
const origin='http://127.0.0.1:'+fs.readFileSync('local-port','utf8')+'/'
const errors=[],pending=new Map()
ws.onmessage=e=>{
 const m=JSON.parse(e.data)
 if(m.id){pending.get(m.id)(m);pending.delete(m.id)}
 if(m.method==='Network.requestWillBeSent'){
   calls++
   if(!m.params.request.url.startsWith(origin))errors.push('external request')
   if(m.params.request.url.includes('lab/queue'))loadCount++
 }
 if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description)
 if(m.method==='Log.entryAdded' && m.params.entry.source==='security')errors.push(m.params.entry.text)
}
const send=async(method,params={})=>{
 const msg=await new Promise(resolve=>{pending.set(++id,resolve);ws.send(JSON.stringify({method,params,id}))})
 if(msg.error)throw new Error(JSON.stringify(msg.error))
 return msg.result
}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const run=async expression=>{
 const ret=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(ret.exceptionDetails)throw Error(ret.exceptionDetails.exception?.description||expression)
 return ret.result.value
}
async function until(expr,timeout=3800){
 const end=Date.now()+timeout
 while(Date.now()<end){
   try{if(await run(expr))return}catch{}
   await wait(50)
 }
 console.log((await run('document.body.innerText')).slice(0,430))
 throw Error('Timeout '+expr)
}
const open=async path=>{await send('Page.navigate',{url:origin+path});await wait(150);await until('document.readyState==="complete"')}
const key=async (key,code=key,modifiers=0)=>{for(let type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code,...(type==='keyDown'&&['Enter',' '].includes(key)?{text:key==='Enter'?String.fromCharCode(13):' '}:{}),windowsVirtualKeyCode:{Enter:13,Tab:9,Escape:27,' ':32}[key],modifiers});await wait(80)}
let mobile=false
async function size(width,height){
 mobile=width<=500
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile})
 await send('Emulation.setTouchEmulationEnabled',{enabled:mobile})
 await wait(100)
}
async function click(selector){
 const [x,y,hit]=await run(`(()=>{let el=document.querySelector('${selector}');el.scrollIntoView({block:'center',behavior:'instant'});let r=el.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return [x,y,el.contains(document.elementFromPoint(x,y))]})()`)
 assert.ok(hit,selector)
 if(mobile){for(let type of ['touchStart','touchEnd'])await send('Input.dispatchTouchEvent',{type,touchPoints:type=='touchStart'?[{x,y}]:[]})}
 else for(let type of ['mouseMoved','mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
 await wait(180)
}
async function snap(name){fs.writeFileSync('screens/lab-'+name+'.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'))}
async function a11y(){
 assert.equal(await run('document.documentElement.scrollWidth<=innerWidth'),true,'overflow')
 assert.equal(await run('document.querySelectorAll("h1:not([hidden] h1)").length'),1)
 assert.equal(await run('new Set([...document.querySelectorAll("[id]")].map(e=>e.id)).size===document.querySelectorAll("[id]").length'),true)
 const tree=(await send('Accessibility.getFullAXTree')).nodes
 const empty=tree.filter(n=>!n.ignored&&['checkbox','radio','link','button','textbox','dialog'].includes(n.role.value)&&!n.name?.value)
 assert.equal(empty.length,0,'missing accessible names '+empty.map(n=>n.role.value))
 const modal=await run('!!document.querySelector("dialog[open]")');assert.equal(tree.filter(n=>!n.ignored&&n.role.value===(modal?'dialog':'main')).length,1)
}
async function reset(){
 const r=await run(`fetch('/lab/reset',{method:'POST',headers:{'Content-Type':'application/json','X-PoorBuddy':'offline'},body:JSON.stringify({scope:'local-examples'})}).then(r=>r.status)`)
 assert.equal(r,200)
}
async function finish(){console.log('Network requests',calls,'Errors',errors);ws.close();assert.equal(errors.length,0)}
await send('Network.enable')
await send('Runtime.enable')
await send('Log.enable')
await send('Accessibility.enable')
export {assert,send,wait,run,until,open,key,size,click,snap,a11y,reset,finish,loadCount}
