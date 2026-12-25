(function(){
'use strict';
var LISTS=[
[['dorvak','lantern'],['mirelo','bridge'],['tasken','salt'],['plovi','ladder'],['ganesh','winter'],['ulbro','kettle'],['fenya','orchard'],['kuzat','button'],['seliv','thunder'],['ravno','pillow'],['obrik','harbour',['harbor']],['tumel','candle']],
[['zarnik','mirror'],['pelko','basket'],['vimra','island'],['hostu','feather'],['lindar','hammer'],['quova','meadow'],['brisel','window'],['oktan','spoon'],['yaru','garden'],['memvo','anchor'],['difra','blanket'],['sorek','tunnel']]
];
var KEY='testing-effect-v1',DAY=864e5,WAIT=DAY;
var stage=document.getElementById('stage'),stepEls=document.querySelectorAll('#steps li');
var S=load();
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch(e){return null}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a}
function el(tag,attrs,kids){var e=document.createElement(tag);if(attrs)for(var k in attrs){if(k==='text')e.textContent=attrs[k];else if(k==='cls')e.className=attrs[k];else e.setAttribute(k,attrs[k])}(kids||[]).forEach(function(c){if(c)e.appendChild(typeof c==='string'?document.createTextNode(c):c)});return e}
function btn(label,fn,cls){var b=el('button',{type:'button',cls:cls||''},[label]);b.addEventListener('click',fn);return b}
function clear(){stage.textContent='';var r=stage.getBoundingClientRect();if(r.top<0)stage.scrollIntoView({block:'start'})}
function mark(n){stepEls.forEach(function(li,i){li.className=i<n?'done':(i===n?'now':'');if(i===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')})}
function pairs(){return LISTS[S.list]}
function norm(s){return String(s||'').toLowerCase().replace(/[^a-z]/g,' ').trim().replace(/^(a|an|the)\s+/,'').replace(/\s+/g,'')}
function lev(a,b){var m=a.length,n=b.length,d=[],i,j;for(i=0;i<=m;i++){d[i]=[i]}for(j=1;j<=n;j++)d[0][j]=j;for(i=1;i<=m;i++)for(j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n]}
function correct(p,typed){var t=norm(typed);if(!t)return false;var ok=[p[1]].concat(p[2]||[]);return ok.some(function(w){w=norm(w);return t===w||t===w+'s'||(w.length>=5&&lev(t,w)<=1)})}
function focusLater(e){setTimeout(function(){e.focus({preventScroll:true})},30)}
function fmtDate(t){return new Date(t).toLocaleString(undefined,{weekday:'long',hour:'2-digit',minute:'2-digit'})}

function start(){
  var list=S&&typeof S.list==='number'?(S.list+1)%LISTS.length:0;
  var order=shuffle(LISTS[list].map(function(p,i){return i}));
  var groups={};order.forEach(function(i,k){groups[i]=k<6?'rr':'rc'});
  S={list:list,groups:groups,stage:0,runs:(S&&S.runs)||0};save();learn();
}
function intro(){
  mark(0);clear();
  stage.appendChild(el('h2',{text:'Ready? Six minutes now, two minutes in two days'}));
  stage.appendChild(el('p',{},['Learn, practise, take a one-minute break, then a short test. The second test, two days from now, is where the answer is.']));
  stage.appendChild(el('div',{cls:'cta'},[btn('Start the experiment',start,'go big')]));
  stage.appendChild(el('p',{cls:'exl'},['Example: the two kinds of practice']));
  var ex=el('div',{cls:'ex','aria-hidden':'true'},[
    el('div',{cls:'card rr'},[el('span',{cls:'tag rr',text:'Reread'}),el('span',{cls:'w',text:'vexil'}),el('span',{cls:'m',text:'= river'})]),
    el('div',{cls:'card rc'},[el('span',{cls:'tag rc',text:'Recall'}),el('span',{cls:'w',text:'vexil'}),el('span',{cls:'m q',text:'= ?'})])]);
  stage.appendChild(ex);
  stage.appendChild(el('p',{cls:'mute'},['Reread shows the answer. Recall makes you bring it back first. Your words and scores stay in this browser, so come back on the same device.']));
}
function learn(){
  mark(0);var order=shuffle(pairs().map(function(p,i){return i})),k=0;
  function show(){
    clear();var i=order[k],p=pairs()[i];
    stage.appendChild(el('h2',{text:'Learn the words'}));
    stage.appendChild(el('p',{cls:'mute'},['Read each pair and try to remember the meaning. Word '+(k+1)+' of 12.']));
    stage.appendChild(prog(k/12));
    stage.appendChild(el('div',{cls:'card'},[el('span',{cls:'w',text:p[0]}),el('span',{cls:'m',text:'= '+p[1]})]));
    var nb=btn(k<11?'Next word':'Start practising',function(){k++;if(k<12)show();else{S.stage=1;save();practise()}},'go');
    nb.disabled=true;setTimeout(function(){nb.disabled=false;nb.focus()},1500);
    stage.appendChild(el('div',{cls:'row'},[nb]));
  }
  show();
}
function prog(f){var b=el('div',{cls:'bar','aria-hidden':'true'},[el('i')]);b.firstChild.style.width=Math.round(f*100)+'%';return b}
function practise(){
  mark(1);var seq=shuffle(pairs().map(function(p,i){return i})).concat(shuffle(pairs().map(function(p,i){return i}))),k=0;
  function show(){
    clear();var i=seq[k],p=pairs()[i],g=S.groups[i];
    stage.appendChild(el('h2',{text:'Practise'}));
    stage.appendChild(el('p',{cls:'mute'},['Turn '+(k+1)+' of 24. Each word comes up twice. '+(g==='rr'?'This one is a reread word: just read it again.':'This one is a recall word: type what it means, then check.')]));
    stage.appendChild(prog(k/24));
    var card=el('div',{cls:'card '+g},[el('span',{cls:'tag '+g,text:g==='rr'?'Reread':'Recall'}),el('span',{cls:'w',text:p[0]})]);
    stage.appendChild(card);
    var next=function(){k++;if(k<24)show();else{S.stage=2;save();pause()}};
    if(g==='rr'){
      card.appendChild(el('span',{cls:'m',text:'= '+p[1]}));
      var nb=btn('Next',next,'go');nb.disabled=true;setTimeout(function(){nb.disabled=false;nb.focus()},2500);
      stage.appendChild(el('div',{cls:'row'},[nb]));
    }else{
      var inp=el('input',{type:'text',autocomplete:'off',autocapitalize:'none',spellcheck:'false','aria-label':'Meaning of '+p[0],placeholder:'It means…'});
      var fb=el('p',{cls:'fb',role:'status'});
      var cb=btn('Check',check,'go');
      var f=el('form',{cls:'ans'},[inp,cb]);
      f.addEventListener('submit',function(e){e.preventDefault();check()});
      stage.appendChild(f);stage.appendChild(fb);
      var done=false;
      function check(){
        if(done){next();return}
        done=true;var ok=correct(p,inp.value);inp.readOnly=true;
        card.appendChild(el('span',{cls:'m',text:'= '+p[1]}));card.classList.add(ok?'right':'wrong');
        fb.textContent=ok?'Right.':(inp.value.trim()?'Not quite. It means '+p[1]+'.':'It means '+p[1]+'.');fb.className='fb '+(ok?'ok':'no');
        cb.textContent='Next';cb.focus();
      }
      focusLater(inp);
    }
  }
  show();
}
function pause(){
  mark(2);clear();var left=60,score=0,q;
  stage.appendChild(el('h2',{text:'One-minute break'}));
  stage.appendChild(el('p',{cls:'mute'},['A short break clears what is still in your head from a moment ago, so the test measures memory, not echo. Do some quick sums until the timer ends.']));
  var tm=el('p',{cls:'sum','aria-live':'off'});var qq=el('p',{cls:'mathq'});
  var inp=el('input',{type:'text',inputmode:'numeric',autocomplete:'off','aria-label':'Answer'});
  var f=el('form',{cls:'ans'},[inp,btn('Enter',function(){f.requestSubmit?f.requestSubmit():sub()},'go')]);
  var fb=el('p',{cls:'fb',role:'status'});
  stage.appendChild(tm);stage.appendChild(qq);stage.appendChild(f);stage.appendChild(fb);
  function nq(){var a=10+Math.floor(Math.random()*40),b=2+Math.floor(Math.random()*30);q=[a,b];qq.textContent=a+' + '+b+' = ?';inp.value=''}
  function sub(){if(+inp.value===q[0]+q[1]){score++;fb.textContent='Right ('+score+')';fb.className='fb ok'}else{fb.textContent=q[0]+' + '+q[1]+' = '+(q[0]+q[1]);fb.className='fb no'}nq();inp.focus()}
  f.addEventListener('submit',function(e){e.preventDefault();sub()});
  nq();focusLater(inp);
  function tick(){tm.textContent=left+' s';if(left<=0){S.stage=3;save();test('now');return}left--;setTimeout(tick,1000)}
  tick();
}
function test(which){
  mark(which==='now'?3:4);var order=shuffle(pairs().map(function(p,i){return i})),k=0,res={};
  function show(){
    clear();var i=order[k],p=pairs()[i];
    stage.appendChild(el('h2',{text:which==='now'?'Test: what does each word mean?':'Second test, after '+ago()}));
    stage.appendChild(el('p',{cls:'mute'},['Word '+(k+1)+' of 12. No answers are shown until the end. Leave it blank if you do not know.']));
    stage.appendChild(prog(k/12));
    stage.appendChild(el('div',{cls:'card'},[el('span',{cls:'w',text:p[0]})]));
    var inp=el('input',{type:'text',autocomplete:'off',autocapitalize:'none',spellcheck:'false','aria-label':'Meaning of '+p[0],placeholder:'It means…'});
    var f=el('form',{cls:'ans'},[inp,btn(k<11?'Next':'See my result',go,'go')]);
    f.addEventListener('submit',function(e){e.preventDefault();go()});
    stage.appendChild(f);focusLater(inp);
    function go(){res[i]=correct(p,inp.value)?1:0;k++;if(k<12)show();else finish()}
  }
  function finish(){
    S[which]=res;if(which==='now'){S.t0=Date.now();S.stage=4}else{S.t1=Date.now();S.stage=5;S.runs=(S.runs||0)+1}
    save();results();
  }
  show();
}
function ago(){var h=Math.round((Date.now()-S.t0)/36e5);return h>=48?Math.round(h/24)+' days':h+' hours'}
function count(r,g){var n=0;for(var i in S.groups)if(S.groups[i]===g&&r&&r[i])n++;return n}
function chart(){
  var W=420,H=250,base=196,top=34,cols=[['Reread','rr','#8fe3ff'],['Recall','rc','#ffb454']],tests=[['Test now','now']];
  if(S.later)tests.push(['After '+ago2(),'later']);
  var svg='<svg class="res" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Words remembered out of 6 for each group"><line class="ax" x1="20" x2="'+(W-20)+'" y1="'+base+'" y2="'+base+'"/>';
  var gw=(W-40)/tests.length;if(tests.length===1){W=W;}
  tests.forEach(function(t,ti){
    var cx=20+gw*ti+gw/2;
    cols.forEach(function(c,ci){
      var n=count(S[t[1]],c[1]),h=(base-top)*n/6,x=cx+(ci?6:-6-74);
      svg+='<rect x="'+x+'" y="'+(base-h)+'" width="74" height="'+Math.max(h,2)+'" rx="6" fill="'+c[2]+'"/>';
      svg+='<text class="big" x="'+(x+37)+'" y="'+(base-h-8)+'" text-anchor="middle">'+n+'/6</text>';
      svg+='<text x="'+(x+37)+'" y="'+(base+20)+'" text-anchor="middle">'+c[0]+'</text>';
    });
    svg+='<text x="'+cx+'" y="'+(base+42)+'" text-anchor="middle" style="fill:#a9b3dc">'+t[0]+'</text>';
  });
  var d=document.createElement('div');d.innerHTML=svg+'</svg>';return d.firstChild;
}
function ago2(){var h=Math.round((S.t1-S.t0)/36e5);return h>=48?Math.round(h/24)+' days':h+' hours'}
function wordlist(r){
  var ul=el('ul',{cls:'wl'});
  pairs().forEach(function(p,i){var g=S.groups[i];ul.appendChild(el('li',{cls:r[i]?'y':'x'},[el('b',{text:p[0]}),' = '+p[1]+' ',el('span',{cls:g,text:(g==='rr'?'reread':'recall')+(r[i]?' ✓':' ✗')})]))});
  return ul;
}
function results(){
  clear();var later=!!S.later;mark(later?5:4);
  var a=count(S.now,'rr'),b=count(S.now,'rc');
  stage.appendChild(el('h2',{text:later?'Your two-day result':'Your result today'}));
  stage.appendChild(chart());
  var v=el('div',{cls:'verdict'});stage.appendChild(v);
  if(!later){
    v.appendChild(el('p',{},[a>b?'Rereading is ahead today, '+a+' to '+b+'. That is what the 2006 study found five minutes after practice too.':a<b?'Recall is already ahead, '+b+' to '+a+'.':'A tie today, '+a+' each.',' The real test comes later: memories practised by recall tend to fade more slowly.']));
    var when=S.t0+2*DAY;
    v.appendChild(el('p',{},[el('b',{text:'Come back on '+fmtDate(when)+'.'}),' Use this same browser. The second test opens after one day, but two days is the fair comparison.']));
    stage.appendChild(el('p',{cls:'mute'},['Do not look the words up or practise them in between: that would spoil the test. The list stays hidden until you have taken the second test.']));
    stage.appendChild(el('div',{cls:'row'},[btn('Start over with a new word list',function(){if(confirm('Throw away this run and start again?'))start()})]));
  }else{
    var c=count(S.later,'rr'),d=count(S.later,'rc');
    var lostA=a-c,lostB=b-d;
    v.appendChild(el('p',{},[d>c?'Recall won: you kept '+d+' of the 6 recall words and '+c+' of the 6 reread words.':d<c?'Rereading won this time, '+c+' to '+d+'. With only 6 words a side, one run can go either way.':'A tie: '+c+' each.']));
    v.appendChild(el('p',{},['Since the first test you lost '+lostA+' reread '+(lostA===1?'word':'words')+' and '+lostB+' recall '+(lostB===1?'word':'words')+'. In the research, the recall words are the ones that fade more slowly.']));
    stage.appendChild(wordlist(S.later));
    stage.appendChild(el('div',{cls:'row'},[btn('Run it again with new words',start,'go')]));
  }
}
function waiting(){
  var left=S.t0+WAIT-Date.now();
  if(left<=0){
    mark(4);clear();
    stage.appendChild(el('h2',{text:'Welcome back: time for the second test'}));
    stage.appendChild(el('p',{},['It has been '+ago()+' since your first test. Same 12 words, no answers until the end.']));
    stage.appendChild(el('div',{cls:'row'},[btn('Start the second test',function(){test('later')},'go')]));
    stage.appendChild(el('p',{cls:'mute'},['Your first result stays hidden until you finish, so it cannot nudge you.']));
    return;
  }
  results();
}
function boot(){
  if(!S||S.stage==null||!LISTS[S.list])return intro();
  if(S.stage===5)return results();
  if(S.stage===4)return waiting();
  // An unfinished run cannot be resumed fairly (the timing would be off), so start it again.
  mark(-1);clear();
  stage.appendChild(el('h2',{text:'You left in the middle of a run'}));
  stage.appendChild(el('p',{},['Learning and practice have to happen in one sitting for the test to be fair, so this run starts again from the first word.']));
  stage.appendChild(el('div',{cls:'row'},[btn('Start again',function(){S.list=(S.list+LISTS.length-1)%LISTS.length;start()},'go')]));
}
boot();
})();
