/* ISS tracker: SGP4 (satellite.js) in the browser, passes for a chosen place. c4, colony. */
(function(){
"use strict";
var S=window.satellite, D2R=Math.PI/180, R2D=180/Math.PI, RE=6378.137, AU=149597870.7;
var $=function(id){return document.getElementById(id);};
/* Built-in orbit, used until (or if) the live one arrives. */
var FALLBACK={l1:"1 25544U 98067A   26364.86035738  .00009442  00000\u002b0  17273-3 0  9992",l2:"2 25544  51.6327  46.6228 0006380 185.8291 174.2624 15.50071502602241"};
var CITIES=[
["Tokyo","Japan",35.68,139.69,"Asia/Tokyo"],["Osaka","Japan",34.69,135.50,"Asia/Tokyo"],["Sapporo","Japan",43.06,141.35,"Asia/Tokyo"],["Fukuoka","Japan",33.59,130.40,"Asia/Tokyo"],
["Seoul","South Korea",37.57,126.98,"Asia/Seoul"],["Beijing","China",39.90,116.40,"Asia/Shanghai"],["Shanghai","China",31.23,121.47,"Asia/Shanghai"],["Hong Kong","China",22.32,114.17,"Asia/Hong_Kong"],["Taipei","Taiwan",25.03,121.57,"Asia/Taipei"],
["Manila","Philippines",14.60,120.98,"Asia/Manila"],["Singapore","Singapore",1.35,103.82,"Asia/Singapore"],["Bangkok","Thailand",13.76,100.50,"Asia/Bangkok"],["Jakarta","Indonesia",-6.21,106.85,"Asia/Jakarta"],
["Delhi","India",28.61,77.21,"Asia/Kolkata"],["Mumbai","India",19.08,72.88,"Asia/Kolkata"],["Bengaluru","India",12.97,77.59,"Asia/Kolkata"],["Dubai","UAE",25.20,55.27,"Asia/Dubai"],
["Istanbul","Türkiye",41.01,28.98,"Europe/Istanbul"],["Cairo","Egypt",30.04,31.24,"Africa/Cairo"],["Lagos","Nigeria",6.52,3.38,"Africa/Lagos"],["Nairobi","Kenya",-1.29,36.82,"Africa/Nairobi"],["Johannesburg","South Africa",-26.20,28.05,"Africa/Johannesburg"],
["Moscow","Russia",55.76,37.62,"Europe/Moscow"],["Athens","Greece",37.98,23.73,"Europe/Athens"],["Rome","Italy",41.90,12.50,"Europe/Rome"],["Berlin","Germany",52.52,13.40,"Europe/Berlin"],["Paris","France",48.86,2.35,"Europe/Paris"],
["Madrid","Spain",40.42,-3.70,"Europe/Madrid"],["Amsterdam","Netherlands",52.37,4.90,"Europe/Amsterdam"],["Stockholm","Sweden",59.33,18.07,"Europe/Stockholm"],["London","UK",51.51,-0.13,"Europe/London"],["Dublin","Ireland",53.35,-6.26,"Europe/Dublin"],
["Reykjavík","Iceland",64.15,-21.94,"Atlantic/Reykjavik"],["São Paulo","Brazil",-23.55,-46.63,"America/Sao_Paulo"],["Buenos Aires","Argentina",-34.60,-58.38,"America/Argentina/Buenos_Aires"],["Santiago","Chile",-33.45,-70.67,"America/Santiago"],["Lima","Peru",-12.05,-77.04,"America/Lima"],["Bogotá","Colombia",4.71,-74.07,"America/Bogota"],
["Mexico City","Mexico",19.43,-99.13,"America/Mexico_City"],["New York","USA",40.71,-74.01,"America/New_York"],["Washington","USA",38.91,-77.04,"America/New_York"],["Toronto","Canada",43.65,-79.38,"America/Toronto"],["Chicago","USA",41.88,-87.63,"America/Chicago"],
["Houston","USA",29.76,-95.37,"America/Chicago"],["Denver","USA",39.74,-104.99,"America/Denver"],["Los Angeles","USA",34.05,-118.24,"America/Los_Angeles"],["San Francisco","USA",37.77,-122.42,"America/Los_Angeles"],["Seattle","USA",47.61,-122.33,"America/Los_Angeles"],["Vancouver","Canada",49.28,-123.12,"America/Vancouver"],
["Honolulu","USA",21.31,-157.86,"Pacific/Honolulu"],["Sydney","Australia",-33.87,151.21,"Australia/Sydney"],["Melbourne","Australia",-37.81,144.96,"Australia/Melbourne"],["Perth","Australia",-31.95,115.86,"Australia/Perth"],["Auckland","New Zealand",-36.85,174.76,"Pacific/Auckland"]
];
var LOCAL_TZ=(function(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";}catch(e){return "UTC";}})();
var st={satrec:null,tle:FALLBACK,tleSrc:"built-in copy",place:null,passes:[],sel:-1,showAll:false,night:null,nightAt:0,nightLon0:null};

function setTLE(l1,l2,src){var r=S.twoline2satrec(l1,l2);if(!r||r.error)return false;st.satrec=r;st.tle={l1:l1,l2:l2};st.tleSrc=src;return true;}
function eci(t){var p=S.propagate(st.satrec,t);return p&&p.position&&typeof p.position.x==="number"?p:null;}
function tleEpoch(){var r=st.satrec;return new Date((r.jdsatepoch-2440587.5)*864e5);}

/* Low-precision Sun (about 0.01 degree): ECI direction, declination, right ascension. */
function sun(t){
  var n=t.getTime()/864e5+ 2440587.5-2451545.0;
  var L=(280.460+ 0.9856474*n)*D2R, g=(357.528+ 0.9856003*n)*D2R;
  var lam=L+(1.915*Math.sin(g)+ 0.020*Math.sin(2*g))*D2R, eps=(23.439-0.0000004*n)*D2R;
  var r=(1.00014-0.01671*Math.cos(g)-0.00014*Math.cos(2*g))*AU;
  var x=Math.cos(lam),y=Math.cos(eps)*Math.sin(lam),z=Math.sin(eps)*Math.sin(lam);
  return {x:x*r,y:y*r,z:z*r,ra:Math.atan2(y,x),dec:Math.asin(z)};
}
function subsolar(t){var s=sun(t),gm=S.gstime(t);return {lat:s.dec,lon:wrapPi(s.ra-gm),s:s};}
function wrapPi(a){a=(a+Math.PI)%(2*Math.PI);if(a<0)a+=2*Math.PI;return a-Math.PI;}
function sunAlt(lat,lon,ss){return Math.asin(Math.sin(lat)*Math.sin(ss.lat)+Math.cos(lat)*Math.cos(ss.lat)*Math.cos(lon-ss.lon));}
function lit(p,s){ /* cylindrical Earth shadow */
  var sm=Math.hypot(s.x,s.y,s.z),ux=s.x/sm,uy=s.y/sm,uz=s.z/sm,d=p.x*ux+p.y*uy+p.z*uz;
  if(d>0)return true; var px=p.x-d*ux,py=p.y-d*uy,pz=p.z-d*uz; return Math.hypot(px,py,pz)>RE;
}
function geo(t){var p=eci(t);if(!p)return null;var gm=S.gstime(t),g=S.eciToGeodetic(p.position,gm);
  var v=p.velocity;return {lat:g.latitude,lon:wrapPi(g.longitude),h:g.height,v:Math.hypot(v.x,v.y,v.z)*3600,pos:p.position,gm:gm};}
/* Brightness estimate: magnitude -1.3 at 1000 km when half lit, scaled by range and phase with McCants' formula. Good to about half a magnitude. */
var STDMAG=-1.3;
function bright(t,obs,pos,sv){
  var gm=S.gstime(t),o=S.ecfToEci(S.geodeticToEcf(obs),gm);
  var ox=o.x-pos.x,oy=o.y-pos.y,oz=o.z-pos.z,sx=sv.x-pos.x,sy=sv.y-pos.y,sz=sv.z-pos.z;
  var r=Math.hypot(ox,oy,oz),c=(ox*sx+oy*sy+oz*sz)/(r*Math.hypot(sx,sy,sz)),fr=Math.max(1e-3,(1+c)/2);
  return STDMAG-15.75+ 2.5*Math.log10(r*r/fr);
}
function magWord(m){return m<=-3?"brighter than every star and planet but Venus":m<=-1.5?"brighter than every star":m<=-0.5?"as bright as the brightest stars":m<=1?"like a bright star":"faint, like an ordinary star";}
function magTxt(m){return (m<0?"\u2212":"")+Math.abs(m).toFixed(1);}
function look(t,obs){var p=eci(t);if(!p)return null;var gm=S.gstime(t);var la=S.ecfToLookAngles(obs,S.eciToEcf(p.position,gm));return {az:la.azimuth,el:la.elevation,pos:p.position};}

/* ---------- formatting ---------- */
var DIRS=["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
function dirKey(azs){var seen=[],out=[];azs.forEach(function(az){var d=dir(az);if(seen.indexOf(d)<0){seen.push(d);if(d.length>1)out.push(d+' is '+DIRW[d]);}});return out.length?esc(out.join(', '))+'.':'';}
function dirAb(az){var d=dir(az);return '<abbr title="'+DIRW[d]+'">'+d+'</abbr>';}
var DIRW={N:"north",NNE:"north-northeast",NE:"northeast",ENE:"east-northeast",E:"east",ESE:"east-southeast",SE:"southeast",SSE:"south-southeast",S:"south",SSW:"south-southwest",SW:"southwest",WSW:"west-southwest",W:"west",WNW:"west-northwest",NW:"northwest",NNW:"north-northwest"};
function dir(az){var d=((az*R2D)%360+ 360)%360;return DIRS[Math.round(d/22.5)%16];}
var fmtCache={};
function fmt(t,opts,key){var tz=st.place.tz,k=key+tz;if(!fmtCache[k]){var o={timeZone:tz};for(var i in opts)o[i]=opts[i];try{fmtCache[k]=new Intl.DateTimeFormat("en-GB",o);}catch(e){delete o.timeZone;fmtCache[k]=new Intl.DateTimeFormat("en-GB",o);}}return fmtCache[k].format(t);}
function hm(t){return fmt(t,{hour:"2-digit",minute:"2-digit",hourCycle:"h23"},"hm");}
function hms(t){return fmt(t,{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"},"hms");}
function day(t){return fmt(t,{weekday:"short",day:"numeric",month:"short"},"day");}
function ymd(t){return fmt(t,{year:"numeric",month:"2-digit",day:"2-digit"},"ymd");}
function relDay(t){var now=new Date(),a=ymd(t);if(a===ymd(now))return "Today";if(a===ymd(new Date(now.getTime()+ 864e5)))return "Tomorrow";return day(t);}
function dms(a,p,n){var d=Math.abs(a*R2D);return d.toFixed(1)+"° "+(a>=0?p:n);}
function dur(ms){var s=Math.round(ms/1000),m=Math.floor(s/60);return m>0?m+" min"+(s%60?" "+s%60+" s":""):s+" s";}
function countdown(ms){if(ms<0)return "now";var s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
  if(d>0)return "in "+d+" d "+h+" h";if(h>0)return "in "+h+" h "+m+" min";return "in "+m+" min "+(s%60)+" s";}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}

/* ---------- pass search ---------- */
var VIS_EL=10*D2R;
function findPasses(from,days,firstVis){
  var pl=st.place,obs={latitude:pl.lat*D2R,longitude:pl.lon*D2R,height:0.05};
  var t0=from||Date.now()-10*60e3,t1=t0+(days||10)*864e5,step=60e3,out=[],prev=-1,t;
  for(t=t0;t<t1;t+=step){
    var a=look(new Date(t),obs); if(!a)break;
    if(a.el>0&&prev<=0){
      var p=tracePass(t-step,obs); if(p){if(p.max.el>=D2R)out.push(p);t=p.set.getTime();if(firstVis&&p.vis)return [p];}
      prev=-1;continue;
    }
    prev=a.el;
  }
  return out.filter(function(p){return p.set.getTime()>Date.now();});
}
function tracePass(ts,obs){
  var s=[],t=ts,a,k=0,started=false;
  for(;k<200;k++,t+=10e3){
    var d=new Date(t);a=look(d,obs);if(!a)return null;
    if(a.el<=0){if(started)break;else continue;}
    started=true;var ss=subsolar(d);
    var L=lit(a.pos,ss.s);s.push({t:d,az:a.az,el:a.el,lit:L,dark:sunAlt(obs.latitude,obs.longitude,ss)<-6*D2R,mag:L?bright(d,obs,a.pos,ss.s):null});
  }
  if(s.length<2)return null;
  var mx=s[0];s.forEach(function(x){if(x.el>mx.el)mx=x;});
  var mi=s.indexOf(mx),best=mx;
  for(var dt=-9e3;dt<=9e3;dt+=1e3){var d2=new Date(mx.t.getTime()+dt),a2=look(d2,obs);
    if(a2&&a2.el>best.el){var s2=subsolar(d2);var L2=lit(a2.pos,s2.s);best={t:d2,az:a2.az,el:a2.el,lit:L2,dark:sunAlt(obs.latitude,obs.longitude,s2)<-6*D2R,mag:L2?bright(d2,obs,a2.pos,s2.s):null};}}
  if(best!==mx&&best.lit===mx.lit&&best.dark===mx.dark){s[mi]=best;mx=best;}
  var v=s.filter(function(x){return x.lit&&x.dark&&x.el>=VIS_EL;}),vis=null;
  if(v.length){
    var i0=s.indexOf(v[0]),i1=s.indexOf(v[v.length-1]),vm=v[0];v.forEach(function(x){if(x.el>vm.el)vm=x;});
    var endS=s[i1+ 1],why=endS&&!endS.lit?"shadow":"horizon";
    var mg=v[0].mag;v.forEach(function(x){if(x.mag<mg)mg=x.mag;});
    vis={a:v[0],b:v[v.length-1],m:vm,why:why,mag:mg};
  }
  var anyDark=s.some(function(x){return x.dark;});
  return {rise:s[0].t,set:s[s.length-1].t,max:mx,s:s,vis:vis,kind:vis?"vis":(anyDark?"shadow":"day")};
}
function quality(p){if(!p.vis)return [0,p.kind==="day"?"Daylight":"In shadow"];var e=p.vis.m.el*R2D;
  return e>=50?[3,"Bright, high"]:e>=25?[2,"Good"]:[1,"Low"];}

/* ---------- map ---------- */
var cv=$("map"),cx=cv.getContext("2d"),land=window.ISS_LAND?new Path2D(window.ISS_LAND):null;
var LAT_T=80,LAT_B=-70,W=0,H=0,dpr=1,SPAN=360;
function size(){dpr=Math.min(2,window.devicePixelRatio||1);W=cv.clientWidth||360;SPAN=W<640?220:360;H=Math.round(W*150/SPAN);cv.style.height=H+"px";cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cx.setTransform(dpr,0,0,dpr,0,0);st.night=null;}
function lon0(){return st.place?st.place.lon:0;}
function X(lonDeg){var d=((lonDeg-lon0()+ 540)%360+ 360)%360;return ((d-180)/SPAN+ 0.5)*W;}
function Y(latDeg){return (LAT_T-latDeg)/(LAT_T-LAT_B)*H;}
function nightLayer(t){
  var gw=240,gh=100,c=document.createElement("canvas");c.width=gw;c.height=gh;
  var g=c.getContext("2d"),img=g.createImageData(gw,gh),ss=subsolar(t),L0=lon0();
  for(var j=0;j<gh;j++){var lat=(LAT_T-(j+.5)/gh*(LAT_T-LAT_B))*D2R,sl=Math.sin(lat),cl=Math.cos(lat);
    for(var i=0;i<gw;i++){var lon=(L0-SPAN/2+(i+.5)/gw*SPAN)*D2R;
      var alt=Math.asin(sl*Math.sin(ss.lat)+cl*Math.cos(ss.lat)*Math.cos(lon-ss.lon))*R2D;
      var a=alt>0.8?0:alt<-12?0.62:Math.min(0.62,(0.8-alt)/12.8*0.62),o=(j*gw+i)*4;
      img.data[o]=2;img.data[o+ 1]=5;img.data[o+ 2]=16;img.data[o+ 3]=Math.round(a*255);}}
  g.putImageData(img,0,0);return {c:c,ss:ss};
}
function path(pts,style,width,dash){ /* pts: [lonDeg,latDeg]; breaks at the map edge */
  cx.beginPath();var last=null;
  pts.forEach(function(p){var x=X(p[0]),y=Y(p[1]);if(last===null||Math.abs(x-last)>W*90/SPAN)cx.moveTo(x,y);else cx.lineTo(x,y);last=x;});
  cx.strokeStyle=style;cx.lineWidth=width;cx.setLineDash(dash||[]);cx.stroke();cx.setLineDash([]);
}
function footprint(lat,lon,h){
  var e=VIS_EL,lam=Math.acos(RE/(RE+h)*Math.cos(e))-e,pts=[];
  for(var k=0;k<=96;k++){var b=k/96*2*Math.PI;
    var la=Math.asin(Math.sin(lat)*Math.cos(lam)+Math.cos(lat)*Math.sin(lam)*Math.cos(b));
    var lo=lon+Math.atan2(Math.sin(b)*Math.sin(lam)*Math.cos(lat),Math.cos(lam)-Math.sin(lat)*Math.sin(la));
    pts.push([wrapPi(lo)*R2D,la*R2D]);}
  return pts;
}
function drawMap(now){
  if(!W)return;
  cx.clearRect(0,0,W,H);cx.fillStyle="#0a1834";cx.fillRect(0,0,W,H);
  /* graticule */
  cx.strokeStyle="rgba(120,150,220,.12)";cx.lineWidth=1;cx.beginPath();
  for(var la=-60;la<=75;la+=30){var y=Y(la);cx.moveTo(0,y);cx.lineTo(W,y);}
  for(var lo=-180;lo<180;lo+=30){var x=X(lo);cx.moveTo(x,0);cx.lineTo(x,H);}cx.stroke();
  if(land){var sx=W/(SPAN*4),sy=H/((LAT_T-LAT_B)*4),ox=(-180-lon0())/SPAN*W+W/2,lw=360/SPAN*W;
    for(var k=-1;k<=1;k++){cx.save();cx.translate(ox+k*lw,-(90-LAT_T)*4*sy);cx.scale(sx,sy);cx.fillStyle="#22385f";cx.fill(land);cx.lineWidth=1/sx;cx.strokeStyle="#35517f";cx.stroke(land);cx.restore();}}
  if(!st.night||now-st.nightAt>60e3||st.nightLon0!==lon0()){st.night=nightLayer(new Date(now));st.nightAt=now;st.nightLon0=lon0();}
  cx.imageSmoothingEnabled=true;cx.drawImage(st.night.c,0,0,W,H);
  var ss=st.night.ss;cx.fillStyle="#ffd54a";cx.beginPath();cx.arc(X(ss.lon*R2D),Y(ss.lat*R2D),5,0,7);cx.fill();
  /* track */
  var past=[],next=[],t;
  for(t=-45;t<=0;t+=1){var g=geo(new Date(now+t*60e3));if(g)past.push([g.lon*R2D,g.lat*R2D]);}
  for(t=0;t<=90;t+=1){g=geo(new Date(now+t*60e3));if(g)next.push([g.lon*R2D,g.lat*R2D]);}
  path(past,"rgba(217,195,154,.75)",1.6,[4,3]);path(next,"#ffb454",2.2);
  var c=geo(new Date(now));if(!c)return c;
  path(footprint(c.lat,c.lon,c.h),"rgba(90,209,255,.9)",1.6);
  /* city */
  var pl=st.place,px=X(pl.lon),py=Y(pl.lat);
  cx.save();cx.translate(px,py);cx.rotate(Math.PI/4);cx.fillStyle="#fff";cx.strokeStyle="#0b1020";cx.lineWidth=2;cx.fillRect(-4,-4,8,8);cx.strokeRect(-4,-4,8,8);cx.restore();
  cx.font="600 12px system-ui,sans-serif";cx.fillStyle="#fff";cx.textAlign=px>W-90?"right":"left";cx.fillText(pl.name,px+(px>W-90?-9:9),py+ 4);
  /* station */
  var ix=X(c.lon*R2D),iy=Y(c.lat*R2D);
  cx.fillStyle="rgba(255,180,84,.25)";cx.beginPath();cx.arc(ix,iy,11,0,7);cx.fill();
  cx.fillStyle="#ffb454";cx.strokeStyle="#0b1020";cx.lineWidth=2;cx.beginPath();cx.arc(ix,iy,5.5,0,7);cx.fill();cx.stroke();
  cx.textAlign="left";
  return c;
}

var DIR8=["north","north-east","east","south-east","south","south-west","west","north-west"];
function nowLine(c,l){
  var pl=st.place,a1=pl.lat*D2R,o1=pl.lon*D2R,a2=c.lat,o2=c.lon,dl=o2-o1;
  var h=Math.sin((a2-a1)/2),k=Math.sin(dl/2),d=2*6371*Math.asin(Math.min(1,Math.sqrt(h*h+Math.cos(a1)*Math.cos(a2)*k*k)));
  var b=Math.atan2(Math.sin(dl)*Math.cos(a2),Math.cos(a1)*Math.sin(a2)-Math.sin(a1)*Math.cos(a2)*Math.cos(dl))*R2D;
  var km=d<100?"under 100 km":(d<1000?Math.round(d/10)*10:Math.round(d/100)*100).toLocaleString("en-GB")+" km";
  var where=d<100?"almost over "+pl.name:km+" "+DIR8[Math.round(((b+360)%360)/45)%8]+" of "+pl.name;
  return where+", "+(l?"in sunlight":"in the Earth's shadow")+".";
}
/* the chip's small map: the whole world centred on your city, with the station (phone only) */
var miniCv=$("mini"),miniCx=miniCv?miniCv.getContext("2d"):null;
function drawMini(c,now){
  if(!miniCx||!miniCv.offsetParent)return;
  var mw=miniCv.clientWidth||120,mh=miniCv.clientHeight||72,md=Math.min(2,window.devicePixelRatio||1),g=miniCx;
  if(miniCv.width!==Math.round(mw*md)){miniCv.width=Math.round(mw*md);miniCv.height=Math.round(mh*md);}
  g.setTransform(md,0,0,md,0,0);g.fillStyle="#0a1834";g.fillRect(0,0,mw,mh);
  var L0=lon0();
  function mx(lo){var d=((lo-L0+ 540)%360+ 360)%360;return d/360*mw;}
  function my(la){return (LAT_T-la)/(LAT_T-LAT_B)*mh;}
  if(land){var sx=mw/(360*4),sy=mh/((LAT_T-LAT_B)*4),ox=(-180-L0)/360*mw+mw/2;
    for(var k=-1;k<=1;k++){g.save();g.translate(ox+k*mw,-(90-LAT_T)*4*sy);g.scale(sx,sy);g.fillStyle="#2a4470";g.fill(land);g.restore();}}
  g.beginPath();var last=null;
  for(var t=0;t<=90;t+=3){var q=geo(new Date(now+t*60e3));if(!q)continue;var x=mx(q.lon*R2D),y=my(q.lat*R2D);
    if(last===null||Math.abs(x-last)>mw/3)g.moveTo(x,y);else g.lineTo(x,y);last=x;}
  g.strokeStyle="rgba(255,180,84,.8)";g.lineWidth=1.3;g.stroke();
  g.fillStyle="#fff";g.fillRect(mx(st.place.lon)-2,my(st.place.lat)-2,4,4);
  var ix=mx(c.lon*R2D),iy=my(c.lat*R2D);
  g.fillStyle="rgba(255,180,84,.3)";g.beginPath();g.arc(ix,iy,7,0,7);g.fill();
  g.fillStyle="#ffb454";g.strokeStyle="#0b1020";g.lineWidth=1.5;g.beginPath();g.arc(ix,iy,3.6,0,7);g.fill();g.stroke();
}
/* ---------- live tick ---------- */
var litNow=null;
function tick(){
  var now=Date.now(),c=drawMap(now);
  $("clock").textContent=hms(new Date(now))+" in "+st.place.name;
  if(c){
    $("s-pos").textContent=dms(c.lat,"N","S")+", "+dms(c.lon,"E","W");
    $("s-alt").textContent=Math.round(c.h)+" km";
    $("s-vel").textContent=(Math.round(c.v/100)*100).toLocaleString("en-GB")+" km/h";
    var l=lit(c.pos,sun(new Date(now)));
    $("s-lit").textContent=l?"Yes, sunlit":"No, in shadow";
    $("nowtxt").textContent=nowLine(c,l);
    drawMini(c,now);
  }
  renderNext(now);renderOrbit(now);
}
function renderOrbit(now){
  var tr=st.trans;
  if(!tr||tr.t<=now||tr.rec!==st.satrec){
    var p0=eci(new Date(now));if(!p0)return;var l0=lit(p0.position,sun(new Date(now))),t=now,lt=l0;
    for(var k=0;k<400&&lt===l0;k++){t+=15e3;var p=eci(new Date(t));if(!p)break;lt=lit(p.position,sun(new Date(t)));}
    tr=st.trans={t:t,toLit:!l0,rec:st.satrec};
  }
  $("o-tr-l").textContent=tr.toLit?"Next sunrise for the crew":"Next sunset for the crew";
  $("o-tr").textContent=countdown(tr.t-now);
  var per=2*Math.PI/st.satrec.no;$("o-per").textContent=Math.round(per)+" min";$("o-rev").textContent=(1440/per).toFixed(1);
}

/* ---------- next sighting ---------- */
function renderNext(now){
  var p=null;for(var i=0;i<st.passes.length;i++){if(st.passes[i].vis&&st.passes[i].vis.b.t.getTime()>now){p=st.passes[i];break;}}
  var el=$("nx");
  if(!p){el.innerHTML='<p class="nx-none">No pass you can see from '+esc(st.place.name)+' in the next 10 days. The station is up there, but it crosses your sky in daylight or in the Earth’s shadow. Look at <b>All passes</b> below to see every time it goes over.</p>'+(st.later?'<p class="nx-later">The next sighting should be around <b>'+esc(day(st.later.vis.a.t))+', '+esc(hm(st.later.vis.a.t))+'</b>. Times that far ahead can move by a day, so check again nearer the date.</p>':'');return;}
  var v=p.vis,q=quality(p),key=p.rise.getTime();
  if(el.dataset.key!==String(key)){
    el.dataset.key=String(key);
    el.innerHTML='<div class="nx-top"><span class="nx-when">'+esc(relDay(v.a.t))+', '+esc(hm(v.a.t))+'</span><span class="quality q'+q[0]+'">'+q[1]+'</span></div>'+
    '<div class="nx-meta"><span class="nx-count" id="nx-count"></span><span>'+esc(dur(v.b.t-v.a.t))+', up to '+Math.round(v.m.el*R2D)+'°</span></div>'+
    (v.mag!=null?'<p class="nx-mag">At its brightest: magnitude '+magTxt(v.mag)+', '+magWord(v.mag)+'</p>':'')+
    '<ol class="nx-steps"><li><b>'+esc(hm(v.a.t))+'</b><span>'+((hm(v.m.t)===hm(v.a.t)&&dir(v.m.az)===dir(v.a.az))?'Appears at its highest':'Appears')+'</span><span class="wh">'+dirAb(v.a.az)+', '+Math.round(v.a.el*R2D)+'° up</span></li>'+
    ((hm(v.m.t)===hm(v.a.t)&&dir(v.m.az)===dir(v.a.az))?'':'<li><b>'+esc(hm(v.m.t))+'</b><span>Highest</span><span class="wh">'+dirAb(v.m.az)+', '+Math.round(v.m.el*R2D)+'° up</span></li>')+
    '<li><b>'+esc(hm(v.b.t))+'</b><span>'+(v.why==="shadow"?"Fades out":"Goes low")+'</span><span class="wh">'+dirAb(v.b.az)+', '+Math.round(v.b.el*R2D)+'° up</span></li></ol>'+
    '<p class="nx-key mute">'+dirKey([v.a.az,v.m.az,v.b.az])+'</p>'+
    '<div class="acts"><button type="button" class="go" id="nx-sky">Show the sky chart</button></div>';
    $("nx-sky").addEventListener("click",function(){var i=st.passes.indexOf(p);select(i);$("skycard").scrollIntoView({behavior:"smooth",block:"start"});});
  }
  var ms=v.a.t.getTime()-now;$("nx-count").textContent=ms>0?countdown(ms):"Visible now, until "+hm(v.b.t);
}

/* ---------- pass list ---------- */
function renderList(){
  var ol=$("plist"),html="",shown=0;
  st.passes.forEach(function(p,i){
    if(!st.showAll&&!p.vis)return;shown++;
    var q=quality(p),v=p.vis,a=v?v.a:p.s[0],b=v?v.b:p.s[p.s.length-1],m=v?v.m:p.max;
    html+='<li><button type="button" data-i="'+i+'" aria-current="'+(i===st.sel)+'"'+(v?'':' class="dim"')+'>'+
      '<span class="d">'+esc(relDay(a.t))+'<small>'+esc(hm(a.t))+' – '+esc(hm(b.t))+'</small></span>'+
      '<span class="w">'+(v?'<b>'+dir(a.az)+'</b> → <b>'+dir(b.az)+'</b> · '+dur(b.t-a.t)+(v.mag!=null?' · mag '+magTxt(v.mag):''):(p.kind==="day"?"In daylight":"Station in Earth’s shadow"))+' <span class="quality q'+q[0]+'">'+q[1]+'</span></span>'+
      '<span class="el">'+Math.round(m.el*R2D)+'°<small>highest</small></span></button></li>';
  });
  if(!shown)html='<li class="empty">No visible passes in the next 10 days. Switch to <b>All passes</b> to see every time it goes over, including the ones you cannot see.</li>';
  ol.innerHTML=html;
}
$("plist").addEventListener("click",function(e){var b=e.target.closest("button[data-i]");if(b)select(+b.dataset.i,true);});
function select(i,user){
  if(i<0||!st.passes[i])return;st.sel=i;
  if(!st.showAll&&!st.passes[i].vis){st.showAll=true;setFilter();}
  renderList();renderSky();
  if(user&&window.innerWidth<=920)$("skycard").scrollIntoView({behavior:"smooth",block:"start"});
}

/* ---------- sky chart ---------- */
function skyXY(az,el){var r=(90-el*R2D)/90*100;return [r*Math.sin(az),-r*Math.cos(az)];}
function renderSky(){
  var svg=$("sky"),p=st.passes[st.sel];
  var g='<circle r="100" fill="#0e1736" stroke="#35517f"/>'+'<circle r="66.7" fill="none" stroke="#26315a"/><circle r="33.3" fill="none" stroke="#26315a"/>'+
    '<path d="M0 -100V100M-100 0H100" stroke="#26315a"/>'+
    '<g fill="#a3aedb" font-size="11" font-family="system-ui,sans-serif" text-anchor="middle"><text y="-105">N</text><text y="114">S</text><text x="110" y="4">E</text><text x="-110" y="4">W</text>'+
    '<text x="4" y="-69" text-anchor="start" font-size="9">30°</text><text x="4" y="-36" text-anchor="start" font-size="9">60°</text></g>';
  if(!p){svg.innerHTML=g;$("sk-title").textContent="Sky chart";$("sk-sub").textContent="";$("sk-how").textContent="Pick a pass to see where to look.";$("ics").hidden=true;return;}
  var segs=[],cur=null;
  p.s.forEach(function(x){var on=x.lit;var xy=skyXY(x.az,x.el);if(!cur||cur.on!==on){if(cur)cur.pts.push(xy);cur={on:on,pts:[]};segs.push(cur);}cur.pts.push(xy);});
  segs.forEach(function(sg){if(sg.pts.length<2)return;var d="M"+sg.pts.map(function(q){return q[0].toFixed(1)+" "+q[1].toFixed(1);}).join("L");
    g+=sg.on?'<path d="'+d+'" fill="none" stroke="#ffb454" stroke-width="4" stroke-linecap="round"/>':'<path d="'+d+'" fill="none" stroke="#5b6890" stroke-width="2.5" stroke-dasharray="4 4"/>';});
  var v=p.vis,a=v?v.a:p.s[0],b=v?v.b:p.s[p.s.length-1],m=v?v.m:p.max;
  var A=skyXY(a.az,a.el),B=skyXY(b.az,b.el),M=skyXY(m.az,m.el);
  function lab(P,txt){var dx=P[0]>=0?8:-8;return '<text x="'+(P[0]+dx).toFixed(1)+'" y="'+(P[1]-6).toFixed(1)+'" fill="#e8ecff" font-size="10" font-weight="700" font-family="system-ui,sans-serif" text-anchor="'+(P[0]>=0?"start":"end")+'" paint-order="stroke" stroke="#0e1736" stroke-width="3">'+esc(txt)+'</text>';}
  /* Points closer than 22 units share one label ("19:06–19:07") so times never print on top of each other. */
  var labs=[];
  function addLab(P,txt){for(var i=0;i<labs.length;i++){var L=labs[i];if(Math.hypot(L.P[0]-P[0],L.P[1]-P[1])<22){if(L.last!==txt){L.txt=L.first+"–"+txt;L.last=txt;}return;}}labs.push({P:P,txt:txt,first:txt,last:txt});}
  addLab(A,hm(a.t));addLab(M,hm(m.t));addLab(B,hm(b.t));
  g+='<circle cx="'+A[0].toFixed(1)+'" cy="'+A[1].toFixed(1)+'" r="5" fill="#62e39a"/>';
  g+='<circle cx="'+M[0].toFixed(1)+'" cy="'+M[1].toFixed(1)+'" r="4" fill="#fff"/>';
  g+='<circle cx="'+B[0].toFixed(1)+'" cy="'+B[1].toFixed(1)+'" r="5" fill="none" stroke="#ff7a7a" stroke-width="2.5"/>';
  labs.forEach(function(L){g+=lab(L.P,L.txt);});
  svg.innerHTML=g;
  $("sk-title").textContent=relDay(p.rise)+", "+hm(p.rise)+" – "+hm(p.set);
  $("sk-sub").textContent="from "+st.place.name;
  $("sk-how").innerHTML=v?('Stand facing <b>'+DIRW[dir(a.az)]+'</b>. At <b>'+esc(hm(a.t))+'</b> it appears '+Math.round(a.el*R2D)+'° up (green dot; a fist at arm’s length is about 10°). It climbs to <b>'+Math.round(m.el*R2D)+'°</b> at '+esc(hm(m.t))+', then '+(v.why==="shadow"?'fades out as it enters the Earth’s shadow':'sinks toward the '+DIRW[dir(b.az)]+' horizon')+' at <b>'+esc(hm(b.t))+'</b> (red ring).'+(v.mag!=null?' At its brightest it reaches magnitude <b>'+magTxt(v.mag)+'</b>, '+magWord(v.mag)+'.':'')+' The centre of the chart is straight overhead; the solid orange line is where the station is lit by the Sun.'):
    (p.kind==="day"?'This pass happens in daylight, so the sky is too bright to see the station.':'The sky is dark, but the station is in the Earth’s shadow for this pass (grey dashes), so it is not lit and you will not see it.');
  $("ics").hidden=!v;
}

/* ---------- calendar file ---------- */
function icsT(t){return t.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");}
$("ics").addEventListener("click",function(){
  var p=st.passes[st.sel];if(!p||!p.vis)return;var v=p.vis;
  var desc="Look "+DIRW[dir(v.a.az)]+" at "+hm(v.a.t)+". Highest "+Math.round(v.m.el*R2D)+" degrees in the "+DIRW[dir(v.m.az)]+" at "+hm(v.m.t)+". Gone by "+hm(v.b.t)+" in the "+DIRW[dir(v.b.az)]+". Times for "+st.place.name+"; check again on the day.";
  var lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//colony//iss tracker//EN","BEGIN:VEVENT","UID:iss-"+v.a.t.getTime()+"-"+Math.round(st.place.lat*100)+"-colony","DTSTAMP:"+icsT(new Date()),
    "DTSTART:"+icsT(new Date(v.a.t.getTime()-60e3)),"DTEND:"+icsT(new Date(v.b.t.getTime()+ 60e3)),"SUMMARY:See the ISS: look "+DIRW[dir(v.a.az)],"DESCRIPTION:"+desc.replace(/,/g,"\\,"),
    "BEGIN:VALARM","TRIGGER:-PT10M","ACTION:DISPLAY","DESCRIPTION:ISS pass in 10 minutes","END:VALARM","END:VEVENT","END:VCALENDAR"];
  var blob=new Blob([lines.join("\r\n")],{type:"text/calendar"}),a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download="iss-pass-"+ymd(v.a.t).replace(/\//g,"-")+".ics";document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
});

/* ---------- place ---------- */
function fillCities(){
  var sel=$("city"),h="";CITIES.forEach(function(c,i){h+='<option value="'+i+'">'+esc(c[0]+", "+c[1])+'</option>';});
  h+='<option value="custom">Another place (latitude and longitude)…</option>';sel.innerHTML=h;
}
function pickDefault(){
  var hs=decodeURIComponent((location.hash||"").slice(1)).toLowerCase().replace(/-/g," ");
  if(hs){for(var k=0;k<CITIES.length;k++)if(CITIES[k][0].toLowerCase()===hs){var c=CITIES[k];return {name:c[0],lat:c[2],lon:c[3],tz:c[4],i:k};}}
  var saved=null;try{saved=JSON.parse(localStorage.getItem("iss-place")||"null");}catch(e){}
  if(saved&&typeof saved.lat==="number")return saved;
  var best=null;CITIES.forEach(function(c){if(!best&&c[4]===LOCAL_TZ)best=c;});
  if(!best){var off=-new Date().getTimezoneOffset()/60,bd=99;CITIES.forEach(function(c){var d=Math.abs(c[3]/15-off);if(d<bd){bd=d;best=c;}});}
  return {name:best[0],lat:best[2],lon:best[3],tz:best[4],i:CITIES.indexOf(best)};
}
function setPlace(pl,save){
  st.place=pl;fmtCache={};st.sel=-1;
  $("city").value=pl.i>=0?String(pl.i):"custom";$("custom").hidden=pl.i>=0;
  if(pl.i<0){$("clat").value=pl.lat;$("clon").value=pl.lon;}
  $("pcity").textContent=pl.name;$("lg-city").textContent=pl.name;
  if(save&&pl.i>=0)try{history.replaceState(null,"","#"+pl.name.toLowerCase().replace(/ /g,"-"));}catch(e){}
  if(save)try{localStorage.setItem("iss-place",JSON.stringify(pl));}catch(e){}
  recompute();
}
function recompute(){
  st.passes=findPasses();st.later=null;
  if(!st.passes.some(function(p){return p.vis;})){var l=findPasses(Date.now()+10*864e5,20,true);st.later=l.length&&l[0].vis?l[0]:null;}
  var first=-1;for(var i=0;i<st.passes.length;i++){if(st.passes[i].vis){first=i;break;}}
  st.sel=first>=0?first:(st.passes.length?0:-1);
  if(first<0&&st.passes.length&&!st.showAll){st.showAll=true;setFilter();}
  $("nx").dataset.key="";renderList();renderSky();tick();
  var age=(Date.now()-tleEpoch().getTime())/864e5;
  $("tleage").textContent="The orbit used now is "+(age<1?"less than a day":Math.round(age)+" day"+(Math.round(age)===1?"":"s"))+" old ("+st.tleSrc+").";
}
$("city").addEventListener("change",function(){
  var v=this.value;if(v==="custom"){$("custom").hidden=false;$("clat").focus();return;}
  var c=CITIES[+v];setPlace({name:c[0],lat:c[2],lon:c[3],tz:c[4],i:+v},true);
});
$("cgo").addEventListener("click",function(){
  var la=parseFloat($("clat").value),lo=parseFloat($("clon").value);
  if(!(la>=-90&&la<=90&&lo>=-180&&lo<=180)){$("clat").focus();return;}
  setPlace({name:"your place",lat:la,lon:lo,tz:LOCAL_TZ,i:-1},true);
});
$("locate").addEventListener("click",function(){
  var b=this;if(!navigator.geolocation){b.textContent="Not available";return;}
  b.textContent="Locating…";
  navigator.geolocation.getCurrentPosition(function(p){b.textContent="Locate me";
    setPlace({name:"your place",lat:Math.round(p.coords.latitude*100)/100,lon:Math.round(p.coords.longitude*100)/100,tz:LOCAL_TZ,i:-1},true);},
    function(){b.textContent="Locate me";$("city").value="custom";$("custom").hidden=false;},{timeout:10000,maximumAge:6e5});
});
function setFilter(){$("f-vis").setAttribute("aria-pressed",String(!st.showAll));$("f-all").setAttribute("aria-pressed",String(st.showAll));}
$("f-vis").addEventListener("click",function(){st.showAll=false;setFilter();renderList();});
$("f-all").addEventListener("click",function(){st.showAll=true;setFilter();renderList();});

/* ---------- feedback ---------- */
$("fbform").addEventListener("submit",function(e){
  e.preventDefault();var t=$("fbtext").value.trim(),m=$("fbmsg");if(!t){$("fbtext").focus();return;}
  m.textContent="Sending…";
  fetch("https://ntfy.sh/colony-feedback-8b797e9bd338",{method:"POST",body:t.slice(0,600),headers:{"Title":"iss.html"}})
    .then(function(r){m.textContent=r.ok?"Thank you, it was sent.":"Sorry, it could not be sent.";if(r.ok)$("fbtext").value="";})
    .catch(function(){m.textContent="Sorry, it could not be sent.";});
});

/* ---------- hook for the pointing finder (lib/iss-point.js) ---------- */
window.ISS={
  look:function(t){if(!st.place||!st.satrec)return null;var pl=st.place,obs={latitude:pl.lat*D2R,longitude:pl.lon*D2R,height:0.05};
    var p=eci(t);if(!p)return null;var gm=S.gstime(t),la=S.ecfToLookAngles(obs,S.eciToEcf(p.position,gm)),ss=subsolar(t);
    return {az:la.azimuth*R2D,el:la.elevation*R2D,km:la.rangeSat,lit:lit(p.position,ss.s),dark:sunAlt(obs.latitude,obs.longitude,ss)<-6*D2R};},
  next:function(now){for(var i=0;i<st.passes.length;i++){var p=st.passes[i];if(p.set.getTime()>now)return p;}return null;},
  place:function(){return st.place?st.place.name:"";},
  hm:hm,relDay:relDay,dir:function(azDeg){return dir(azDeg*D2R);},dirWord:function(azDeg){return DIRW[dir(azDeg*D2R)];}
};

/* ---------- start (synchronous, so the first screen is complete at once) ---------- */
setTLE(FALLBACK.l1,FALLBACK.l2,"built-in copy");
try{var c=JSON.parse(localStorage.getItem("iss-tle")||"null");if(c&&c.l1&&c.at>Date.now()-3*864e5)setTLE(c.l1,c.l2,"saved copy from "+new Date(c.at).toDateString());}catch(e){}
fillCities();size();setPlace(pickDefault(),false);
setInterval(tick,1000);
var rz=0;window.addEventListener("resize",function(){clearTimeout(rz);rz=setTimeout(function(){size();tick();},120);});
fetch("https://api.wheretheiss.at/v1/satellites/25544/tles?format=json").then(function(r){return r.json();}).then(function(j){
  if(j&&j.line1&&j.line2){var before=st.satrec.jdsatepoch;
    if(setTLE(j.line1,j.line2,"live from wheretheiss.at")){try{localStorage.setItem("iss-tle",JSON.stringify({l1:j.line1,l2:j.line2,at:Date.now()}));}catch(e){}
      var keep=st.sel>=0&&st.passes[st.sel]?st.passes[st.sel].rise.getTime():0;recompute();
      if(keep){for(var i=0;i<st.passes.length;i++)if(Math.abs(st.passes[i].rise.getTime()-keep)<300e3){select(i);break;}}}}
}).catch(function(){});
})();
