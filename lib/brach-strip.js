// Mirrors the three result tiles into the compact strip above Race (shown on narrow screens).
(function(){
  var cells=document.querySelectorAll('.strip b[data-m]');
  function sync(){
    cells.forEach(function(c){
      var src=document.getElementById(c.getAttribute('data-m'));
      if(!src)return;
      c.textContent=src.textContent;
      c.classList.toggle('ph',src.classList.contains('ph')||src.textContent==='–');
    });
  }
  var mo=new MutationObserver(sync);
  ['t-you','t-best','t-ramp'].forEach(function(id){
    var el=document.getElementById(id);
    if(el)mo.observe(el,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class']});
  });
  sync();
})();
