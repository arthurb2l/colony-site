/* Frequency table maker: list or table in, tally + frequency table + mean/median/mode + chart + working out. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fmt(x,dp){if(!isFinite(x))return '–';const d=dp==null?4:dp;let s=(Math.round(x*Math.pow(10,d))/Math.pow(10,d)).toFixed(d);if(s.indexOf('.')>=0)s=s.replace(/0+$/,'').replace(/\.$/,'');return s==='-0'?'0':s}
function niceStep(r){if(r<=0)return 1;const raw=r/5,p=Math.pow(10,Math.floor(Math.log10(raw))),m=raw/p;return (m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*p}
const NUM=/^[-+]?(\d+\.?\d*|\.\d+)$/;

const S={mode:'list',list:'',group:false,start:'',width:'',rows:[]};

/* ---------- examples ---------- */
const EX={
 goals:{mode:'list',list:'0, 1, 2, 1, 3, 1, 0, 2, 4, 1, 2, 3, 1, 0, 2, 2, 3, 1, 3, 4',group:false},
 school:{mode:'table',rows:[['0 to under 10','4'],['10 to under 20','9'],['20 to under 30','5'],['30 to under 40','2']]},
 fruit:{mode:'list',list:'apple banana apple grape apple pear banana grape apple banana pear apple',group:false},
 heights:{mode:'list',list:'152 161 148 170 158 166 155 149 172 163 159 151 168 157 162 175 160 154 165 147 169 156 164 150 171',group:true,start:'',width:''},
 children:{mode:'table',rows:[['0','6'],['1','5'],['2','3'],['3','1']]},
 shoes:{mode:'table',rows:[['4','2'],['5','3'],['6','4'],['7','1']]}
};

/* ---------- parsing ---------- */
function parseClass(t){
  const s=t.replace(/\s+/g,' ').trim();
  const m=s.match(/^(-?\d*\.?\d+)\s*(?:-|–|—|to under|to|up to|<\s*x\s*≤|<\s*x\s*<=|≤\s*x\s*<|<=\s*x\s*<|<\s*x\s*<|,)\s*(-?\d*\.?\d+)$/i);
  if(!m)return null;const a=+m[1],b=+m[2];if(!(b>a))return null;return [a,b];
}
function build(){
  // returns {kind:'num'|'grp'|'cat', rows:[{label,x,lo,hi,f}], err, note}
  if(S.mode==='list'){
    const toks=S.list.split(/[\s,;]+/).filter(Boolean);
    if(!toks.length)return {err:'Type or paste some data: numbers or words, separated by commas, spaces or new lines.'};
    const allNum=toks.every(t=>NUM.test(t));
    if(!allNum){
      const map=new Map();
      for(const t of toks){const k=t.toLowerCase();if(!map.has(k))map.set(k,{label:t,f:0,order:map.size});map.get(k).f++}
      return {kind:'cat',rows:[...map.values()],raw:true};
    }
    const xs=toks.map(Number);
    if(S.group){
      const mn=Math.min(...xs),mx=Math.max(...xs);
      let w=parseFloat(S.width);if(!(w>0))w=niceStep((mx-mn||1)*5/6);
      let a=parseFloat(S.start);if(!isFinite(a)||a>mn)a=Math.floor(mn/w)*w;
      if((mx-a)/w>60)return {err:'That class width makes more than 60 classes. Try a wider class.'};
      const rows=[];for(let lo=a;lo<=mx+1e-9;lo+=w){const hi=lo+w;rows.push({lo:+fmt(lo,6),hi:+fmt(hi,6),f:0})}
      for(const x of xs){let i=Math.floor((x-a)/w+1e-9);if(i>=rows.length)i=rows.length-1;rows[i].f++}
      return {kind:'grp',rows,raw:true,w,a};
    }
    const map=new Map();for(const x of xs)map.set(x,(map.get(x)||0)+1);
    const rows=[...map.entries()].sort((p,q)=>p[0]-q[0]).map(([x,f])=>({x,f}));
    const note=rows.length>15?'There are '+rows.length+' different values. Grouping them into classes usually makes a clearer table.':'';
    return {kind:'num',rows,raw:true,note};
  }
  const rows=S.rows.filter(r=>r[0].trim()!==''||r[1].trim()!=='');
  if(!rows.length)return {err:'Add at least one row: a value (or a class such as 10 to under 20) and its frequency.'};
  const out=[];let kinds=new Set();
  for(let i=0;i<rows.length;i++){
    const [v,fs]=rows[i];const f=Number(fs);
    if(fs.trim()===''||!isFinite(f)||f<0)return {err:'Row '+(i+1)+': the frequency must be a number of 0 or more.'};
    if(Math.floor(f)!==f)return {err:'Row '+(i+1)+': a frequency counts things, so it should be a whole number.'};
    const vt=v.trim();if(!vt)return {err:'Row '+(i+1)+': type the value or class.'};
    if(NUM.test(vt)){kinds.add('num');out.push({x:+vt,f})}
    else{const c=parseClass(vt);if(c){kinds.add('grp');out.push({lo:c[0],hi:c[1],f})}else{kinds.add('cat');out.push({label:vt,f})}}
  }
  if(kinds.size>1)return {err:'Mix of kinds: make every row a number, or every row a class like 10 to under 20, or every row a word.'};
  const kind=[...kinds][0];
  if(kind==='num')out.sort((p,q)=>p.x-q.x);
  if(kind==='grp')out.sort((p,q)=>p.lo-q.lo);
  if(kind==='num'){const seen=new Set();for(const r of out){if(seen.has(r.x))return {err:'The value '+fmt(r.x)+' appears in two rows. Put its frequency in one row.'};seen.add(r.x)}}
  if(out.reduce((s,r)=>s+r.f,0)===0)return {err:'All the frequencies are 0, so there is no data yet.'};
  return {kind,rows:out,raw:false};
}

/* ---------- statistics ---------- */
function sumStr(a,max){const m=max||10;return a.length>m?a.slice(0,m-2).join(' + ')+' + … + '+a[a.length-1]:a.join(' + ')}
function stats(T){
  const R=T.rows,n=R.reduce((s,r)=>s+r.f,0),st=[],res={n};
  st.push(['Total frequency','Add the frequencies: '+sumStr(R.map(r=>r.f))+' = <b>'+n+'</b>. This is how many items there are.']);
  const maxf=Math.max(...R.map(r=>r.f)),modes=R.filter(r=>r.f===maxf&&maxf>0);
  let cf=0;R.forEach(r=>{cf+=r.f;r.cf=cf});
  if(T.kind==='cat'){
    res.mode=modes.map(r=>r.label).join(', ');
    st.push(['Mode','The most common item is the one with the highest frequency ('+maxf+'): <b>'+esc(res.mode)+'</b>.'+(modes.length>1?' There is a tie, so the data has more than one mode.':'')]);
    st.push(['Mean and median','These need numbers that can be added or put in order. Words like these have only a mode.']);
    return {res,st};
  }
  if(T.kind==='num'){
    R.forEach(r=>r.fx=r.x*r.f);const sfx=R.reduce((s,r)=>s+r.fx,0);res.mean=sfx/n;
    st.push(['Value × frequency','Multiply each value by its frequency: '+R.slice(0,8).map(r=>fmt(r.x)+' × '+r.f+' = '+fmt(r.fx)).join(', ')+(R.length>8?', …':'')+'.']);
    st.push(['Mean','Add those products: '+sumStr(R.map(r=>fmt(r.fx)))+' = '+fmt(sfx)+'. Divide by the total frequency: '+fmt(sfx)+' ÷ '+n+' = <b>'+fmt(res.mean,3)+'</b>'+(fmt(res.mean,3)!==fmt(res.mean,8)?' (to 3 decimal places)':'')+'.']);
    const pos=(n+1)/2,at=k=>R.find(r=>r.cf>=k).x;
    if(Number.isInteger(pos)){res.median=at(pos);st.push(['Median','The median is the ('+n+' + 1) ÷ 2 = '+pos+'th value in order. The running totals are '+sumCf(R)+', so the '+pos+'th value is <b>'+fmt(res.median)+'</b>.'])}
    else{const a=at(Math.floor(pos)),b=at(Math.ceil(pos));res.median=(a+b)/2;st.push(['Median','The median is the ('+n+' + 1) ÷ 2 = '+fmt(pos)+'th value, halfway between the '+Math.floor(pos)+'th and the '+Math.ceil(pos)+'th. The running totals are '+sumCf(R)+', so those are '+fmt(a)+' and '+fmt(b)+'. Median = <b>'+fmt(res.median)+'</b>.'])}
    res.mode=modes.map(r=>fmt(r.x)).join(', ');
    st.push(['Mode','The value with the highest frequency ('+maxf+'): <b>'+res.mode+'</b>.'+(modes.length>1?' There is a tie, so there is more than one mode.':'')]);
    const used=R.filter(r=>r.f>0);res.range=used[used.length-1].x-used[0].x;
    st.push(['Range','Largest value − smallest value = '+fmt(used[used.length-1].x)+' − '+fmt(used[0].x)+' = <b>'+fmt(res.range)+'</b>.']);
    return {res,st};
  }
  // grouped
  R.forEach(r=>{r.mid=(r.lo+r.hi)/2;r.fx=r.mid*r.f});
  const sfx=R.reduce((s,r)=>s+r.fx,0);res.mean=sfx/n;
  st.push(['Midpoints','The exact values are lost in groups, so use each class midpoint: '+R.slice(0,6).map(r=>'('+fmt(r.lo)+' + '+fmt(r.hi)+') ÷ 2 = '+fmt(r.mid)).join(', ')+(R.length>6?', …':'')+'.']);
  st.push(['Midpoint × frequency',R.slice(0,8).map(r=>fmt(r.mid)+' × '+r.f+' = '+fmt(r.fx)).join(', ')+(R.length>8?', …':'')+'. Total: '+fmt(sfx)+'.']);
  st.push(['Estimated mean',fmt(sfx)+' ÷ '+n+' = <b>'+fmt(res.mean,3)+'</b>. It is an estimate because each midpoint stands in for every value in its class.']);
  const half=n/2,mc=R.find(r=>r.cf>=half&&r.f>0),before=mc.cf-mc.f;
  res.medClass=clsLabel(mc);res.median=mc.lo+(half-before)/mc.f*(mc.hi-mc.lo);
  st.push(['Median class','Half of '+n+' is '+fmt(half)+'. The running totals are '+sumCf(R)+', so the middle value is in the class <b>'+clsLabel(mc)+'</b>. Estimating within the class: '+fmt(mc.lo)+' + ('+fmt(half)+' − '+before+') ÷ '+mc.f+' × '+fmt(mc.hi-mc.lo)+' ≈ <b>'+fmt(res.median,2)+'</b>.']);
  res.mode=modes.map(clsLabel).join(', ');
  st.push(['Modal class','The class with the highest frequency ('+maxf+'): <b>'+res.mode+'</b>.']);
  const widths=new Set(R.map(r=>fmt(r.hi-r.lo,6)));res.unequal=widths.size>1;
  if(res.unequal)st.push(['Unequal classes','The classes have different widths, so the chart is a histogram: bar height is frequency density (frequency ÷ class width) and the bar’s area shows the frequency.']);
  return {res,st};
}
function sumCf(R){const a=R.map(r=>r.cf);return a.length>10?a.slice(0,8).join(', ')+', … '+a[a.length-1]:a.join(', ')}
function clsLabel(r){return fmt(r.lo)+' ≤ x < '+fmt(r.hi)}

/* ---------- tally ---------- */
function tally(f){
  if(f>50)return '<span class="tl-many">'+f+'</span>';
  let h='';const g=Math.floor(f/5),rest=f%5;
  const gate='<svg class="tg" viewBox="0 0 30 22" aria-hidden="true"><path d="M4 2v18M10 2v18M16 2v18M22 2v18"/><path class="sl" d="M1 17L27 5"/></svg>';
  for(let i=0;i<g;i++)h+=gate;
  if(rest){let p='';for(let i=0;i<rest;i++)p+='M'+(4+6*i)+' 2v18';h+='<svg class="tg" viewBox="0 0 '+(6*rest+2)+' 22" aria-hidden="true"><path d="'+p+'"/></svg>'}
  return '<span class="tl" role="img" aria-label="'+f+' tally marks">'+(h||'<span class="tl-none">–</span>')+'</span>';
}

/* ---------- render ---------- */
let T=null;
function render(){
  T=build();
  const msg=$('msg'),out=$('out');
  $('note').textContent=T.note||'';$('note').hidden=!T.note;
  if(T.err){msg.textContent=T.err;out.classList.add('empty');$('tbl').innerHTML='';$('steps').innerHTML='';$('tiles').innerHTML='';$('chart').innerHTML='';return}
  msg.textContent='';out.classList.remove('empty');
  const {res,st}=stats(T);
  // tiles
  const tile=(k,v,s)=>'<div class="tile"><small>'+k+'</small><b'+(String(v).length>14?' class="long"':'')+'>'+v+'</b>'+(s?'<span>'+s+'</span>':'')+'</div>';
  let tiles=tile('Total frequency',res.n,'items');
  if(T.kind==='num')tiles+=tile('Mean',fmt(res.mean,3),'')+tile('Median',fmt(res.median),'')+tile('Mode',esc(res.mode),'')+tile('Range',fmt(res.range),'');
  else if(T.kind==='grp')tiles+=tile('Mean (estimate)',fmt(res.mean,3),'')+tile('Median class',res.medClass,'≈ '+fmt(res.median,2))+tile('Modal class',res.mode,'');
  else tiles+=tile('Mode',esc(res.mode),'most common');
  $('tiles').innerHTML=tiles;
  // table
  const R=T.rows,showT=T.raw;let h='<table><caption class="vh">Frequency table</caption><thead><tr>';
  const first=T.kind==='grp'?'Class':T.kind==='cat'?'Item':'Value (x)';
  h+='<th scope="col">'+first+'</th>'+(showT?'<th scope="col">Tally</th>':'')+'<th scope="col">Frequency (f)</th>';
  if(T.kind==='grp')h+='<th scope="col">Midpoint (x)</th>';
  if(T.kind!=='cat')h+='<th scope="col">'+(T.kind==='grp'?'Midpoint × f':'x × f')+'</th>';
  h+=(T.kind!=='cat'?'<th scope="col">Running total</th>':'')+'</tr></thead><tbody>';
  const maxf=Math.max(...R.map(r=>r.f));
  for(const r of R){
    const lab=T.kind==='grp'?clsLabel(r):T.kind==='cat'?esc(r.label):fmt(r.x);
    h+='<tr'+(r.f===maxf&&maxf>0?' class="mx"':'')+'><th scope="row">'+lab+'</th>'+(showT?'<td>'+tally(r.f)+'</td>':'')+'<td>'+r.f+'</td>';
    if(T.kind==='grp')h+='<td>'+fmt(r.mid)+'</td>';
    if(T.kind!=='cat')h+='<td>'+fmt(r.fx)+'</td>';
    h+=(T.kind!=='cat'?'<td>'+r.cf+'</td>':'')+'</tr>';
  }
  const sfx=R.reduce((s,r)=>s+(r.fx||0),0);
  h+='</tbody><tfoot><tr><th scope="row">Total</th>'+(showT?'<td></td>':'')+'<td>'+res.n+'</td>'+(T.kind==='grp'?'<td></td>':'')+(T.kind!=='cat'?'<td>'+fmt(sfx)+'</td><td></td>':'')+'</tr></tfoot></table>';
  $('tbl').innerHTML=h;
  $('steps').innerHTML=st.map(s=>'<li><b class="sh">'+s[0]+'.</b> '+s[1]+'</li>').join('');
  chart(res);
  writeHash();
}

function chart(res){
  const box=$('chart'),W=Math.max(260,Math.min(760,Math.floor(box.getBoundingClientRect().width)||600)),H=Math.round(Math.min(300,Math.max(210,W*.42)));
  const R=T.rows,L=44,Rm=12,Tp=14,B=T.kind==='cat'||R.length>8?58:40,pw=W-L-Rm,ph=H-Tp-B;
  const grp=T.kind==='grp';
  const val=r=>grp&&res.unequal?r.f/(r.hi-r.lo):r.f;
  const ymax=Math.max(...R.map(val))||1,step=(()=>{let k=niceStep(ymax*1.25);if(!(grp&&res.unequal))k=Math.max(1,Math.round(k===2.5?2:k));return k})(),top=Math.ceil(ymax/step)*step||1;
  const y=v=>Tp+ph-v/top*ph;
  let s='<svg viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="'+(grp?'Histogram':'Bar chart')+' of the frequencies">';
  for(let v=0;v<=top+1e-9;v+=step){s+='<line class="gl" x1="'+L+'" x2="'+(W-Rm)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text class="ax" x="'+(L-6)+'" y="'+(y(v)+5)+'" text-anchor="end">'+fmt(v,2)+'</text>'}
  const maxf=Math.max(...R.map(r=>r.f));
  if(grp){
    const lo=R[0].lo,hi=R[R.length-1].hi,X=v=>L+(v-lo)/(hi-lo)*pw;
    R.forEach(r=>{s+='<rect class="bar'+(r.f===maxf?' hi':'')+'" x="'+X(r.lo)+'" y="'+y(val(r))+'" width="'+(X(r.hi)-X(r.lo))+'" height="'+(Tp+ph-y(val(r)))+'"><title>'+clsLabel(r)+': '+r.f+'</title></rect>'});
    const every=Math.ceil((R.length+1)*34/pw);
    [R[0].lo,...R.map(r=>r.hi)].forEach((v,i)=>{if(i%every===0)s+='<text class="ax" x="'+X(v)+'" y="'+(Tp+ph+20)+'" text-anchor="middle">'+fmt(v)+'</text>'});
  }else{
    const bw=pw/R.length,every=Math.ceil(R.length*(T.kind==='cat'?0:30)/pw)||1;
    R.forEach((r,i)=>{const x=L+i*bw+bw*.15,w=bw*.7;s+='<rect class="bar'+(r.f===maxf?' hi':'')+'" x="'+x+'" y="'+y(r.f)+'" width="'+w+'" height="'+(Tp+ph-y(r.f))+'" rx="3"><title>'+(T.kind==='cat'?esc(r.label):fmt(r.x))+': '+r.f+'</title></rect>';
      if(T.kind==='cat'){const lab=esc(r.label.length>10?r.label.slice(0,9)+'…':r.label);s+='<text class="ax" transform="translate('+(x+w/2)+','+(Tp+ph+14)+') rotate(-30)" text-anchor="end">'+lab+'</text>'}
      else if(i%every===0)s+='<text class="ax" x="'+(x+w/2)+'" y="'+(Tp+ph+20)+'" text-anchor="middle">'+fmt(r.x)+'</text>'});
  }
  s+='<line class="axl" x1="'+L+'" x2="'+(W-Rm)+'" y1="'+(Tp+ph)+'" y2="'+(Tp+ph)+'"/>';
  s+='</svg>';
  box.innerHTML=s;
  $('yl').textContent=grp&&res.unequal?'Frequency density':'Frequency';
  $('ch').textContent=grp?(res.unequal?'Histogram (bar area = frequency)':'Histogram'):'Bar chart';
}

/* ---------- inputs ---------- */
function rowsUI(){
  const box=$('rows');box.innerHTML='';
  S.rows.forEach((r,i)=>{
    const d=document.createElement('div');d.className='row';
    d.innerHTML='<input type="text" aria-label="Value or class, row '+(i+1)+'" placeholder="e.g. 3 or 10 to under 20"><input type="number" inputmode="numeric" min="0" step="1" aria-label="Frequency, row '+(i+1)+'" placeholder="f"><button type="button" class="x" aria-label="Remove row '+(i+1)+'">×</button>';
    const [a,b,x]=d.children;a.value=r[0];b.value=r[1];
    a.addEventListener('input',()=>{S.rows[i][0]=a.value;render()});
    b.addEventListener('input',()=>{S.rows[i][1]=b.value;render()});
    x.addEventListener('click',()=>{S.rows.splice(i,1);if(!S.rows.length)S.rows.push(['','']);rowsUI();render()});
    box.appendChild(d);
  });
}
function setMode(m){
  S.mode=m;
  document.querySelectorAll('.tabs button').forEach(b=>{const on=b.dataset.m===m;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1});
  $('p-list').hidden=m!=='list';$('p-table').hidden=m!=='table';
  if(m==='table'&&!S.rows.length)S.rows=[['',''],['',''],['','']];
  if(m==='table')rowsUI();
  render();
}
function syncList(){$('data').value=S.list;$('grp').checked=S.group;$('gopts').hidden=!S.group;$('gs').value=S.start||'';$('gw').value=S.width||''}
function load(e){
  S.mode=e.mode;if(e.mode==='list'){S.list=e.list;S.group=!!e.group;S.start=e.start||'';S.width=e.width||''}else S.rows=e.rows.map(r=>r.slice());
  syncList();setMode(S.mode);
}
$('data').addEventListener('input',()=>{S.list=$('data').value;render()});
$('grp').addEventListener('change',()=>{S.group=$('grp').checked;$('gopts').hidden=!S.group;render()});
$('gs').addEventListener('input',()=>{S.start=$('gs').value;render()});
$('gw').addEventListener('input',()=>{S.width=$('gw').value;render()});
$('add').addEventListener('click',()=>{S.rows.push(['','']);rowsUI();const ins=$('rows').querySelectorAll('input[type=text]');ins[ins.length-1].focus()});
document.querySelectorAll('.tabs button').forEach(b=>{
  b.addEventListener('click',()=>setMode(b.dataset.m));
  b.addEventListener('keydown',ev=>{if(ev.key==='ArrowRight'||ev.key==='ArrowLeft'){const o=b.dataset.m==='list'?'table':'list';setMode(o);document.querySelector('.tabs [data-m="'+o+'"]').focus()}});
});
document.querySelectorAll('[data-ex]').forEach(b=>b.addEventListener('click',ev=>{
  const e=EX[b.dataset.ex];if(!e)return;load(e);
  if(b.tagName==='A'){ev.preventDefault();$('maker').scrollIntoView({behavior:'smooth',block:'start'})}
}));
$('share').addEventListener('click',()=>{writeHash();const u=location.href,st=$('sharemsg');
  (navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>{st.textContent='Link copied.'},()=>{st.textContent='Copy the address bar to share.'});
  setTimeout(()=>{st.textContent=''},2500)});
let rt=0,lastW=0;const redraw=()=>{const w=$('chart').clientWidth;if(w!==lastW&&T&&!T.err){lastW=w;chart(stats(T).res)}};window.addEventListener('resize',redraw);if(window.ResizeObserver)new ResizeObserver(redraw).observe($('chart'));

/* ---------- hash ---------- */
function writeHash(){
  let h;
  if(S.mode==='list')h='d='+encodeURIComponent(S.list)+(S.group?'&g=1'+(S.start?'&s='+encodeURIComponent(S.start):'')+(S.width?'&w='+encodeURIComponent(S.width):''):'');
  else h='t='+S.rows.filter(r=>r[0]||r[1]).map(r=>encodeURIComponent(r[0])+'*'+encodeURIComponent(r[1])).join('~');
  try{history.replaceState(null,'','#'+h)}catch(_){}
}
function readHash(){
  const q=location.hash.slice(1);if(!q)return false;
  try{
    const p={};q.split('&').forEach(kv=>{const i=kv.indexOf('=');if(i>0)p[kv.slice(0,i)]=kv.slice(i+1)});
    if(p.d!=null){load({mode:'list',list:decodeURIComponent(p.d),group:p.g==='1',start:p.s?decodeURIComponent(p.s):'',width:p.w?decodeURIComponent(p.w):''});return true}
    if(p.t!=null){const rows=p.t.split('~').map(x=>x.split('*').map(decodeURIComponent)).filter(r=>r.length===2);if(rows.length){load({mode:'table',rows});return true}}
  }catch(_){}
  return false;
}
if(!readHash())load(EX.goals);

/* ---------- feedback ---------- */
(function(){
  const f=$('ask-form');if(!f)return;const s=$('ask-status');
  f.addEventListener('submit',e=>{e.preventDefault();
    const t=$('ask-text').value.trim();if(!t){s.textContent='Please type a few words first.';return}
    s.textContent='Sending…';
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338',{method:'POST',headers:{'Title':'Ask a visitor: Frequency tables'},body:t})
      .then(r=>{if(!r.ok)throw 0;s.textContent='Thank you. Sent.';f.reset()})
      .catch(()=>{s.textContent='Could not send. Please try again later.'});});
})();
})();
