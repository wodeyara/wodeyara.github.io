// Shared by every page: index colour, current room, print reveal, footer year.
// Loaded in <head> without defer, so the .js class is set before anything paints.
(function () {
  document.documentElement.classList.add('js');

  function ready() {
    var year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();

    var rises = document.querySelectorAll('.rise');
    if (!('IntersectionObserver' in window)) {
      rises.forEach(function (el) { el.classList.add('in'); });
      return;
    }

    // The index sits on the photograph first, then on the wall: switch its ink.
    var hero = document.getElementById('top');
    if (hero) {
      new IntersectionObserver(function (e) {
        document.body.classList.toggle('on-wall', e[0].intersectionRatio < 0.5);
      }, { threshold: [0, 0.5, 1] }).observe(hero);
    }

    // Mark the room you are standing in.
    var links = {};
    document.querySelectorAll('.rail a[href^="#"]').forEach(function (a) {
      links[a.getAttribute('href').slice(1)] = a;
    });
    var rooms = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        Object.keys(links).forEach(function (k) { links[k].classList.toggle('active', k === en.target.id); });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    document.querySelectorAll('.room').forEach(function (r) { rooms.observe(r); });

    // Prints rise as you reach them.
    var rise = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); rise.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    rises.forEach(function (el) { rise.observe(el); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
