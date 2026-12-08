/* ==========================================================================
   js/ui/footer-flow.js
   PC: the footer is frozen under the page (header · drawer · footer never move).
   Phone: the footer scrolls with the content instead, so it never eats screen space.
   Layout only — moves the footer element between two parents.
   ========================================================================== */
'use strict';
(function(){
  const foot = document.querySelector('.app-footer'), ms = document.querySelector('.main-scroll');
  if(!foot || !ms || !ms.parentElement) return;
  const mq = window.matchMedia('(max-width:768px)');
  function place(){
    if(mq.matches){ if(foot.parentElement !== ms) ms.appendChild(foot); }
    else if(foot.parentElement === ms){ ms.parentElement.insertBefore(foot, ms.nextSibling); }
  }
  if(mq.addEventListener) mq.addEventListener('change', place); else mq.addListener(place);
  place();
})();
