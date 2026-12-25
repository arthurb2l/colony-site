(function(){
"use strict";
var $=function(id){return document.getElementById(id);};
var RM=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var PAIRS=[[0,0],[0,1],[1,0],[1,1]];
function wins(x,y,a,b){return ((a^b)===(x&y));}
function pct(p){var v=Math.round(p*1000)/10;return (v%1===0?v.toFixed(0):v.toFixed(1))+"%";}

/* ---------- Part 1: classical plans ---------- */
var plan={a:[0,0],b:[0,0]};
function planScore(p){var n=0;PAIRS.forEach(function(q){if(wins(q[0],q[1],p.a[q[0]],p.b[q[1]]))n++;});return n;}
function cell(x,y,ok,txt){
  return '<div class="cell '+(ok?"w":"l")+'"><span class="k">Alice '+x+', Bob '+y+'</span><span class="v">'+txt+'</span></div>';
}
function drawClassical(){
  var h="";
  PAIRS.forEach(function(q){
    var a=plan.a[q[0]],b=plan.b[q[1]],ok=wins(q[0],q[1],a,b);
    h+=cell(q[0],q[1],ok,"says "+a+" and "+b+(ok?" ✓ win":" ✗ lose"));
  });
  $("ctab").innerHTML=h;
  var n=planScore(plan);
  $("cpct").textContent=pct(n/4);
  $("cwhy").textContent=n+" of the 4 kinds of round won";
  $("cbar").style.width=(n*25)+"%";
  document.querySelectorAll(".seg").forEach(function(s){
    var v=plan[s.dataset.who][+s.dataset.in];
    s.querySelectorAll("button").forEach(function(b){b.setAttribute("aria-pressed",String(+b.dataset.v===v));});
  });
  var code=""+plan.a[0]+plan.a[1]+plan.b[0]+plan.b[1];
  document.querySelectorAll("#all button").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.c===code));});
  $("cres").textContent="";
  clearDots($("cdots"));
}
document.querySelectorAll(".seg button").forEach(function(btn){
  btn.addEventListener("click",function(){
    var s=btn.parentNode;plan[s.dataset.who][+s.dataset.in]=+btn.dataset.v;drawClassical();
  });
});
(function build16(){
  var h="";
  for(var i=0;i<16;i++){
    var c=[(i>>3)&1,(i>>2)&1,(i>>1)&1,i&1];
    var n=planScore({a:[c[0],c[1]],b:[c[2],c[3]]});
    var lab="Alice says "+c[0]+" then "+c[1]+", Bob says "+c[2]+" then "+c[3]+": wins "+pct(n/4);
    h+='<button type="button" data-c="'+c.join("")+'" aria-label="'+lab+'"><span class="code"><span class="a">'+c[0]+c[1]+'</span>·<span class="b">'+c[2]+c[3]+'</span></span><span class="p p'+(n*25)+'">'+(n*25)+'%</span></button>';
  }
  $("all").innerHTML=h;
  document.querySelectorAll("#all button").forEach(function(b){
    b.addEventListener("click",function(){
      var c=b.dataset.c;plan.a=[+c[0],+c[1]];plan.b=[+c[2],+c[3]];drawClassical();
    });
  });
})();

/* ---------- dots strip: 1,000 rounds, drawn as they are played ---------- */
var COLS=50,ROWS=20;
function clearDots(cv){
  sizeCanvas(cv);var g=cv.getContext("2d");g.clearRect(0,0,cv.width,cv.height);
  var s=Math.min(window.devicePixelRatio||1,2);g.fillStyle="#a9b3dc";g.font=(15*s)+"px system-ui,sans-serif";g.textAlign="center";g.textBaseline="middle";
  g.fillText("Your 1,000 rounds will appear here",cv.width/2,cv.height/2);
}
function sizeCanvas(cv){
  var w=cv.clientWidth||400,dpr=Math.min(window.devicePixelRatio||1,2);
  cv.width=Math.round(w*dpr);cv.height=Math.round(w/4*dpr);
}
function play(cv,results,btn,done){
  sizeCanvas(cv);
  var g=cv.getContext("2d"),cw=cv.width/COLS,ch=cv.height/ROWS,gap=Math.max(1,cw*.18);
  var css=getComputedStyle(document.documentElement);
  var cw1=css.getPropertyValue("--win").trim()||"#6fe08f",cl=css.getPropertyValue("--lose").trim()||"#ff6b7a";
  var i=0,won=0;
  function paint(k){
    var r=results[k];if(r.win)won++;
    g.fillStyle=r.win?cw1:cl;
    g.fillRect((k%COLS)*cw+gap/2,Math.floor(k/COLS)*ch+gap/2,cw-gap,ch-gap);
  }
  g.clearRect(0,0,cv.width,cv.height);
  btn.disabled=true;
  if(RM){for(;i<results.length;i++)paint(i);btn.disabled=false;done(won);return;}
  (function frame(){
    var end=Math.min(results.length,i+25);
    for(;i<end;i++)paint(i);
    if(i<results.length)requestAnimationFrame(frame);else{btn.disabled=false;done(won);}
  })();
}
function coin(){return Math.random()<0.5?0:1;}
function spread(n){return 1.96*Math.sqrt(0.25/n);}
$("cplay").addEventListener("click",function(){
  var res=[];
  for(var k=0;k<1000;k++){var x=coin(),y=coin(),a=plan.a[x],b=plan.b[y];res.push({win:wins(x,y,a,b)});}
  play($("cdots"),res,this,function(w){
    $("cres").innerHTML="Won <b>"+w+"</b> of 1,000 rounds ("+pct(w/1000)+"). Green squares are wins, red are losses.";
  });
});

/* ---------- Part 2: entangled photons ---------- */
var ang={a0:0,a1:0,b0:0,b1:0};
var RAD=Math.PI/180;
function pSame(x,y){var d=(ang["a"+x]-ang["b"+y])*RAD;var c=Math.cos(d);return c*c;}
function pWin(x,y){var s=pSame(x,y);return (x&y)?1-s:s;}
function qTotal(){var t=0;PAIRS.forEach(function(q){t+=pWin(q[0],q[1]);});return t/4;}
function fmtA(v){return (v%1===0?v.toFixed(0):v.toFixed(1))+"°";}
var SVGNS="http://www.w3.org/2000/svg";
function el(tag,at,parent){var e=document.createElementNS(SVGNS,tag);for(var k in at)e.setAttribute(k,at[k]);if(parent)parent.appendChild(e);return e;}
function drawDials(){
  var svg=$("dials");while(svg.firstChild)svg.removeChild(svg.firstChild);
  var css=getComputedStyle(document.documentElement);
  var col={a:css.getPropertyValue("--al").trim(),b:css.getPropertyValue("--bo").trim()};
  [["a",100,"Alice"],["b",300,"Bob"]].forEach(function(d){
    var cx=d[1],cy=92,r=70;
    el("circle",{cx:cx,cy:cy,r:r,fill:"#18223f",stroke:"#26315a","stroke-width":2},svg);
    for(var t=0;t<180;t+=22.5){
      var rr=t%45===0?10:5,ca=Math.cos(t*RAD),sa=Math.sin(t*RAD);
      [1,-1].forEach(function(s){el("line",{x1:cx+s*(r-rr)*ca,y1:cy-s*(r-rr)*sa,x2:cx+s*r*ca,y2:cy-s*r*sa,stroke:"#3a467a","stroke-width":1.5},svg);});
    }
    [0,1].forEach(function(i){
      var t=ang[d[0]+i]*RAD,ca=Math.cos(t),sa=Math.sin(t),L=r-14;
      var ln=el("line",{x1:cx-L*ca,y1:cy+L*sa,x2:cx+L*ca,y2:cy-L*sa,stroke:col[d[0]],"stroke-width":i?4:5,"stroke-linecap":"round"},svg);
      if(i){ln.setAttribute("stroke-dasharray","8 7");ln.setAttribute("opacity",".85");}
    });
    el("circle",{cx:cx,cy:cy,r:5,fill:"#e8ecff"},svg);
    var lab=el("text",{x:cx,y:182,fill:col[d[0]],"font-size":15,"font-weight":800,"text-anchor":"middle"},svg);
    lab.textContent=d[2];
  });
  var mid=el("text",{x:200,y:52,fill:"#a9b3dc","font-size":12,"text-anchor":"middle"},svg);mid.textContent="entangled";
  el("path",{d:"M176 70 Q200 60 224 70",fill:"none",stroke:"#c792ff","stroke-width":2,"stroke-dasharray":"3 4"},svg);
}
function drawQuantum(){
  ["a0","a1","b0","b1"].forEach(function(k){$(k).value=ang[k];$("o-"+k).textContent=fmtA(ang[k]);});
  drawDials();
  var h="";
  PAIRS.forEach(function(q){
    var p=pWin(q[0],q[1]);
    var d=Math.abs(ang["a"+q[0]]-ang["b"+q[1]]);if(d>90)d=180-d;
    h+='<div class="cell '+(p>=0.75?"w":"l")+'"><span class="k">Alice '+q[0]+', Bob '+q[1]+' · '+fmtA(d)+' apart</span><span class="v">'+(q[0]&q[1]?"differ ":"match ")+pct(p)+'</span></div>';
  });
  $("qtab").innerHTML=h;
  var t=qTotal();
  $("qpct").textContent=pct(t);$("qlive").textContent=pct(t);$("qlive").className=t>0.7501?"up":"";
  $("qwhy").textContent=t>0.7501?"above the 75% limit for ordinary rules":"average over the four kinds of round";
  $("qbar").style.width=(t*100).toFixed(2)+"%";
  $("qres").textContent="";clearDots($("qdots"));
}
["a0","a1","b0","b1"].forEach(function(k){
  $(k).addEventListener("input",function(){ang[k]=parseFloat(this.value);drawQuantum();});
});
function setAng(a0,a1,b0,b1){ang.a0=a0;ang.a1=a1;ang.b0=b0;ang.b1=b1;drawQuantum();}
$("qsame").addEventListener("click",function(){setAng(0,0,0,0);});
$("qbest").addEventListener("click",function(){setAng(0,45,22.5,157.5);});
$("qrand").addEventListener("click",function(){var r=function(){return Math.round(Math.random()*360)/2;};setAng(r(),r(),r(),r());});
$("qplay").addEventListener("click",function(){
  var res=[],bob={0:[0,0],1:[0,0]};
  for(var k=0;k<1000;k++){
    var x=coin(),y=coin(),a=coin(),b=Math.random()<pSame(x,y)?a:1-a;
    bob[x][0]++;if(b)bob[x][1]++;
    res.push({win:wins(x,y,a,b)});
  }
  var exp=qTotal();
  play($("qdots"),res,this,function(w){
    $("qres").innerHTML="Won <b>"+w+"</b> of 1,000 rounds ("+pct(w/1000)+"). The rule predicts "+pct(exp)+"; a run of 1,000 usually lands within ±"+pct(spread(1000))+" of that.";
    var p0=bob[0][1]/Math.max(1,bob[0][0]),p1=bob[1][1]/Math.max(1,bob[1][0]);
    $("sig").innerHTML="In your run, Bob answered 1 in <b>"+pct(p0)+"</b> of the rounds where Alice got 0, and in <b>"+pct(p1)+"</b> of the rounds where she got 1. Both are close to 50%, so Bob can't tell from his own answers what Alice was given.";
  });
});

drawClassical();
drawQuantum();
})();
