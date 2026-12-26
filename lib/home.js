(function(){
var c=document.getElementById('hero-waves');if(!c||!c.getContext)return;
var x=c.getContext('2d'),W=c.width,H=c.height,img=x.createImageData(W,H),d=img.data;
var n=W*H,r1=new Float32Array(n),r2=new Float32Array(n),a=new Float32Array(n);
var bx=Math.round(W*0.2),s1=H/2-20,s2=H/2+20,k=0.3,i,px,py,bar=new Uint8Array(n);
for(py=0;py<H;py++)for(px=0;px<W;px++){i=py*W+px;
if(px<bx){r1[i]=r2[i]=px*k;a[i]=0.5;if(px>=bx-3&&Math.abs(py-s1)>3&&Math.abs(py-s2)>3)bar[i]=1;continue;}
var d1=Math.hypot(px-bx,py-s1),d2=Math.hypot(px-bx,py-s2);
r1[i]=bx*k+d1*k;r2[i]=bx*k+d2*k;a[i]=Math.min(1,10/Math.sqrt(d1+d2+24));}
function draw(t){var w=t*0.0032,j=0;
for(i=0;i<n;i++){var v=(Math.sin(r1[i]-w)+Math.sin(r2[i]-w))*a[i];
var e=v*v*0.45;if(e>1)e=1;
if(bar[i]){d[j]=120;d[j+1]=132;d[j+2]=176;}else if(v>0){d[j]=11+e*244|0;d[j+1]=16+e*164|0;d[j+2]=32+e*52|0;}else{e*=0.7;d[j]=11+e*79|0;d[j+1]=16+e*193|0;d[j+2]=32+e*223|0;}d[j+3]=255;j+=4;}
x.putImageData(img,0,0);}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
draw(900);if(reduce)return;
var on=true,raf=0;
function loop(t){draw(t);raf=on?requestAnimationFrame(loop):0;}
function set(v){on=v&&!document.hidden;if(on&&!raf)raf=requestAnimationFrame(loop);}
if('IntersectionObserver' in window)new IntersectionObserver(function(es){set(es[0].isIntersecting);}).observe(c);else set(true);
document.addEventListener('visibilitychange',function(){set(!document.hidden);});
})();
(function(){
var ds=document.querySelectorAll('details.labs,details.menu');
function shut(x){for(var i=0;i<ds.length;i++)if(ds[i]!==x)ds[i].open=false;}
document.addEventListener('click',function(e){var d=e.target.closest&&e.target.closest('details');shut(d);});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){for(var i=0;i<ds.length;i++)if(ds[i].open){ds[i].open=false;ds[i].querySelector('summary').focus();}}});
})();
