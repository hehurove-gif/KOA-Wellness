/* Esqueletos de carga: solo con JS (sin JS el contenido nunca se oculta). Se retiran en load + fuentes, o a los 3.5 s. */
(function(){var d=document,h=d.documentElement,done=false,els=[];
h.classList.add('skel-on');
function finish(){if(done)return;done=true;h.classList.remove('skel-on');h.classList.add('skel-done');
els.forEach(function(e){e.removeAttribute('aria-hidden')});if(d.body)d.body.removeAttribute('aria-busy');}
function start(){els=[].slice.call(d.querySelectorAll('[data-sk]'));
els.forEach(function(e){e.setAttribute('aria-hidden','true')});d.body.setAttribute('aria-busy','true');if(done){finish()}}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start);else start();
var loaded=d.readyState==='complete',fonts=!(d.fonts&&d.fonts.ready);
function check(){if(loaded&&fonts)finish()}
if(!loaded)addEventListener('load',function(){loaded=true;check()});
if(!fonts)d.fonts.ready.then(function(){fonts=true;check()},function(){fonts=true;check()});
setTimeout(finish,3500);window.koaSkeleton={finish:finish,isActive:function(){return !done}};
check();})();
