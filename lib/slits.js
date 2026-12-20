(()=>{
const W=300,H=200,C2=0.25;
const tank=document.getElementById('tank'),tctx=tank.getContext('2d');
const scr=document.getElementById('screen'),sctx=scr.getContext('2d');
tank.width=W;tank.height=H;
const img=tctx.createImageData(W,H);
let u=new Float32Array(W*H),p=new Float32Array(W*H),n=new Float32Array(W*H);
const BX=95,BT=4,SX=W-30;
let wall=new Uint8Array(W*H),acc=new Float64Array(H),accN=0,t=0,run=true;
const q=id=>document.getElementById(id);
const S={period:q('period'),width:q('width'),gap:q('gap'),slits:q('slits')};
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
function slitCentres(){const k=+S.slits.value,g=+S.gap.value,c=[];for(let i=0;i<k;i++)c.push(H/2+(i-(k-1)/2)*g);return c}
function build(){
 wall.fill(0);const w=+S.width.value,cs=slitCentres();
 for(let y=0;y<H;y++){let open=false;for(const c of cs)if(Math.abs(y-c)<=w/2)open=true;
  if(!open)for(let x=BX;x<BX+BT;x++)wall[y*W+x]=1}
 for(const k of ['period','width','gap','slits'])q(k+'v').textContent=S[k].value;
 const T=+S.period.value,lam=Math.sqrt(C2)*T;q('lam').textContent=lam.toFixed(1);
 q('sep').textContent=(+S.slits.value>1?S.gap.value:'—');
 q('fringe').textContent=+S.slits.value>1?(lam*(SX-BX)/(+S.gap.value)).toFixed(0):'—';
 resetField()}
function resetField(){u.fill(0);p.fill(0);acc.fill(0);accN=0;t=0}
function step(){
 const T=+S.period.value,om=2*Math.PI/T,sp=30;
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;
  if(wall[i]){n[i]=0;continue}
  let damp=1;if(x>W-28)damp=1-0.045*((x-(W-28))/28)**2*8;if(x<18)damp=Math.min(damp,1-0.08*((18-x)/18)**2);if(y<30)damp=Math.min(damp,1-0.07*((30-y)/30)**2);if(y>H-31)damp=Math.min(damp,1-0.07*((y-(H-31))/30)**2);
  n[i]=(2*u[i]-p[i]+C2*(u[i-1]+u[i+1]+u[i-W]+u[i+W]-4*u[i]))*damp}
 const ramp=Math.min(1,t/(2*T));
 for(let y=0;y<H;y++)n[y*W+24]+=Math.sin(om*t)*ramp*0.35;
 const tmp=p;p=u;u=n;n=tmp;t++;
 if(t>300){for(let y=0;y<H;y++)acc[y]+=u[y*W+SX]**2;accN++}
}
function draw(){
 const d=img.data;
 for(let i=0;i<W*H;i++){const v=u[i],o=i*4;
  if(wall[i]){d[o]=190;d[o+1]=200;d[o+2]=230;d[o+3]=255;continue}
  const a=Math.max(-1,Math.min(1,v*1.6));
  if(a>=0){d[o]=10+a*245;d[o+1]=18+a*160;d[o+2]=40+a*40}else{d[o]=10;d[o+1]=18-a*110;d[o+2]=40-a*215}
  d[o+3]=255}
 tctx.putImageData(img,0,0);
 tctx.strokeStyle='rgba(255,180,84,.8)';tctx.setLineDash([3,3]);tctx.beginPath();tctx.moveTo(SX+.5,0);tctx.lineTo(SX+.5,H);tctx.stroke();tctx.setLineDash([]);
 drawScreen()}
function drawScreen(){
 const w=scr.width=600,h=scr.height=160;sctx.fillStyle='#000';sctx.fillRect(0,0,w,h);
 let mx=1e-9;for(let y=0;y<H;y++)mx=Math.max(mx,acc[y]);
 // x axis of this plot = position up the screen (y in tank)
 sctx.fillStyle='#5ad1ff';
 for(let y=0;y<H;y++){const v=accN?acc[y]/mx:0;const bx=y/H*w;sctx.fillRect(bx,h-v*(h-14),w/H+.5,v*(h-14))}
 sctx.fillStyle='#9aa6d6';sctx.font='12px system-ui';sctx.fillText('top of tank',4,12);sctx.textAlign='right';sctx.fillText('bottom of tank',w-4,12);sctx.textAlign='left'}
let last=0;
function frame(ts){
 if(run){const k=reduce?1:3;for(let i=0;i<k;i++)step()}
 draw();requestAnimationFrame(frame)}
for(const k in S)S[k].addEventListener('input',build);
q('pause').addEventListener('click',e=>{run=!run;e.target.setAttribute('aria-pressed',!run);e.target.textContent=run?'Pause':'Resume'});
q('reset').addEventListener('click',resetField);
q('single').addEventListener('click',()=>{S.slits.value=1;build()});
q('double').addEventListener('click',()=>{S.slits.value=2;S.gap.value=36;S.width.value=8;S.period.value=24;build()});
q('triple').addEventListener('click',()=>{S.slits.value=3;build()});
build();for(let i=0;i<900;i++)step();draw();requestAnimationFrame(frame);
})();
