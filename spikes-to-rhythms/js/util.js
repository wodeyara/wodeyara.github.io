/* Shared helpers for the explainer site and film: namespace, colours, data unpacking, a seeded
   generator for display-only randomness, number formatting and small DOM builders.
   Classic script, no dependencies. */
(function () {
  "use strict";
  var S = (window.S2R = window.S2R || {});
  S.data = S.data || {};

  /* [D-ex-colour] Colour follows the entity, as in s2r/figstyle.py: excitatory and intact are blue, inhibitory and
     scrambled-with-plastic-synapses orange, frozen aqua, sham yellow, uniform shift magenta,
     restored green, coherent replay violet, shuffled replay red. */
  S.light = {
    paper: "#ffffff", wash: "#f5f4ef", ink: "#0b0b0b", ink2: "#52514e", muted: "#898781",
    rule: "#e1e0d9", axis: "#c3c2b7", grid: "#eceae4",
    blue: "#2a78d6", orange: "#eb6834", aqua: "#1baf7a", yellow: "#eda100",
    magenta: "#e87ba4", green: "#008300", violet: "#6250d6", red: "#e34948",
    seq: ["#f4f8fe", "#cde2fb", "#9ec5f4", "#6da7ec", "#3987e5", "#256abf", "#184f95", "#0d366b"]
  };
  /* The film and the dark band use their own steps of the same hues, chosen for a near-black ground
     (all eight pass the dataviz palette validator in dark mode on #0b0b0b). */
  S.dark = {
    paper: "#0b0b0b", wash: "#151514", ink: "#f3f2ec", ink2: "#bdbbb2", muted: "#8a8880",
    rule: "#2b2b29", axis: "#4a4945", grid: "#1f1f1e",
    blue: "#338ced", orange: "#e76624", aqua: "#00a888", yellow: "#d28e05",
    magenta: "#e24d8b", green: "#0aac23", violet: "#9887ef", red: "#eb6263",
    seq: ["#0b0b0b", "#0c2038", "#113a6b", "#1a569f", "#2a78d6", "#5a9bea", "#9cc3f5", "#eaf2fd"]
  };
  S.branch = {
    intact: { key: "blue", label: "left alone" },
    disrupt_plastic: { key: "orange", label: "scrambled, contacts plastic" },
    disrupt_frozen: { key: "aqua", label: "scrambled, contacts frozen" },
    sham: { key: "yellow", label: "sham input, same energy" },
    sham_noise: { key: "yellow", label: "sham noise, same energy" },
    uniform_shift: { key: "magenta", label: "whole circuit shifted together" },
    replay_coherent: { key: "violet", label: "original timing replayed" },
    replay_shuffled: { key: "red", label: "shuffled timing replayed" },
    no_replay: { key: "orange", label: "no replay" }
  };

  function hexToRgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  /* Build a 256-entry lookup table from a list of colour stops. */
  S.makeLut = function (stops) {
    var lut = new Uint8ClampedArray(256 * 3), n = stops.length - 1, rgb = stops.map(hexToRgb);
    for (var i = 0; i < 256; i++) {
      var u = (i / 255) * n, k = Math.min(n - 1, Math.floor(u)), f = u - k;
      for (var c = 0; c < 3; c++) lut[i * 3 + c] = rgb[k][c] + (rgb[k + 1][c] - rgb[k][c]) * f;
    }
    return lut;
  };
  S.lutLight = S.makeLut(S.light.seq);
  S.lutDark = S.makeLut(S.dark.seq);
  S.rampColor = function (lut, u) {
    var i = Math.max(0, Math.min(255, Math.round(u * 255))) * 3;
    return "rgb(" + lut[i] + "," + lut[i + 1] + "," + lut[i + 2] + ")";
  };
  S.rgba = function (hex, a) {
    var c = hexToRgb(hex);
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
  };
  S.mix = function (a, b, f) {
    var x = hexToRgb(a), y = hexToRgb(b);
    return "rgb(" + Math.round(x[0] + (y[0] - x[0]) * f) + "," + Math.round(x[1] + (y[1] - x[1]) * f) + "," + Math.round(x[2] + (y[2] - x[2]) * f) + ")";
  };

  /* Arrays exported by explainer/build/export_data.py: {enc, shape, lo, hi, b64}. */
  S.unpack = function (o) {
    if (o._f) return o._f;
    var bin = atob(o.b64), n = bin.length, i, out;
    if (o.enc === "u8") {
      out = new Float32Array(n);
      for (i = 0; i < n; i++) out[i] = o.lo + ((o.hi - o.lo) * bin.charCodeAt(i)) / 255;
    } else {
      out = new Float32Array(n / 2);
      for (i = 0; i < n / 2; i++) out[i] = o.lo + ((o.hi - o.lo) * (bin.charCodeAt(2 * i) + 256 * bin.charCodeAt(2 * i + 1))) / 65535;
    }
    o._f = { data: out, shape: o.shape, rows: o.shape[0], cols: o.shape.length > 1 ? o.shape[1] : 1 };
    return o._f;
  };

  /* Small seeded generator for display-only randomness (raster rendering, jitter). */
  S.rng = function (seed) {
    var a = (seed >>> 0) || 1, spare = null;
    function u() {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function nrm() {
      if (spare !== null) { var s = spare; spare = null; return s; }
      var x, y, r2;
      do { x = 2 * u() - 1; y = 2 * u() - 1; r2 = x * x + y * y; } while (r2 >= 1 || r2 === 0);
      var f = Math.sqrt((-2 * Math.log(r2)) / r2);
      spare = y * f;
      return x * f;
    }
    return { uniform: u, normal: nrm };
  };

  /* A picture of the rate model as spikes (same recipe as s2r.observe.poisson_raster): every
     population is drawn as nE excitatory and nI inhibitory cells firing as Poisson processes at
     rmax * gain * activity, with a fixed log-normal gain per cell.  Not a spiking simulation.  [D-ex-raster] */
  S.raster = function (E, I, T, n, dt, seed, opts) {
    opts = opts || {};
    var nE = opts.nE || 20, nI = opts.nI === undefined ? 5 : opts.nI, rE = opts.rmaxE || 100, rI = opts.rmaxI || 200, sd = opts.gainSd || 0.4;
    var g = S.rng(seed), per = nE + nI, rows = n * per, gain = new Float32Array(rows), k, i, c, s;
    for (k = 0; k < rows; k++) gain[k] = Math.exp(sd * g.normal() - 0.5 * sd * sd);
    var ts = [], rs = [];
    for (s = 0; s < T; s++) {
      for (i = 0; i < n; i++) {
        var e = E[s * n + i] * rE * dt, ii = I ? I[s * n + i] * rI * dt : 0, base = i * per;
        for (c = 0; c < nE; c++) if (g.uniform() < e * gain[base + c]) { ts.push(s * dt + g.uniform() * dt); rs.push(base + c); }
        for (c = 0; c < nI; c++) if (g.uniform() < ii * gain[base + nE + c]) { ts.push(s * dt + g.uniform() * dt); rs.push(base + nE + c); }
      }
    }
    return { t: Float32Array.from(ts), row: Uint16Array.from(rs), rows: rows, per: per, nE: nE, nI: nI, n: n, dur: T * dt };
  };

  S.fmt = function (v, nd) {
    if (v === null || v === undefined || !isFinite(v)) return "n/a";
    return Number(v).toFixed(nd === undefined ? 2 : nd).replace("-", "\u2212");
  };
  S.pct = function (v, nd) { return v === null || v === undefined ? "n/a" : (100 * v).toFixed(nd || 0) + "%"; };
  S.clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  S.lerp = function (a, b, f) { return a + (b - a) * f; };
  S.ease = function (u) { u = S.clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  S.range = function (n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; };

  S.el = function (tag, attrs, kids) {
    var e = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      if (k === "text") e.textContent = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else if (k === "class") e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    if (kids) kids.forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  };
  S.svg = function (tag, attrs, kids) {
    var e = document.createElementNS("http://www.w3.org/2000/svg", tag), k;
    if (attrs) for (k in attrs) {
      if (k === "text") e.textContent = attrs[k];
      else if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    }
    if (kids) kids.forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  };

  /* A canvas sized for the device pixel ratio; returns the 2D context scaled to CSS pixels. */
  S.fitCanvas = function (cv, w, h) {
    var r = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * r); cv.height = Math.round(h * r);
    cv.style.width = w + "px"; cv.style.height = h + "px";
    var ctx = cv.getContext("2d");
    ctx.setTransform(r, 0, 0, r, 0, 0);
    return ctx;
  };
  S.reducedMotion = function () {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  };
})();
