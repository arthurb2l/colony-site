// Cron schedule explainer. Standard five-field cron, read in the browser. No network.
const F=[{n:'minute',s:'minute',lo:0,hi:59,unit:'minutes'},{n:'hour',s:'hour',lo:0,hi:23,unit:'hours'},{n:'day of month',s:'day',lo:1,hi:31,unit:'days'},{n:'month',s:'month',lo:1,hi:12,unit:'months',names:'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '),off:1},{n:'day of week',s:'weekday',lo:0,hi:7,unit:'weekdays',names:'SUN MON TUE WED THU FRI SAT'.split(' '),off:0}];
const MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const SHORT_M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],SHORT_D=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const ord=n=>n+((n%100>10&&n%100<14)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));
function num(s,f){s=s.toUpperCase();if(f.names){const i=f.names.indexOf(s.slice(0,3));if(i>=0&&s.length===3)return i+f.off}
 if(!/^\d+$/.test(s))throw new Error('"'+s+'" is not a number'+(f.names?' or a name':''));
 const v=+s;if(v<f.lo||v>f.hi)throw new Error(v+' is outside '+f.lo+'–'+f.hi);return v}
function nm(v,f){return f.n==='month'?SHORT_M[v-1]:f.n==='day of week'?SHORT_D[v%7]:String(v)}
function parseField(text,f){const steps=[],set=new Set();const top=f.n==='day of week'?6:f.hi;
 for(const part of text.split(',')){if(!part)throw new Error('empty item in list');
  if(part.split('/').length>2)throw new Error('two "/" in "'+part+'"');
  let [r,st]=part.split('/');
  let step=1;if(st!==undefined){if(!/^\d+$/.test(st)||+st<1)throw new Error('step "'+st+'" must be a whole number of 1 or more');step=+st}
  const every=step>1?', every '+ord(step)+' one':'';
  let a,b,how;
  if(r==='*'){a=f.lo;b=top;how=step>1?'every '+ord(step)+' '+f.s+', starting at '+nm(a,f):'every '+f.s}
  else if(r.includes('-')){const p=r.split('-');if(p.length!==2)throw new Error('bad range "'+r+'"');a=num(p[0],f);b=num(p[1],f);if(a>b)throw new Error('range '+r+' runs backwards');how='from '+nm(a,f)+' to '+nm(b,f)+every}
  else{a=num(r,f);if(st!==undefined){b=top;how='from '+nm(a,f)+' to the end'+every}else{b=a;how='only '+nm(a,f)}}
  const vals=[];for(let v=a;v<=b;v+=step)vals.push(v);
  vals.forEach(v=>set.add(f.n==='day of week'&&v===7?0:v));
  steps.push({part,how})}
 return{steps,set,star:text.startsWith('*')}}
function parse(expr){const t=expr.trim().split(/\s+/).filter(Boolean);if(t.length!==5){const e=new Error('A cron line has 5 fields; you gave '+t.length+'.');throw e}
 return t.map((x,i)=>{try{const p=parseField(x,F[i]);p.text=x;p.f=F[i];return p}catch(e){e.field=F[i].n;e.idx=i;throw e}})}
const pad=n=>String(n).padStart(2,'0');
const sorted=s=>[...s].sort((a,b)=>a-b);
function list(a,fn){a=[...a];return a.length<=1?a.map(fn).join(''):a.slice(0,-1).map(fn).join(', ')+' and '+fn(a[a.length-1])}
function english(p){const [mi,h,dom,mo,dow]=p;let s;
 if(mi.set.size===60&&h.set.size===24)s='Every minute';
 else if(h.set.size===24)s=(mi.text.startsWith('*/')?'Every '+mi.text.slice(2)+' minutes':'At minute '+sorted(mi.set).join(', ')+' of every hour');
 else if(mi.set.size<=3&&h.set.size<=6){const ts=[];sorted(h.set).forEach(x=>sorted(mi.set).forEach(m=>ts.push(pad(x)+':'+pad(m))));s='At '+list(ts,x=>x)}
 else{const fm=mi.set.size===60?'Every minute':mi.text.startsWith('*/')?'Every '+mi.text.slice(2)+' minutes':'At minute'+(mi.set.size>1?'s ':' ')+sorted(mi.set).join(', ');
  const H=sorted(h.set);const contig=H.length>1&&H[H.length-1]-H[0]===H.length-1;
  s=fm+(h.text.startsWith('*/')?', in every '+ord(+h.text.slice(2))+' hour':contig?', from '+pad(H[0])+':00 to '+pad(H[H.length-1])+':59':', during hours '+H.join(', '))}
 const dd=!dom.star,wd=!dow.star;
 const D=dow.set.size===5&&[1,2,3,4,5].every(x=>dow.set.has(x))?'weekdays (Monday to Friday)':list(sorted(dow.set),x=>DN[x]);
 const M=list(sorted(dom.set),x=>ord(x));
 if(dd&&wd)s+=', on the '+M+' of the month and also on every '+D.replace(/^weekdays/,'weekday')+' (either one counts)';
 else if(dd)s+=', on the '+M+' of the month';else if(wd)s+=', on '+D;
 if(mo.set.size<12)s+=', in '+list(sorted(mo.set),x=>MN[x-1]);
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
const COL=i=>'var(--c'+i+')';
function tokens(errIdx){const box=$('tokens');box.textContent='';const t=inp.value.trim().split(/\s+/).filter(Boolean);
 for(let i=0;i<Math.max(5,t.length);i++){const d=el('div','tok');const k=i<5?COL(i):'#ff8a8a';d.style.borderColor=k;d.style.background='color-mix(in srgb,'+k+' 12%,transparent)';
  const b=el('b',0,t[i]||'?');b.style.color=k;d.append(b,el('small',0,i<5?F[i].s:'extra'));if(i>=5||!t[i]||i===errIdx)d.classList.add('bad');box.append(d)}}
function rel(ms){const m=Math.round(ms/60000);if(m<60)return 'in '+m+' min';const h=Math.floor(m/60);if(h<48)return 'in '+h+' h'+(m%60?' '+(m%60)+' min':'');return 'in '+Math.round(h/24)+' days'}
function level(c){return c===0?0:c===1?1:c<=4?2:c<=15?3:4}
function week(p){const w=$('week');w.textContent='';w.append(el('span'));
 for(let h=0;h<24;h++)w.append(el('span','hl',h%6===0?pad(h):''));
 const now=new Date(),start=new Date(now);start.setHours(0,0,0,0);let total=0,days=0;
 for(let d=0;d<7;d++){const day=new Date(start);day.setDate(start.getDate()+d);
  const lab=el('span','dl');lab.append(el('b',0,d===0?'Today':SHORT_D[day.getDay()]),document.createTextNode(day.getDate()+' '+SHORT_M[day.getMonth()]));w.append(lab);
  const ok=p[3].set.has(day.getMonth()+1)&&matchDay(p,day);let any=false;
  for(let h=0;h<24;h++){const c=ok&&p[1].set.has(h)?p[0].set.size:0;total+=c;if(c)any=true;
   const cell=el('span','cell l'+level(c));if(d===0&&h===now.getHours())cell.classList.add('now');cell.title=SHORT_D[day.getDay()]+' '+pad(h)+':00–'+pad(h)+':59: '+(c?c+' run'+(c>1?'s':''):'no runs');w.append(cell)}
  if(any){days++;lab.classList.add('on')}}
 const sum=total?total.toLocaleString()+' run'+(total>1?'s':'')+' on '+days+' of the 7 days':'No runs in these 7 days';
 $('weeksum').textContent=sum+'. Amber ring: this hour ('+pad(now.getHours())+':00).';
 w.setAttribute('aria-label','Grid of the next 7 days by hour. '+sum+'.')}
function card(x,i){const f=x.f,c=el('article','fc');c.style.setProperty('--k',COL(i));
 const hd=el('header');hd.append(el('h3',0,f.n[0].toUpperCase()+f.n.slice(1)),el('code','wrote',x.text));c.append(hd);
 const span=f.n==='day of week'?7:f.hi-f.lo+1,n=x.set.size;
 c.append(el('p','count',n===span?'All '+span+' '+f.unit+' ('+nm(f.lo,f)+'–'+nm(f.n==='day of week'?6:f.hi,f)+')':n+' of '+span+' '+f.unit));
 const ol=el('ol');x.steps.forEach(s=>{const li=el('li');li.append(el('code',0,s.part),document.createTextNode(s.how));ol.append(li)});c.append(ol);
 const g=el('div','grid g-'+(['minute','hour','dom','month','dow'][i]));g.setAttribute('aria-hidden','true');
 const hi=f.n==='day of week'?6:f.hi;for(let v=f.lo;v<=hi;v++){const on=x.set.has(v);g.append(el('span','v'+(on?' on':''),nm(v,f)))}
 c.append(g);return c}
function paint(errIdx){const pv=$('paint');pv.textContent='';let i=0;
 for(const part of inp.value.split(/(\s+)/)){if(!part)continue;
  if(/^\s+$/.test(part)){pv.append(document.createTextNode(part));continue}
  const s=el('span',0,part);s.style.color=i<5?COL(i):'#ff8a8a';if(i===errIdx||i>=5)s.style.textDecoration='underline wavy #ff8a8a';pv.append(s);i++}
 pv.scrollLeft=inp.scrollLeft}
function run(){$('err').textContent='';paint(-1);inp.removeAttribute('aria-invalid');
 document.querySelectorAll('[data-e]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.e===inp.value.trim())));
 let p;try{p=parse(inp.value)}catch(e){tokens(e.idx);paint(e.idx);$('err').textContent=(e.field?'The '+e.field+' field: ':'')+e.message;inp.setAttribute('aria-invalid','true');return}
 tokens(-1);
 const say=$('say');say.textContent='';say.append(el('small',0,'In plain words'),document.createTextNode(english(p)));
 week(p);
 const fs=$('fields');fs.textContent='';p.forEach((x,i)=>fs.append(card(x,i)));
 $('ornote').hidden=p[2].star||p[4].star;
 const now=new Date(),runs=nextRuns(p,6,now),ol=$('next');ol.textContent='';
 if(!runs.length)ol.append(el('li','none','No run in the next 5 years (for example, 31 February never happens).'));
 runs.forEach(d=>{const li=el('li');li.append(el('b',0,d.toLocaleString([], {weekday:'short',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})),el('span',0,rel(d-now)));ol.append(li)})}
inp.addEventListener('input',run);
['scroll','keyup','select','click','focus','blur'].forEach(ev=>inp.addEventListener(ev,()=>{$('paint').scrollLeft=inp.scrollLeft}));
document.querySelectorAll('[data-e]').forEach(b=>b.addEventListener('click',()=>{inp.value=b.dataset.e;run()}));
const q=new URLSearchParams(location.search).get('c');if(q)inp.value=q;
run();
