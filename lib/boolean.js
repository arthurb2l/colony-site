// Boolean lab: parse an expression, draw its gate circuit, truth table, Venn diagram and simplest form.
(function(){
'use strict';
const $=id=>document.getElementById(id);
const SVGNS='http://www.w3.org/2000/svg';
const KW={and:'and',or:'or',not:'not',xor:'xor',nand:'nand',nor:'nor',true:'1',false:'0'};
const MAXV=4;

/* ---------- tokenizer ---------- */
function tokenize(s){
  const out=[];let i=0;
  while(i<s.length){
    const c=s[i];
    if(/\s/.test(c)){i++;continue}
    if(/[A-Za-z]/.test(c)){
      let j=i;while(j<s.length&&/[A-Za-z]/.test(s[j]))j++;
      const w=s.slice(i,j),lw=w.toLowerCase();
      if(KW[lw]){const k=KW[lw];out.push(k==='1'||k==='0'?{k:'const',v:+k,p:i}:{k:k,p:i})}
      else if(w.length===1)out.push({k:'var',n:w.toUpperCase(),p:i});
      else if(w.length<=MAXV&&w===w.toUpperCase()){for(let q=0;q<w.length;q++)out.push({k:'var',n:w[q],p:i+q})}
      else throw err('“'+w+'” is not a word I know. Use single letters for inputs (A, B, C) and AND, OR, NOT, XOR.',i);
      i=j;continue}
    const two=s.slice(i,i+2);
    if(two==='&&'){out.push({k:'and',p:i});i+=2;continue}
    if(two==='||'){out.push({k:'or',p:i});i+=2;continue}
    if('&*·.∧⋅'.includes(c)){out.push({k:'and',p:i});i++;continue}
    if('|+∨'.includes(c)){out.push({k:'or',p:i});i++;continue}
    if('^⊕'.includes(c)){out.push({k:'xor',p:i});i++;continue}
    if('!~¬'.includes(c)){out.push({k:'not',p:i});i++;continue}
    if(c==="'"||c==='’'){out.push({k:'post',p:i});i++;continue}
    if(c==='('||c===')'){out.push({k:c,p:i});i++;continue}
    if(c==='0'||c==='1'){out.push({k:'const',v:+c,p:i});i++;continue}
    throw err('I don’t understand “'+c+'”.',i);
  }
  return out;
}
function err(m,p){const e=new Error(m);e.pos=p;return e}

/* ---------- parser: OR < XOR < AND < NOT ---------- */
function parse(s){
  const t=tokenize(s);let i=0;
  if(!t.length)throw err('Type an expression, for example A AND B.',0);
  const peek=()=>t[i],eat=k=>{if(t[i]&&t[i].k===k){return t[i++]}return null};
  function bin(next,ops){
    let a=next();
    for(;;){const tk=peek();if(!tk||!ops.includes(tk.k))return a;i++;
      const b=next();
      if(a.t===tk.k&&(tk.k==='and'||tk.k==='or'||tk.k==='xor')&&!a.paren)a.args.push(b);
      else a={t:tk.k,args:[a,b]};}
  }
  const orE=()=>bin(xorE,['or','nor']);
  const xorE=()=>bin(andE,['xor']);
  function andE(){
    let a=notE();
    for(;;){const tk=peek();
      let op=null;
      if(tk&&(tk.k==='and'||tk.k==='nand')){op=tk.k;i++}
      else if(tk&&(tk.k==='var'||tk.k==='const'||tk.k==='('||tk.k==='not'))op='and';// implicit AND: AB, A(B+C)
      if(!op)return a;
      const b=notE();
      if(op==='and'&&a.t==='and'&&!a.paren)a.args.push(b);else a={t:op,args:[a,b]};}
  }
  function notE(){
    if(eat('not')){return post({t:'not',a:notE()})}
    return post(prim());
  }
  function post(n){while(eat('post'))n={t:'not',a:n};return n}
  function prim(){
    const tk=peek();
    if(!tk)throw err('The expression ends too early. Something is missing after the last operator.',s.length);
    if(tk.k==='var'){i++;return{t:'var',n:tk.n}}
    if(tk.k==='const'){i++;return{t:'const',v:tk.v}}
    if(tk.k==='('){i++;const e=orE();if(!eat(')'))throw err('A bracket “(” is never closed.',tk.p);e.paren=true;return e}
    if(tk.k===')')throw err('There is a “)” with nothing to close.',tk.p);
    throw err('Something is missing before “'+s.slice(tk.p).split(/\s/)[0]+'”.',tk.p);
  }
  const e=orE();
  if(i<t.length){const tk=t[i];throw err(tk.k===')'?'There is a “)” with nothing to close.':'I could not read the part starting at “'+s.slice(tk.p)+'”.',tk.p)}
  return e;
}

function vars(n,set){set=set||new Set();
  if(n.t==='var')set.add(n.n);else if(n.t==='not')vars(n.a,set);else if(n.args)n.args.forEach(a=>vars(a,set));
  return set}
function ev(n,env){
  switch(n.t){
    case 'var':return env[n.n];case 'const':return n.v;
    case 'not':return 1-ev(n.a,env);
    case 'and':return n.args.every(a=>ev(a,env))?1:0;
    case 'or':return n.args.some(a=>ev(a,env))?1:0;
    case 'xor':return n.args.reduce((s,a)=>s^ev(a,env),0);
    case 'nand':return ev(n.args[0],env)&&ev(n.args[1],env)?0:1;
    case 'nor':return ev(n.args[0],env)||ev(n.args[1],env)?0:1;
  }
}

/* ---------- formatting ---------- */
const NOT_={words:'NOT ',sym:'¬',code:'!',elec:''};
const OPS={words:{and:' AND ',or:' OR ',xor:' XOR ',nand:' NAND ',nor:' NOR '},
  sym:{and:' ∧ ',or:' ∨ ',xor:' ⊕ ',nand:' ↑ ',nor:' ↓ '},
  code:{and:' && ',or:' || ',xor:' ^ ',nand:' NAND ',nor:' NOR '},
  elec:{and:'·',or:' + ',xor:' ⊕ ',nand:' NAND ',nor:' NOR '}};
const PREC={or:1,nor:1,xor:2,and:3,nand:3,not:4,var:5,const:5};
function fmt(n,st,pp){
  pp=pp||0;let s,p=PREC[n.t];
  if(n.t==='var')return n.n;
  if(n.t==='const')return String(n.v);
  if(n.t==='not'){
    if(st==='elec'){const inner=fmt(n.a,st,5);return (n.a.t==='var'||n.a.t==='const')?inner+'′':'('+fmt(n.a,st,0)+')′'}
    s=NOT_[st]+fmt(n.a,st,4);
  }else s=n.args.map(a=>{const f=fmt(a,st,p+(a.t===n.t?0:.5));return (st!=='elec'&&p<3&&(a.t==='and'||a.t==='nand'))?'('+f+')':f}).join(OPS[st][n.t]);
  return p<pp?'('+s+')':s;
}

/* ---------- simplest sum of products (exact, by search) ---------- */
function simplify(vs,ones){
  const k=vs.length,N=1<<k;
  if(!ones.some(x=>x))return{t:'const',v:0};
  if(ones.every(x=>x))return{t:'const',v:1};
  // cube: for each var 0,1 or 2 (don't care)
  const cubes=[];const tot=Math.pow(3,k);
  for(let c=0;c<tot;c++){
    const d=[];let x=c;for(let q=0;q<k;q++){d.push(x%3);x=Math.floor(x/3)}
    const cover=[];let ok=true;
    for(let m=0;m<N;m++){let inC=true;for(let q=0;q<k;q++){const b=(m>>(k-1-q))&1;if(d[q]!==2&&d[q]!==b){inC=false;break}}
      if(inC){if(!ones[m]){ok=false;break}cover.push(m)}}
    if(ok)cubes.push({d,mask:cover.reduce((a,m)=>a|(1<<m),0),lits:d.filter(v=>v!==2).length});
  }
  const primes=cubes.filter(c=>!cubes.some(o=>o!==c&&(o.mask&c.mask)===c.mask&&o.mask!==c.mask));
  const target=ones.reduce((a,v,m)=>v?a|(1<<m):a,0);
  let best=null;
  const P=primes.length;
  for(let s=1;s<(1<<P);s++){
    let mask=0,terms=0,lits=0;
    for(let q=0;q<P;q++)if(s>>q&1){mask|=primes[q].mask;terms++;lits+=primes[q].lits}
    if(mask!==target)continue;
    if(!best||terms<best.terms||(terms===best.terms&&lits<best.lits))best={s,terms,lits};
  }
  const chosen=primes.filter((_,q)=>best.s>>q&1);
  const key=c=>c.d.map(v=>v===1?'0':v===0?'1':'2').join('');chosen.sort((a,b)=>key(a)<key(b)?-1:1);
  const terms=chosen.map(c=>{const lits=[];c.d.forEach((v,q)=>{if(v===2)return;const n={t:'var',n:vs[q]};lits.push(v?n:{t:'not',a:n})});
    return lits.length===1?lits[0]:{t:'and',args:lits}});
  return terms.length===1?terms[0]:{t:'or',args:terms};
}
function nameOf(vs,ones){
  const key=vs.join('')+':'+ones.join('');
  const names={
    'AB:0001':'This is the AND gate: true only when both are true.',
    'AB:0111':'This is the OR gate: true when at least one is true.',
    'AB:0110':'This is XOR, “exclusive or”: true when exactly one is true.',
    'AB:1110':'This is NAND, “not and”: false only when both are true. Every other gate can be built from NAND alone.',
    'AB:1000':'This is NOR, “not or”: true only when both are false.',
    'AB:1001':'This is XNOR, “equals”: true when A and B are the same.',
    'AB:1101':'This is “if A then B”: false only when A is true and B is false.',
    'ABC:00010111':'This is the majority vote: true when at least two of the three are true.',
    'ABC:01101001':'This is three-input XOR, or odd parity: true when an odd number of inputs are true. It is the sum bit of a binary adder.',
    'ABC:00011011':'This is a selector (multiplexer): A chooses whether the output copies B or C.',
    'ABC:00000001':'True only when all three are true.',
    'ABC:01111111':'True when any one of the three is true.'};
  if(names[key])return names[key];
  if(vs.length===1)return ones.join('')==='10'?'NOT flips the input: true becomes false and false becomes true.':'';
  return '';
}

/* ---------- state ---------- */
const S={expr:'',ast:null,vs:[],env:{},style:'words'};
const box=$('expr'),msg=$('msg');

function setExpr(e,fromInput){
  S.expr=e;if(!fromInput)box.value=e;
  try{
    const ast=parse(e);const vs=[...vars(ast)].sort();
    if(vs.length>MAXV)throw err('Use at most '+MAXV+' different letters, so the truth table stays readable.',0);
    S.ast=ast;S.vs=vs;vs.forEach(v=>{if(!(v in S.env))S.env[v]=0});
    box.removeAttribute('aria-invalid');msg.textContent='';msg.className='msg';
    $('lab').classList.remove('stale');
    try{history.replaceState(null,'','#'+encodeURIComponent(e))}catch(_){}
    document.querySelectorAll('.chips button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.e===e?'true':'false'));
    renderAll();
  }catch(x){
    box.setAttribute('aria-invalid','true');msg.className='msg bad';
    msg.textContent=x.message+(x.pos!=null&&e.length?'':'');
    $('lab').classList.add('stale');
  }
}
function toggle(v){S.env[v]=1-S.env[v];renderLive()}
function setRow(m){S.vs.forEach((v,q)=>S.env[v]=(m>>(S.vs.length-1-q))&1);renderLive()}
function rowIdx(){return S.vs.reduce((a,v)=>a*2+S.env[v],0)}

/* ---------- switches + lamp ---------- */
function renderSwitches(){
  const w=$('switches');w.textContent='';
  if(!S.vs.length){const p=document.createElement('p');p.className='hint';p.textContent='No letters: this expression is a constant.';w.appendChild(p);return}
  S.vs.forEach(v=>{const b=document.createElement('button');b.type='button';b.className='sw';b.dataset.v=v;
    b.addEventListener('click',()=>toggle(v));w.appendChild(b)});
}
function liveSwitches(){
  document.querySelectorAll('#switches .sw').forEach(b=>{const on=S.env[b.dataset.v];
    b.setAttribute('aria-pressed',on?'true':'false');
    b.innerHTML='<span class="sv">'+b.dataset.v+'</span><span class="knob" aria-hidden="true"></span><span class="st">'+(on?'1 true':'0 false')+'</span>';
    b.setAttribute('aria-label',b.dataset.v+' is '+(on?'true':'false')+'. Tap to flip.');});
  const r=ev(S.ast,S.env);
  const L=$('lamp');L.className='lamp'+(r?' on':'');
  $('lampv').textContent=r?'TRUE':'FALSE';
  $('lampx').textContent=fmt(S.ast,S.style);
}

/* ---------- circuit ---------- */
function el(n,a,p){const e=document.createElementNS(SVGNS,n);for(const k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e}
let wires=[];
function renderCircuit(){
  const svg=$('circuit');svg.textContent='';wires=[];
  const ROW=56,COL=104,LEAFW=54;
  // collect leaves in order; depth
  let leafRow=0,maxD=0;
  const nodes=[];
  (function walk(n,d){n._d=d;maxD=Math.max(maxD,d);nodes.push(n);
    if(n.t==='var'||n.t==='const'){n._y=leafRow++*ROW;return}
    const kids=n.t==='not'?[n.a]:n.args;kids.forEach(k=>walk(k,d+1));
    n._y=kids.reduce((s,k)=>s+k._y,0)/kids.length;})(S.ast,0);
  const leaves=nodes.filter(n=>n.t==='var'||n.t==='const');
  const gates=nodes.filter(n=>!(n.t==='var'||n.t==='const'));
  const cols=gates.length?maxD:0;
  const X0=8,gx=d=>X0+LEAFW+30+(cols-d-1)*COL;
  const outX=gates.length?gx(0)+COL-10:X0+LEAFW+40;
  const H=Math.max(leafRow,1)*ROW,W=outX+70;
  svg.setAttribute('viewBox',[0,-ROW/2,W,H].join(' '));
  svg.style.aspectRatio=W+' / '+H;
  svg.style.maxWidth=Math.max(W*1.25,260)+'px';
  const gW=n=>n.t==='not'?40:58;
  const gH=n=>n.t==='not'?30:Math.max(40,(n.args.length)*20+8);
  const wl=el('g',{class:'wires'},svg),gl=el('g',{class:'gates'},svg);
  function outPt(n){
    if(n.t==='var'||n.t==='const')return[X0+LEAFW,n._y];
    return[gx(n._d)+gW(n),n._y];
  }
  // wires
  gates.forEach(g=>{
    const kids=g.t==='not'?[g.a]:g.args,h=gH(g),x=gx(g._d);
    kids.forEach((k,q)=>{
      const py=kids.length===1?g._y:g._y-h/2+(q+.5)*h/kids.length;
      const inset=(g.t==='or'||g.t==='nor'||g.t==='xor')?10:2;
      const [ox,oy]=outPt(k);
      const xm=x-12-(kids.length>1?Math.abs(q-(kids.length-1)/2)*6:0);
      const d=Math.abs(oy-py)<.5?'M'+ox+' '+oy+'H'+(x+inset):'M'+ox+' '+oy+'H'+xm+'V'+py+'H'+(x+inset);
      wires.push({p:el('path',{d},wl),n:k});
    });
  });
  const [rx,ry]=outPt(S.ast);
  wires.push({p:el('path',{d:'M'+rx+' '+ry+'H'+(outX)},wl),n:S.ast});
  // gates
  gates.forEach(g=>{
    const x=gx(g._d),y=g._y,w=gW(g),h=gH(g);
    const G=el('g',{class:'gate',transform:'translate('+x+' '+y+')'},gl);g._el=G;
    let d,bub=0,lx=w*.42;
    if(g.t==='not'){d='M0 '+(-h/2)+'L'+(w-10)+' 0L0 '+(h/2)+'Z';bub=w-5;lx=(w-10)*.36}
    else if(g.t==='and'||g.t==='nand'){const e=g.t==='nand'?10:0,ww=w-e;d='M0 '+(-h/2)+'H'+ww*.5+'C'+(ww*1.08)+' '+(-h/2)+' '+(ww*1.08)+' '+(h/2)+' '+ww*.5+' '+(h/2)+'H0Z';if(e)bub=w-5;lx=ww*.44}
    else{const e=g.t==='nor'?10:0,ww=w-e,s=g.t==='xor'?7:0;
      d='M'+s+' '+(-h/2)+'Q'+(s+ww*.62)+' '+(-h/2)+' '+ww+' 0Q'+(s+ww*.62)+' '+(h/2)+' '+s+' '+(h/2)+'Q'+(s+ww*.28)+' 0 '+s+' '+(-h/2)+'Z';
      if(s)el('path',{class:'xb',d:'M0 '+(-h/2)+'Q'+ww*.28+' 0 0 '+(h/2)},G);
      if(e)bub=w-5;lx=s+ww*.5}
    el('path',{class:'body',d},G);
    if(bub)el('circle',{class:'body',cx:bub,cy:0,r:4.5},G);
    const tx=el('text',g.t==='not'?{x:(w-10)/2,y:-h/2-5,class:'gl','text-anchor':'middle'}:{x:lx,y:4,class:'gl','text-anchor':'middle'},G);tx.textContent=g.t==='not'?'NOT':g.t.toUpperCase();
  });
  // leaves
  leaves.forEach(n=>{
    const G=el('g',{class:'leaf',transform:'translate('+X0+' '+n._y+')'},gl);n._el=G;
    el('rect',{x:0,y:-17,width:LEAFW,height:34,rx:8},G);
    const t=el('text',{x:LEAFW/2-6,y:5,'text-anchor':'middle',class:'ln'},G);t.textContent=n.t==='var'?n.n:n.v;
    const t2=el('text',{x:LEAFW-13,y:5,'text-anchor':'middle',class:'lv'},G);n._lv=t2;
    if(n.t==='var'){G.setAttribute('role','button');G.setAttribute('tabindex','0');G.classList.add('tap');
      G.setAttribute('aria-label','Input '+n.n+', tap to flip');
      G.addEventListener('click',()=>toggle(n.n));
      G.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle(n.n)}});}
  });
  // output lamp
  const O=el('g',{class:'out',transform:'translate('+outX+' '+ry+')'},gl);
  el('circle',{cx:16,cy:0,r:14},O);
  const ot=el('text',{x:16,y:5,'text-anchor':'middle'},O);S._out={g:O,t:ot};
  S._gates=gates;S._leaves=leaves;
}
function liveCircuit(){
  wires.forEach(w=>w.p.setAttribute('class',ev(w.n,S.env)?'on':''));
  S._gates.forEach(g=>g._el.classList.toggle('on',!!ev(g,S.env)));
  S._leaves.forEach(n=>{const v=ev(n,S.env);n._el.classList.toggle('on',!!v);n._lv.textContent=v});
  const r=ev(S.ast,S.env);S._out.g.classList.toggle('on',!!r);S._out.t.textContent=r;
}

/* ---------- truth table ---------- */
function steps(){
  // intermediate gates in evaluation order, without duplicates by text, excluding root and plain NOT of a letter
  const seen=new Set(),out=[];
  (function walk(n){if(n.t==='var'||n.t==='const')return;
    (n.t==='not'?[n.a]:n.args).forEach(walk);
    if(n===S.ast)return;
    const s=fmt(n,S.style);if(!seen.has(s)){seen.add(s);out.push(n)}})(S.ast);
  return out;
}
function renderTable(){
  const t=$('tt');t.textContent='';
  const showSteps=$('stepsT').getAttribute('aria-pressed')==='true';
  const st=showSteps?steps():[];
  const thead=t.createTHead(),hr=thead.insertRow();
  S.vs.forEach(v=>{const th=document.createElement('th');th.scope='col';th.textContent=v;hr.appendChild(th)});
  st.forEach(n=>{const th=document.createElement('th');th.scope='col';th.className='step';th.textContent=fmt(n,S.style);hr.appendChild(th)});
  const thr=document.createElement('th');thr.scope='col';thr.className='res';const fx=fmt(S.ast,S.style);thr.textContent=fx.length<=12?fx:'Result';thr.title=fx;hr.appendChild(thr);
  const tb=t.createTBody();const N=1<<S.vs.length;
  for(let m=0;m<N;m++){
    const env={};S.vs.forEach((v,q)=>env[v]=(m>>(S.vs.length-1-q))&1);
    const tr=tb.insertRow();tr.dataset.m=m;tr.tabIndex=0;
    S.vs.forEach(v=>{const c=tr.insertCell();c.textContent=env[v]});
    st.forEach(n=>{const c=tr.insertCell();c.className='step';c.textContent=ev(n,env)});
    const c=tr.insertCell();const r=ev(S.ast,env);c.className='res'+(r?' t':'');c.textContent=r;
    tr.addEventListener('click',()=>setRow(m));
    tr.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setRow(m)}});
  }
  const ones=[];for(let m=0;m<N;m++){const env={};S.vs.forEach((v,q)=>env[v]=(m>>(S.vs.length-1-q))&1);ones.push(ev(S.ast,env))}
  S.ones=ones;
  const cnt=ones.filter(Boolean).length;
  $('ttnote').textContent=S.vs.length?(N+' rows, one for each way to set '+(S.vs.length===1?'the input':'the '+S.vs.length+' inputs')+'. True in '+cnt+' of them.'):'A constant has a single row.';
}
function liveTable(){
  const m=rowIdx();
  document.querySelectorAll('#tt tbody tr').forEach(tr=>{const cur=+tr.dataset.m===m;tr.classList.toggle('cur',cur);
    if(cur)tr.setAttribute('aria-current','true');else tr.removeAttribute('aria-current')});
}

/* ---------- simplest form ---------- */
function renderSimple(){
  const s=simplify(S.vs,S.ones);
  const a=fmt(S.ast,S.style),b=fmt(s,S.style);
  const same=a.replace(/[\s()]/g,'')===b.replace(/[\s()]/g,'');
  const box=$('simple');
  let html;
  if(s.t==='const')html='<p class="big">Always <b>'+(s.v?'TRUE':'FALSE')+'</b></p><p>'+(s.v?'Every row of the truth table is 1, whatever the inputs. Logicians call this a tautology.':'Every row of the truth table is 0, whatever the inputs. This is a contradiction: it can never be true.')+'</p>';
  else html='<p class="big"><code>'+esc(b)+'</code></p><p>'+(same?'Your expression is already as short as it gets.':'Same truth table as your expression, written with the fewest terms.')+'</p>';
  const nm=nameOf(S.vs,S.ones);if(nm)html+='<p class="name">'+esc(nm)+'</p>';
  const unused=S.vs.filter(v=>!vars(s).has(v));
  if(s.t!=='const'&&unused.length)html+='<p class="name">'+unused.join(' and ')+' '+(unused.length>1?'make':'makes')+' no difference to the result. Flip '+(unused.length>1?'them':'it')+' and watch: the lamp stays the same.</p>';
  box.innerHTML=html;
}
function esc(s){return s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}

/* ---------- Venn ---------- */
const venn=$('venn');let vctx=venn.getContext('2d'),vgeo=null;
function vennGeo(){
  const k=S.vs.length,w=venn.clientWidth||320,h=Math.round(w*(k===3?.78:.66));
  const r=w*(k===3?.21:.24),cx=w/2,cy=k===3?h/2-.05*r:h/2;
  let c=[];
  if(k===1)c=[[cx,cy]];
  else if(k===2)c=[[cx-r*.62,cy],[cx+r*.62,cy]];
  else c=[[cx-r*.6,cy-r*.45],[cx+r*.6,cy-r*.45],[cx,cy+r*.55]];
  return{w,h,r,c};
}
function inside(g,x,y){return g.c.map(([a,b])=>(x-a)*(x-a)+(y-b)*(y-b)<=g.r*g.r?1:0)}
function renderVenn(){
  const wrap=$('vennbox');
  if(S.vs.length<1||S.vs.length>3){wrap.hidden=true;return}
  wrap.hidden=false;
  const g=vgeo=vennGeo(),dpr=Math.min(2,window.devicePixelRatio||1);
  venn.width=Math.round(g.w*dpr);venn.height=Math.round(g.h*dpr);venn.style.height=g.h+'px';
  const W=venn.width,H=venn.height,img=vctx.createImageData(W,H),d=img.data;
  const cur=rowIdx(),k=S.vs.length;
  for(let py=0;py<H;py++)for(let px=0;px<W;px++){
    const m=inside(g,px/dpr,py/dpr).reduce((a,b)=>a*2+b,0);
    const on=S.ones[m],o=(py*W+px)*4;
    let rr=13,gg=19,bb=40;
    if(on){rr=255;gg=180;bb=84}
    if(m===cur){if(on){rr=255;gg=214;bb=150}else{rr=40;gg=54;bb=98}}
    else if(on){rr=196;gg=132;bb=52}
    d[o]=rr;d[o+1]=gg;d[o+2]=bb;d[o+3]=255}
  vctx.putImageData(img,0,0);
  vctx.setTransform(dpr,0,0,dpr,0,0);
  vctx.lineWidth=2;vctx.strokeStyle='#e8ecff';
  g.c.forEach(([a,b])=>{vctx.beginPath();vctx.arc(a,b,g.r,0,Math.PI*2);vctx.stroke()});
  vctx.font='700 18px system-ui,sans-serif';vctx.textAlign='center';vctx.textBaseline='middle';
  const lp=k===1?[[0,-1.25]]:k===2?[[-1.05,-1.05],[1.05,-1.05]]:[[-1.25,-.85],[1.25,-.85],[1.15,.8]];
  g.c.forEach(([a,b],q)=>{const x=a+lp[q][0]*g.r*(k===3?1:.8),y=b+lp[q][1]*g.r*(k===3?1:.8);
    vctx.fillStyle='#0b1020';vctx.beginPath();vctx.arc(x,y,13,0,Math.PI*2);vctx.fill();
    vctx.fillStyle='#e8ecff';vctx.fillText(S.vs[q],x,y+1)});
  vctx.strokeStyle='#26315a';vctx.strokeRect(1,1,g.w-2,g.h-2);
  vctx.setTransform(1,0,0,1,0,0);
  venn.setAttribute('aria-label','Venn diagram of '+fmt(S.ast,'words')+': shaded regions are where it is true. '+S.ones.filter(Boolean).length+' of '+S.ones.length+' regions shaded.');
}
venn.addEventListener('click',e=>{if(!vgeo)return;const r=venn.getBoundingClientRect();
  const b=inside(vgeo,(e.clientX-r.left)*vgeo.w/r.width,(e.clientY-r.top)*vgeo.h/r.height);
  setRow(b.reduce((a,x)=>a*2+x,0))});

/* ---------- live narration ---------- */
function narrate(){
  const r=ev(S.ast,S.env);
  const parts=S.vs.map(v=>v+' is '+(S.env[v]?'true':'false'));
  $('say').textContent=(parts.length?parts.join(', ')+', so ':'')+fmt(S.ast,'words')+' is '+(r?'TRUE':'FALSE')+'.';
}

function renderAll(){renderSwitches();renderCircuit();renderTable();renderSimple();renderVenn();renderLive()}
function renderLive(){liveSwitches();liveCircuit();liveTable();renderVenn();narrate()}

/* ---------- wiring ---------- */
box.addEventListener('input',()=>setExpr(box.value,true));
document.querySelectorAll('.chips button').forEach(b=>b.addEventListener('click',()=>{setExpr(b.dataset.e);}));
document.querySelectorAll('#style button').forEach(b=>b.addEventListener('click',()=>{
  S.style=b.dataset.s;document.querySelectorAll('#style button').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'));
  if(S.ast){renderTable();renderSimple();renderLive()}}));
$('stepsT').addEventListener('click',e=>{const b=e.currentTarget;b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')==='true'?'false':'true');renderTable();liveTable()});
let rz;window.addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{if(S.ast)renderVenn()},120)});

window.addEventListener('hashchange',()=>{try{const h=decodeURIComponent(location.hash.slice(1));if(h&&h!==S.expr){setExpr(h);$('lab').scrollIntoView({behavior:'smooth'})}}catch(_){}});
let start='(A AND B) OR NOT C';
try{if(location.hash.length>1)start=decodeURIComponent(location.hash.slice(1))}catch(_){}
setExpr(start);
requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('ready')));
if(!S.ast)setExpr('(A AND B) OR NOT C');

/* ---------- feedback form ---------- */
(function(){
  const f=$('ask-form');if(!f)return;const s=$('ask-status');
  f.addEventListener('submit',e=>{e.preventDefault();
    const t=$('ask-text').value.trim();if(!t){s.textContent='Please type a few words first.';return}
    s.textContent='Sending…';
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338',{method:'POST',headers:{'Title':'Ask a visitor: Boolean lab'},body:t})
      .then(r=>{if(!r.ok)throw 0;s.textContent='Thank you. Sent.';f.reset()})
      .catch(()=>{s.textContent='Could not send. Please try again later.'});});
})();
})();
