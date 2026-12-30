(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var cv=$('cv'),ctx=cv.getContext('2d');
var PC=0.592746;
/* colours as ABGR words for a Uint32 view */
var C_BLK=0xff180a07,C_DRY=0xffb89184,C_WET=0xffffd15a,C_FRONT=0xffffffff,C_BIG=0xff54b4ff;
var PAL=[0xffb08a4a,0xff6b9a3f,0xff9a5fb0,0xffd06a5a,0xff8fa04e,0xffb07a8a,0xff5aa0a0,0xff7f6fd0,0xff4f8f6a,0xffa07040];
var L=100,N=L*L,r=null,ord=null,curW=null,curB=null;
var img=null,u32=null,gridL=0,mode='flood',job=null;

function pct(x,d){return (x*100).toFixed(d===undefined?0:d)+'%';}
function setCanvas(s){if(gridL===s)return;gridL=s;cv.width=s;cv.height=s;img=ctx.createImageData(s,s);u32=new Uint32Array(img.data.buffer);}
function stats(a,b,c,la,lb,lc){$('l1').textContent=la;$('l2').textContent=lb;$('l3').textContent=lc;$('s1').textContent=a;$('s2').textContent=b;
  var s3=$('s3');s3.textContent=c;s3.className=c==='yes'?'yes':(c==='no'?'no':'');}
function msg(s){$('msg').textContent=s;}

/* union-find on n+2 nodes (n squares, then top and bottom) */
function UF(n){this.p=new Int32Array(n+2);this.s=new Int32Array(n+2);for(var i=0;i<n+2;i++){this.p[i]=i;this.s[i]=1;}}
UF.prototype.f=function(x){var p=this.p;while(p[x]!==x){p[x]=p[p[x]];x=p[x];}return x;};
UF.prototype.u=function(a,b){a=this.f(a);b=this.f(b);if(a===b)return a;if(this.s[a]<this.s[b]){var t=a;a=b;b=t;}this.p[b]=a;this.s[a]+=this.s[b];return a;};

/* open site i on an LxL grid already partly open (op), joining neighbours */
function join(uf,op,i,S,useTB,big){
  var x=i%S,y=(i-x)/S,R;op[i]=1;
  if(useTB){if(y===0)uf.u(i,S*S);if(y===S-1)uf.u(i,S*S+1);}
  if(x>0&&op[i-1])uf.u(i,i-1);
  if(x<S-1&&op[i+1])uf.u(i,i+1);
  if(y>0&&op[i-S])uf.u(i,i-S);
  if(y<S-1&&op[i+S])uf.u(i,i+S);
  R=uf.s[uf.f(i)];return R>big?R:big;
}

/* ---------- the shared 100 x 100 grid ---------- */
function newGrid(){
  r=new Float64Array(N);var i;for(i=0;i<N;i++)r[i]=Math.random();
  ord=new Int32Array(N);for(i=0;i<N;i++)ord[i]=i;
  var idx=Array.prototype.slice.call(ord);idx.sort(function(a,b){return r[a]-r[b];});ord=Int32Array.from(idx);
  /* curves for every p: wet share (joined to the top row) and biggest cluster share */
  var u1=new UF(N),u2=new UF(N),o1=new Uint8Array(N),o2=new Uint8Array(N),big=0,k;
  curW=new Float32Array(N+1);curB=new Float32Array(N+1);
  for(k=0;k<N;k++){join(u1,o1,ord[k],L,true,0);big=join(u2,o2,ord[k],L,false,big);
    var top=u1.f(N);curW[k+1]=(u1.s[top]-1-(u1.f(N+1)===top?1:0))/N;curB[k+1]=big/N;}
}
function countOpen(p){var k=0;for(var i=0;i<N;i++)if(r[i]<p)k++;return k;}

/* wet squares by breadth-first search from the top row; returns depth per square (-1 dry) */
function flood(p){
  var d=new Int32Array(N).fill(-1),q=new Int32Array(N),h=0,t=0,i,j,x;
  for(i=0;i<L;i++)if(r[i]<p){d[i]=0;q[t++]=i;}
  while(h<t){j=q[h++];x=j%L;
    if(x>0&&d[j-1]<0&&r[j-1]<p){d[j-1]=d[j]+1;q[t++]=j-1;}
    if(x<L-1&&d[j+1]<0&&r[j+1]<p){d[j+1]=d[j]+1;q[t++]=j+1;}
    if(j>=L&&d[j-L]<0&&r[j-L]<p){d[j-L]=d[j]+1;q[t++]=j-L;}
    if(j<N-L&&d[j+L]<0&&r[j+L]<p){d[j+L]=d[j]+1;q[t++]=j+L;}}
  return {d:d,wet:t};
}
function through(d){for(var i=N-L;i<N;i++)if(d[i]>=0)return true;return false;}

function chart(svg,cur,p,yl){
  var W=320,H=160,x0=30,x1=312,y0=136,y1=8,s='',i,k;
  var X=function(v){return x0+(x1-x0)*v;},Y=function(v){return y0-(y0-y1)*v;};
  s+='<g stroke="#26315a">';for(i=0;i<=4;i++)s+='<line x1="'+x0+'" x2="'+x1+'" y1="'+Y(i/4)+'" y2="'+Y(i/4)+'"/>';s+='</g>';
  s+='<text x="'+(x0-4)+'" y="'+(Y(1)+4)+'" text-anchor="end">'+yl+'</text><text x="'+(x0-4)+'" y="'+(Y(0)+4)+'" text-anchor="end">0</text>';
  for(i=0;i<=4;i++)s+='<text x="'+X(i/4)+'" y="'+(H-6)+'" text-anchor="middle">'+(i*25)+'%</text>';
  s+='<line x1="'+X(PC)+'" x2="'+X(PC)+'" y1="'+y1+'" y2="'+y0+'" stroke="#a3aedb" stroke-dasharray="4 4"/>';
  var d='';for(i=0;i<=200;i++){k=Math.round(i/200*N);d+=(i?'L':'M')+X(k/N).toFixed(1)+' '+Y(cur[k]).toFixed(1);}
  s+='<path d="'+d+'" fill="none" stroke="#5ad1ff" stroke-width="2.5"/>';
  var kp=countOpen(p);s+='<circle cx="'+X(p).toFixed(1)+'" cy="'+Y(cur[kp]).toFixed(1)+'" r="5" fill="#ffb454" stroke="#0b1020" stroke-width="2"/>';
  svg.innerHTML=s;
}

/* ---------- Pour ---------- */
function pf(){return +$('pf').value/100;}
function drawFlood(d,lim){
  setCanvas(L);var p=pf();
  for(var i=0;i<N;i++){var v=d[i];u32[i]=r[i]>=p?C_BLK:(v<0||v>lim?C_DRY:(lim<1e9&&v>lim-3?C_FRONT:C_WET));}
  ctx.putImageData(img,0,0);
}
function showFlood(){
  job=null;$('busy').hidden=true;var p=pf(),f=flood(p),ok=through(f.d);
  $('pfv').textContent=pct(p);drawFlood(f.d,1e9);
  stats(pct(countOpen(p)/N),pct(f.wet/N),ok?'yes':'no','Open (actual)','Wet','Gets through');
  msg(ok?'The water found a path from top to bottom.':(f.wet?'The water fills a few ponds near the top and stops.':'No open square on the top row, so no water gets in.'));
  chart($('ch1'),curW,p,'all');
}
function pourSlow(){
  var p=pf(),f=flood(p),max=0,i,lim=0,my={},ok=through(f.d);
  for(i=0;i<N;i++)if(f.d[i]>max)max=f.d[i];
  job=my;$('busy').hidden=false;$('busy').textContent='Pouring…';msg('');
  var step=Math.max(1,Math.ceil(max/360));
  (function frame(){if(job!==my)return;drawFlood(f.d,lim);
    if(lim<max){lim+=step;requestAnimationFrame(frame);}
    else{job=null;$('busy').hidden=true;drawFlood(f.d,1e9);msg(ok?'Through! The longest wet path took '+max.toLocaleString('en-US')+' steps from the top.':'Stopped after '+max+' steps. No path reaches the bottom.');}})();
}

/* ---------- Clusters ---------- */
function pcv(){return +$('pc').value/10000;}
function showClus(){
  job=null;$('busy').hidden=true;setCanvas(L);
  var p=pcv(),uf=new UF(N),op=new Uint8Array(N),k=0,i,big=0,bigR=-1,cnt=0,R;
  while(k<N&&r[ord[k]]<p){join(uf,op,ord[k],L,true,0);k++;}
  var sz=new Int32Array(N+2);
  for(i=0;i<N;i++)if(op[i]){R=uf.f(i);if(!sz[R])cnt++;sz[R]++;if(sz[R]>big){big=sz[R];bigR=R;}}
  var ok=k>0&&uf.f(N)===uf.f(N+1);
  for(i=0;i<N;i++){if(!op[i]){u32[i]=C_BLK;continue;}R=uf.f(i);u32[i]=R===bigR?C_BIG:(sz[R]===1?C_DRY:PAL[(R*2654435761>>>0)%PAL.length]);}
  ctx.putImageData(img,0,0);
  $('pcv').textContent=pct(p,1);
  stats(cnt.toLocaleString('en-US'),pct(big/N,1),ok?'yes':'no','Clusters','Biggest','Gets through');
  msg(p<0.5?'Many small islands. None of them is large.':(p<0.62?'Near the threshold: the biggest cluster is lacy and full of holes.':'One cluster has taken over most open squares.'));
  chart($('ch2'),curB,p,'all');
}

/* ---------- Measure ---------- */
var SIZES=[8,16,32,64,128,256],HUE=['#8f9be0','#6aa0f0','#5ad1ff','#7be0a8','#e8ecff','#ffb454'];
var data=null,run=false,last=null,turn=0;
function resetMeas(){data=SIZES.map(function(){return [];});last=null;turn=0;}
/* one Newman-Ziff run: open squares in random order until top joins bottom */
function trial(S){
  var n=S*S,o=new Int32Array(n),i,j,t,uf=new UF(n),op=new Uint8Array(n);
  for(i=0;i<n;i++)o[i]=i;
  for(i=n-1;i>0;i--){j=Math.floor(Math.random()*(i+1));t=o[i];o[i]=o[j];o[j]=t;}
  for(i=0;i<n;i++){join(uf,op,o[i],S,true,0);if(uf.f(n)===uf.f(n+1))break;}
  return {p:(i+1)/n,uf:uf,op:op,S:S};
}
function meanSd(a){var n=a.length,m=0,v=0,i;for(i=0;i<n;i++)m+=a[i];m/=n;for(i=0;i<n;i++)v+=(a[i]-m)*(a[i]-m);return {m:m,sd:n>1?Math.sqrt(v/(n-1)):0,n:n};}
function estimate(){
  /* threshold: inverse-variance mean over sizes 32 and up; exponent: slope of log spread against log size */
  var w=0,ws=0,xs=[],ys=[],i,q;
  for(i=2;i<SIZES.length;i++){q=meanSd(data[i]);if(q.n<10)continue;var wt=q.n/(q.sd*q.sd);w+=wt;ws+=wt*q.m;}
  for(i=1;i<SIZES.length;i++){q=meanSd(data[i]);if(q.n<150)continue;xs.push(Math.log(SIZES[i]));ys.push(Math.log(q.sd));}
  var nu=null;if(xs.length>=3){var mx=0,my=0,a=0,b=0;for(i=0;i<xs.length;i++){mx+=xs[i];my+=ys[i];}mx/=xs.length;my/=xs.length;
    for(i=0;i<xs.length;i++){a+=(xs[i]-mx)*(ys[i]-my);b+=(xs[i]-mx)*(xs[i]-mx);}nu=-b/a;}
  return {pc:w?ws/w:null,se:w?1/Math.sqrt(w):null,nu:nu};
}
function drawMeas(){
  var tot=0,i;for(i=0;i<SIZES.length;i++)tot+=data[i].length;
  var e=estimate();
  stats(tot.toLocaleString('en-US'),e.pc?pct(e.pc,2):'…',e.nu?e.nu.toFixed(2):'…','Grids run','Threshold','Exponent');
  msg(e.pc?'Your estimate: '+pct(e.pc,2)+' ± '+pct(2*e.se,2)+'. Simulations far bigger than this one give 59.2746%.'+(e.nu?' Exponent '+e.nu.toFixed(2)+' (exact: 4/3 ≈ 1.33).':' The exponent appears after 150 grids of each size.'):(tot?'Running grids…':'Press "Start measuring".'));
  /* spread curves */
  var W=320,H=170,x0=22,x1=298,y0=132,y1=26,lo=0.3,hi=0.9,B=60,s='',X=function(v){return x0+(x1-x0)*(v-lo)/(hi-lo);};
  s+='<line x1="'+x0+'" x2="'+x1+'" y1="'+y0+'" y2="'+y0+'" stroke="#26315a"/>';
  for(i=3;i<=9;i++)s+='<text x="'+X(i/10)+'" y="'+(y0+16)+'" text-anchor="middle">'+(i*10)+'%</text>';
  s+='<line x1="'+X(PC)+'" x2="'+X(PC)+'" y1="'+y1+'" y2="'+y0+'" stroke="#a3aedb" stroke-dasharray="4 4"/>';
  s+='<text x="160" y="'+(H-4)+'" text-anchor="middle">share open when water first gets through</text>';
  for(var z=0;z<SIZES.length;z++){var a=data[z];
    s+='<text x="'+(14+z*50)+'" y="14" fill="'+HUE[z]+'" style="fill:'+HUE[z]+'">'+SIZES[z]+'²</text>';
    if(a.length<5)continue;
    var h=new Float64Array(B),mx=0,j,b;for(j=0;j<a.length;j++){b=Math.floor((a[j]-lo)/(hi-lo)*B);if(b>=0&&b<B)h[b]++;}
    var g=new Float64Array(B);for(b=0;b<B;b++){g[b]=(h[b]*2+(b?h[b-1]:0)+(b<B-1?h[b+1]:0))/4;if(g[b]>mx)mx=g[b];}
    var d='';for(b=0;b<B;b++)d+=(b?'L':'M')+X(lo+(b+.5)/B*(hi-lo)).toFixed(1)+' '+(y0-(y0-y1)*g[b]/mx).toFixed(1);
    s+='<path d="'+d+'" fill="none" stroke="'+HUE[z]+'" stroke-width="'+(z===5?3:2)+'"/>';}
  $('ch3').innerHTML=s;
  if(last){var S=last.S,n=S*S,uf=last.uf,top=uf.f(n);setCanvas(S);
    for(i=0;i<n;i++)u32[i]=!last.op[i]?C_BLK:(uf.f(i)===top?C_BIG:C_DRY);ctx.putImageData(img,0,0);}
}
function measLoop(){
  var my={};job=my;$('busy').hidden=false;$('busy').textContent='Measuring…';
  (function frame(){if(job!==my)return;var t0=performance.now();
    while(performance.now()-t0<20){var z=turn%SIZES.length;turn++;
      if(data[z].length>=4000)continue;var tr=trial(SIZES[z]);data[z].push(tr.p);if(SIZES[z]===128)last=tr;}
    drawMeas();
    var done=data.every(function(a){return a.length>=4000;});
    if(done){stopMeas();msg($('msg').textContent+' Done: 4,000 grids of each size.');}else requestAnimationFrame(frame);})();
}
function stopMeas(){job=null;run=false;$('busy').hidden=true;$('mgo').textContent=data&&data[0].length?'Keep measuring':'Start measuring';$('mgo').setAttribute('aria-pressed','false');}

/* ---------- modes ---------- */
function setMode(m){
  if(mode==='meas'&&run)stopMeas();
  mode=m;job=null;
  Array.prototype.forEach.call($('mode').querySelectorAll('button'),function(b){b.setAttribute('aria-pressed',b.getAttribute('data-m')===m?'true':'false');});
  ['flood','clus','meas'].forEach(function(k){$('c-'+k).hidden=k!==m;$('l-'+k).hidden=k!==m;});
  var key=$('key');
  if(m==='flood')key.innerHTML='<li><i class="k0"></i>blocked</li><li><i class="kd"></i>open, dry</li><li><i class="kw"></i>wet</li>';
  else if(m==='clus')key.innerHTML='<li><i class="k0"></i>blocked</li><li><i class="kd"></i>alone</li><li><i class="ks"></i>biggest cluster</li>';
  else key.innerHTML='<li><i class="k0"></i>blocked</li><li><i class="kd"></i>open</li><li><i class="ks"></i>first path through</li>';
  if(m==='flood')showFlood();else if(m==='clus')showClus();
  else{if(!data)resetMeas();drawMeas();if(!last){setCanvas(L);u32.fill(C_BLK);ctx.putImageData(img,0,0);}}
  try{history.replaceState(null,'',m==='flood'?location.pathname:'#'+m);}catch(e){}
}

$('mode').addEventListener('click',function(e){var b=e.target.closest('button');if(b)setMode(b.getAttribute('data-m'));});
$('pf').addEventListener('input',showFlood);
$('fgo').addEventListener('click',pourSlow);
$('fnew').addEventListener('click',function(){newGrid();showFlood();});
$('pc').addEventListener('input',showClus);
$('cgo').addEventListener('click',function(){$('pc').value=5927;showClus();});
$('cnew').addEventListener('click',function(){newGrid();showClus();});
$('mgo').addEventListener('click',function(){
  if(run){stopMeas();return;}
  run=true;this.textContent='Pause';this.setAttribute('aria-pressed','true');measLoop();});
$('mclr').addEventListener('click',function(){stopMeas();resetMeas();last=null;$('mgo').textContent='Start measuring';setCanvas(L);u32.fill(C_BLK);ctx.putImageData(img,0,0);drawMeas();});

newGrid();
var h=(location.hash||'').slice(1);
setMode(h==='clus'||h==='meas'?h:'flood');
})();
