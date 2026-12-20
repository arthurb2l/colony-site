// Double-slit wave lab: a finite-difference solver for the 2-D wave equation.
(()=>{
const W=300,H=200,C2=0.25,SPEED=Math.sqrt(C2);
const BX=100,BT=4,SX=W-34,SRC=30;
const q=id=>document.getElementById(id);
const tank=q('tank'),tctx=tank.getContext('2d');
const prof=q('prof'),pctx=prof.getContext('2d');
tank.width=W;tank.height=H;
const img=tctx.createImageData(W,H),d=img.data;
let u=new Float32Array(W*H),p=new Float32Array(W*H),n=new Float32Array(W*H);
const en=new Float32Array(W*H);          // running average of energy per cell (brightness view)
const damp=new Float32Array(W*H);        // absorbing sponge on all four edges
const wall=new Uint8Array(W*H);
const acc=new Float64Array(H);           // running average of energy on the screen line
let pred=new Float64Array(H);            // Huygens prediction for the screen line
let t=0,run=true,visible=true,view='waves',warm=640,settle=0;
const S={period:q('period'),width:q('width'),gap:q('gap')};
let slits=2;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

(function sponge(){
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  let s=0;const f=(dist,L,m)=>{if(dist<L){const r=(L-dist)/L;s=Math.max(s,m*r*r)}};
  f(x,SRC-2,.2);f(W-1-x,30,.16);if(x>=BX){f(y,28,.13);f(H-1-y,28,.13)}
  damp[y*W+x]=1-s}
})();

function centres(){const g=+S.gap.value,c=[];for(let i=0;i<slits;i++)c.push(H/2+(i-(slits-1)/2)*g);return c}
function lambda(){return SPEED*(+S.period.value)}
function build(){
 S.gap.max=slits>2?Math.min(60,Math.floor(132/(slits-1))):60;
 wall.fill(0);const w=+S.width.value,cs=centres();
 for(let y=0;y<H;y++){let open=false;for(const c of cs)if(Math.abs(y-c)<=w/2)open=true;
  if(!open)for(let x=BX;x<BX+BT;x++){wall[y*W+x]=1;u[y*W+x]=p[y*W+x]=0}}
 for(const k in S)q(k+'v').textContent=S[k].value;
 const lam=lambda();
 q('lam').textContent=lam.toFixed(1);
 q('sep').textContent=slits>1?S.gap.value:'—';
 q('fringe').textContent=slits>1?(lam*(SX-BX-BT)/(+S.gap.value)).toFixed(0):'—';
 q('gapbox').classList.toggle('off',slits<2);S.gap.disabled=slits<2;
 for(const b of document.querySelectorAll('[data-slits]'))b.setAttribute('aria-pressed',+b.dataset.slits===slits);
 predict();settle=t+Math.round((SX-SRC)/SPEED*0.6);acc.fill(0)}

// Sum of wavelets from every point of every opening (Huygens), on the screen line.
function predict(){
 const k=2*Math.PI/lambda(),w=+S.width.value,cs=centres(),x0=BX+BT,L=SX-x0;let mx=1e-12;
 for(let y=0;y<H;y++){let re=0,im=0;
  for(const c of cs)for(let s=c-w/2;s<=c+w/2;s+=.5){const dy=y-s,r=Math.sqrt(L*L+dy*dy),a=(L/r)/Math.sqrt(r);re+=a*Math.cos(k*r);im+=a*Math.sin(k*r)}
  pred[y]=re*re+im*im;if(pred[y]>mx)mx=pred[y]}
 for(let y=0;y<H;y++)pred[y]/=mx}

function step(){
 for(let y=1;y<H-1;y++){const r=y*W;for(let x=1;x<W-1;x++){const i=r+x;
  if(wall[i]){n[i]=0;continue}
  n[i]=(2*u[i]-p[i]+C2*(u[i-1]+u[i+1]+u[i-W]+u[i+W]-4*u[i]))*damp[i]}}
 const T=+S.period.value,ramp=Math.min(1,t/(2*T)),src=Math.sin(2*Math.PI*t/T)*ramp*.3;
 for(let y=1;y<H-1;y++)n[y*W+SRC]+=src;
 for(let x=1;x<BX;x++){n[x]=n[W+x];n[(H-1)*W+x]=n[(H-2)*W+x]}
 const tmp=p;p=u;u=n;n=tmp;t++;
 for(let i=0;i<W*H;i++)en[i]+=(u[i]*u[i]-en[i])*.02;
 if(t>settle)for(let y=0;y<H;y++){const v=u[y*W+SX];acc[y]+=(v*v-acc[y])*.012}
}

function drop(px,py){
 for(let y=Math.max(1,py-7);y<Math.min(H-1,py+8);y++)for(let x=Math.max(1,px-7);x<Math.min(W-1,px+8);x++){
  const i=y*W+x;if(wall[i])continue;const r2=(x-px)**2+(y-py)**2;u[i]+=1.4*Math.exp(-r2/8)}}

function draw(){
 if(view==='waves'){
  for(let i=0;i<W*H;i++){const o=i*4;
   if(wall[i]){d[o]=205;d[o+1]=214;d[o+2]=240;d[o+3]=255;continue}
   const a=Math.max(-1,Math.min(1,u[i]*1.7));
   const b=(i%W)<BX?.42:1,c=a*b;
   if(c>=0){d[o]=9+c*246;d[o+1]=14+c*166;d[o+2]=32+c*52}else{d[o]=9-c*30;d[o+1]=14-c*170;d[o+2]=32-c*223}
   d[o+3]=255}
 }else{
  let mx=1e-9;for(let y=30;y<H-30;y++)for(let x=BX+BT;x<SX;x++)if(en[y*W+x]>mx)mx=en[y*W+x];
  for(let i=0;i<W*H;i++){const o=i*4;
   if(wall[i]){d[o]=205;d[o+1]=214;d[o+2]=240;d[o+3]=255;continue}
   const v=Math.min(1,1.25*Math.sqrt(en[i]/mx))*((i%W)<BX?.55:1);
   d[o]=9+246*Math.min(1,v*1.5);d[o+1]=14+226*v*v;d[o+2]=32+120*v*v*v+40*v*(1-v);d[o+3]=255}
 }
 tctx.putImageData(img,0,0);
 tctx.strokeStyle='rgba(255,255,255,.7)';tctx.lineWidth=1;tctx.setLineDash([3,3]);
 tctx.beginPath();tctx.moveTo(SX+.5,0);tctx.lineTo(SX+.5,H);tctx.stroke();tctx.setLineDash([]);
 drawProfile()}

let PW=0,PH=0;
function sizeProfile(){const dpr=Math.min(2,devicePixelRatio||1);PW=Math.round(prof.clientWidth*dpr);PH=Math.round(prof.clientHeight*dpr);prof.width=PW;prof.height=PH}
function drawProfile(){
 if(!PW||!PH)return;const c=pctx,w=PW,h=PH,pad=w*.06;
 c.fillStyle='#060a16';c.fillRect(0,0,w,h);
 c.strokeStyle='rgba(154,166,214,.25)';c.lineWidth=1;c.beginPath();c.moveTo(pad,0);c.lineTo(pad,h);c.stroke();
 let mx=1e-12;for(let y=0;y<H;y++)if(acc[y]>mx)mx=acc[y];
 const ready=t>settle+60,X=v=>pad+v*(w-2*pad),Y=y=>(y+.5)/H*h;
 if(ready){
  const g=c.createLinearGradient(pad,0,w,0);g.addColorStop(0,'rgba(90,209,255,.35)');g.addColorStop(1,'rgba(90,209,255,.95)');
  c.fillStyle=g;c.beginPath();c.moveTo(pad,0);
  for(let y=0;y<H;y++)c.lineTo(X(acc[y]/mx),Y(y));
  c.lineTo(pad,h);c.closePath();c.fill()}
 c.strokeStyle='#ffb454';c.lineWidth=Math.max(1.5,w/70);c.lineJoin='round';c.beginPath();
 for(let y=0;y<H;y++){const xx=X(pred[y]),yy=Y(y);y?c.lineTo(xx,yy):c.moveTo(xx,yy)}
 c.stroke();
 if(!ready){c.fillStyle='#9aa6d6';c.font=`${Math.round(w/7)}px system-ui,sans-serif`;c.textAlign='center';c.fillText('measuring',w/2,h/2)}
}

function frame(){
 if(run&&visible){let k=reduce?1:3;if(t<warm)k=24;for(let i=0;i<k;i++)step();draw()}
 requestAnimationFrame(frame)}

for(const k in S)S[k].addEventListener('input',build);
for(const b of document.querySelectorAll('[data-slits]'))b.addEventListener('click',()=>{slits=+b.dataset.slits;build()});
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>{view=b.dataset.view;
 for(const o of document.querySelectorAll('[data-view]'))o.setAttribute('aria-pressed',o===b);if(!run)draw()});
q('pause').addEventListener('click',e=>{run=!run;e.currentTarget.setAttribute('aria-pressed',!run);e.currentTarget.textContent=run?'Pause':'Play'});
q('restart').addEventListener('click',()=>{u.fill(0);p.fill(0);en.fill(0);t=0;build();draw()});
tank.addEventListener('pointerdown',e=>{const r=tank.getBoundingClientRect();
 drop(Math.round((e.clientX-r.left)/r.width*W),Math.round((e.clientY-r.top)/r.height*H));if(!run)draw()});
document.addEventListener('visibilitychange',()=>{visible=!document.hidden});
if('IntersectionObserver'in window)new IntersectionObserver(es=>{visible=es[0].isIntersecting&&!document.hidden}).observe(tank);
if('ResizeObserver'in window)new ResizeObserver(()=>{sizeProfile();drawProfile()}).observe(prof);
{const L=document.querySelector('.links'),a=L&&L.querySelector('[aria-current]');if(a){const r=a.offsetLeft-L.offsetLeft+a.offsetWidth;if(r>L.clientWidth)L.scrollLeft=r-L.clientWidth+24;}}
sizeProfile();build();for(let i=0;i<420;i++)step();draw();requestAnimationFrame(frame);
})();
