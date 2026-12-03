/* Legwork deck: one 1920x1080 slide at a time, scaled to the window. Arrows, space or a tap move;
   N shows the speaker notes; F goes full screen. Each slide's dot field starts when the slide does. */
(function () {
  'use strict';
  const deck = document.getElementById('deck'), hint = document.getElementById('hint');
  const slides = Array.prototype.slice.call(deck.querySelectorAll('section'));
  let cur = -1, stop = null;

  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    deck.style.transform = 'translate(' + (innerWidth - 1920 * s) / 2 + 'px,' + (innerHeight - 1080 * s) / 2 + 'px) scale(' + s + ')';
  }
  function show(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    if (i === cur) return;
    if (stop) { stop(); stop = null; }
    slides.forEach(function (el, j) { el.classList.toggle('on', j === i); el.setAttribute('aria-hidden', j === i ? 'false' : 'true'); });
    cur = i;
    try { history.replaceState(null, '', '#' + (i + 1)); } catch (e) { /* file preview */ }
    const cv = slides[i].querySelector('canvas.emb');
    if (cv && window.LegworkEmbed) {
      try { stop = window.LegworkEmbed(JSON.parse(cv.dataset.cfg), cv); } catch (e) { stop = null; }
    }
  }
  function quiet() { hint.classList.add('gone'); }

  addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].indexOf(k) >= 0) { e.preventDefault(); show(cur + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].indexOf(k) >= 0) { e.preventDefault(); show(cur - 1); }
    else if (k === 'Home') show(0);
    else if (k === 'End') show(slides.length - 1);
    else if (/^[1-9]$/.test(k)) show(Number(k) - 1);
    else if (k === 'n' || k === 'N') document.body.classList.toggle('show-notes');
    else if (k === 'f' || k === 'F') {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    } else return;
    quiet();
  });
  addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('a, aside')) return;
    show(e.clientX < innerWidth * .25 ? cur - 1 : cur + 1);
    quiet();
  });
  let sx = null;
  addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', function (e) {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx;
    sx = null;
    if (Math.abs(dx) > 50) { show(dx < 0 ? cur + 1 : cur - 1); quiet(); }
  }, { passive: true });
  addEventListener('resize', fit);
  setTimeout(quiet, 6000);
  fit();
  const n = parseInt(location.hash.slice(1), 10);
  show(n >= 1 ? n - 1 : 0);
})();
