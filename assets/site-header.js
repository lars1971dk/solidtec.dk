// Fælles topmenu for undersider: mobilmenu og komprimering ved scroll.
(function () {
  var hdr = document.querySelector('header.site-header');
  if (!hdr) return;
  var btn = hdr.querySelector('.sh-menu-btn');
  var panel = hdr.querySelector('.sh-panel');

  function setOpen(open) {
    panel.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btn.addEventListener('click', function () {
    setOpen(!panel.classList.contains('open'));
  });
  panel.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { setOpen(false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel.classList.contains('open')) { setOpen(false); btn.focus(); }
  });

  var last = false;
  addEventListener('scroll', function () {
    var s = scrollY > 24;
    if (s !== last) { hdr.classList.toggle('scrolled', s); last = s; }
  }, { passive: true });
})();
