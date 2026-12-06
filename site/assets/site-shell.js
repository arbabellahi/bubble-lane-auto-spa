/* Shared navigation only. Service selection and decorative motion have separate owners. */
(function(){'use strict';
var header=document.querySelector('#site-header'),toggle=document.querySelector('.menu-toggle'),nav=document.querySelector('#main-nav'),frame=0;
function update(){frame=0;if(header)header.classList.toggle('scrolled',window.scrollY>30);}
function close(){if(!nav||!toggle)return;nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open navigation');}
if(toggle&&nav){toggle.addEventListener('click',function(){var open=toggle.getAttribute('aria-expanded')!=='true';nav.classList.toggle('open',open);toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');});nav.querySelectorAll('a').forEach(function(a){a.addEventListener('click',close);});document.addEventListener('click',function(e){if(!nav.contains(e.target)&&!toggle.contains(e.target))close();});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){close();toggle.focus();}});}
window.addEventListener('scroll',function(){if(!frame)frame=requestAnimationFrame(update);},{passive:true});window.addEventListener('resize',function(){if(window.innerWidth>1100)close();},{passive:true});update();var year=document.querySelector('#year');if(year)year.textContent=String(new Date().getFullYear());
}());
