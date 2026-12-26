(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var cv=$('cv'),ctx=cv.getContext('2d');
var fmt=function(x){return Math.round(x).toLocaleString('en-US');};
var ZS=[3,5,9,15,25,49,99,119,139,159,179,199];
var COL=[0xff2a1a10,0xffdb6f2a,0xffffd15a,0xff54b4ff,0xff6c5dff];/* ABGR: 0 navy, 1 blue, 2 cyan, 3 amber, 4+ red */
var HOT=0xffd8e8ff;
var n=0,a=null,hot=null,img=null,u32=null;
var topples=0,lost=0,mode='pile',job=null,raining=false,hist=[],zero=null,big=0;

function setup(size){
  n=size;a=new Int32Array(n*n);hot=new Uint8Array(n*n);
  cv.width=n;cv.height=n;img=ctx.createImageData(n,n);u32=new Uint32Array(img.data.buffer);
  topples=0;lost=0;
}
/* one in-place pass over the grid; returns topples made */
function sweep(){
  var t=0,i,x,y,q,N=n;
  for(y=0;y<N;y++){for(x=0;x<N;x++){i=y*N+x;
    if(a[i]>=4){q=a[i]>>2;a[i]-=q<<2;t+=q;
      if(x>0)a[i-1]+=q;else lost+=q;
      if(x<N-1)a[i+1]+=q;else lost+=q;
      if(y>0)a[i-N]+=q;else lost+=q;
      if(y<N-1)a[i+N]+=q;else lost+=q;}}}
  topples+=t;return t;
}
/* drop one grain and settle the avalanche; returns its topples */
function drop(i){
  a[i]++;var st=[i],t=0,j,q,x,y;
  while(st.length){j=st.pop();if(a[j]<4)continue;
    q=a[j]>>2;a[j]&=3;t+=q;hot[j]=10;x=j%n;y=(j-x)/n;
    if(x>0){a[j-1]+=q;if(a[j-1]>=4)st.push(j-1);}else lost+=q;
    if(x<n-1){a[j+1]+=q;if(a[j+1]>=4)st.push(j+1);}else lost+=q;
    if(y>0){a[j-n]+=q;if(a[j-n]>=4)st.push(j-n);}else lost+=q;
    if(y<n-1){a[j+n]+=q;if(a[j+n]>=4)st.push(j+n);}else lost+=q;}
  topples+=t;return t;
}
function draw(){
  var i,v,L=n*n;
  for(i=0;i<L;i++){v=a[i];
    if(hot[i]){u32[i]=hot[i]>5?HOT:COL[v>3?4:v];hot[i]--;}
    else u32[i]=COL[v>3?4:v];}
  ctx.putImageData(img,0,0);
  var g=0;for(i=0;i<L;i++)g+=a[i];
  $('sg').textContent=fmt(g);$('st').textContent=fmt(topples);
  if(mode!=='zero')$('sx').textContent=fmt(lost);
}
function msg(s){$('msg').textContent=s;}
function busy(b){$('busy').hidden=!b;}

/* run sweeps until stable, a slice of time per frame, then call done */
function settle(done,fast){
  var my={};job=my;busy(true);
  function frame(){
    if(job!==my)return;
    var t0=performance.now(),moved=1;
    while(moved&&performance.now()-t0<(fast?250:14))moved=sweep();
    draw();
    if(moved)requestAnimationFrame(frame);else{job=null;busy(false);if(done)done();}
  }
  requestAnimationFrame(frame);
}
function stop(){job=null;busy(false);}

/* ---- Pile ---- */
function pileN(){return 1<<+$('pn').value;}
function pileSize(N){var d=2*Math.sqrt(N/(2.3*Math.PI));var s=Math.ceil(d)+8;return s%2?s:s+1;}
function pileWidth(){var lo=n,hi=-1,x,y;for(y=0;y<n;y++)for(x=0;x<n;x++)if(a[y*n+x]){if(x<lo)lo=x;if(x>hi)hi=x;}return hi-lo+1;}
function pour(fast){
  stop();var N=pileN();setup(pileSize(N));
  a[(n*n-1)/2]=N;$('sxl').textContent='Lost off edge';
  msg('Toppling '+fmt(N)+' grains from the centre square…');
  settle(function(){msg(fmt(N)+' grains settled after '+fmt(topples)+' topples, in a pile '+pileWidth()+' squares across.'+(lost?' '+fmt(lost)+' fell off the edge.':' No grain fell off the edge.'));},fast);
}
$('pn').addEventListener('input',function(){$('pnv').textContent=fmt(pileN());});
$('pgo').addEventListener('click',function(){pour(false);});
$('pskip').addEventListener('click',function(){
  if(job&&mode==='pile'){var N=pileN();stop();var t0=performance.now();while(sweep()){}draw();
    msg(fmt(N)+' grains settled after '+fmt(topples)+' topples ('+Math.round(performance.now()-t0)+' ms to finish).');}
  else{pour(true);}
});

/* ---- Rain ---- */
var RN=65;
function rainReset(fill){stop();raining=false;setRain(false);setup(RN);hist=[];big=0;grains=0;
  if(fill){for(var k=0;k<12000;k++){record(drop((Math.random()*n*n)|0));grains++;}}
  drawHist();draw();
  msg(fill?'12,000 grains have already rained on this 65 × 65 table, so it is ready to avalanche. Biggest so far: '+fmt(big)+' topples from one grain.':'An empty 65 × 65 table. Tap it, or start the rain.');}
function record(t){var b=t?Math.floor(Math.log2(t))+1:0;hist[b]=(hist[b]||0)+1;if(t>big)big=t;}
function setRain(on){raining=on;var b=$('rgo');b.textContent=on?'Stop rain':'Start rain';b.setAttribute('aria-pressed',on?'true':'false');}
var grains=0,rtok=0;
function rainFrame(tk){
  if(mode!=='rain'||tk!==rtok){return;}
  if(raining){for(var k=0;k<30;k++){record(drop((Math.random()*n*n)|0));grains++;}
    if(grains%300<30){drawHist();msg('Biggest avalanche so far: '+fmt(big)+' topples from a single grain.');}}
  draw();requestAnimationFrame(function(){rainFrame(tk);});
}
$('rgo').addEventListener('click',function(){setRain(!raining);});
$('rclr').addEventListener('click',function(){rainReset(false);});
var down=false;
function cellAt(e){var r=cv.getBoundingClientRect();var x=Math.floor((e.clientX-r.left)/r.width*n),y=Math.floor((e.clientY-r.top)/r.height*n);
  if(x<0||y<0||x>=n||y>=n)return -1;return y*n+x;}
function poke(e){if(mode!=='rain')return;var i=cellAt(e);if(i<0)return;var t=drop(i);record(t);
  msg(t?'That grain set off '+fmt(t)+' topples.':'That grain stayed put.');drawHist();}
cv.addEventListener('pointerdown',function(e){if(mode!=='rain')return;down=true;cv.setPointerCapture(e.pointerId);poke(e);e.preventDefault();});
cv.addEventListener('pointermove',function(e){if(down)poke(e);});
cv.addEventListener('pointerup',function(){down=false;});
cv.addEventListener('pointercancel',function(){down=false;});

var SVGNS='http://www.w3.org/2000/svg';
function el(tag,at,txt){var e=document.createElementNS(SVGNS,tag);for(var k in at)e.setAttribute(k,at[k]);if(txt!=null)e.textContent=txt;return e;}
function drawHist(){
  var s=$('hist');while(s.firstChild)s.removeChild(s.firstChild);
  var B=14,mx=0,i;for(i=0;i<B;i++)mx=Math.max(mx,hist[i]||0);
  var w=300/B,top=Math.log10(mx+1)||1;
  s.appendChild(el('line',{x1:10,y1:122,x2:310,y2:122,stroke:'#26315a'}));
  for(i=0;i<B;i++){var c=hist[i]||0,h=c?Math.max(2,Math.log10(c+1)/top*108):0;
    var r=el('rect',{x:10+i*w+1.5,y:122-h,width:w-3,height:h,rx:2,fill:i?'#ffb454':'#5ad1ff'});
    r.appendChild(el('title',{},(i?(i===1?'1 topple':(1<<(i-1))+'–'+((1<<i)-1)+' topples'):'no topple')+': '+fmt(c)));s.appendChild(r);}
  var labs=[[0,'0'],[1,'1'],[3,'4'],[5,'16'],[7,'64'],[9,'256'],[11,'1k'],[13,'4k']];
  labs.forEach(function(p){s.appendChild(el('text',{x:10+p[0]*w+w/2,y:140,'text-anchor':'middle',fill:'#a3aedb','font-size':14},p[1]));});
  if(!mx)s.appendChild(el('text',{x:160,y:70,'text-anchor':'middle',fill:'#a3aedb','font-size':13},'No grains dropped yet'));
}

/* ---- The zero ---- */
function zsize(){return ZS[+$('zn').value-1];}
$('zn').addEventListener('input',function(){var z=zsize();$('znv').textContent=z+' × '+z;});
function computeZero(){
  stop();zero=null;$('zchk').disabled=true;setup(zsize());a.fill(6);
  $('sxl').textContent='Step';$('sx').textContent='1 of 2';
  msg('Step 1: every square starts with 6 grains. Toppling…');
  settle(function(){
    for(var i=0;i<n*n;i++)a[i]=6-a[i];
    $('sx').textContent='2 of 2';msg('Step 2: 6 minus that result, on every square. Toppling again…');
    settle(function(){zero=Int32Array.from(a);$('zchk').disabled=false;$('sx').textContent='done';
      msg('This is the zero of sandpile addition on a '+n+' × '+n+' grid. Now add it to itself.');});
  });
}
$('zgo').addEventListener('click',computeZero);
$('zchk').addEventListener('click',function(){
  if(!zero)return;stop();for(var i=0;i<n*n;i++)a[i]=zero[i]*2;topples=0;lost=0;
  $('sx').textContent='adding';msg('Doubled every square. Toppling…');
  settle(function(){var same=true;for(var i=0;i<n*n;i++)if(a[i]!==zero[i]){same=false;break;}
    $('sx').textContent=same?'same ✓':'changed';
    msg(same?'After '+fmt(topples)+' topples it came back to exactly the same pattern: zero plus zero is zero.':'The pattern changed, which should not happen. Please tell us.');});
});

/* ---- Modes ---- */
var btns=document.querySelectorAll('#mode button');
function setMode(m){
  mode=m;stop();setRain(false);
  btns.forEach(function(b){b.setAttribute('aria-pressed',b.dataset.m===m?'true':'false');});
  ['pile','rain','zero'].forEach(function(k){$('c-'+k).hidden=k!==m;$('l-'+k).hidden=k!==m;});
  cv.classList.toggle('tap',m==='rain');
  if(m==='pile'){pour(true);}
  else if(m==='rain'){$('sxl').textContent='Lost off edge';rainReset(true);var tk=++rtok;requestAnimationFrame(function(){rainFrame(tk);});}
  else{$('sxl').textContent='Step';computeZero();}
}
btns.forEach(function(b){b.addEventListener('click',function(){if(b.dataset.m!==mode)setMode(b.dataset.m);});});
drawHist();
var h=location.hash.slice(1);
if(h==='rain'||h==='zero')setMode(h);else pour(true);
})();
