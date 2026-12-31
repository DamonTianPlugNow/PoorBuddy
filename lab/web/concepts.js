import {add,$} from './common.js'

const cases={
 vision:{
   title:'让旧显卡跟上产线',role:'视觉推理工程师',
   problem:'相机每秒拍 20 张，现有模型每秒只能检查 8 张。换显卡要停产。',
   target:'在原机连续跑 30 分钟，每秒至少处理 20 张。用同一批缺陷样本复测，漏检率不能上升。',
   tools:'一台现场测试机、一批脱敏图像，现场工程师配合回放。',
   delivery:'可复现的推理脚本、部署说明和漏检对照表。',price:'3 万元 · 4 周',
   first:'和产线工程师拆开测量读图、预处理和推理各花多长时间，再负责上线和后续机型适配。',
   salary:'苏州 · 全职驻场 · 税前每月 2.5 万至 3.5 万元',
   ask:'速度提升以后，怎么知道没有多漏掉一个坏件？',
   evidence:'看同一台设备、同一批图片优化前后的逐项记录。只报模型速度，还不能说明整条产线跟得上。'
 },
 chat:{
   title:'让客服早点说出第一句话',role:'大模型推理工程师',
   problem:'午间高峰，最慢的 5% 请求要等 9 秒以上才能看到第一个字。',
   target:'回放同一小时的请求，至少 95% 在 2 秒内开始回复。机器数量不增加，回答不能被截短。',
   tools:'脱敏请求记录、压测环境和两张测试用显卡。',
   delivery:'压测脚本、服务配置、上线与回滚步骤。',price:'5 万元 · 6 周',
   first:'复现午高峰的排队情况，区分排队和计算耗时，之后负责推理服务的容量规划。',
   salary:'上海 · 每周两天远程 · 税前每月 3 万至 4 万元',
   ask:'平均等待时间降了，排得最久的那批人也快了吗？',
   evidence:'看同等并发量下的首字等待时间分布，再看失败率。跳过长问题也会让平均值变好看。'
 },
 docs:{
   title:'找出合同里容易漏掉的自动续约条款',role:'文档理解算法工程师',
   problem:'续约条件有时写在扫描附件里。现有工具搜到正文就停，法务还得逐页检查。',
   target:'在 100 份留作验收的合同里，找全已标注的 50 处续约条款，误报不超过 5 处。每处都能回到原页核对。',
   tools:'脱敏合同、法务标注样本和内网测试环境。',
   delivery:'可在内网运行的检索工具、页码定位和漏检清单。',price:'4 万元 · 5 周',
   first:'和法务一起整理漏检样本，区分扫描识别错误和检索错误，持续跟踪新合同版式。',
   salary:'北京 · 全职 · 税前每月 2.8 万至 3.8 万元',
   ask:'换一批从没见过的合同模板，结果还能复现吗？',
   evidence:'看训练和验收样本是否按合同模板分开。请对方展示一例失败记录，以及如何定位到原页。'
 }
}
const pairs={
 day:[
 ['再晚回家，也想留十分钟做什么？','给阳台的薄荷浇水。','你第一次用自己种的薄荷做了什么？','把今天拍的照片挑出一张。','要是只能留一张，你今天会选哪张？'],
 ['走到家门口，耳机里的歌还没唱完，你会怎么办？','在楼下多走一圈。','上次让你多走了一圈的是哪首歌？','摘掉耳机，明早接着听。','你早上出门，最想先听到什么声音？']
 ],
 curious:[
 ['最近一次查资料查到忘了时间，是在查什么？','为什么鸽子走路要点头。','后来你走在路上，会特意看它们吗？','小时候住过的那条街。','那条街上，你希望哪家小店还开着？'],
 ['如果可以旁听一节课，你想去哪个教室？','去天文台学认星星。','你在哪里见过最亮的夜空？','去面包房看面团发酵。','刚出炉的第一只面包，你想抹点什么？']
 ],
 walk:[
 ['如果只有一小时可以散步，你会选哪条路？','沿着河，一直走到下一座桥。','你更喜欢清早的河面，还是傍晚的灯？','去菜市场，再拐进一条没走过的小巷。','逛菜市场时，有什么是你每次都会买的？'],
 ['周末散步忽然下雨，往哪儿躲？','钻进一家旧书店。','你在旧书里发现过别人留下的东西吗？','找个能看见街口的小面馆。','那碗面里，一定得加什么？']
 ]
}
const value=name=>document.querySelector('input[name="'+name+'"]:checked').value
function brief(){
 const c=cases[value('case')],job=value('kind')==='job',root=$('example')
 root.replaceChildren()
 add(root,'h2',job?'岗位示例 · '+c.role:'项目示例 · '+c.title)
 const dl=add(root,'dl')
 const rows=job?[['团队的问题',c.problem],['入职后先做什么',c.first],['第一阶段目标',c.target],['工作条件',c.salary]]:
 [['适合找谁',c.role],['遇到的问题',c.problem],['验收方式',c.target],['需要交付',c.delivery],['我们能提供',c.tools],['预算与周期',c.price]]
 for(const [k,v] of rows){add(dl,'dt',k);add(dl,'dd',v)}
 $('proof').replaceChildren()
 add($('proof'),'strong',c.ask)
 add($('proof'),'p',c.evidence)
}
let index=0
function question(){
 const topic=value('topic'),q=pairs[topic][index]
 $('number').textContent='话题 '+String(Object.keys(pairs).indexOf(topic)*2+index+1).padStart(2,'0')+' / 06'
 $('stamp').textContent={day:'☾',curious:'?',walk:'☂'}[topic]
 $('prompt').textContent=q[0]
 $('first').textContent=q[1]
 $('second').textContent=q[3]
 document.querySelectorAll('[name=answer]').forEach(el=>el.checked=false)
 $('follow').replaceChildren()
}
function response(){
 const root=$('follow')
 root.replaceChildren()
 add(root,'strong','可以接着问')
 add(root,'p',pairs[value('topic')][index][value('answer')==='0'?2:4])
}
if($('next')){
 $('next').onclick=()=>{index=1-index;question()}
 document.querySelector('[name=topic]').closest('fieldset').onchange=()=>{index=0;question()}
 document.querySelector('.responses').onchange=response
 question()
}else{
 document.querySelectorAll('.switches').forEach(el=>el.onchange=brief)
 brief()
}
