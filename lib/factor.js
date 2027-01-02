(function(){
"use strict";
var $=function(i){return document.getElementById(i)};
var inputs=[$("fa"),$("fb"),$("fc")],ans=$("ans"),box=$("box"),sum=$("sum"),steps=$("steps"),quiz=null;
function gcd(a,b){a=Math.abs(a);b=Math.abs(b);while(b){var t=a%b;a=b;b=t}return a}
function n(v){return String(v).replace("-","−")}
function tm(co,v){var a=Math.abs(co);return(a===1&&v?"":a)+v}
function poly(list){var s="";list.forEach(function(p){if(!p[0])return;s+=(s?(p[0]<0?" − ":" + "):(p[0]<0?"−":""))+tm(p[0],p[1])});return s||"0"}
function br(m,k){return"("+poly([[m,"x"],[k,""]])+")"}
function outer(k,x){return(k===1?"":k===-1?"−":n(k))+x}
function read(e){var v=parseInt(e.value,10);return isNaN(v)?0:Math.max(-99,Math.min(99,v))}
// work out everything about a x^2 + b x + c
function solve(a,b,c){
 var k=gcd(gcd(a,b),c)||1;if((a||b||c)<0)k=-k;
 var A=a/k,B=b/k,C=c/k,x="";
 if([a,b,c].filter(Boolean).length<2&&!(a&&(b||c)))return{type:"const",a:a,b:b,c:c};
 if(a&&!c){x=b?"x":"x²";return{type:"single",a:a,b:b,c:c,k:k,x:x,u:b?A:1,v:B}}
 if(!a)return{type:"single",a:a,b:b,c:c,k:k,x:"",u:B,v:C};
 var ac=A*C,pairs=[],win=null;
 for(var i=1;i*i<=Math.abs(ac);i++){
  if(ac%i)continue;var j=Math.abs(ac)/i,p,r;
  if(ac>0){p=B<0?-i:i;r=B<0?-j:j}else{p=B<0?i:-i;r=B<0?-j:j}
  pairs.push([p,r]);
  if(p+r===B)win=[p,r];
 }
 var o={type:"quad",a:a,b:b,c:c,k:k,A:A,B:B,C:C,ac:ac,pairs:pairs,win:win};
 if(win){var p1=win[0],r1=win[1],g=gcd(A,p1),u=A/g,v=p1/g;o.g=g;o.n=r1/u;o.u=u;o.v=v}
 return o;
}
function cell(t,cls){return'<div class="cell '+(cls||"")+'">'+t+"</div>"}
function side(t,cls){return'<div class="side '+cls+'">'+t+"</div>"}
function grid(cols,h){return'<div class="grid c'+cols+'">'+h+"</div>"}
function step(lab,body){return'<li><span class="lab">'+lab+"</span>"+body+"</li>"}
function math(t){return'<span class="m">'+t+"</span>"}
function render(){
 var s=solve(read(inputs[0]),read(inputs[1]),read(inputs[2]));
 var orig=poly([[s.a,"x²"],[s.b,"x"],[s.c,""]]),hide=quiz&&!quiz.done,h=step("Start with",math(orig));
 sum.textContent="";box.innerHTML="";
 if(s.type==="const"){ans.innerHTML=math(orig);steps.innerHTML=h+step("Nothing to do","There is only one term (or no x at all), so there is nothing to put in brackets.");return}
 var common=Math.abs(s.k)!==1||s.k<0||s.x;
 if(s.type==="single"){
  var inner=br(s.u,s.v),res=outer(s.k,s.x)+inner;
  if(!common){ans.innerHTML=math(orig);steps.innerHTML=h+step("Look for a common factor","The terms share no number or letter, so it cannot be factorised.");return}
  var lead=outer(s.k,s.x)||"1";if(lead==="−")lead="−1";
  ans.innerHTML=math(res);
  var t1=poly([[s.a,"x²"]])!=="0"?[[s.a,"x²"],[s.b,"x"]]:[[s.b,"x"],[s.c,""]],c1=poly([t1[0]]),c2=poly([t1[1]]);
  box.innerHTML=grid(2,side("×","corner")+side(poly([[s.u,"x"]]),"top")+side(poly([[s.v,""]]),"top")+side(lead,"left")+cell(c1,"q1")+cell(c2,"q2"));
  sum.textContent="Add the cells: "+poly(t1)+". That is what you started with.";
  steps.innerHTML=h+step("Take out what every term shares",math(lead)+" goes outside. Divide each term by it: "+math(res));return;
 }
 if(common)h+=step("Take out the common factor "+n(s.k),math(outer(s.k,"")+"("+poly([[s.A,"x²"],[s.B,"x"],[s.C,""]])+")"));
 h+=step("Find two numbers",(s.A===1?"":"a × c = "+n(s.A)+" × "+n(s.C)+" = "+n(s.ac)+". ")+"They multiply to <b>"+n(s.ac)+"</b> and add to <b>"+n(s.B)+"</b>."+
  '<div class="pairs">'+s.pairs.map(function(p,i){var w=s.win&&p[0]===s.win[0]&&p[1]===s.win[1],t="<b>"+n(p[0])+" and "+n(p[1])+"</b>";
   return hide?'<button type="button" data-i="'+i+'">'+t+"</button>":'<span class="pair'+(w?" win":"")+'">'+t+"<small>sum "+n(p[0]+p[1])+"</small></span>"}).join("")+"</div>"+
  (hide?'<p class="say" role="status">'+(quiz.say||"Your turn: tap the pair that adds to "+n(s.B)+".")+"</p>":""));
 if(!s.win){
  var D=s.B*s.B-4*s.A*s.C,rest="("+poly([[s.A,"x²"],[s.B,"x"],[s.C,""]])+")";
  ans.innerHTML=math(common?outer(s.k,"")+rest:orig);
  box.innerHTML='<p class="none">No box: no pair of whole numbers works'+(common?", so "+n(s.k)+" is the only factor to take out":", so this does not factorise into brackets with whole numbers")+"."+(D>0?" It can still be solved with the quadratic formula.":"")+"</p>";
  steps.innerHTML=h;return;
 }
 var p=s.win[0],r=s.win[1],first=br(s.g,s.n),second=br(s.u,s.v);
 var q=function(v){return hide?"?":v};
 ans.innerHTML=hide?math((common?outer(s.k,""):"")+"(?)(?)"):math(outer(s.k,"")+(first===second?first+"²":first+second));
 box.innerHTML=grid(2,side("×","corner")+side(q(poly([[s.u,"x"]])),"top")+side(q(poly([[s.v,""]])),"top")+
  side(q(poly([[s.g,"x"]])),"left")+cell(poly([[s.A,"x²"]]),"q1")+cell(q(poly([[p,"x"]])),"q2")+
  side(q(poly([[s.n,""]])),"left")+cell(q(poly([[r,"x"]])),"q3")+cell(poly([[s.C,""]]),"q4"));
 if(!hide){
  var cells=poly([[s.A,"x²"],[p,"x"],[r,"x"],[s.C,""]]);
  sum.textContent="Add the four cells: "+cells+" = "+poly([[s.A,"x²"],[s.B,"x"],[s.C,""]])+"."+(common?" Then multiply by "+n(s.k)+" to get "+orig+".":"");
  h+=step("Split the middle term",math(cells)+" goes in the four cells.");
  h+=step("Read the sides of the box","Each side is what a row or column has in common: "+math(first)+" down the side and "+math(second)+" along the top.");
  if(!s.B&&s.C<0)h+='<li><span class="lab">Notice</span>This is a <a href="difference-of-two-squares.html">difference of two squares</a>: the middle terms cancel.</li>';
 }else sum.textContent="The box fills in when you find the pair.";
 steps.innerHTML=h;
}
function rnd(a,b){return a+Math.floor(Math.random()*(b-a+1))}
function newQuiz(){
 var a,b,c,s;
 do{var g=Math.random()<.7?1:rnd(2,3),u=1,v=rnd(-6,8),m=rnd(-6,8);a=g*u;b=g*m+u*v;c=v*m;s=solve(a,b,c)}
 while(!c||!b||s.type!=="quad"||!s.win||s.pairs.length<2||Math.abs(s.k)!==1);
 quiz={done:false,say:""};[a,b,c].forEach(function(v,i){inputs[i].value=v});render();
 $("quiz").textContent="Give me another";
}
steps.addEventListener("click",function(e){
 var t=e.target.closest("button[data-i]");if(!t||!quiz)return;
 var s=solve(read(inputs[0]),read(inputs[1]),read(inputs[2])),p=s.pairs[+t.getAttribute("data-i")];
 if(p[0]+p[1]===s.B){quiz.done=true;render();sum.textContent="Correct. "+sum.textContent}
 else{quiz.say="Not that one: "+n(p[0])+" and "+n(p[1])+" add to "+n(p[0]+p[1])+", and you need "+n(s.B)+".";render()}
});
inputs.forEach(function(e){e.addEventListener("input",function(){quiz=null;render()})});
Array.prototype.forEach.call(document.querySelectorAll("[data-p]"),function(b){b.addEventListener("click",function(){quiz=null;b.getAttribute("data-p").split(",").forEach(function(v,i){inputs[i].value=v});render()})});
$("quiz").addEventListener("click",newQuiz);
render();
})();
