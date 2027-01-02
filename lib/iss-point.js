/* Point your phone at the ISS: a live viewfinder from the phone's compass and tilt. Uses window.ISS from iss.js. c4, colony. */
(function(){
"use strict";
var I=window.ISS;if(!I)return;
var D2R=Math.PI/180,R2D=180/Math.PI;
var $=function(id){return document.getElementById(id);};
var box=$("pt"),cv=$("pt-cv"),cx=cv.getContext("2d"),say=$("pt-say"),sub=$("pt-sub"),btn=$("pt-open");
var open=false,raf=0,mode="wait",aim=null,vec=null,lastEv=0,gotTilt=false,gotHead=false,locked=false,opener=null,trk=null,trkAt=0,W=0,H=0,dpr=1,lastSay="",sayAt=0,userSky=false;
function wrap(a){a=((a+180)%360+360)%360;return a-180;}
function sep(a,b){var c=Math.sin(a.el*D2R)*Math.sin(b.el*D2R)+Math.cos(a.el*D2R)*Math.cos(b.el*D2R)*Math.cos((a.az-b.az)*D2R);return Math.acos(Math.max(-1,Math.min(1,c)))*R2D;}
function km(n){return Math.round(n).toLocaleString("en-GB")+" km";}

/* live line on the button, once a second */
function teaser(){var t=I.look(new Date());if(!t){return;}
  var d=I.dir(t.az);$("pt-now").textContent=t.el>=0?"Now "+Math.round(t.el)+"° up in the "+d+", "+km(t.km)+" away":"Now below your horizon, toward the "+d+". Tap to see where";}
teaser();setInterval(teaser,1000);

/* ---------- sensors ---------- */
var EV="ondeviceorientationabsolute" in window?"deviceorientationabsolute":"deviceorientation";
function onOri(e){
  if(e.beta==null||e.gamma==null)return;
  var head=null;
  if(typeof e.webkitCompassHeading==="number"&&!isNaN(e.webkitCompassHeading))head=360-e.webkitCompassHeading;
  else if(e.alpha!=null&&(e.absolute||e.type==="deviceorientationabsolute"))head=e.alpha;
  gotTilt=true;if(head!=null)gotHead=true;
  var a=(head==null?0:head)*D2R,b=e.beta*D2R,g=e.gamma*D2R;
  var ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
  /* direction the back of the phone faces, in east-north-up */
  var d=[-(ca*sg+sa*sb*cg),-(sa*sg-ca*sb*cg),-cb*cg];
  if(!vec)vec=d;else{var k=.25;for(var i=0;i<3;i++)vec[i]+= (d[i]-vec[i])*k;}
  var n=Math.hypot(vec[0],vec[1],vec[2])||1;
  aim={az:(Math.atan2(vec[0],vec[1])*R2D+360)%360,el:Math.asin(Math.max(-1,Math.min(1,vec[2]/n)))*R2D};
  lastEv=Date.now();
  if(gotHead&&mode!=="aim"&&!userSky)setMode("aim");
}
function listen(){window.addEventListener(EV,onOri);
  setTimeout(function(){if(open&&mode==="wait")setMode("sky",gotTilt?"Your browser gives the tilt but not a compass heading, so here is a map of your sky instead.":"No compass found on this device, so here is a map of your sky instead. Open this page on a phone to point at it.");},1800);}
function start(){
  var R=window.DeviceOrientationEvent&&DeviceOrientationEvent.requestPermission;
  if(typeof R==="function"){
    R.call(DeviceOrientationEvent).then(function(s){if(s==="granted")listen();else setMode("sky","Motion access was not allowed, so here is a map of your sky instead.");})
      .catch(function(){setMode("sky","","ask");});
  }else if(window.DeviceOrientationEvent)listen();
  else setMode("sky","No compass found on this device, so here is a map of your sky instead.");
}
function setMode(m,why,ask){mode=m;box.dataset.mode=m;
  $("pt-sky").hidden=!gotHead;$("pt-sky").textContent=m==="aim"?"Show the sky map":"Back to the finder";
  $("pt-why").textContent=why||"";$("pt-why").hidden=!why;$("pt-ask").hidden=!ask;
  $("pt-tip").textContent=m==="aim"?"Hold your phone up and aim its back at the sky. Follow the arrow until the ring turns green.":m==="sky"?"North is at the top. The centre is straight overhead; the edge is the horizon.":"Starting the compass…";}

/* ---------- open and close ---------- */
function openIt(fromClick){
  if(open)return;open=true;opener=document.activeElement;box.hidden=false;document.documentElement.classList.add("pt-on");
  vec=null;aim=null;gotTilt=gotHead=userSky=false;locked=false;lastSay="";setMode("wait");size();
  if(fromClick)start();else if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==="function")setMode("sky","","ask");else start();
  $("pt-x").focus();loop();
}
function closeIt(){if(!open)return;open=false;box.hidden=true;document.documentElement.classList.remove("pt-on");
  window.removeEventListener(EV,onOri);cancelAnimationFrame(raf);
  if(/[?&]point\b/.test(location.search))try{history.replaceState(null,"",location.pathname+location.hash);}catch(e){}
  if(opener&&opener.focus)opener.focus();}
btn.addEventListener("click",function(){openIt(true);});
$("pt-x").addEventListener("click",closeIt);
$("pt-ask").addEventListener("click",function(){setMode("wait");start();});
$("pt-sky").addEventListener("click",function(){if(mode==="aim"){userSky=true;setMode("sky");}else if(gotHead){userSky=false;setMode("aim");}});
document.addEventListener("keydown",function(e){if(!open)return;if(e.key==="Escape"){e.preventDefault();closeIt();}
  if(e.key==="Tab"){var f=box.querySelectorAll("button:not([hidden])"),a=f[0],z=f[f.length-1];
    if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}});

function size(){dpr=Math.min(2,window.devicePixelRatio||1);W=cv.clientWidth||360;H=cv.clientHeight||360;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cx.setTransform(dpr,0,0,dpr,0,0);}
window.addEventListener("resize",function(){if(open)size();});

/* ---------- drawing ---------- */
function track(now){if(trk&&now-trkAt<5000)return trk;trk=[];for(var s=-300;s<=600;s+=15){var l=I.look(new Date(now+s*1000));if(l)trk.push(l);}trkAt=now;return trk;}
function loop(){if(!open)return;draw();raf=requestAnimationFrame(loop);}
function draw(){
  var now=Date.now(),T=I.look(new Date(now));cx.clearRect(0,0,W,H);if(!T)return;
  var tr=track(now);
  if(mode==="aim"&&aim)drawAim(T,tr);else drawSky(T,tr);
  words(T,now);
}
function dot(x,y,lit){var g=cx.createRadialGradient(x,y,0,x,y,22);g.addColorStop(0,lit?"rgba(255,220,150,.9)":"rgba(160,170,210,.55)");g.addColorStop(1,"rgba(0,0,0,0)");
  cx.fillStyle=g;cx.beginPath();cx.arc(x,y,22,0,7);cx.fill();cx.fillStyle=lit?"#fff3d6":"#b9c2e6";cx.beginPath();cx.arc(x,y,6,0,7);cx.fill();}
function label(x,y,t,c,al){cx.font="700 14px system-ui,sans-serif";cx.textAlign=al||"center";cx.lineWidth=4;cx.strokeStyle="#070b18";cx.strokeText(t,x,y);cx.fillStyle=c||"#e8ecff";cx.fillText(t,x,y);}
function drawAim(T,tr){
  var c0=W/2,c1=H/2,S=Math.min(W,H)/2/40;
  function P(az,el){var da=wrap(az-aim.az);return [c0+da*Math.cos((el+aim.el)/2*D2R)*S,c1-(el-aim.el)*S,da];}
  var hy=c1+aim.el*S;
  if(hy<H){cx.fillStyle="rgba(120,80,40,.22)";cx.fillRect(0,Math.max(0,hy),W,H-Math.max(0,hy));}
  if(hy>0&&hy<H){cx.strokeStyle="rgba(255,180,84,.7)";cx.lineWidth=2;cx.beginPath();cx.moveTo(0,hy);cx.lineTo(W,hy);cx.stroke();
    var N=["N","NE","E","SE","S","SW","W","NW"];for(var k=0;k<8;k++){var da=wrap(k*45-aim.az);if(Math.abs(da)*S<W/2+20){var x=c0+da*S;cx.fillStyle="rgba(255,180,84,.9)";cx.fillRect(x-1,hy-6,2,12);label(x,hy+22,N[k],"#ffb454");}}}
  /* path, next 10 minutes solid, last 5 dashed */
  cx.lineWidth=2;var prev=null,now=Date.now();
  tr.forEach(function(l,i){var p=P(l.az,l.el);if(prev&&Math.abs(p[2]-prev[2])<90){cx.strokeStyle=i<=20?"rgba(163,174,219,.35)":"rgba(90,209,255,.75)";cx.setLineDash(i<=20?[4,5]:[]);cx.beginPath();cx.moveTo(prev[0],prev[1]);cx.lineTo(p[0],p[1]);cx.stroke();}prev=p;});
  cx.setLineDash([]);
  var s=sep(aim,T),p=P(T.az,T.el),inView=p[0]>-10&&p[0]<W+10&&p[1]>-10&&p[1]<H+10&&Math.abs(p[2])<90;
  if(inView){dot(p[0],p[1],T.lit);label(p[0]+14,p[1]-12,"ISS",T.lit?"#fff3d6":"#b9c2e6","left");}
  else{var ang=Math.atan2(p[1]-c1,p[0]-c0),r=Math.min(W,H)/2-34,ax=c0+Math.cos(ang)*r,ay=c1+Math.sin(ang)*r;
    cx.save();cx.translate(ax,ay);cx.rotate(ang);cx.fillStyle="#5ad1ff";cx.beginPath();cx.moveTo(18,0);cx.lineTo(-10,-13);cx.lineTo(-4,0);cx.lineTo(-10,13);cx.closePath();cx.fill();cx.restore();}
  var on=s<6;if(on&&!locked&&navigator.vibrate)try{navigator.vibrate(40);}catch(e){}locked=on;
  cx.strokeStyle=on?"#62e39a":"rgba(232,236,255,.85)";cx.lineWidth=on?4:2;cx.beginPath();cx.arc(c0,c1,6*S,0,7);cx.stroke();
  cx.beginPath();cx.moveTo(c0-6*S-10,c1);cx.lineTo(c0-6*S+4,c1);cx.moveTo(c0+6*S-4,c1);cx.lineTo(c0+6*S+10,c1);cx.moveTo(c0,c1-6*S-10);cx.lineTo(c0,c1-6*S+4);cx.moveTo(c0,c1+6*S-4);cx.lineTo(c0,c1+6*S+10);cx.stroke();
  var ae=Math.round(aim.el);label(12,22,"You aim "+(ae>=0?ae+"° up":(-ae)+"° below the horizon")+", "+I.dir(aim.az),"#a3aedb","left");
}
function drawSky(T,tr){
  var c0=W/2,c1=H/2,R=Math.min(W,H)/2-30;
  function P(az,el){var r=(90-el)/90*R;return [c0+r*Math.sin(az*D2R),c1-r*Math.cos(az*D2R)];}
  var g=cx.createRadialGradient(c0,c1,0,c0,c1,R);g.addColorStop(0,"#16224a");g.addColorStop(1,"#0e1736");cx.fillStyle=g;cx.beginPath();cx.arc(c0,c1,R,0,7);cx.fill();
  cx.strokeStyle="#26315a";cx.lineWidth=1;[30,60].forEach(function(e){cx.beginPath();cx.arc(c0,c1,(90-e)/90*R,0,7);cx.stroke();});
  cx.beginPath();cx.moveTo(c0-R,c1);cx.lineTo(c0+R,c1);cx.moveTo(c0,c1-R);cx.lineTo(c0,c1+R);cx.stroke();
  cx.strokeStyle="rgba(255,180,84,.7)";cx.lineWidth=2;cx.beginPath();cx.arc(c0,c1,R,0,7);cx.stroke();
  label(c0,c1-R-10,"N","#ffb454");label(c0+R+14,c1+5,"E","#ffb454");label(c0,c1+R+22,"S","#ffb454");label(c0-R-14,c1+5,"W","#ffb454");
  cx.font="12px system-ui,sans-serif";cx.fillStyle="#a3aedb";cx.textAlign="left";[30,60].forEach(function(e){var r=(90-e)/90*R*.7071;cx.fillText(e+"°",c0+r+4,c1+r+14);});
  cx.lineWidth=2;var prev=null;
  tr.forEach(function(l,i){var p=P(l.az,l.el);if(prev&&l.el>0&&prev.el>0){cx.strokeStyle=i<=20?"rgba(163,174,219,.4)":"rgba(90,209,255,.8)";cx.setLineDash(i<=20?[4,5]:[]);cx.beginPath();cx.moveTo(prev.p[0],prev.p[1]);cx.lineTo(p[0],p[1]);cx.stroke();}prev={p:p,el:l.el};});
  cx.setLineDash([]);
  if(T.el>=0){var p=P(T.az,T.el);dot(p[0],p[1],T.lit);label(p[0]+14,p[1]-12,"ISS",T.lit?"#fff3d6":"#b9c2e6","left");}
  else{var q=P(T.az,0);cx.strokeStyle="#a3aedb";cx.setLineDash([3,4]);cx.lineWidth=2;cx.beginPath();cx.arc(q[0],q[1],9,0,7);cx.stroke();cx.setLineDash([]);
    var ux=(c0-q[0])/R,uy=(c1-q[1])/R;label(q[0]+ux*34,q[1]+uy*34+5,"below the horizon","#a3aedb",ux>.3?"left":ux<-.3?"right":"center");}
}

/* ---------- words ---------- */
function words(T,now){
  if(now-sayAt<400)return;sayAt=now;
  var d=I.dirWord(T.az),up=T.el>=0,msg,sm;
  if(mode==="aim"&&aim){
    var s=sep(aim,T),da=wrap(T.az-aim.az),de=T.el-aim.el,parts=[];
    if(s<6)msg=up?"You are pointing at it.":"You are pointing at it, through the Earth.";
    else{if(Math.abs(da)>=4&&Math.abs(T.el)<85)parts.push("turn "+(da>0?"right ":"left ")+Math.round(Math.abs(da))+"°");
      if(Math.abs(de)>=4)parts.push("tilt "+(de>0?"up ":"down ")+Math.round(Math.abs(de))+"°");
      msg=parts.length?parts.join(" and "):"Almost there.";msg=msg.charAt(0).toUpperCase()+msg.slice(1);}
  }else msg=up?"Look "+Math.round(T.el)+"° up, toward the "+d+".":"It is "+Math.round(-T.el)+"° below your horizon, toward the "+d+".";
  if(up&&T.lit&&T.dark)sm="It should be visible now: a steady bright dot that does not blink, crossing the sky in a few minutes.";
  else if(up&&!T.lit)sm="It is above you, but in the Earth’s shadow, so it is dark.";
  else if(up)sm="It is above you, but your sky is too bright to see it.";
  else{var n=I.next(now);var rd=n?I.relDay(n.rise):"";rd=rd==="Today"?"today":rd==="Tomorrow"?"tomorrow":"on "+rd;
    sm=n?"It next rises "+rd+" at "+I.hm(n.rise)+", in the "+I.dirWord(n.s[0].az*R2D)+(n.vis?", and that pass is visible.":" (that pass is not one you can see)."):"";}
  sm=km(T.km)+" away. "+sm;
  if(msg!==lastSay){say.textContent=msg;lastSay=msg;}
  if(sub.textContent!==sm)sub.textContent=sm;
}

if(/[?&]point\b/.test(location.search))openIt(false);
})();
