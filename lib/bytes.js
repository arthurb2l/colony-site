(function(){
'use strict';
var U=[['bit','bits',1/8],['B','bytes',1],
['KB','kilobytes',1e3],['MB','megabytes',1e6],['GB','gigabytes',1e9],['TB','terabytes',1e12],
['KiB','kibibytes',1024],['MiB','mebibytes',Math.pow(1024,2)],['GiB','gibibytes',Math.pow(1024,3)],['TiB','tebibytes',Math.pow(1024,4)]];
var num=document.getElementById('bc-num'),unit=document.getElementById('bc-unit'),out=document.getElementById('bc-out'),note=document.getElementById('bc-note');
if(!num||!unit||!out)return;
U.forEach(function(u,i){var o=document.createElement('option');o.value=i;o.textContent=u[0]+' ('+u[1]+')';unit.appendChild(o);});
unit.value='5';
function fmt(x){
 if(x===0)return '0';
 var a=Math.abs(x);
 if(a>=1e15||a<1e-6)return x.toExponential(4).replace('e+','e');
 if(a>=1000)return Math.round(x*100)/100>=1e6?Math.round(x).toLocaleString('en'):(Math.round(x*100)/100).toLocaleString('en');
 return String(a>=1?Math.round(x*100)/100:Math.round(x*10000)/10000);
}
function render(){
 var v=parseFloat(String(num.value).replace(/,/g,''));
 var u=U[+unit.value];
 out.textContent='';
 if(!isFinite(v)||v<0){note.textContent='Type a number of zero or more.';return;}
 var bytes=v*u[2];
 U.forEach(function(w,i){
  var tr=document.createElement('tr');
  if(i===+unit.value)tr.className='bc-src';
  var a=document.createElement('td');a.textContent=w[0];
  var b=document.createElement('td');b.textContent=fmt(bytes/w[2]);
  if(i===2||i===6){var g=document.createElement('tr'),th=document.createElement('th');th.colSpan=2;th.scope='colgroup';th.textContent=i===2?'Powers of 1,000 (drive makers, networks)':'Powers of 1,024 (memory, many computers)';g.appendChild(th);out.appendChild(g);}
  tr.appendChild(a);tr.appendChild(b);out.appendChild(tr);
 });
 var idx=+unit.value;
 if(idx>=2&&idx<=5&&bytes>=1024){
  var k=9;while(k>6&&bytes/U[k][2]<1)k--;
  var bin=U[k],lab=bin[0].replace('i','');
  note.textContent=fmt(v)+' '+u[0]+' is '+fmt(bytes/bin[2])+' '+bin[0]+'. Many computers count in powers of 1,024 but still write "'+lab+'", so they show this as '+fmt(bytes/bin[2])+' '+lab+'.';
 } else note.textContent='';
}
num.addEventListener('input',render);unit.addEventListener('change',render);
var ex=document.querySelectorAll('[data-bc]');
for(var i=0;i<ex.length;i++)ex[i].addEventListener('click',function(){var p=this.getAttribute('data-bc').split(' ');num.value=p[0];unit.value=p[1];render();});
render();
})();
