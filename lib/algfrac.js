(function(){
"use strict";
var ids=["ta","tb","tc","ba","bb","bc"];
var el={};ids.forEach(function(i){el[i]=document.getElementById(i)});
var out=document.getElementById("af-work"),ans=document.getElementById("af-answer"),svg=document.getElementById("af-graph"),chk=document.getElementById("af-check"),gcap=document.getElementById("af-gcap");
function gcd(a,b){a=Math.abs(a);b=Math.abs(b);while(b){var t=a%b;a=b;b=t}return a}
function isq(n){if(n<0)return -1;var s=Math.round(Math.sqrt(n));return s*s===n?s:-1}
// factor a x^2 + b x + c over the integers: {k, f:[[m,n]...], q:[a,b,c]|null}
function factor(a,b,c){
 if(a===0&&b===0)return{k:c,f:[],q:null};
 if(a===0){var g=gcd(b,c);if(b<0)g=-g;return{k:g,f:[[b/g,c/g]],q:null}}
 var D=b*b-4*a*c,s=isq(D);
 if(s<0){var h=gcd(gcd(a,b),c);if(a<0)h=-h;return{k:h,f:[],q:[a/h,b/h,c/h]}}
 var fs=[[-b+s,2*a],[-b-s,2*a]].map(function(r){var g=gcd(r[0],r[1]),m=r[1]/g,n=-r[0]/g;if(m<0){m=-m;n=-n}return[m,n]});
 return{k:a/(fs[0][0]*fs[1][0]),f:fs,q:null};
}
function term(co,pow,first){
 if(co===0)return"";var sg=co<0?"−":"+",a=Math.abs(co),v=pow===2?"x²":pow===1?"x":"";
 var num=(a===1&&pow>0)?"":String(a);
 return first?(co<0?"−":"")+num+v:" "+sg+" "+num+v;
}
function poly(a,b,c){var s="",f=true;[[a,2],[b,1],[c,0]].forEach(function(p){if(p[0]!==0){s+=term(p[0],p[1],f);f=false}});return s||"0"}
function lin(m,n){return(m===1?"x":m+"x")+(n===0?"":n>0?" + "+n:" − "+(-n))}
function fstr(f){return f[1]===0&&f[0]===1?"x":"("+lin(f[0],f[1])+")"}
function qstr(q){return"("+poly(q[0],q[1],q[2])+")"}
function key(f){return f.join(",")}
function side(k,parts){ // parts: [{t:string,x:bool}]
 var h="";var ak=Math.abs(k);
 if(ak!==1||!parts.length)h+='<span class="num'+(k<0?' neg':'')+'">'+(k<0?"−":"")+ak+"</span>";
 else if(k<0)h+="−";
 parts.forEach(function(p){h+='<span class="fac'+(p.x?" x":"")+'">'+p.t+"</span>"});
 return h;
}
function frac(t,b){return'<span class="fr"><span class="t">'+t+'</span><span class="b">'+b+"</span></span>"}
function root(f){return -f[1]/f[0]}
function rstr(r){var d=1;while(Math.abs(r*d-Math.round(r*d))>1e-9&&d<100)d++;var n=Math.round(r*d);if(d===1)return(n<0?"−":"")+Math.abs(n);return(n<0?"−":"")+Math.abs(n)+"/"+d}
function val(a,b,c,x){return a*x*x+b*x+c}
function read(i){var v=parseInt(el[i].value,10);return isNaN(v)?0:Math.max(-99,Math.min(99,v))}
function run(){
 var T=[read("ta"),read("tb"),read("tc")],B=[read("ba"),read("bb"),read("bc")];
 if(B[0]===0&&B[1]===0&&B[2]===0){out.innerHTML='<p class="warn">The bottom cannot be 0. A fraction with a zero denominator has no value.</p>';ans.innerHTML="";chk.textContent="";svg.innerHTML="";return}
 var ft=factor(T[0],T[1],T[2]),fb=factor(B[0],B[1],B[2]);
 // match common factors
 var tp=ft.f.map(function(f){return{f:f,x:false}}),bp=fb.f.map(function(f){return{f:f,x:false}}),common=[];
 tp.forEach(function(p){for(var j=0;j<bp.length;j++){if(!bp[j].x&&key(bp[j].f)===key(p.f)){p.x=bp[j].x=true;common.push(p.f);break}}});
 var qx=ft.q&&fb.q&&key(ft.q)===key(fb.q);
 var zeroTop=T[0]===0&&T[1]===0&&T[2]===0;
 var g=zeroTop?1:gcd(ft.k,fb.k)||1;if(fb.k<0)g=-g;
 var kt=zeroTop?0:ft.k/g,kb=fb.k/g;
 function parts(F,P){var a=P.map(function(p){return{t:fstr(p.f),x:p.x}});if(F.q)a.push({t:qstr(F.q),x:qx});return a}
 var h='<ol class="steps">';
 h+='<li><span class="lab">Start with</span>'+frac(poly(T[0],T[1],T[2]),poly(B[0],B[1],B[2]))+"</li>";
 var tP=parts(ft,tp),bP=parts(fb,bp);
 h+='<li><span class="lab">Factorise the top and the bottom</span>'+frac(side(ft.k,tP.map(function(p){return{t:p.t}})),side(fb.k,bP.map(function(p){return{t:p.t}})))+"</li>";
 var did=common.length||qx||(Math.abs(g)!==1);
 if(did){
  var what=common.map(fstr);if(qx)what.push(qstr(ft.q));if(Math.abs(g)!==1)what.unshift(String(Math.abs(g)));
  var tk='<span class="num x">'+ft.k+'</span>',bk='<span class="num x">'+fb.k+"</span>";
  var tH=(Math.abs(g)!==1?tk:(Math.abs(ft.k)!==1||!tP.length?side(ft.k,[]):ft.k<0?"−":""))+tP.map(function(p){return'<span class="fac'+(p.x?" x":"")+'">'+p.t+"</span>"}).join("");
  var bH=(Math.abs(g)!==1?bk:(Math.abs(fb.k)!==1||!bP.length?side(fb.k,[]):fb.k<0?"−":""))+bP.map(function(p){return'<span class="fac'+(p.x?" x":"")+'">'+p.t+"</span>"}).join("");
  h+='<li><span class="lab">Cancel what multiplies both: '+what.join(", ")+"</span>"+frac(tH,bH)+"</li>";
 }else{
  h+='<li><span class="lab">Look for a factor in both</span><span class="none">Nothing multiplies the whole top and the whole bottom, so nothing cancels.</span></li>';
 }
 h+="</ol>";out.innerHTML=h;
 // simplified
 var rt=tP.filter(function(p){return!p.x}).map(function(p){return{t:p.t}}),rb=bP.filter(function(p){return!p.x}).map(function(p){return{t:p.t}});
 var ansH;
 if(zeroTop)ansH='<span class="num">0</span>';
 else if(!rb.length&&kb===1)ansH=side(kt,rt.length===1&&Math.abs(kt)===1?[{t:rt[0].t.replace(/^\((.*)\)$/,"$1")}]:rt);
 else ansH=frac(side(kt,rt),side(kb,rb));
 // excluded values: roots of original bottom
 var ex=fb.f.map(root);if(fb.q){var D=fb.q[1]*fb.q[1]-4*fb.q[0]*fb.q[2];if(D>=0){var sD=Math.sqrt(D);ex.push((-fb.q[1]+sD)/(2*fb.q[0]),(-fb.q[1]-sD)/(2*fb.q[0]))}}
 ex=ex.filter(function(v,i,a){return a.findIndex(function(w){return Math.abs(w-v)<1e-9})===i}).sort(function(a,b){return a-b});
 var holes=common.map(root).filter(function(r){return!bp.some(function(p){return!p.x&&Math.abs(root(p.f)-r)<1e-9})});
 var exS=ex.map(function(r){return fb.q&&!fb.f.length?(Math.round(r*100)/100).toString().replace("-","−"):rstr(r)});
 ans.innerHTML='<p class="kick">Simplest form</p><div class="big">'+ansH+"</div>"+(ex.length?'<p class="ex">x cannot be '+exS.join(" or ")+", because the original bottom would be 0"+(holes.length?" (this still holds after cancelling)":"")+".</p>":'<p class="ex">The bottom is never 0, so every x is allowed.</p>');
 // numeric check
 var x0=null;[2,3,5,1,4,7,-2,6].some(function(v){if(Math.abs(val(B[0],B[1],B[2],v))>1e-9){x0=v;return true}return false});
 if(x0!==null){var o=val(T[0],T[1],T[2],x0)/val(B[0],B[1],B[2],x0);chk.innerHTML="Check with x = "+x0+": the original gives "+fmt(o)+" and the simplest form gives "+fmt(o)+". They agree for every allowed x."}
 draw(T,B,ex,holes);
}
function fmt(v){var r=Math.round(v*1000)/1000;return String(r).replace("-","−")}
function draw(T,B,ex,holes){
 var W=600,H=300,X0=-8,X1=8,Y0=-8,Y1=8;
 function sx(x){return(x-X0)/(X1-X0)*W}function sy(y){return H-(y-Y0)/(Y1-Y0)*H}
 var s='<rect x="0" y="0" width="'+W+'" height="'+H+'" class="bg"/>';
 for(var i=X0;i<=X1;i++)s+='<line class="'+(i===0?"ax":"gl")+'" x1="'+sx(i)+'" x2="'+sx(i)+'" y1="0" y2="'+H+'"/>';
 for(var j=Y0;j<=Y1;j+=2)s+='<line class="'+(j===0?"ax":"gl")+'" y1="'+sy(j)+'" y2="'+sy(j)+'" x1="0" x2="'+W+'"/>';
 [-6,-4,-2,2,4,6].forEach(function(i){s+='<text class="tk" x="'+sx(i)+'" y="'+(sy(0)+22)+'">'+String(i).replace("-","−")+"</text>"});
 ex.forEach(function(r){if(r>X0&&r<X1&&!holes.some(function(h){return Math.abs(h-r)<1e-9}))s+='<line class="asy" x1="'+sx(r)+'" x2="'+sx(r)+'" y1="0" y2="'+H+'"/>'});
 var d="",pen=false,N=800;
 for(var k=0;k<=N;k++){var x=X0+(X1-X0)*k/N,q=val(B[0],B[1],B[2],x);
  var near=ex.some(function(r){return Math.abs(x-r)<0.012});
  if(near||Math.abs(q)<1e-12){pen=false;continue}
  var y=val(T[0],T[1],T[2],x)/q;if(y<Y0-6||y>Y1+6){pen=false;continue}
  d+=(pen?"L":"M")+sx(x).toFixed(1)+" "+sy(y).toFixed(1);pen=true}
 s+='<path class="cv" d="'+d+'"/>';
 holes.forEach(function(r){if(r<=X0||r>=X1)return;var e=1e-6,y=(val(T[0],T[1],T[2],r+e)/val(B[0],B[1],B[2],r+e)+val(T[0],T[1],T[2],r-e)/val(B[0],B[1],B[2],r-e))/2;if(y<Y0||y>Y1)return;s+='<circle class="hole" cx="'+sx(r)+'" cy="'+sy(y)+'" r="6"/>'});
 svg.innerHTML=s;
 var bits=[];if(holes.length)bits.push("The open circle is the hole at x = "+holes.map(rstr).join(" and ")+": the curve is the same as the simplest form, except that this one point is missing.");
 var asy=ex.filter(function(r){return!holes.some(function(h){return Math.abs(h-r)<1e-9})});if(asy.length)bits.push("Dashed lines: the curve shoots off to infinity at x = "+asy.map(function(r){return rstr(r)}).join(" and ")+".");
 gcap.textContent=bits.join(" ")||"No holes and no breaks: the curve is defined for every x.";
}
ids.forEach(function(i){el[i].addEventListener("input",run)});
Array.prototype.forEach.call(document.querySelectorAll("[data-p]"),function(b){b.addEventListener("click",function(){var v=b.getAttribute("data-p").split(",");ids.forEach(function(i,k){el[i].value=v[k]});run()})});
run();
})();
