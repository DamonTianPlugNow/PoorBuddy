import {assert,open,run,click,a11y,size,snap,finish} from './session.mjs'
for(const w of [1360,390,320]){
 await size(w,900)
 await open('work.html')
 await snap(w+'work')
 await click('#criteria summary')
 const views=new Set()
 for(const problem of ['vision','chat','docs']){
   await click('input[value='+problem+']')
   for(const kind of ['project','job']){
     await click('input[value='+kind+']')
     await a11y()
     const body=await run('document.querySelector("#example").innerText')
     assert.ok(body.includes(kind==='job'?'税前每月':'验收方式'))
     views.add(body)
     assert.ok((await run('document.querySelector("#proof").innerText')).length>30)
   }
 }
 assert.equal(views.size,6)
 await open('love.html')
 await snap(w+'love')
 const replies=new Set()
 for(const topic of ['day','curious','walk']){
   await click('input[value='+topic+']')
   for(let i=0;i<2;i++){
     if(i)await click('#next')
     assert.equal(await run('document.querySelector("#follow").innerText'), '')
     for(const answer of ['#first','#second']){
       await click(answer)
       await a11y()
       const reply=await run('document.querySelector("#follow p").innerText')
       replies.add(reply)
     }
   }
 }
 assert.equal(replies.size,12)
 assert.deepEqual(await run('performance.getEntriesByType("resource").filter(x=>["fetch","xmlhttprequest"].includes(x.initiatorType))'),[])
 console.log('PASS',w,views.size,'briefs and',replies.size,'follow-ups')
}
await finish()
