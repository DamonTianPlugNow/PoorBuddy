
document.getElementById("apply").onclick=()=>location.assign("./apply.html")
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
function paint(){
const ratio=canvas.clientWidth/canvas.clientHeight
const H=canvas.height=Math.round(Math.max(212,192/ratio)),W=canvas.width=Math.round(H*ratio)
let seed=981
const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n)
function box(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
function oval(c,x,y,a,b){for(let j=-b;j<=b;j++){let d=Math.round(a*Math.sqrt(1-j*j/(b*b)));box(c,x-d,y+j,2*d+1,1)}}
const white='#fffef5',blue='#d4edff'
for(let i=0;i<H;i++)box('rgba(255,255,255,'+(.52*(i/H)**2)+')',0,i,W,1)
function cloud(x,y,s){
ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(s,s)
for(let [c,k] of [[blue,0],[white,-3]]){
for(let [a,b,r] of [[-26,0,9],[-14,-3,14],[0,-8,19],[17,-3,11],[27,0,7]]){
for(let j=-r;j<=0;j++){let d=Math.round(Math.sqrt(r*r-j*j));box(c,a-d,Math.min(0,b+j)+k,2*d+1,1-b-j)}}
box(c,-40,k,80,2);box(c,-32,k-3,67,4)}
box(white,44,-3,9,2);box(white,-50,-2,6,1);ctx.restore()}
cloud(W*.04,H*.641,1);cloud(W*.96,H*.59,1)
cloud(W*.24,H*.556,.45);cloud(W*.74,H*.716,.56)
if(ratio<=1){cloud(0,H*.28,.7);cloud(W,H*.225,.55)}
const ground=Math.round(H*.86)
for(let x=0;x<W;x++){
let y=ground-6+Math.round(4*Math.sin(x*.037))-rand(3)
box('#73b953',x,y,1,H-y);box('#a4df57',x,y+2,1,H-y)}
for(let i=0;i<W*H/380;i++){
let x=rand(W),y=ground+rand(H-ground),c=['#78be45','#cced6e','#8acc45'][rand(3)]
box(c,x,y,rand(6)+1,1);if(rand(3)==0){box(c,x-1,y-1,1,1);box(c,x+2,y-2,1,2)}}
for(let i=0;i<W/21;i++){
let x=rand(W),y=ground+rand(H-ground)
if(Math.abs(x-W/2)<76 && y<ground+10)continue
box('#52953d',x,y,1,4);box('#52953d',x-2,y+2,2,1)
box(white,x-2,y-1,5,2);box(white,x-1,y-2,3,4);box('#ffae00',x,y-1,2,2)}
ctx.translate(Math.round(W/2)-73,ground+4-66)
const K='#171622',P='#ffbf91',O='#eb8862',Y='#ffcb27',D='#ee9221',B='#444b8a'
oval('#71b542',73,66,79,4)
function poly(c,...points){
let ys=points.filter((_,i)=>i%2)
for(let y=Math.min(...ys);y<Math.max(...ys);y++){
let xs=[]
for(let i=0;i<points.length;i+=2){
let j=(i+2)%points.length,a=points[i+1],b=points[j+1]
if(y>=Math.min(a,b)&&y<Math.max(a,b))xs.push(Math.round(points[i]+(y-a)*(points[j]-points[i])/(b-a)))}
xs.sort((a,b)=>a-b);for(let i=0;i<xs.length;i+=2)box(c,xs[i],y,xs[i+1]-xs[i],1)}}
// Sneakers and bent legs
function shoe(x,y){
ctx.save();ctx.translate(x,y)
poly(K,0,0,10,0,18,6,18,16,10,19,4,15,0,6)
poly(white,2,2,9,2,16,7,16,15,11,16,6,13,2,6)
box('#ed593b',5,4,6,4);box(K,8,9,5,2);ctx.restore()}
shoe(16,13);shoe(1,21)
poly(K,9,38,20,30,26,34,24,30,33,25,47,43,64,46,62,67,27,67,20,62)
poly(B,12,39,20,33,28,41,31,40,27,31,33,28,46,46,57,48,52,64,28,64,22,60)
poly('#303260',15,45,25,56,44,57,48,48,56,49,52,64,28,64,22,60)
box('#8286c2',30,47,7,2)
// Hoodie
poly(K,40,67,42,49,47,42,62,38,64,33,69,30,87,37,100,55,98,67)
poly(Y,43,64,45,49,49,44,66,40,66,35,70,33,86,40,97,56,95,64)
poly(D,44,64,46,58,68,56,77,48,84,63)
box('#ffea79',51,44,10,2)
// Hair and face
oval(K,86,31,24,23)
poly(K,63,33,56,30,64,25,57,20,68,18,64,10,75,13,79,4,85,10,96,4,95,11,109,10,105,17,115,22,108,26,114,33,103,35,80,36)
oval(K,91,38,19,18);oval(P,91,38,16,15)
poly(K,68,24,103,16,109,31,99,27,98,33,92,27,85,36,81,32,78,43,69,40)
oval(K,75,41,6,6);oval(P,75,41,4,4);box(O,74,40,3,2)
box('#393748',72,19,6,2);box('#393748',78,17,6,2)
box(K,78,36,33,2)
for(let x of [84,101]){box(K,x,34,11,10);box(white,x+2,36,7,6);box(K,x+6,37,2,5)}
box('#f78d79',84,45,6,2);box(K,97,48,5,1)
// Sleeve and fingers
oval(K,81,59,14,8);oval(Y,81,59,11,6)
box(K,81,55,21,12);box(Y,81,57,17,8);box(D,73,63,24,2)
oval(K,104,62,8,5);oval(P,104,62,6,3);box(O,104,62,2,3)
// Laptop
poly(K,102,62,114,62,121,37,153,37,145,67,103,67)
poly('#9896ad',104,64,116,64,123,39,150,39,143,65,104,65)
poly('#d5d5e2',118,62,124,39,150,39,143,62)
oval(white,134,51,4,3);box('#ffbd14',133,50,3,3)
ctx.resetTransform()
}
// Continue the pixel grass behind the ticket.
function grass(){
const lawn=document.getElementById('lawn'),g=lawn.getContext('2d')
const scale=canvas.clientWidth/canvas.width
const w=lawn.width=Math.round(lawn.clientWidth/scale),h=lawn.height=Math.round(lawn.clientHeight/scale)
let seed=715
const roll=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n)
for(let i=0;i<w*h/150;i++){
const x=roll(w),y=roll(h)
g.fillStyle=['#8acc45','#baeb65','#91d54b'][roll(3)]
g.fillRect(x,y,2+roll(4),1)
if(roll(3)==0){g.fillRect(x-1,y-1,1,1);g.fillRect(x+2,y-2,1,2)}
}
for(let x=10;x<w;x+=42){
for(let y=3;y<h;y+=54){
const a=x+roll(30),b=y+roll(34)
g.fillStyle='#52953d';g.fillRect(a,b,1,4);g.fillRect(a-2,b+2,2,1)
g.fillStyle='#fffef5';g.fillRect(a-2,b-1,5,2);g.fillRect(a-1,b-2,3,4)
g.fillStyle='#ffae00';g.fillRect(a,b-1,2,2)
}}
}
new ResizeObserver(grass).observe(document.getElementById('about'))
paint();window.addEventListener('resize',paint)
