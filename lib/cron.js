const F=[{n:'minute',lo:0,hi:59},{n:'hour',lo:0,hi:23},{n:'day of month',lo:1,hi:31},{n:'month',lo:1,hi:12,names:'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '),off:1},{n:'day of week',lo:0,hi:7,names:'SUN MON TUE WED THU FRI SAT'.split(' '),off:0}];
const MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function num(s,f){s=s.toUpperCase();if(f.names){const i=f.names.indexOf(s.slice(0,3));if(i>=0&&s.length===3)return i+f.off}
 if(!/^\d+$/.test(s))throw new Error('"'+s+'" is not a number'+(f.names?' or a name':''));
 const v=+s;if(v<f.lo||v>f.hi)throw new Error(v+' is outside '+f.lo+'–'+f.hi);return v}
function parseField(text,f){const steps=[],set=new Set();
 for(const part of text.split(',')){if(!part)throw new Error('empty item in list');
  let [r,st]=part.split('/');if(part.split('/').length>2)throw new Error('two "/" in "'+part+'"');
  let step=1;if(st!==undefined){if(!/^\d+$/.test(st)||+st<1)throw new Error('step "'+st+'" must be a whole number of 1 or more');step=+st}
  let a,b,how;
  if(r==='*'){a=f.lo;b=f.n==='day of week'?6:f.hi;how='every value'}
  else if(r.includes('-')){const p=r.split('-');if(p.length!==2)throw new Error('bad range "'+r+'"');a=num(p[0],f);b=num(p[1],f);if(a>b)throw new Error('range '+r+' runs backwards');how='range '+a+' to '+b}
  else{a=num(r,f);if(st!==undefined){b=f.n==='day of week'?6:f.hi;how='start at '+a+' and run to the end'}else{b=a;how='the single value '+a}}
  const vals=[];for(let v=a;v<=b;v+=step)vals.push(v);
  vals.forEach(v=>set.add(f.n==='day of week'&&v===7?0:v));
  steps.push({part,how:how+(st!==undefined?(step===1?'':', then every '+step+' values'):''),vals})}
 return{steps,set,star:text.startsWith('*')}}
function parse(expr){const t=expr.trim().split(/\s+/);if(t.length!==5)throw new Error('A cron line has 5 fields; you gave '+t.length+'.');
 return t.map((x,i)=>{try{const p=parseField(x,F[i]);p.text=x;p.f=F[i];return p}catch(e){e.field=F[i].n;throw e}})}
const pad=n=>String(n).padStart(2,'0');
function list(a,fn){a=[...a];return a.length<=1?a.map(fn).join(''):a.slice(0,-1).map(fn).join(', ')+' and '+fn(a[a.length-1])}
function english(p){const [mi,h,dom,mo,dow]=p;let s;
 if(mi.text==='*'&&h.text==='*')s='Every minute';
 else if(h.text==='*')s='At minute '+[...mi.set].sort((a,b)=>a-b).join(', ')+' of every hour';
 else if(mi.set.size<=3&&h.set.size<=6){const ts=[];[...h.set].sort((a,b)=>a-b).forEach(x=>[...mi.set].sort((a,b)=>a-b).forEach(m=>ts.push(pad(x)+':'+pad(m))));s='At '+list(ts,x=>x)}
 else{const A=x=>[...x.set].sort((a,b)=>a-b);const fm=x=>x.text==='*'?'every minute':'minute'+(x.set.size>1?'s ':' ')+A(x).join(', ');s=(h.text.startsWith('*/')?'On '+fm(mi)+' of every '+h.text.slice(2)+'th hour':'On '+fm(mi)+', during hour'+(h.set.size>1?'s ':' ')+A(h).join(', '))}
 const dd=!dom.star,wd=!dow.star;
 const D=list([...dow.set].sort(),x=>DN[x]),M=list([...dom.set].sort((a,b)=>a-b),x=>String(x));
 if(dd&&wd)s+=', on day '+M+' of the month and also on every '+D+' (either one counts)';
 else if(dd)s+=', on day '+M+' of the month';else if(wd)s+=', on '+D;
 if(!mo.star||mo.text!=='*')s+=', in '+list([...mo.set].sort((a,b)=>a-b),x=>MN[x-1]);
 return s+'.'}
function matchDay(p,d){const dd=!p[2].star,wd=!p[4].star,a=p[2].set.has(d.getDate()),b=p[4].set.has(d.getDay());
 return dd&&wd?(a||b):(a&&b)}
function nextRuns(p,n,from){const out=[];const d=new Date(from);d.setSeconds(0,0);d.setMinutes(d.getMinutes()+1);
 const lim=new Date(d);lim.setFullYear(lim.getFullYear()+5);
 while(out.length<n&&d<lim){
  if(!p[3].set.has(d.getMonth()+1)){d.setMonth(d.getMonth()+1,1);d.setHours(0,0,0,0);continue}
  if(!matchDay(p,d)){d.setDate(d.getDate()+1);d.setHours(0,0,0,0);continue}
  if(!p[1].set.has(d.getHours())){d.setHours(d.getHours()+1,0,0,0);continue}
  if(!p[0].set.has(d.getMinutes())){d.setMinutes(d.getMinutes()+1,0,0);continue}
  out.push(new Date(d));d.setMinutes(d.getMinutes()+1)}
 return out}
const $=id=>document.getElementById(id),inp=$('expr');
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e}
function run(){const out=$('out');out.textContent='';$('err').textContent='';
 let p;try{p=parse(inp.value)}catch(e){$('err').textContent=(e.field?'Field "'+e.field+'": ':'')+e.message;return}
 out.append(el('p','say',english(p)));
 const tb=el('table');const cap=el('caption',0,'How each field was read, step by step');tb.append(cap);
 const hr=el('tr');['Field','You wrote','Read as','Matches'].forEach(x=>hr.append(el('th',0,x)));tb.append(hr);
 p.forEach(x=>{x.steps.forEach((s,i)=>{const r=el('tr');if(i===0){const a=el('td','f',x.f.n);a.rowSpan=x.steps.length;r.append(a)}
  const c1=el('td','m',s.part),c2=el('td',0,s.how),c3=el('td','m',s.vals.map(v=>x.f.names&&x.f.n==='month'?x.f.names[v-1]:v).join(' '));c1.dataset.l='You wrote';c2.dataset.l='Read as';c3.dataset.l='Matches';r.append(c1,c2,c3);tb.append(r)})});
 out.append(tb);
 if(!p[2].star&&!p[4].star)out.append(el('p','note','Both "day of month" and "day of week" are set, so cron runs on days matching either one, not both. This surprises many people.'));
 const runs=nextRuns(p,6,new Date());out.append(el('h2',0,'Next runs (your device time zone)'));
 if(!runs.length)out.append(el('p','note','No run in the next 5 years (for example 31 February never happens).'));
 const ul=el('ul');runs.forEach(d=>ul.append(el('li',0,d.toLocaleString([], {weekday:'short',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}))));out.append(ul)}
inp.addEventListener('input',run);
document.querySelectorAll('[data-e]').forEach(b=>b.addEventListener('click',()=>{inp.value=b.dataset.e;run()}));
run();
