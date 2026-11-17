/* Caption support for the two new illustrations; existing gallery behavior is retained. */
(function () {
  'use strict';
  var dialog=document.getElementById('photo-dialog');
  var caption=document.getElementById('illustration-lightbox-caption');
  if(!dialog||!caption||typeof dialog.showModal!=='function')return;
  var originalLabel=dialog.getAttribute('aria-label');
  var originalDescription=dialog.getAttribute('aria-describedby');
  document.querySelectorAll('.illustration-gallery [data-lightbox]').forEach(function(link){
    link.addEventListener('click',function(){
      caption.textContent=link.dataset.caption;
      caption.hidden=false;
      dialog.classList.add('has-illustration-caption');
      dialog.setAttribute('aria-label',link.dataset.galleryLabel);
      dialog.setAttribute('aria-describedby',caption.id);
    },true);
  });
  dialog.addEventListener('close',function(){
    caption.hidden=true;
    caption.textContent='';
    dialog.classList.remove('has-illustration-caption');
    if(originalLabel===null)dialog.removeAttribute('aria-label');
    else dialog.setAttribute('aria-label',originalLabel);
    if(originalDescription===null)dialog.removeAttribute('aria-describedby');
    else dialog.setAttribute('aria-describedby',originalDescription);
  });
}());
