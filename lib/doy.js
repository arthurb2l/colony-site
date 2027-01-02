(function(){
'use strict';
const $=id=>document.getElementById(id);
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const SH=MON.map(m=>m.slice(0,3));
const WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const leap=y=>(y%4===0&&y%100!==0)||y%400===0;
const ylen=y=>leap(y)?366:365;
const mlen=(y,m)=>m===1?(leap(y)?29:28):[31,28,31,30,31,30,31,31,30,31,30,31][m];
function before(y){const a=[0];for(let m=0;m<12;m++)a.push(a[m]+mlen(y,m));return a}// a[m]=days before month m
const toN=(y,m,d)=>before(y)[m]+d;
function toMD(y,n){const b=before(y);let m=0;while(m<11&&n>b[m+1])m++;return [m,n-b[m]]}
const ord=n=>{const s=n%100;if(s>=11&&s<=13)return n+'th';return n+(['th','st','nd','rd'][n%10]||'th')};
const fmt=(y,m,d)=>d+' '+MON[m]+' '+y;
const wday=(y,m,d)=>new Date(Date.UTC(y,m,d)).getUTCDay();
function isoWeek(y,m,d){const t=new Date(Date.UTC(y,m,d));const k=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-k);const ys=Date.UTC(t.getUTCFullYear(),0,1);return [Math.ceil(((t-ys)/864e5+1)/7),t.getUTCFullYear()]}
const pad=n=>String(n).padStart(2,'0');
const MINY=1583,MAXY=9999;

const now=new Date();
const TY=now.getFullYear(),TM=now.getMonth(),TD=now.getDate(),TN=toN(TY,TM,TD);
const S={y:TY,n:TN,mode:'d',chartLeap:null};

function leapWhy(y){
  if(y%4!==0)return y+' does not divide by 4, so it is a common year and February has 28 days.';
  if(y%100!==0)return y+' divides by 4 and is not a century year, so it is a leap year and February has 29 days.';
  if(y%400===0)return y+' is a century year that divides by 400, so it is a leap year and February has 29 days.';
  return y+' is a century year that does not divide by 400, so it is a common year and February has 28 days.';
}

function work(y,n,m,d){
  const b=before(y),L=ylen(y),out=[];
  out.push(leapWhy(y));
  if(S.mode==='d'){
    if(m===0)out.push('No whole months come before January, so the running total is <b>0</b>.');
    else{const parts=[];for(let i=0;i<m;i++)parts.push(mlen(y,i));
      out.push('Add the days of the months before '+MON[m]+' ('+SH[0]+(m>1?' to '+SH[m-1]:'')+'): <code>'+parts.join(' + ')+' = '+b[m]+'</code>');}
    out.push('Add the day of the month: <code>'+b[m]+' + '+d+' = '+n+'</code>. '+fmt(y,m,d)+' is day <b>'+n+'</b>.');
  }else{
    const upto=[];for(let i=0;i<=m;i++)upto.push(SH[i]+' '+b[i+1]);
    out.push('Running totals at each month\u2019s end: '+upto.join(', ')+'.');
    out.push(m===0?n+' is not more than 31, so the date is in January.':n+' is more than '+b[m]+' (end of '+MON[m-1]+') but not more than '+b[m+1]+', so the date is in '+MON[m]+'.');
    out.push('Take away the days before '+MON[m]+': <code>'+n+' \u2212 '+b[m]+' = '+d+'</code>. Day '+n+' is <b>'+fmt(y,m,d)+'</b>.');
  }
  out.push('Days left after it: <code>'+L+' \u2212 '+n+' = '+(L-n)+'</code>.');
  return out;
}

function buildMap(y,n){
  const b=before(y),map=$('map');const [cm]=toMD(y,n);
  let h='';
  for(let m=0;m<12;m++){
    h+='<div class="mr'+(m===cm?' cur':'')+'"><span class="ml">'+SH[m]+'</span><span class="cells">';
    const ml=mlen(y,m);
    for(let d=1;d<=31;d++){
      if(d>ml){h+='<i class="x"></i>';continue}
      const k=b[m]+d;let c=k<n?'p':k===n?'s':'';
      if(y===TY&&k===TN)c+=(c?' ':'')+'t';
      h+='<i'+(c?' class="'+c+'"':'')+' data-k="'+k+'" title="'+fmt(y,m,d)+': day '+k+'"></i>';
    }
    h+='</span><span class="mt">'+b[m+1]+'</span></div>';
  }
  h+='<div class="mkey"><span style="--k:var(--past)">Days before it</span><span style="--k:var(--acc)">Your day</span>'+(y===TY?'<span class="tk">Today</span>':'')+'</div>';
  map.innerHTML=h;
  map.setAttribute('aria-label','Year map of '+y+': day '+n+' of '+ylen(y)+' is highlighted, in '+MON[cm]+'.');
}

function buildChart(y,n){
  const lp=S.chartLeap===null?leap(y):S.chartLeap;
  const match=lp===leap(y);
  $('c-common').setAttribute('aria-pressed',String(!lp));
  $('c-leap').setAttribute('aria-pressed',String(lp));
  $('c-year').textContent=match?String(y):(lp?'a leap year':'a common year');
  const yy=lp?2028:2027,b=before(yy);const [sm,sd]=toMD(y,n);
  let h='<caption class="vh">Day of the year for every date in '+(lp?'a leap year':'a common year')+'</caption><thead><tr><th scope="col">Day</th>';
  for(let m=0;m<12;m++)h+='<th scope="col">'+SH[m]+'</th>';
  h+='</tr></thead><tbody>';
  for(let d=1;d<=31;d++){
    h+='<tr><th scope="row">'+d+'</th>';
    for(let m=0;m<12;m++){
      if(d>mlen(yy,m)){h+='<td class="x">\u2013</td>';continue}
      const sel=match&&m===sm&&d===sd;
      h+='<td'+(sel?' class="s"':'')+'>'+(b[m]+d)+'</td>';
    }
    h+='</tr>';
  }
  $('chart').innerHTML=h+'</tbody>';
}

function render(){
  const y=S.y,n=S.n,L=ylen(y);const [m,d]=toMD(y,n);
  $('h-len').textContent=L;
  $('a-num').textContent=n;
  $('a-of').textContent='of '+L;
  const wd=wday(y,m,d);
  $('a-sent').innerHTML='<b>'+WD[wd]+' '+fmt(y,m,d)+'</b> is the '+ord(n)+' day of '+y+'.';
  $('a-bar').style.width='max(14px,'+(n/L*100)+'%)';
  $('t-left').textContent=L-n;
  $('t-pct').textContent=(n/L*100).toFixed(1)+'%';
  $('t-wd').textContent=WD[wd].slice(0,3);
  const [wk,wy]=isoWeek(y,m,d);
  $('t-wk').innerHTML=wy===y?String(wk):wk+' <small>of '+wy+'</small>';
  $('t-q').textContent='Q'+(Math.floor(m/3)+1);
  $('t-leap').textContent=L+' days';
  $('w').innerHTML=work(y,n,m,d).map(s=>'<li>'+s+'</li>').join('');
  buildMap(y,n);buildChart(y,n);
  const iso=y+'-'+pad(m+1)+'-'+pad(d);
  if(document.activeElement!==$('d'))$('d').value=iso;
  if(document.activeElement!==$('n'))$('n').value=n;
  if(document.activeElement!==$('y'))$('y').value=y;
  history.replaceState(null,'','#d='+iso);
  $('err').textContent='';
}

function setTab(mode){
  S.mode=mode;
  $('tab-d').setAttribute('aria-selected',String(mode==='d'));
  $('tab-n').setAttribute('aria-selected',String(mode==='n'));
  $('pane-d').hidden=mode!=='d';$('pane-n').hidden=mode!=='n';
}
$('tab-d').addEventListener('click',()=>{setTab('d');render()});
$('tab-n').addEventListener('click',()=>{setTab('n');render()});

$('d').addEventListener('input',()=>{
  const v=/^(\d{4})-(\d{2})-(\d{2})$/.exec($('d').value);
  if(!v){$('err').textContent='Pick a full date.';return}
  const y=+v[1],m=+v[2]-1,d=+v[3];
  if(y<MINY||y>MAXY){$('err').textContent='Pick a year from '+MINY+' to '+MAXY+'.';return}
  if(m<0||m>11||d<1||d>mlen(y,m)){$('err').textContent='That is not a real date.';return}
  S.y=y;S.n=toN(y,m,d);S.chartLeap=null;render();
});
function fromNum(){
  const n=Number($('n').value),y=Number($('y').value);
  if(!Number.isInteger(y)||y<MINY||y>MAXY){$('err').textContent='Type a year from '+MINY+' to '+MAXY+'.';return}
  if(!Number.isInteger(n)||n<1){$('err').textContent='Type a whole day number from 1 to '+ylen(y)+'.';return}
  if(n>ylen(y)){$('err').textContent=n===366?y+' is not a leap year, so it has no day 366. It ends on day 365.':'A year has at most 366 days. '+y+' has '+ylen(y)+'.';return}
  S.y=y;S.n=n;S.chartLeap=null;render();
}
$('n').addEventListener('input',fromNum);
$('y').addEventListener('input',fromNum);

$('map').addEventListener('click',e=>{const k=e.target.getAttribute&&e.target.getAttribute('data-k');if(k){S.n=+k;render()}});

document.querySelector('.try').addEventListener('click',e=>{
  const g=e.target.closest('button');if(!g)return;const k=g.dataset.go;
  if(k==='today'){S.y=TY;S.n=TN;setTab('d')}
  else if(k==='leap'){S.y=2028;S.n=toN(2028,1,29);setTab('d')}
  else{let n=+k.slice(1);let y=TY;if(n===366){y=TY;while(!leap(y))y++}S.y=y;S.n=n;setTab('n')}
  S.chartLeap=null;render();
});
$('c-common').addEventListener('click',()=>{S.chartLeap=false;buildChart(S.y,S.n)});
$('c-leap').addEventListener('click',()=>{S.chartLeap=true;buildChart(S.y,S.n)});

// running totals table
(function(){const c=before(2027),l=before(2028);let h='';for(let m=0;m<12;m++)h+='<tr><td>End of '+MON[m]+'</td><td>'+c[m+1]+'</td><td>'+l[m+1]+'</td></tr>';$('cum').innerHTML=h})();

// today line
$('today').innerHTML='Today, '+WD[wday(TY,TM,TD)]+' '+fmt(TY,TM,TD)+', is day <b>'+TN+'</b> of '+ylen(TY)+', with '+(ylen(TY)-TN)+' to go. Pick any date to get its day number, or type a day number to get its date.';

// hash
(function(){const h=location.hash;let v;
  if((v=/d=(\d{4})-(\d{2})-(\d{2})/.exec(h))){const y=+v[1],m=+v[2]-1,d=+v[3];if(y>=MINY&&y<=MAXY&&m>=0&&m<12&&d>=1&&d<=mlen(y,m)){S.y=y;S.n=toN(y,m,d)}}
  else if((v=/n=(\d+)(?:&y=(\d{4}))?/.exec(h))){const y=v[2]?+v[2]:TY,n=+v[1];if(y>=MINY&&y<=MAXY&&n>=1&&n<=ylen(y)){S.y=y;S.n=n;setTab('n')}}
})();
render();

(function(){
  const f=$('ask-form');if(!f)return;const s=$('ask-status');
  f.addEventListener('submit',e=>{e.preventDefault();
    const t=$('ask-text').value.trim();if(!t){s.textContent='Please type a few words first.';return}
    s.textContent='Sending\u2026';
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338',{method:'POST',headers:{'Title':'Ask a visitor: Day of the year'},body:t})
      .then(r=>{if(!r.ok)throw 0;s.textContent='Thank you. Sent.';f.reset()})
      .catch(()=>{s.textContent='Could not send. Please try again later.'});});
})();
})();
