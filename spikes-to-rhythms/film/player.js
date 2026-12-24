/* Transport for the film page: play, pause, scrub.  With ?capture the controls are hidden and the
   frames are stepped from outside through window.renderFrame(i). */
(function () {
  "use strict";
  var S = window.S2R, q = new URLSearchParams(location.search), capture = q.has("capture");
  if (capture) document.body.className = "capture";
  var play = document.getElementById("play"), seek = document.getElementById("seek"), time = document.getElementById("time"), cv = document.getElementById("film");
  var t = Number(q.get("t")) || 0, playing = false, last = 0;
  function clock(s) { s = Math.floor(s); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function show() { S.film.render(t); seek.value = t; time.textContent = clock(t) + " / " + clock(S.film.duration); }
  function frame(now) {
    if (!playing) return;
    if (last) t += Math.min(0.1, (now - last) / 1000);
    last = now;
    if (t >= S.film.duration) { t = S.film.duration; setPlaying(false); }
    show();
    if (playing) requestAnimationFrame(frame);
  }
  function setPlaying(p) {
    if (p && t >= S.film.duration - 0.05) t = 0;
    playing = p; last = 0;
    play.textContent = p ? "Pause" : t >= S.film.duration - 0.05 ? "Replay" : "Play";
    if (p) requestAnimationFrame(frame);
  }
  window.filmReady.then(function () {
    seek.max = S.film.duration;
    show();
    if (capture) return;
    play.addEventListener("click", function () { setPlaying(!playing); });
    cv.addEventListener("click", function () { setPlaying(!playing); });
    seek.addEventListener("input", function () { t = Number(seek.value); show(); });
    document.addEventListener("keydown", function (e) {
      if (e.target === seek) return;
      if (e.key === " ") { e.preventDefault(); setPlaying(!playing); }
      else if (e.key === "ArrowRight") { t = Math.min(S.film.duration, t + 5); show(); }
      else if (e.key === "ArrowLeft") { t = Math.max(0, t - 5); show(); }
    });
  });
})();
