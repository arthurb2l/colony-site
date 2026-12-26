(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var fmt=function(x){return Math.round(x).toLocaleString('en-US');};
var S3=Math.sqrt(3)/2;

/* ---------- the model: Reiter's hexagonal snow automaton ----------
   s = water in a cell. Ice: s >= 1. Receptive: ice, or touching ice.
   Each step: receptive cells keep their water and gain gamma;
   the rest is free vapour u, which is averaged with the six neighbours
   (weight alpha/2); new s = kept water + new vapour. Edge cells stay at beta. */
function Sim(R,alpha,beta,gamma){
  var n=2*R+1,N=n*n,o=this;
  o.R=R;o.n=n;o.a=alpha;o.b=beta;o.g=gamma;o.t=0;o.ice=1;o.arm=0;o.done=false;
  o.s=new Float64Array(N);o.u=new Float64Array(N);
  o.rec=new Uint8Array(N);o.fz=new Uint8Array(N);o.age=new Int32Array(N);
  o.dist=new Int16Array(N).fill(-1);
  var inner=[],q,r,d,i;
  for(r=-R;r<=R;r++)for(q=-R;q<=R;q++){
    d=(Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2;if(d>R)continue;
    i=(r+R)*n+(q+R);o.dist[i]=d;o.s[i]=beta;o.u[i]=beta;if(d<R)inner.push(i);}
  o.inner=new Int32Array(inner);
  o.nb=[1,-1,n,-n,1-n,n-1];
  var c=R*n+R;o.s[c]=1;o.freeze(c);
}
Sim.prototype.freeze=function(i){
  this.fz[i]=1;this.rec[i]=1;this.age[i]=this.t;
  for(var k=0;k<6;k++){var j=i+this.nb[k];if(this.dist[j]>=0&&this.dist[j]<this.R)this.rec[j]=1;}
};
Sim.prototype.step=function(){
  var s=this.s,u=this.u,rec=this.rec,fz=this.fz,L=this.inner,m=L.length,n=this.n;
  var h=this.a/2,g=this.g,k,i,uu,av,fresh=[];
  for(k=0;k<m;k++){i=L[k];u[i]=rec[i]?0:s[i];}
  for(k=0;k<m;k++){i=L[k];uu=u[i];
    av=(u[i+1]+u[i-1]+u[i+n]+u[i-n]+u[i+1-n]+u[i-1+n])/6;
    s[i]=(rec[i]?s[i]+g:0)+uu+h*(av-uu);
    if(!fz[i]&&s[i]>=1)fresh.push(i);}
  this.t++;
  for(k=0;k<fresh.length;k++){i=fresh[k];this.freeze(i);this.ice++;
    if(this.dist[i]>this.arm)this.arm=this.dist[i];}
  if(this.arm>=this.R-3)this.done=true;
};
/* what happens to one cell on the next step, with every number */
Sim.prototype.explain=function(i){
  var s=this.s,rec=this.rec,n=this.n,k,j,nv=[],sum=0;
  for(k=0;k<6;k++){j=i+this.nb[k];var x=rec[j]?0:s[j];nv.push(x);sum+=x;}
  var r=rec[i],u=r?0:s[i],v=r?s[i]+this.g:0,av=sum/6,nu=u+this.a/2*(av-u);
  var nIce=0;for(k=0;k<6;k++)if(this.fz[i+this.nb[k]])nIce++;
  return {ice:!!this.fz[i],rec:!!r,nIce:nIce,s:s[i],u:u,v:v,nv:nv,av:av,nu:nu,ns:v+nu};
};

/* ---------- drawing ---------- */
function Painter(cv,R){
  var W=cv.width,ctx=cv.getContext('2d'),n=2*R+1,map=new Int32Array(W*W);
  var k=W/(2*R+3),px,py,x,y,qf,rf,q,r,sf,rq,rr,rs,dq,dr,ds,d;
  for(py=0;py<W;py++)for(px=0;px<W;px++){
    /* one arm points straight up: screen x -> lattice y, screen y -> lattice x */
    y=(px+.5-W/2)/k;x=-(py+.5-W/2)/k;
    rf=y/S3;qf=x-rf/2;sf=-qf-rf;
    rq=Math.round(qf);rr=Math.round(rf);rs=Math.round(sf);
    dq=Math.abs(rq-qf);dr=Math.abs(rr-rf);ds=Math.abs(rs-sf);
    if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs;
    d=(Math.abs(rq)+Math.abs(rr)+Math.abs(rq+rr))/2;
    map[py*W+px]=d>R?-1:(rr+R)*n+(rq+R);}
  this.cv=cv;this.ctx=ctx;this.W=W;this.k=k;this.R=R;this.n=n;this.map=map;
  this.img=ctx.createImageData(W,W);this.u32=new Uint32Array(this.img.data.buffer);
}
function abgr(r,g,b){return (0xff000000|(b<<16)|(g<<8)|r)>>>0;}
function mix(c1,c2,f){return [c1[0]+(c2[0]-c1[0])*f|0,c1[1]+(c2[1]-c1[1])*f|0,c1[2]+(c2[2]-c1[2])*f|0];}
var BG=abgr(11,16,32),AIR0=[10,14,30],AIR1=[34,64,120],ICE_OLD=[96,170,235],ICE_NEW=[240,250,255];
Painter.prototype.draw=function(sim,shade){
  var map=this.map,u32=this.u32,L=map.length,s=sim.s,fz=sim.fz,age=sim.age,b=sim.b,t=Math.max(1,sim.t);
  var band=Math.max(8,Math.round(t/14)),mx=0,p,i,c,f,v;
  if(shade==='thick'){for(p=0;p<sim.inner.length;p++){i=sim.inner[p];if(fz[i]&&s[i]-1>mx)mx=s[i]-1;}mx=Math.sqrt(mx)||1;}
  for(p=0;p<L;p++){i=map[p];
    if(i<0){u32[p]=BG;continue;}
    if(fz[i]){
      if(shade==='thick'){f=Math.sqrt(s[i]-1)/mx;c=mix(ICE_NEW,ICE_OLD,Math.min(1,f));}
      else{f=age[i]/t;c=mix(ICE_OLD,ICE_NEW,f*f);if(((age[i]/band)|0)&1){c[0]=c[0]*.86|0;c[1]=c[1]*.9|0;c[2]=c[2]*.95|0;}}
      u32[p]=abgr(c[0],c[1],c[2]);}
    else{v=sim.rec[i]?0:s[i]/b;c=mix(AIR0,AIR1,v<0?0:v>1?1:v);u32[p]=abgr(c[0],c[1],c[2]);}}
  this.ctx.putImageData(this.img,0,0);
};
Painter.prototype.where=function(i){
  var n=this.n,R=this.R,q=i%n-R,r=((i/n)|0)-R,x=q+r/2,y=r*S3;
  return [this.W/2+y*this.k,this.W/2-x*this.k];
};
Painter.prototype.pick=function(px,py,sim){
  var W=this.W;px=Math.floor(px);py=Math.floor(py);
  if(px<0||py<0||px>=W||py>=W)return -1;
  var i=this.map[py*W+px];return i>=0&&sim.dist[i]<sim.R?i:-1;
};
Painter.prototype.ring=function(i){
  var w=this.where(i),c=this.ctx,rad=Math.max(7,this.k*2.2);
  c.save();c.lineWidth=3;c.strokeStyle='#0b1020';c.beginPath();c.arc(w[0],w[1],rad,0,7);c.stroke();
  c.lineWidth=2;c.strokeStyle='#ffb454';c.beginPath();c.arc(w[0],w[1],rad,0,7);c.stroke();c.restore();
};

/* ---------- the lab ---------- */
var PRESETS={
  star:{a:1,b:0.40,g:0.0001},
  fern:{a:1,b:0.70,g:0},
  sector:{a:1,b:0.30,g:0.02},
  plate:{a:1,b:0.30,g:0.1}
};
var GMAP=[0,0.0001,0.0005,0.001,0.002,0.005,0.01,0.02,0.05,0.1];
var R=120,MAXT=60000;
var cv=$('cv'),pt=new Painter(cv,R),sim=null,running=false,job=0,shade='rings',focus=-1,picked=false;
var bS=$('beta'),gS=$('gamma'),aS=$('alpha'),dB=$('dbeta'),dG=$('dgo');

function params(){return {a:+aS.value/10,b:+bS.value/100,g:GMAP[+gS.value]};}
function nearestG(g){var best=0;for(var k=0;k<GMAP.length;k++)if(Math.abs(Math.log((GMAP[k]||1e-6)/(g||1e-6)))<Math.abs(Math.log((GMAP[best]||1e-6)/(g||1e-6))))best=k;return best;}
function showParams(){var p=params();
  $('betav').textContent=p.b.toFixed(2);$('gammav').textContent=p.g===0?'0':String(p.g);$('alphav').textContent=p.a.toFixed(1);dB.value=bS.value;$('dbetav').textContent=p.b.toFixed(2);}
function setParams(p){bS.value=Math.round(p.b*100);gS.value=nearestG(p.g);aS.value=Math.round(p.a*10);showParams();}
function markPreset(){var p=params(),hit='';
  for(var k in PRESETS){var q=PRESETS[k];if(Math.abs(q.b-p.b)<.001&&Math.abs(q.g-p.g)<1e-9&&Math.abs(q.a-p.a)<.01)hit=k;}
  var bs=document.querySelectorAll('#preset button');
  for(var j=0;j<bs.length;j++)bs[j].setAttribute('aria-pressed',bs[j].dataset.p===hit?'true':'false');}

function reset(){
  var p=params();sim=new Sim(R,p.a,p.b,p.g);picked=false;draw();setRun(false);
  $('msg').textContent='';
}
function defFocus(){/* the first non-ice cell up the top arm */
  var n=sim.n,i=R*n+R,k=0;while(sim.fz[i]&&k<R-2){i+=1;k++;}return i;}
function d(x){return x===1?'1 cell':x+' cells';}
function draw(){
  if(!picked)focus=defFocus();
  pt.draw(sim,shade);if(focus>=0)pt.ring(focus);
  $('st').textContent=fmt(sim.t);$('si').textContent=fmt(sim.ice);$('sa').textContent=d(sim.arm);
  explain();
}
function setRun(b){
  running=b;var g=$('go');g.textContent=b?'Pause':(sim&&sim.t>0&&!sim.done?'Keep growing':'Grow');
  g.setAttribute('aria-pressed',b?'true':'false');dG.textContent=g.textContent;dG.setAttribute('aria-pressed',b?'true':'false');
  $('skip').disabled=sim.done;g.disabled=sim.done;dG.disabled=sim.done;
  if(b){var my=++job;requestAnimationFrame(function f(){if(job!==my||!running)return;
    var t0=performance.now();while(!sim.done&&sim.t<MAXT&&performance.now()-t0<14)sim.step();
    draw();if(sim.done||sim.t>=MAXT)finish();else requestAnimationFrame(f);});}
  else job++;
}
function finish(){setRun(false);
  $('msg').textContent=sim.done?'Grown: the arms have reached the edge of the cloud.':'Stopped after '+fmt(MAXT)+' steps: it grows very slowly with so little vapour.';
  $('go').disabled=true;$('skip').disabled=true;dG.disabled=true;}
function skip(){
  setRun(false);$('busy').hidden=false;var my=++job;
  requestAnimationFrame(function f(){if(job!==my)return;
    var t0=performance.now();while(!sim.done&&sim.t<MAXT&&performance.now()-t0<220)sim.step();
    draw();if(sim.done||sim.t>=MAXT){$('busy').hidden=true;finish();}else requestAnimationFrame(f);});
}
function n4(x){return x.toFixed(4);}
function explain(){
  if(focus<0){$('cell').innerHTML='';return;}
  var e=sim.explain(focus),q=focus%sim.n-R,r=((focus/sim.n)|0)-R,h=sim.a/2,L=[];
  $('cellat').textContent=(sim.dist[focus]===0?'the seed':d(sim.dist[focus])+' from the seed')+(picked?'':', at the tip of the top arm')+', step '+fmt(sim.t)+' → '+fmt(sim.t+1);
  if(e.ice){L.push('<li><b>Ice already.</b> It keeps all its water and catches γ more each step: <span class="m">s′ = '+n4(e.s)+' + '+sim.g+' = '+n4(e.ns)+'</span>. That is why old ice gets thicker.</li>');$('cell').innerHTML=L.join('');return;}
  L.push('<li><b>Touching ice?</b> '+(e.rec?'Yes: '+e.nIce+' of its 6 neighbours '+(e.nIce>1?'are':'is')+' ice.':'No. None of its 6 neighbours is ice.')+'</li>');
  if(e.rec)L.push('<li><b>Catch.</b> It holds all of its water and catches γ more: <span class="m">v = '+n4(e.s)+' + '+sim.g+' = '+n4(e.v)+'</span>. Nothing is left to drift: <span class="m">u = 0</span>.</li>');
  else L.push('<li><b>Drift.</b> All its water is loose vapour: <span class="m">u = s = '+n4(e.s)+'</span>. It holds nothing: <span class="m">v = 0</span>.</li>');
  L.push('<li><b>Spread.</b> Loose vapour in the six neighbours: <span class="m">'+e.nv.map(n4).join(', ')+'</span> (cells touching ice count as 0). Their average is <span class="m">'+n4(e.av)+'</span>, so <span class="m">u′ = '+n4(e.u)+' + '+h.toFixed(2)+' × ('+n4(e.av)+' − '+n4(e.u)+') = '+n4(e.nu)+'</span>.</li>');
  var verdict=e.ice?'It stays ice.':e.ns>=1?'That is 1 or more, so <b class="ok">it freezes</b>.':'Below 1, so it is not ice yet'+(e.rec?' (it needs '+n4(1-e.ns)+' more).':'.');
  L.push('<li><b>Add up.</b> <span class="m">s′ = v + u′ = '+n4(e.v)+' + '+n4(e.nu)+' = '+n4(e.ns)+'</span>. '+verdict+'</li>');
  $('cell').innerHTML=L.join('');
}
function hash(){var p=params();return '#b='+p.b.toFixed(2)+'&g='+p.g+'&a='+p.a.toFixed(1);}
function readHash(){
  var h=location.hash.slice(1),o={};if(!h)return null;
  h.split('&').forEach(function(kv){var x=kv.split('=');o[x[0]]=x[1];});
  if(o.b===undefined)return null;
  var p={b:Math.min(.95,Math.max(.3,+o.b||.4)),g:Math.min(.01,Math.max(0,+o.g||0)),a:Math.min(2,Math.max(.2,+o.a||1))};
  return {p:p,end:o.end==='1'};
}

/* events */
var segs=document.querySelectorAll('#preset button');
for(var j=0;j<segs.length;j++)segs[j].addEventListener('click',function(){
  setParams(PRESETS[this.dataset.p]);markPreset();reset();setRun(true);});
[bS,gS,aS].forEach(function(el){
  el.addEventListener('input',function(){showParams();markPreset();});
  el.addEventListener('change',function(){reset();setRun(true);});});
$('go').addEventListener('click',function(){setRun(!running);});
$('skip').addEventListener('click',skip);
dG.addEventListener('click',function(){setRun(!running);});
dB.addEventListener('input',function(){bS.value=dB.value;showParams();markPreset();});
dB.addEventListener('change',function(){reset();setRun(true);});
$('again').addEventListener('click',function(){reset();setRun(true);});
var shs=document.querySelectorAll('#shade button');
for(j=0;j<shs.length;j++)shs[j].addEventListener('click',function(){
  shade=this.dataset.s;for(var k=0;k<shs.length;k++)shs[k].setAttribute('aria-pressed',shs[k]===this?'true':'false');draw();});
cv.addEventListener('click',function(ev){
  var b=cv.getBoundingClientRect(),i=pt.pick((ev.clientX-b.left)*cv.width/b.width,(ev.clientY-b.top)*cv.height/b.height,sim);
  if(i>=0){focus=i;picked=true;draw();}});
$('save').addEventListener('click',function(){
  var a=document.createElement('a');a.download='snowflake.png';
  pt.draw(sim,shade);a.href=cv.toDataURL('image/png');a.click();draw();});
$('link').addEventListener('click',function(){
  var h=hash();history.replaceState(null,'',h);var url=location.href;
  var done=function(){$('msg').textContent='Link copied. It regrows this exact crystal for anyone who opens it.';};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(done,function(){$('msg').textContent='Your link: '+url;});
  else $('msg').textContent='Your link: '+url;});

/* ---------- map of shapes ---------- */
var MB=[0.3,0.4,0.55,0.7],MG=[0.0001,0.002,0.02,0.1];
function buildMap(){
  var grid=$('mapgrid'),html='';
  MG.forEach(function(g){MB.forEach(function(b){
    html+='<button type="button" class="tile" data-b="'+b+'" data-g="'+g+'" aria-label="Vapour '+b+', moisture '+g+': load into the lab"><canvas width="132" height="132"></canvas><span>β '+b.toFixed(2)+' · γ '+g+'</span></button>';});});
  grid.innerHTML=html;
  var tiles=grid.querySelectorAll('.tile');
  for(var k=0;k<tiles.length;k++)tiles[k].addEventListener('click',function(){
    setParams({a:1,b:+this.dataset.b,g:+this.dataset.g});markPreset();reset();setRun(true);
    $('lab').scrollIntoView({behavior:'smooth',block:'start'});});
}
var mapping=false;
function growMap(){
  if(mapping)return;mapping=true;var btn=$('mapgo');btn.disabled=true;
  var tiles=document.querySelectorAll('#mapgrid .tile'),idx=0,cur=null,pp=null;
  function next(){
    if(idx>=tiles.length){mapping=false;btn.hidden=true;$('mapmsg').textContent='Tap any crystal to grow it full size in the lab.';return;}
    var t=tiles[idx];cur=new Sim(40,1,+t.dataset.b,+t.dataset.g);pp=new Painter(t.querySelector('canvas'),40);
    $('mapmsg').textContent='Growing '+(idx+1)+' of '+tiles.length+'…';
    requestAnimationFrame(f);}
  function f(){var t0=performance.now();while(!cur.done&&cur.t<20000&&performance.now()-t0<30)cur.step();
    pp.draw(cur,'rings');if(cur.done||cur.t>=20000){idx++;next();}else requestAnimationFrame(f);}
  next();
}
$('mapgo').addEventListener('click',growMap);
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){io.disconnect();growMap();}},{rootMargin:'200px'});io.observe($('mapgrid'));}

/* start */
var hp=readHash();
setParams(hp?hp.p:PRESETS.star);markPreset();buildMap();reset();
if(hp&&hp.end){while(!sim.done&&sim.t<MAXT)sim.step();draw();finish();}
else{var t0=Date.now();while(sim.arm<48&&!sim.done&&Date.now()-t0<900)sim.step();draw();setRun(true);}
})();
