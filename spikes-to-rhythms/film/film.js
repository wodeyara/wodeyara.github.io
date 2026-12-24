/* The film: "A rhythm that keeps itself alive", 1920 x 1080, 30 frames a second, no sound.

   Every frame is a pure function of its time: render(t) clears the canvas and draws the frame at t
   seconds.  The page plays it with requestAnimationFrame; explainer/build/render_video.mjs calls
   window.renderFrame(i) for every frame and encodes the screenshots.

   What is drawn is recorded data (explainer/site/data/*.js, written by explainer/build/export_data.py),
   with two exceptions that are labelled on screen: the response to a kick in scene 3 is computed here
   by the JavaScript port of the kernel (js/model.js, background input off, so it is deterministic), and
   the two little traces that illustrate the learning rule are a schematic.  Spikes are drawn from the
   model's firing rates, as on the page. */
(function () {
  "use strict";
  var S = window.S2R, D = S.data, Dr = S.draw, M = S.model, K = S.dark, META = S.filmMeta;
  var W = META.width, H = META.height, FPS = META.fps, DUR = META.duration;
  var SERIF = "'Newsreader', Georgia, 'Times New Roman', serif", SANS = "'Libre Franklin', 'Helvetica Neue', Arial, sans-serif", MONO = "'IBM Plex Mono', Menlo, Consolas, monospace";
  var LX = 140, RX = 1780, CW = RX - LX, X0 = 1010;          // content edges; left edge of the right-hand column
  var PRM = Object.assign({}, M.PARAMS, D.networks.params), CFG = D.networks.config;
  var N6 = D.networks.nets["6"], N9 = D.networks.nets["9"], WN = D.windows, EX = D.example, B6 = D.birth.ex["6_spont"], HD = D.hold, BR = D.brake;
  var A = {};                                                 // prepared assets

  // ------------------------------------------------------------------ helpers
  function cl(u) { return u < 0 ? 0 : u > 1 ? 1 : u; }
  function cl2(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ramp(t, a, b) { return cl((t - a) / (b - a)); }
  function ez(t, a, b) { return S.ease(ramp(t, a, b)); }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function f2(v) { return Number(v).toFixed(2); }
  function txt(ctx, s, x, y, o) {
    o = o || {};
    var a = o.alpha === undefined ? 1 : o.alpha;
    if (a <= 0) return 0;
    ctx.save();
    ctx.globalAlpha = cl(a);
    ctx.font = (o.italic ? "italic " : "") + (o.weight || 400) + " " + (o.size || 30) + "px " + (o.family || SANS);
    ctx.fillStyle = o.color || K.ink; ctx.textAlign = o.align || "left"; ctx.textBaseline = o.baseline || "alphabetic";
    if (o.ls && "letterSpacing" in ctx) ctx.letterSpacing = o.ls + "px";
    ctx.fillText(s, x, y);
    var w = ctx.measureText(s).width;
    ctx.restore();
    return w;
  }
  function measure(ctx, s, o) {
    ctx.save();
    ctx.font = (o.italic ? "italic " : "") + (o.weight || 400) + " " + (o.size || 30) + "px " + (o.family || SANS);
    var w = ctx.measureText(s).width;
    ctx.restore();
    return w;
  }
  function wrapLines(ctx, s, maxW, o) {
    var words = s.split(" "), lines = [], cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (cur && measure(ctx, t, o) > maxW) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function para(ctx, s, x, y, maxW, o) {                      // wrapped text; returns the baseline after the last line
    var lh = o.lh || Math.round((o.size || 30) * 1.36);
    wrapLines(ctx, s, maxW, o).forEach(function (ln, i) { txt(ctx, ln, x, y + i * lh, o); y += 0; });
    return y + wrapLines(ctx, s, maxW, o).length * lh;
  }
  function veil(ctx, x, y, w, h, a) {                         // fade whatever is underneath toward the background
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = cl(a); ctx.fillStyle = K.paper; ctx.fillRect(x, y, w, h); ctx.restore();
  }
  function chapter(ctx, s, a) { txt(ctx, s, LX, 108, { family: MONO, size: 20, weight: 500, color: K.muted, ls: 3, alpha: a === undefined ? 1 : a }); }
  function note(ctx, s, x, y, o) { txt(ctx, s, x, y, Object.assign({ family: MONO, size: 18, color: K.muted, ls: 1.5 }, o || {})); }
  function dot(ctx, x, y, r, color, a) { ctx.save(); ctx.globalAlpha = a === undefined ? 1 : cl(a); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill(); ctx.restore(); }
  function seg(ctx, x0, y0, x1, y1, color, lw, dash, a) {
    ctx.save(); ctx.globalAlpha = a === undefined ? 1 : cl(a); ctx.strokeStyle = color; ctx.lineWidth = lw || 2; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
  }
  function arrow(ctx, x0, y0, x1, y1, color, lw, dash, u, a) { // a straight arrow drawn up to fraction u
    u = cl(u); if (u <= 0) return;
    var x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, ang = Math.atan2(y1 - y0, x1 - x0), ah = 9 + lw * 2.2;
    seg(ctx, x0, y0, x - Math.cos(ang) * ah * 0.6, y - Math.sin(ang) * ah * 0.6, color, lw, dash, a);
    ctx.save(); ctx.globalAlpha = a === undefined ? 1 : cl(a); ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(ang - 0.42) * ah * 1.5, y - Math.sin(ang - 0.42) * ah * 1.5); ctx.lineTo(x - Math.cos(ang + 0.42) * ah * 1.5, y - Math.sin(ang + 0.42) * ah * 1.5);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function label(ctx, s, x, y, color, a, o) {                 // a coloured dot and a heading: names a copy of the circuit
    dot(ctx, x + 9, y - 10, 9, color, a);
    return 30 + txt(ctx, s, x + 30, y, Object.assign({ size: 28, weight: 600, alpha: a }, o || {}));
  }

  /* axes for the dark charts */
  function Ax(x, y, w, h, xd, yd, log) {
    var lx = log ? Math.log(xd[0]) : xd[0], hx = log ? Math.log(xd[1]) : xd[1];
    return { x: x, y: y, w: w, h: h, xd: xd, yd: yd, log: !!log,
      X: function (v) { return x + (((log ? Math.log(v) : v) - lx) / (hx - lx)) * w; },
      Y: function (v) { return y + h - ((v - yd[0]) / (yd[1] - yd[0])) * h; } };
  }
  function axes(ctx, ax, o) {
    o = o || {};
    var a = o.alpha === undefined ? 1 : cl(o.alpha);
    if (a <= 0) return;
    (o.yt || []).forEach(function (v) { var y = Math.round(ax.Y(v)) + 0.5; seg(ctx, ax.x, y, ax.x + ax.w, y, K.rule, 1.5, null, a); });
    seg(ctx, ax.x, ax.y + ax.h + 0.5, ax.x + ax.w, ax.y + ax.h + 0.5, K.axis, 1.5, null, a);
    (o.yt || []).forEach(function (v) { txt(ctx, o.yf ? o.yf(v) : String(v), ax.x - 14, ax.Y(v) + 7, { family: MONO, size: 20, color: K.muted, align: "right", alpha: a }); });
    (o.xt || []).forEach(function (v, i) { txt(ctx, o.xl ? o.xl[i] : String(v), ax.X(v), ax.y + ax.h + 34, { family: MONO, size: 20, color: K.muted, align: "center", alpha: a }); });
    if (o.xlabel) txt(ctx, o.xlabel, ax.x + ax.w / 2, ax.y + ax.h + 76, { size: 24, color: K.ink2, align: "center", alpha: a });
    if (o.ylabel) txt(ctx, o.ylabel, ax.x, ax.y - 22, { size: 24, color: K.ink2, alpha: a });
  }
  /* a data line, drawn from the left up to x = o.upto; returns the position of its tip */
  function pline(ctx, ax, xs, ys, o) {
    o = o || {};
    var upto = o.upto === undefined ? Infinity : o.upto, lo = ax.yd[0], hi = ax.yd[1], n = xs.length, i, started = false, px = 0, py = 0, prev = -1;
    ctx.save(); ctx.beginPath();
    for (i = 0; i < n; i++) {
      var xv = xs[i], yv = ys[i];
      if (yv === null || yv === undefined) continue;
      if (xv > upto) {
        if (started && prev >= 0) {
          var x0 = xs[prev], f = ax.log ? (Math.log(upto) - Math.log(x0)) / (Math.log(xv) - Math.log(x0)) : (upto - x0) / (xv - x0);
          if (f > 0) { px = ax.X(upto); py = ax.Y(cl2(ys[prev] + (yv - ys[prev]) * f, lo, hi)); ctx.lineTo(px, py); }
        }
        break;
      }
      px = ax.X(xv); py = ax.Y(cl2(yv, lo, hi));
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      prev = i;
    }
    if (started) {
      ctx.strokeStyle = o.color || K.ink; ctx.lineWidth = o.lw || 3; ctx.lineJoin = "round"; ctx.lineCap = o.dash ? "butt" : "round";
      if (o.dash) ctx.setLineDash(o.dash);
      ctx.globalAlpha = o.alpha === undefined ? 1 : cl(o.alpha); ctx.stroke();
    }
    ctx.restore();
    return started ? [px, py] : null;
  }
  /* row of a (rows x cols) table at time tau, linearly interpolated between its sample times */
  function rowAt(F, times, tau, out) {
    var n = times.length, k = 0;
    while (k < n - 1 && times[k + 1] <= tau) k++;
    var k1 = Math.min(n - 1, k + 1), f = k1 === k ? 0 : cl((tau - times[k]) / (times[k1] - times[k]));
    for (var c = 0; c < F.cols; c++) out[c] = F.data[k * F.cols + c] * (1 - f) + F.data[k1 * F.cols + c] * f;
    return out;
  }
  function avgTrace(F) {
    var a = new Float32Array(F.rows), i, c, s;
    for (i = 0; i < F.rows; i++) { s = 0; for (c = 0; c < F.cols; c++) s += F.data[i * F.cols + c]; a[i] = s / F.cols; }
    return a;
  }
  function network(ctx, net, w, cx, cy, R, values, o) {
    return Dr.network(ctx, net, w, cx, cy, R, Object.assign({ theme: K, lut: S.lutDark, nodeR: Math.round(R * 0.125), labels: true, values: values, vmax: 0.5, lwMin: 1.2, lwMax: R * 0.028 }, o || {}));
  }
  /* activity of eight populations as a heat strip that is revealed from the left */
  function strip(ctx, F, x, y, w, h, u, i0, i1) {
    i0 = i0 || 0; i1 = i1 || F.rows;
    var hi = i0 + Math.round((i1 - i0) * cl(u));
    if (hi - i0 < 2) return;
    Dr.heat(ctx, F.data, F.cols, i0, hi, x, y, w * ((hi - i0) / (i1 - i0)), h, { lut: S.lutDark, vmax: 0.42, gap: 3 });
    if (u < 1) seg(ctx, x + w * u, y - 8, x + w * u, y + h + 8, K.ink2, 2, null, 0.8);
  }

  /* response of a circuit with frozen contacts w to the standard 10 ms kick, background input off */
  function kickRun(net, w) {
    var PRE = 100, POST = 1000, n = net.n, SUB = Math.round(0.001 / PRM.dt), NP = Math.round(CFG.pulse.dur / 0.001);
    var sim = new M.Sim(net, PRM, { seed: 1, w: w }), tr = new Float32Array((PRE + POST) * n), mn = new Float32Array(PRE + POST), u = new Float64Array(n), s, i;
    u.fill(CFG.pulse.amp);
    for (s = 0; s < PRE + POST; s++) {
      sim.advance(SUB, { plastic: false, noise: false, u: s >= PRE && s < PRE + NP ? u : null });
      var m = 0;
      for (i = 0; i < n; i++) { tr[s * n + i] = sim.E[i]; m += sim.E[i]; }
      mn[s] = m / n;
    }
    var rest = mn[PRE - 1], peaks = [], first;
    for (s = PRE + NP; s < PRE + POST - 1; s++) if (mn[s] > mn[s - 1] && mn[s] >= mn[s + 1] && mn[s] - rest > 0.004) peaks.push(s);
    first = peaks.length ? mn[peaks[0]] - rest : 0;
    return { tr: tr, mean: mn, pre: PRE, len: PRE + POST, np: NP, cycles: peaks.filter(function (p) { return mn[p] - rest >= 0.05 * first; }).length };
  }

  function prepare() {
    ["before", "mature"].forEach(function (k, j) {
      var E = S.unpack(WN[k].E), I = S.unpack(WN[k].I);
      A[k] = { E: E, ras: S.raster(E.data, I.data, E.rows, E.cols, WN[k].dt, 404 + 2 * j, {}), avg: avgTrace(E) };
    });
    A.kick = kickRun(N6, N6.w0);
    A.lapse = WN.lapse.map(function (l) { return { t0: l.t0, E: S.unpack(l.E) }; });
    A.wc6 = S.unpack(B6.wContacts);
    A.wm6 = []; for (var r = 0; r < A.wc6.rows; r++) A.wm6.push(mean(A.wc6.data.subarray(r * A.wc6.cols, (r + 1) * A.wc6.cols)));
    A.wcol6 = []; for (var c = 0; c < A.wc6.cols; c++) { var col = []; for (r = 0; r < A.wc6.rows; r++) col.push(A.wc6.data[r * A.wc6.cols + c]); A.wcol6.push(col); }
    A.ex = {};
    Object.keys(EX.branches).forEach(function (k) { A.ex[k] = { on: S.unpack(EX.branches[k].on), rel: S.unpack(EX.branches[k].rel) }; });
    A.wc9 = S.unpack(EX.branches.disrupt_plastic.wc);
    A.w15 = new Float32Array(24).fill(1.5);
    A.tmp = new Float32Array(24); A.tmp8 = new Float32Array(8);
    var m = D.cf.match.disrupt_plastic;
    A.match = { mean: mean(m.mean), vr: mean(m.var), band: mean(m.band), coh: mean(m.coh), coh0: mean(D.cf.match.intact.coh), cov: mean(m.cov) };
    // the limit: network 6 without a ceiling, and with the brake
    var kc = HD.loop.seeds.indexOf(HD.ex.seed), tC = [], wC = [];
    HD.loop.t.forEach(function (v, i) { if (v >= 150 && v <= 350) { tC.push(v); wC.push(HD.loop.arms.ceil.w[kc][i]); } });
    A.hold = { wc: S.unpack(HD.ex.wc), th: S.unpack(HD.ex.through.E), late: S.unpack(HD.ex.late.E), tC: tC, wC: wC };
    A.brake = { wc: S.unpack(BR.ex.wc), thc: S.unpack(BR.ex.thetac), win: S.unpack(BR.ex.win.brake.E) };
  }

  // ------------------------------------------------------------------ scene 1: the phenomenon (0 - 14)
  var RAS = { x: LX, y: 170, w: CW, h: 520 };
  function rasterPanel(ctx, a, u, bare) {
    var o = { colE: K.blue, colI: K.orange, tickH: 4.2, tick: 2.2 };
    if (u <= 0) return;
    Dr.raster(ctx, a.ras, 0, 3 * u, RAS.x, RAS.y, RAS.w * u, RAS.h, o);
    if (bare) return;
    Dr.trace(ctx, a.avg, 1, 0, 0, Math.max(2, Math.round(3000 * u)), RAS.x, RAS.y + RAS.h + 26, RAS.w * u, 104, { min: 0.02, max: 0.45, color: K.ink, lw: 2.6 });
    if (u < 1) seg(ctx, RAS.x + RAS.w * u, RAS.y - 6, RAS.x + RAS.w * u, RAS.y + RAS.h + 134, K.ink2, 2, null, 0.8);
  }
  function scene1(ctx, t) {
    var second = t >= 5.0, a = A[second ? "mature" : "before"], u = ramp(t, second ? 5.1 : 0.4, second ? 8.1 : 3.4);
    chapter(ctx, second ? "THE SAME CIRCUIT · 50 MINUTES IN" : "ONE SIMULATED CIRCUIT · 100 SECONDS IN");
    note(ctx, "SPIKES DRAWN FROM THE MODEL’S FIRING RATES", RX, 108, { align: "right" });
    rasterPanel(ctx, a, u);
    var y = RAS.y + RAS.h + 170;
    ctx.fillStyle = K.blue; ctx.fillRect(LX, y - 16, 5, 18); var x = LX + 18 + txt(ctx, "excitatory cell", LX + 18, y, { size: 24, color: K.ink2 }) + 44;
    ctx.fillStyle = K.orange; ctx.fillRect(x, y - 16, 5, 18); x += 18 + txt(ctx, "inhibitory cell", x + 18, y, { size: 24, color: K.ink2 }) + 44;
    seg(ctx, x, y - 8, x + 34, y - 8, K.ink, 2.6); txt(ctx, "average excitatory activity", x + 48, y, { size: 24, color: K.ink2 });
    seg(ctx, RX - RAS.w / 6, y - 8, RX, y - 8, K.ink2, 2); txt(ctx, "0.5 s", RX - RAS.w / 6 - 14, y, { size: 24, color: K.ink2, align: "right" });
    if (!second) veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(t, 0, 0.4), ramp(t, 4.6, 5.0)));
    else veil(ctx, 0, 130, W, 760, 1 - ramp(t, 5.0, 5.3));
    veil(ctx, 0, RAS.y + RAS.h + 8, W, 200, ramp(t, 13.5, 14.0));
    veil(ctx, 0, 0, W, 900, 0.86 * ramp(t, 13.5, 14.0));
  }

  // ------------------------------------------------------------------ scene 2: title (14 - 20)
  function titleLines(ctx, x, y, size, a) {
    var o = { family: SERIF, weight: 500, size: size, alpha: a }, lh = Math.round(size * 1.02);
    txt(ctx, "A rhythm that", x, y, o);
    var w = txt(ctx, "keeps itself ", x, y + lh, o);
    txt(ctx, "alive", x + w, y + lh, { family: SERIF, weight: 400, italic: true, size: size, alpha: a });
  }
  function scene2(ctx, t) {
    rasterPanel(ctx, A.mature, 1, true);
    veil(ctx, 0, 0, W, 900, 0.86);
    var a = Math.min(ramp(t, 14.1, 15.0), 1 - ramp(t, 19.4, 20.0));
    txt(ctx, "A SIMULATION STUDY OF A SMALL CORTICAL CIRCUIT", LX, 318, { family: MONO, size: 22, weight: 500, color: K.ink2, ls: 3.5, alpha: a });
    titleLines(ctx, LX - 6, 480, 156, a);
    txt(ctx, "How a collective rhythm preserves the synapses that make it possible.", LX, 748, { size: 38, color: K.ink2, alpha: Math.min(ramp(t, 14.8, 15.7), 1 - ramp(t, 19.4, 20.0)) });
    veil(ctx, 0, 0, W, 900, ramp(t, 19.4, 20.0));
  }

  // ------------------------------------------------------------------ scene 3: the circuit and its rule (20 - 46)
  var NET = { cx: 500, cy: 508, R: 252 };
  function fact(ctx, y, big, head, sub, a) {
    txt(ctx, big, X0, y, { family: SERIF, weight: 500, size: 112, alpha: a });
    txt(ctx, head, X0 + 190, y - 44, { size: 34, weight: 600, alpha: a });
    txt(ctx, sub, X0 + 190, y, { size: 26, color: K.ink2, alpha: a });
  }
  function scene3(ctx, t) {                                       // [D-ex-kick] [D-ex-film-labels]
    chapter(ctx, "THE CIRCUIT");
    var kick = A.kick, values = null, i;
    // left: the graph.  Contacts are drawn in one after another, then stay.
    var m = Math.round(24 * ramp(t, 21.4, 24.4)), sub = { n: N6.n, K: m, pre: N6.pre.slice(0, m), post: N6.post.slice(0, m) };
    var uK = ramp(t, 28.8, 33.2), hi = Math.max(1, Math.round(uK * kick.len));
    if (t >= 28.8 && t < 37) values = kick.tr.subarray((hi - 1) * 8, hi * 8);
    else { values = A.tmp8; for (i = 0; i < 8; i++) values[i] = kick.tr[i]; }
    network(ctx, sub, N6.w0.slice(0, m), NET.cx, NET.cy, NET.R, values, { vmax: 0.6 });
    note(ctx, "EVERY DISC IS A POPULATION · EVERY ARROW A CONTACT", NET.cx, 850, { align: "center", alpha: ramp(t, 24.4, 25.0) });

    if (t < 28.2) {                                           // 3a: what it is made of
      fact(ctx, 360, "8", "populations", "each with excitatory and inhibitory cells", ramp(t, 20.6, 21.2));
      fact(ctx, 530, "24", "contacts", "excitatory, with delays of 1 to 4 ms", ramp(t, 22.6, 23.2));
      fact(ctx, 700, "0", "instructions", "the only input is background noise", ramp(t, 24.8, 25.4));
      veil(ctx, X0 - 20, 150, W - X0 + 20, 720, ramp(t, 27.8, 28.2));
    } else if (t < 37.2) {                                    // 3b: kick it
      var a = Math.min(ramp(t, 28.2, 28.7), 1 - ramp(t, 36.8, 37.2));
      txt(ctx, "A brief kick, at starting strength", X0, 250, { size: 34, weight: 600 });
      note(ctx, "COMPUTED LIVE BY THE SAME EQUATIONS · NOISE OFF · SLOWED 4×", X0, 292);
      var ax = Ax(X0 + 6, 350, RX - X0 - 6, 300, [-100, 1000], [0, 0.72]);
      ctx.fillStyle = S.rgba(K.yellow, 0.45); ctx.fillRect(ax.X(0), ax.y, Math.max(4, ax.X(10) - ax.X(0)), ax.h);
      seg(ctx, ax.x, ax.y + ax.h + 0.5, ax.x + ax.w, ax.y + ax.h + 0.5, K.axis, 1.5);
      for (i = 0; i < 8; i++) Dr.trace(ctx, kick.tr, 8, i, 0, hi, ax.x, ax.y, ax.w * (hi / kick.len), ax.h, { min: 0, max: 0.72, color: K.blue, lw: 2, alpha: 0.55 });
      Dr.trace(ctx, kick.mean, 1, 0, 0, hi, ax.x, ax.y, ax.w * (hi / kick.len), ax.h, { min: 0, max: 0.72, color: K.ink, lw: 3.6 });
      txt(ctx, "kick", ax.X(0) + 2, ax.y + ax.h + 34, { family: MONO, size: 20, color: K.muted });
      txt(ctx, "0.5 s", ax.X(500), ax.y + ax.h + 34, { family: MONO, size: 20, color: K.muted, align: "center" });
      txt(ctx, "1 s", ax.X(1000), ax.y + ax.h + 34, { family: MONO, size: 20, color: K.muted, align: "right" });
      seg(ctx, X0 + 6, 742, X0 + 40, 742, K.blue, 2.4); var x = X0 + 54 + txt(ctx, "each population", X0 + 54, 750, { size: 24, color: K.ink2 }) + 40;
      seg(ctx, x, 742, x + 34, 742, K.ink, 3.6); txt(ctx, "their average", x + 48, 750, { size: 24, color: K.ink2 });
      txt(ctx, "It rings for " + kick.cycles + " cycles, then stops.", X0, 822, { size: 32, alpha: ramp(t, 33.5, 34.1) });
      veil(ctx, X0 - 20, 150, W - X0 + 20, 720, 1 - a);
    } else {                                                  // 3c: the rule
      var b = Math.min(ramp(t, 37.2, 37.7), 1 - ramp(t, 45.5, 46.0));
      txt(ctx, "The one learning rule", X0, 250, { size: 34, weight: 600 });
      note(ctx, "SCHEMATIC", X0, 292);
      rulePanel(ctx, t, 350, "Active in step", 0, ramp(t, 37.8, 38.3), ez(t, 38.4, 41.0), ["the contact", "strengthens"]);
      rulePanel(ctx, t, 590, "Out of step", 1, ramp(t, 41.3, 41.8), 1 - ez(t, 41.9, 44.6), ["it relaxes back,", "over about 100 s"]);
      veil(ctx, X0 - 20, 150, W - X0 + 20, 720, 1 - b);
    }
    veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(t, 20.0, 20.5), ramp(t, 45.5, 46.0)));
  }
  function rulePanel(ctx, t, y, head, off, a, grow, verdict) {
    if (a <= 0) return;
    txt(ctx, head, X0, y, { size: 30, weight: 600, alpha: a });
    var x0 = X0, x1 = X0 + 470, ph = 2 * Math.PI * 0.9 * (t - 37), drift = off ? Math.PI * (0.85 + 0.3 * Math.sin(0.7 * (t - 41))) : 0, lane, x;
    for (lane = 0; lane < 2; lane++) {
      ctx.save(); ctx.globalAlpha = a; ctx.beginPath();
      for (x = x0; x <= x1; x += 3) {
        var v = Math.sin(((x - x0) / 470) * 2 * Math.PI * 5 - ph + (lane ? drift : 0)), yy = y + 52 + lane * 62 - 20 * v;
        if (x === x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = lane ? K.blue : K.ink2; ctx.lineWidth = 3.2; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    }
    // the contact between the two, as a bar: a tick marks its starting strength
    var bx = X0 + 530, bw = 70 + 150 * grow;
    note(ctx, "CONTACT STRENGTH", bx, y - 2, { alpha: a });
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = K.ink; rrect(ctx, bx, y + 30, bw, 24, 5); ctx.fill(); ctx.restore();
    seg(ctx, bx + 70, y + 20, bx + 70, y + 64, K.muted, 2, [4, 4], a);
    note(ctx, "START", bx + 70, y + 88, { align: "center", alpha: a });
    verdict.forEach(function (ln, i) { txt(ctx, ln, bx, y + 132 + i * 34, { size: 26, color: K.ink2, alpha: a }); });
  }

  // ------------------------------------------------------------------ scene 4: the rhythm arrives (46 - 72)
  function clock4(t) {                                        // film time -> model time; slower through the transition
    if (t < 47) return 0;
    if (t < 50) return ((t - 47) / 3) * 300;
    if (t < 59) return 300 + ((t - 50) / 9) * 300;
    if (t < 61) return 600 + ((t - 59) / 2) * 200;
    return 800;
  }
  function scene4(ctx, t) {
    chapter(ctx, "LEARNING, IN FAST FORWARD");
    var tau = clock4(t), w = rowAt(A.wc6, B6.tw, tau, A.tmp), j = 0, i;
    while (j < A.lapse.length - 1 && A.lapse[j + 1].t0 <= tau) j++;
    var L = A.lapse[j], idx = Math.floor((t * 1000) / 5) % (L.E.rows - 1);
    network(ctx, N6, w, NET.cx, NET.cy, NET.R, L.E.data.subarray(idx * 8, idx * 8 + 8));
    note(ctx, "LINE WIDTH FOLLOWS CONTACT STRENGTH", NET.cx, 850, { align: "center" });
    if (t < 65.4) {
      txt(ctx, "t = " + Math.round(tau) + " s", X0, 240, { family: MONO, weight: 500, size: 42 });
      note(ctx, "TIME-LAPSE", RX, 240, { align: "right" });
      txt(ctx, "One second of activity around " + Math.round(L.t0) + " s", X0, 300, { size: 24, color: K.ink2 });
      Dr.heat(ctx, L.E.data, 8, 0, 1000, X0, 318, RX - X0, 150, { lut: S.lutDark, vmax: 0.42, gap: 3 });
      var ax = Ax(X0 + 64, 580, RX - X0 - 64, 240, [0, 800], [0.5, 1.6]);
      axes(ctx, ax, { yt: [0.6, 0.9, 1.2, 1.5], yf: function (v) { return v.toFixed(1); }, xt: [0, 200, 400, 600, 800], xl: ["0", "200", "400", "600", "800 s"], ylabel: "Contact strength: 24 contacts and their mean" });
      seg(ctx, ax.x, ax.Y(B6.hopfW), ax.x + ax.w, ax.Y(B6.hopfW), K.muted, 2, [7, 6]);
      txt(ctx, "above this, a rhythm can be held", ax.x + ax.w, ax.Y(B6.hopfW) + 30, { size: 22, color: K.ink2, align: "right" });
      for (i = 0; i < 24; i++) pline(ctx, ax, B6.tw, A.wcol6[i], { upto: tau, color: K.muted, lw: 1.3, alpha: 0.5 });
      pline(ctx, ax, B6.tw, A.wm6, { upto: tau, color: K.ink, lw: 4.5 });
      [[B6.tAvail, "can hold a rhythm", "right"], [B6.tBout, "holds one, unaided", "left"]].forEach(function (mk) {
        var a = ramp(tau, mk[0], mk[0] + 12);
        if (a <= 0) return;
        seg(ctx, ax.X(mk[0]), ax.y - 4, ax.X(mk[0]), ax.y + ax.h, K.ink2, 2, [5, 5], a);
        txt(ctx, Math.round(mk[0]) + " s: " + mk[1], ax.X(mk[0]) + (mk[2] === "left" ? 12 : -12), ax.y + 22 + (mk[2] === "left" ? 204 : 0), { size: 22, align: mk[2] === "left" ? "left" : "right", alpha: a });
      });
      veil(ctx, X0 - 20, 150, W - X0 + 20, 720, ramp(t, 65.0, 65.4));
    } else {
      var pop = D.birth.pop, upto = 3000 * ramp(t, 65.6, 68.2);
      txt(ctx, "24 circuits, each wired at random", X0, 240, { size: 34, weight: 600 });
      var ax2 = Ax(X0 + 64, 300, RX - X0 - 64, 280, [0, 3000], [0.5, 1.6]);
      axes(ctx, ax2, { yt: [0.6, 0.9, 1.2, 1.5], yf: function (v) { return v.toFixed(1); }, xt: [0, 1000, 2000, 3000], xl: ["0", "1,000", "2,000", "3,000 s"], ylabel: "Mean contact strength, left alone on background noise" });
      pop.forEach(function (q) { if (!q.spont.acquired) pline(ctx, ax2, q.spont.t, q.spont.w, { upto: upto, color: K.muted, lw: 2.4, dash: [7, 6] }); });
      pop.forEach(function (q) { if (q.spont.acquired) pline(ctx, ax2, q.spont.t, q.spont.w, { upto: upto, color: K.blue, lw: 2.4, alpha: 0.85 }); });
      txt(ctx, (D.birth.n - D.birth.nSpont) + " did not", ax2.x + ax2.w, ax2.Y(0.6) - 7, { size: 22, color: K.ink2, align: "right", alpha: ramp(t, 68.2, 68.8) });
      var a1 = ramp(t, 67.6, 68.2), a2 = ramp(t, 69.4, 70.0);
      txt(ctx, D.birth.nSpont + " of " + D.birth.n, X0, 760, { family: SERIF, weight: 500, size: 92, alpha: a1 });
      txt(ctx, "found the rhythm unaided", X0, 806, { size: 26, color: K.ink2, alpha: a1 });
      txt(ctx, D.birth.nInduced + " of " + D.birth.n, X0 + 400, 760, { family: SERIF, weight: 500, size: 92, alpha: a2 });
      txt(ctx, "after a 30 s shared input", X0 + 400, 806, { size: 26, color: K.ink2, alpha: a2 });
      veil(ctx, X0 - 20, 150, W - X0 + 20, 720, 1 - ramp(t, 65.4, 65.8));
    }
    veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(t, 46.0, 46.5), ramp(t, 71.6, 72.0)));
  }

  // ------------------------------------------------------------------ the idea: the adjacent possible (72 - 83)   [D-ex-frame]
  var IDEA0 = 72, IDEA = 11;                                  // where the scene starts and how long it is
  function after(fn) { return function (ctx, t) { fn(ctx, t - IDEA); }; }   // the scenes that follow were written before it and keep their own times
  function ibox(ctx, x, y, w, h, kicker, head, sub, a, solid) {  // a box of the chain: solid once it exists, dashed while it is only possible
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = cl(a); rrect(ctx, x, y, w, h, 10);
    ctx.fillStyle = K.wash; ctx.globalAlpha = cl(a) * (0.35 + 0.65 * solid); ctx.fill();
    ctx.globalAlpha = cl(a); ctx.strokeStyle = solid > 0.5 ? K.ink2 : K.axis; ctx.lineWidth = 2.5; if (solid <= 0.5) ctx.setLineDash([12, 9]); ctx.stroke(); ctx.restore();
    note(ctx, kicker, x + 36, y + 50, { alpha: a });
    txt(ctx, head, x + 36, y + 106, { size: 34, weight: 600, alpha: a * (0.55 + 0.45 * solid) });
    txt(ctx, sub, x + 36, y + 150, { size: 24, color: K.ink2, alpha: a });
  }
  function sceneIdea(ctx, t) {
    var s = t - IDEA0, y = 340, h = 196, w = 440, x1 = LX, x2 = 740, x3 = 1340, g1 = (x1 + w + x2) / 2, g2 = (x2 + w + x3) / 2;
    function two(a, b, x, yy, o) { txt(ctx, a, x, yy, o); txt(ctx, b, x, yy + 26, o); }                       // a label of two short lines, centred in the gap between boxes
    chapter(ctx, "THE IDEA");
    note(ctx, "SCHEMATIC", RX, 108, { align: "right" });
    txt(ctx, "The adjacent possible", LX, 250, { family: SERIF, weight: 500, size: 64, alpha: ramp(s, 0.3, 1.0) });
    // what exists; what it makes possible; the possibility happens, can vanish, and stays only if it keeps its own conditions in place
    var gone = ez(s, 6.3, 7.0) - ez(s, 7.7, 8.4), solid2 = cl(ez(s, 3.6, 4.4) - gone);
    ibox(ctx, x1, y, w, h, "WHAT EXISTS", "The circuit’s contacts", "the structure at this moment", ramp(s, 0.5, 1.1), 1);
    arrow(ctx, x1 + w + 14, y + 78, x2 - 14, y + 78, K.ink, 4, null, ez(s, 1.3, 2.3));
    two("makes", "possible", g1, y + 28, { size: 22, color: K.ink2, align: "center", alpha: ramp(s, 1.7, 2.3) });
    ibox(ctx, x2, y, w, h, solid2 > 0.5 ? "NOW ACTUAL" : "POSSIBLE, ONE STEP AWAY", "A rhythm it can hold", solid2 > 0.5 ? "it has happened" : "not happening yet", ramp(s, 2.0, 2.6), solid2);
    arrow(ctx, x2 - 14, y + 122, x1 + w + 14, y + 122, K.orange, 4, [14, 10], ez(s, 7.5, 8.4));
    two("keeps", "in place", g1, y + 156, { size: 22, color: K.ink, align: "center", alpha: ramp(s, 7.9, 8.5) });
    arrow(ctx, x2 + w + 14, y + h / 2, x3 - 14, y + h / 2, K.ink, 4, [14, 10], ez(s, 8.6, 9.4));
    txt(ctx, "opens", g2, y + h / 2 - 22, { size: 22, color: K.ink2, align: "center", alpha: ramp(s, 9.0, 9.6) });
    ibox(ctx, x3, y, w, h, "POSSIBLE NEXT", "What the rhythm opens", "only if the rhythm lasts", ramp(s, 9.0, 9.6), 0);
    txt(ctx, "A possibility that happens once can vanish again.", W / 2, 690, { size: 34, align: "center", color: K.ink2, alpha: Math.min(ramp(s, 6.1, 6.7), 1 - ramp(s, 8.4, 8.8)) });
    txt(ctx, "One that keeps its own conditions in place becomes ground for the next.", W / 2, 690, { size: 34, align: "center", color: K.ink2, alpha: ramp(s, 8.9, 9.5) });
    veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(s, 0, 0.4), ramp(s, IDEA - 0.4, IDEA)));
  }

  // ------------------------------------------------------------------ scene 5: the question (72 - 84 in its own time; 83 - 95 in the film)
  function box(ctx, x, y, w, h, head, sub, a) {
    ctx.save(); ctx.globalAlpha = cl(a); rrect(ctx, x, y, w, h, 10); ctx.fillStyle = K.wash; ctx.fill(); ctx.strokeStyle = K.axis; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    txt(ctx, head, x + 40, y + 92, { size: 40, weight: 600, alpha: a });
    txt(ctx, sub, x + 40, y + 142, { size: 26, color: K.ink2, alpha: a });
  }
  function scene5(ctx, t) {
    chapter(ctx, "THE QUESTION");
    var a = ramp(t, 72.1, 72.7);
    box(ctx, 200, 370, 540, 200, "Contact strengths", "24 synapses, changing over minutes", a);
    box(ctx, 1180, 370, 540, 200, "Collective rhythm", "8 populations, 14 cycles a second", a);
    arrow(ctx, 760, 425, 1160, 425, K.ink, 4, null, ez(t, 72.8, 74.0));
    txt(ctx, "strong contacts make", 960, 362, { size: 26, color: K.ink2, align: "center", alpha: ramp(t, 73.2, 73.8) });
    txt(ctx, "the rhythm possible", 960, 396, { size: 26, color: K.ink2, align: "center", alpha: ramp(t, 73.2, 73.8) });
    arrow(ctx, 1160, 515, 760, 515, K.orange, 4, [14, 10], ez(t, 78.0, 79.2));
    var q = ramp(t, 78.6, 79.2);
    txt(ctx, "does the rhythm keep", 960, 566, { size: 26, color: K.ink, align: "center", alpha: q });
    txt(ctx, "its contacts strong?", 960, 600, { size: 26, color: K.ink, align: "center", alpha: q });
    txt(ctx, "The way to find out: remove the rhythm’s coordination, and nothing else.", 960, 760, { size: 34, align: "center", color: K.ink2, alpha: ramp(t, 80.6, 81.4) });
    veil(ctx, 0, 130, W, 760, ramp(t, 83.6, 84.0));
  }

  // ------------------------------------------------------------------ scene 6: the test (84 - 135)
  function tile(ctx, x, w, big, lab, changed, a, size) {
    if (a <= 0) return;
    seg(ctx, x, 742, x + w, 742, changed ? K.orange : K.axis, changed ? 5 : 2, null, a);
    txt(ctx, big, x, 822, { family: SERIF, weight: 500, size: size || 76, alpha: a });
    txt(ctx, lab, x, 866, { size: 25, color: K.ink2, alpha: a });
  }
  function relAxis(ctx, y) {
    [[0, "−0.5 s"], [1.5, "+1 s"], [2.5, "+2 s"]].forEach(function (q) {
      txt(ctx, q[1], LX + (CW * q[0]) / 4, y, { family: MONO, size: 20, color: K.muted, align: q[0] === 0 ? "left" : "center" });
    });
    txt(ctx, "scramble ends", LX + (CW * 0.5) / 4, y, { size: 22, align: "center" });
  }
  function scene6(ctx, t) {
    chapter(ctx, "THE TEST");
    var e = A.ex, i;
    if (t < 107.4) {                                          // 6a, 6b: two copies; what the scramble leaves alone
      var aA = ramp(t, 84.4, 85.0), aB = ramp(t, 90.2, 90.8);
      label(ctx, "Copy A · left alone", LX, 196, K.blue, aA);
      note(ctx, "1.5 S OF ACTIVITY · EIGHT POPULATIONS · ALIGNED STRIPES MEAN THEY FIRE TOGETHER", RX, 196, { align: "right", alpha: aA });
      strip(ctx, e.intact.on, LX, 216, CW, 176, ramp(t, 85.0, 88.0));
      label(ctx, "Copy B · timing scrambled", LX, 462, K.orange, aB);
      if (aB > 0) strip(ctx, e.disrupt_plastic.on, LX, 482, CW, 176, ramp(t, 90.8, 93.8));
      note(ctx, "COPY B RELATIVE TO COPY A · MEAN OF 24 CIRCUITS", LX, 716, { alpha: ramp(t, 96.3, 96.8) });
      var m = A.match;
      tile(ctx, 140, 240, "×" + f2(m.mean), "average activity", false, ramp(t, 96.6, 97.1));
      tile(ctx, 410, 240, "×" + f2(m.vr), "variability", false, ramp(t, 97.5, 98.0));
      tile(ctx, 680, 240, "×" + f2(m.band), "own 14 Hz power", false, ramp(t, 98.4, 98.9));
      tile(ctx, 970, 480, f2(m.coh0) + " → " + f2(m.coh), "coordination between populations", true, ramp(t, 102.3, 102.8));
      tile(ctx, 1500, 280, "×" + m.cov.toFixed(3), "learning signal", true, ramp(t, 104.0, 104.5));
      veil(ctx, 0, 130, W, 760, ramp(t, 107.0, 107.4));
    } else if (t < 118.2) {                                   // 6c: the contacts fade
      var tau = 200 * ramp(t, 108.2, 115.4), w = rowAt(A.wc9, EX.branches.disrupt_plastic.twc, tau, A.tmp), on = e.disrupt_plastic.on, idx = Math.floor((t * 1000) / 5) % (on.rows - 1);
      label(ctx, "Copy B · timing scrambled", LX, 196, K.orange, 1);
      network(ctx, N9, w, NET.cx, NET.cy + 10, NET.R - 12, on.data.subarray(idx * 8, idx * 8 + 8));
      txt(ctx, "scrambled for " + Math.round(tau) + " s", X0, 240, { family: MONO, weight: 500, size: 42 });
      var ax = Ax(X0 + 64, 320, RX - X0 - 64, 380, [0, 200], [0.5, 1.6]);
      axes(ctx, ax, { yt: [0.6, 0.9, 1.2, 1.5], yf: function (v) { return v.toFixed(1); }, xt: [0, 50, 100, 150, 200], xl: ["0", "50", "100", "150", "200 s"], ylabel: "Mean contact strength" });
      seg(ctx, ax.x, ax.Y(EX.hopfW), ax.x + ax.w, ax.Y(EX.hopfW), K.muted, 2, [7, 6]);
      txt(ctx, "a rhythm needs at least " + f2(EX.hopfW), ax.x + ax.w, ax.Y(EX.hopfW) - 12, { size: 22, color: K.ink2, align: "right" });
      var pa = pline(ctx, ax, EX.branches.intact.tw, EX.branches.intact.w, { upto: tau, color: K.blue, lw: 5 });
      var pb = pline(ctx, ax, EX.branches.disrupt_plastic.tw, EX.branches.disrupt_plastic.w, { upto: tau, color: K.orange, lw: 5 });
      if (pa) { dot(ctx, pa[0], pa[1], 8, K.blue); txt(ctx, "copy A", Math.min(pa[0] + 16, RX - 96), pa[1] - 18, { size: 24 }); }
      if (pb) {                                               // the label rides below the falling line, on a patch that hides the grid
        var bx = Math.max(pb[0] - 96, ax.x + 10);
        veil(ctx, bx - 6, pb[1] + 16, 90, 32, 1);
        dot(ctx, pb[0], pb[1], 8, K.orange); txt(ctx, "copy B", bx, pb[1] + 40, { size: 24 });
      }
      txt(ctx, "Copy B’s contacts: 1.50 at the start, " + f2(EX.branches.disrupt_plastic.wEndMean) + " after 200 s.", X0, 838, { size: 30, alpha: ramp(t, 115.5, 116.1) });
      veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(t, 107.4, 107.8), ramp(t, 117.8, 118.2)));
    } else {                                                  // 6d, 6e: release
      var xm = LX + CW * (EX.relLead / (EX.relLead + EX.wRel)), u1 = ramp(t, 118.8, 122.8), aF = ramp(t, 123.8, 124.4), u2 = ramp(t, 124.6, 128.6);
      label(ctx, "Copy B · contacts were free to change", LX, 236, K.orange, 1);
      note(ctx, "CONTACTS NOW AT " + f2(EX.branches.disrupt_plastic.wEndMean), RX, 236, { align: "right" });
      strip(ctx, e.disrupt_plastic.rel, LX, 256, CW, 176, u1);
      seg(ctx, xm, 250, xm, 440, K.ink, 3);
      relAxis(ctx, 468);
      txt(ctx, "The rhythm does not return.", RX, 468, { size: 28, weight: 600, align: "right", alpha: ramp(t, 122.6, 123.2) });
      if (aF > 0) {
        label(ctx, "Same scramble · contacts frozen", LX, 566, K.aqua, aF);
        note(ctx, "CONTACTS STILL AT " + f2(EX.branches.disrupt_frozen.wEndMean), RX, 566, { align: "right", alpha: aF });
        strip(ctx, e.disrupt_frozen.rel, LX, 586, CW, 176, u2);
        seg(ctx, xm, 580, xm, 770, K.ink, 3, null, aF);
        relAxis(ctx, 798);
        txt(ctx, "The rhythm is back at once.", RX, 798, { size: 28, weight: 600, align: "right", alpha: ramp(t, 126.2, 126.8) });
      }
      veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(t, 118.2, 118.6), ramp(t, 134.6, 135.0)));
    }
  }

  // ------------------------------------------------------------------ scene 7: dose and rescue (135 - 154)
  function scene7(ctx, t) {
    var cf = D.cf, i;
    if (t < 146.6) {
      chapter(ctx, "HOW LONG IT TAKES");
      var ax = Ax(320, 250, 1300, 480, [0.28, 360], [0, 1.08], true), upto = Math.exp(S.lerp(Math.log(0.28), Math.log(360), ramp(t, 135.8, 141.0)));
      axes(ctx, ax, { yt: [0, 0.5, 1], yf: function (v) { return v.toFixed(1); }, xt: [0.345, 2, 10, 50, 100, 300], xl: ["0.3 s", "2 s", "10 s", "50 s", "100 s", "300 s"],
        xlabel: "how long the timing stays scrambled", ylabel: "Probability that the circuit can still hold a rhythm · 24 circuits" });
      pline(ctx, ax, cf.doses, cf.dose.intact.pRec.m, { upto: upto, color: K.blue, lw: 13, alpha: 0.8 });
      pline(ctx, ax, cf.doses, cf.dose.disrupt_frozen.pRec.m, { upto: upto, color: K.aqua, lw: 4.5 });
      pline(ctx, ax, cf.doses, cf.dose.disrupt_plastic.pRec.m, { upto: upto, color: K.orange, lw: 5.5 });
      for (i = 0; i < cf.doses.length; i++) if (cf.doses[i] <= upto) { dot(ctx, ax.X(cf.doses[i]), ax.Y(cf.dose.disrupt_plastic.pRec.m[i]), 11, K.paper); dot(ctx, ax.X(cf.doses[i]), ax.Y(cf.dose.disrupt_plastic.pRec.m[i]), 8, K.orange); }
      var a1 = ramp(t, 137.0, 137.6), a2 = ramp(t, 139.6, 140.2), x = ax.X(0.4), y = ax.Y(1) + 52;
      dot(ctx, x + 9, y - 9, 9, K.blue, a1); x += 30 + txt(ctx, "left alone", x + 30, y, { size: 26, alpha: a1 }) + 44;
      dot(ctx, x + 9, y - 9, 9, K.aqua, a1); txt(ctx, "scrambled, contacts frozen", x + 30, y, { size: 26, alpha: a1 });
      dot(ctx, ax.X(26) - 420 + 9, ax.Y(0.42) - 9, 9, K.orange, a2); txt(ctx, "scrambled, contacts free to change", ax.X(26) - 390, ax.Y(0.42), { size: 26, alpha: a2 });
      var a3 = ramp(t, 141.8, 142.4);
      txt(ctx, f2(cf.dose.disrupt_plastic.pRec.m[9]), ax.X(300) + 22, ax.Y(0) - 12, { size: 30, weight: 600, alpha: a3 });
      txt(ctx, f2(cf.dose.disrupt_frozen.pRec.m[9]), ax.X(300) + 22, ax.Y(1) + 10, { size: 30, weight: 600, alpha: a3 });
      veil(ctx, 0, 130, W, 760, Math.max(1 - ramp(t, 135.0, 135.5), ramp(t, 146.2, 146.6)));
    } else {
      chapter(ctx, "HOW TO UNDO IT");
      txt(ctx, "Put the structure back", LX, 240, { size: 34, weight: 600 });
      note(ctx, "PROBABILITY THAT THE CIRCUIT HOLDS A RHYTHM · 24 CIRCUITS", LX, 282);
      [["Mature contacts", cf.structure.fork, K.blue], ["After 200 s of scrambling", cf.rescue.disrupted, K.orange], ["The same contacts, put back by hand", cf.rescue.restored, K.green]].forEach(function (b, k) {
        var y = 360 + k * 150, u = ez(t, 147.0 + k * 0.6, 147.9 + k * 0.6), wv = 600 * b[1] * u;
        txt(ctx, b[0], LX, y, { size: 26, color: K.ink2 });
        ctx.fillStyle = b[2]; rrect(ctx, LX, y + 22, Math.max(8, wv), 38, 5); ctx.fill();
        txt(ctx, f2(b[1]), LX + Math.max(8, wv) + 18, y + 52, { size: 32, weight: 600, alpha: ramp(t, 147.6 + k * 0.6, 148.0 + k * 0.6) });
      });
      txt(ctx, "Or replay the timing", X0, 240, { size: 34, weight: 600 });
      note(ctx, "RECORDED INPUT PLAYED BACK FOR 60 S AFTER THE SCRAMBLE", X0, 282);
      var ax2 = Ax(X0 + 64, 350, RX - X0 - 64, 380, [0, 260], [0.5, 1.6]), up = 260 * ramp(t, 148.6, 152.2), rp = cf.replay;
      ctx.fillStyle = K.wash; ctx.fillRect(ax2.X(0), ax2.y, ax2.X(cf.tReplay) - ax2.X(0), ax2.h);
      axes(ctx, ax2, { yt: [0.6, 0.9, 1.2, 1.5], yf: function (v) { return v.toFixed(1); }, xt: [0, 60, 120, 180, 240], xl: ["0", "60", "120", "180", "240 s"], ylabel: "Mean contact strength" });
      note(ctx, "REPLAY", ax2.X(30), ax2.y + 30, { align: "center" });
      pline(ctx, ax2, rp.no_replay.t, rp.no_replay.w.m, { upto: up, color: K.orange, lw: 3.5, dash: [9, 7] });
      pline(ctx, ax2, rp.replay_shuffled.t, rp.replay_shuffled.w.m, { upto: up, color: K.red, lw: 4.5 });
      pline(ctx, ax2, rp.replay_coherent.t, rp.replay_coherent.w.m, { upto: up, color: K.violet, lw: 4.5 });
      var a = ramp(t, 151.6, 152.2);
      dot(ctx, ax2.X(96), ax2.Y(1.5) + 38, 8, K.violet, a); txt(ctx, "replayed as recorded", ax2.X(96) + 20, ax2.Y(1.5) + 46, { size: 24, alpha: a });
      dot(ctx, ax2.X(96), ax2.Y(0.9) - 22, 8, K.orange, a); txt(ctx, "no replay", ax2.X(96) + 20, ax2.Y(0.9) - 14, { size: 24, alpha: a });
      dot(ctx, ax2.X(96), ax2.Y(0.6) - 20, 8, K.red, a); txt(ctx, "replayed with its timing shuffled", ax2.X(96) + 20, ax2.Y(0.6) - 12, { size: 24, alpha: a });
      veil(ctx, 0, 0, W, 890, Math.max(1 - ramp(t, 146.6, 147.0), ramp(t, 153.6, 154.0)));
    }
  }

  // ------------------------------------------------------------------ scene 8: hard to break, and it spreads (154 - 175.5)
  function mini(ctx, x, head, body, a) {
    txt(ctx, head, x, 262, { family: SERIF, weight: 500, size: 60, alpha: a });
    var o = { size: 26, color: K.ink2, alpha: a, lh: 36 };
    wrapLines(ctx, body, 450, o).forEach(function (ln, i) { txt(ctx, ln, x, 322 + i * 36, o); });
    return Ax(x + 50, 520, 400, 230, [0, 1], [0, 1.1]);
  }
  function scene8(ctx, t) {                                       // [D-ex-film-labels]
    var L = D.limits, i;
    if (t < 167.6) {
      chapter(ctx, "HARD TO BREAK");
      var a1 = ramp(t, 154.4, 155.0), a2 = ramp(t, 160.4, 161.0), a3 = ramp(t, 164.0, 164.6), ax;
      // repairs
      ax = mini(ctx, 140, "It repairs", "Remove half of what it learned, and all " + D.limits.n + " circuits grow it back.", a1);
      if (a1 > 0) {
        axes(ctx, ax, { yt: [0, 1], yf: function (v) { return v.toFixed(0); }, xt: [0.1, 0.5, 0.9], xl: ["10%", "50%", "90%"], xlabel: "learning left in place", ylabel: "share of circuits that recover", alpha: a1 });
        pline(ctx, ax, L.basin.f, L.basin.induced, { color: K.muted, lw: 3.5, dash: [8, 6], alpha: a1 });
        pline(ctx, ax, L.basin.f, L.basin.spont, { color: K.ink, lw: 4, alpha: a1 });
        dot(ctx, ax.X(0.5), ax.Y(1), 10, K.ink, a1);
        seg(ctx, 414, 643, 444, 643, K.ink, 4, null, a1); txt(ctx, L.basin.nSpont + " learned unaided", 456, 650, { size: 20, color: K.ink2, alpha: a1 });
        seg(ctx, 414, 677, 444, 677, K.muted, 3.5, [8, 6], a1); txt(ctx, L.basin.nInduced + " needed a burst", 456, 684, { size: 20, color: K.ink2, alpha: a1 });
      }
      // tolerates gaps
      ax = mini(ctx, 720, "It tolerates gaps", "Scrambled half of the time, nothing is lost. It fails past about three quarters.", a2);
      if (a2 > 0) {
        axes(ctx, ax, { yt: [0, 1], yf: function (v) { return v.toFixed(0); }, xt: [0, 0.5, 1], xl: ["0%", "50%", "100%"], xlabel: "share of the time scrambled", ylabel: "probability of holding a rhythm", alpha: a2 });
        pline(ctx, ax, L.duty.alpha, L.duty.pRec.m, { color: K.orange, lw: 4, alpha: a2 });
        for (i = 0; i < L.duty.alpha.length; i++) dot(ctx, ax.X(L.duty.alpha[i]), ax.Y(L.duty.pRec.m[i]), 7, K.orange, a2);
      }
      // survives lesions
      mini(ctx, 1300, "It survives lesions", "A typical circuit keeps its rhythm until " + Math.round(L.lesion.median) + " of 24 contacts are reset.", a3);
      if (a3 > 0) {
        var ls = L.lesion, mx = Math.max.apply(null, ls.share), lx = Ax(1350, 520, 400, 230, [0, 25], [0, mx * 1.1]);
        axes(ctx, lx, { xt: [1, 6, 12, 18, 24], xlabel: "contacts reset when the rhythm is lost", ylabel: "share of lesion sequences", alpha: a3 });
        for (i = 0; i < ls.k.length; i++) {
          var hgt = lx.y + lx.h - lx.Y(ls.share[i]);
          if (hgt < 0.5) continue;
          ctx.save(); ctx.globalAlpha = a3; ctx.fillStyle = Math.round(ls.k[i]) === Math.round(ls.median) ? K.ink : K.muted; ctx.fillRect(lx.X(ls.k[i]) - 6, lx.Y(ls.share[i]), 12, hgt); ctx.restore();
        }
        txt(ctx, "median " + Math.round(ls.median), lx.X(ls.median) - 14, lx.Y(mx) + 30, { size: 20, color: K.ink2, align: "right", alpha: a3 });
      }
      veil(ctx, 0, 0, W, 890, Math.max(1 - ramp(t, 154.0, 154.4), ramp(t, 167.2, 167.6)));
    } else {
      chapter(ctx, "THE NEXT POSSIBILITY");
      var P = D.patchB, tau = 600 * ramp(t, 168.6, 173.4), k = 0;
      while (k < P.t.length - 1 && P.t[k + 1] <= tau) k++;
      var wB = P.meanW.live.m[k], wb = A.tmp.fill(wB), on = A.ex.intact.on, idx = Math.floor((t * 1000) / 5) % (on.rows - 1);
      network(ctx, N6, A.w15, 380, 480, 200, on.data.subarray(idx * 8, idx * 8 + 8), { labels: false });
      network(ctx, N9, wb, 1000, 480, 200, wB > 1.0 ? on.data.subarray(idx * 8, idx * 8 + 8) : null, { labels: false });
      txt(ctx, "Patch A", 380, 760, { size: 30, weight: 600, align: "center" });
      txt(ctx, "has the rhythm", 380, 798, { size: 25, color: K.ink2, align: "center" });
      txt(ctx, "Patch B", 1000, 760, { size: 30, weight: 600, align: "center" });
      txt(ctx, "starts weaker; contacts now " + f2(wB), 1000, 798, { size: 25, color: K.ink2, align: "center" });
      arrow(ctx, 620, 480, 760, 480, K.ink, 5, null, 1);
      note(ctx, "COORDINATED INPUT", 690, 446, { align: "center" });
      note(ctx, "GRAPHS ARE ILLUSTRATIVE · PATCH B’S STRENGTH IS THE MEAN OF 34 PAIRS", 690, 850, { align: "center" });
      var x = 1330, b1 = ramp(t, 168.4, 169.0), b2 = ramp(t, 171.6, 172.2), b3 = ramp(t, 173.2, 173.8);
      txt(ctx, P.counts.live + " of " + P.n, x, 330, { family: SERIF, weight: 500, size: 112, alpha: b1 });
      txt(ctx, "pairs: patch B ends with", x, 384, { size: 26, color: K.ink2, alpha: b1 });
      txt(ctx, "a rhythm of its own", x, 420, { size: 26, color: K.ink2, alpha: b1 });
      txt(ctx, P.upkeep.keptAfterCut + " of " + P.upkeep.n, x, 548, { family: SERIF, weight: 500, size: 64, alpha: b2 });
      txt(ctx, "keep it after the connection is cut", x, 590, { size: 26, color: K.ink2, alpha: b2 });
      txt(ctx, P.counts.shifted + " of " + P.n, x, 708, { family: SERIF, weight: 500, size: 64, alpha: b3 });
      txt(ctx, "when the same input arrives", x, 750, { size: 26, color: K.ink2, alpha: b3 });
      txt(ctx, "with its timing shifted", x, 786, { size: 26, color: K.ink2, alpha: b3 });
      veil(ctx, 0, 0, W, 890, Math.max(1 - ramp(t, 167.6, 168.0), ramp(t, 175.1, 175.5)));
    }
  }

  // ------------------------------------------------------------------ scene 9: what limits the loop (175.5 - 215.5)   [D-ex-film-limit]
  var L0 = 175.5, LIMIT = 40, NETW = { wmin: 0, wmax: 4 };       // the scene's start and length; one strength scale for every graph in it
  function clockFree(s) {                                     // seconds into the scene -> model time of the run without a ceiling
    if (s < 6.4) return 222;
    if (s < 11.2) return 222 + ((s - 6.4) / 4.8) * 18;        // slowly through the 18 s in which the rhythm is lost
    if (s < 12.4) return 240 + ((s - 11.2) / 1.2) * 90;
    return 330;
  }
  function clockBrake(s) {                                    // ... -> model time of the run with the brake
    if (s < 15.5) return 0;
    if (s < 16.3) return ((s - 15.5) / 0.8) * 180;
    if (s < 19.5) return 180 + ((s - 16.3) / 3.2) * 320;
    if (s < 21.5) return 500 + ((s - 19.5) / 2.0) * 1100;
    return 1600;
  }
  function rings(ctx, pos, theta, nodeR, a) {                 // a green ring around every population that is braking
    for (var i = 0; i < pos.length; i++) {
      if (!(theta[i] > 0.05)) continue;
      ctx.save(); ctx.globalAlpha = a === undefined ? 1 : cl(a); ctx.strokeStyle = K.green; ctx.lineWidth = 4 + 5 * Math.min(theta[i], 1.5);
      ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], nodeR + 7 + 2.5 * Math.min(theta[i], 1.5), 0, 2 * Math.PI); ctx.stroke(); ctx.restore();
    }
  }
  function limitA(ctx, t, s) {                                // the ceiling, and the same circuit without it
    chapter(ctx, "WHAT STOPS THE CLIMB");
    var Hx = HD.ex, free = s >= 6.0, tau = clockFree(s), aL = free ? ramp(s, 6.0, 6.4) : 1 - ramp(s, 5.6, 6.0), vals, k;
    if (!free) {
      var m = A.mature.E; k = Math.floor((t * 1000) / 5) % (m.rows - 1);
      network(ctx, N6, A.w15, NET.cx, NET.cy, NET.R, m.data.subarray(k * 8, k * 8 + 8), NETW);
      label(ctx, "With the ceiling · every contact at 1.5", LX, 196, K.ink, 1);
    } else {
      if (tau < Hx.through.t0 + A.hold.th.rows * Hx.through.dt) { k = Math.min(A.hold.th.rows - 1, Math.floor((tau - Hx.through.t0) / Hx.through.dt)); vals = A.hold.th.data.subarray(k * 8, k * 8 + 8); }
      else { k = Math.floor((t * 1000) / 10) % (A.hold.late.rows - 1); vals = A.hold.late.data.subarray(k * 8, k * 8 + 8); }      // past 238 s: the activity recorded at 320 s
      network(ctx, N6, rowAt(A.hold.wc, Hx.tw, tau, A.tmp), NET.cx, NET.cy, NET.R, vals, NETW);
      label(ctx, "No ceiling", LX, 196, K.red, 1);
      txt(ctx, "t = " + Math.round(tau) + " s", 860, 196, { family: MONO, weight: 500, size: 34, align: "right" });
    }
    note(ctx, "LINE WIDTH FOLLOWS CONTACT STRENGTH", NET.cx, 850, { align: "center" });
    veil(ctx, 0, 150, X0 - 40, 720, 1 - aL);
    // right: mean contact strength of this circuit, with the ceiling and without it
    txt(ctx, "The same circuit, with and without its ceiling", X0, 240, { size: 34, weight: 600 });
    var ax = Ax(X0 + 64, 300, RX - X0 - 64, 300, [150, 350], [0.5, 4.2]);
    ctx.fillStyle = S.rgba(K.yellow, 0.2); ctx.fillRect(ax.X(200), ax.y, ax.X(230) - ax.X(200), ax.h);
    axes(ctx, ax, { yt: [1, 2, 3, 4], xt: [150, 200, 250, 300, 350], xl: ["150", "200", "250", "300", "350 s"], ylabel: "Mean contact strength" });
    note(ctx, "BURST", ax.X(215), ax.y + 26, { align: "center" });
    seg(ctx, ax.x, ax.Y(1.5), ax.x + ax.w, ax.Y(1.5), K.muted, 2, [7, 6]);
    var pc = pline(ctx, ax, A.hold.tC, A.hold.wC, { upto: 150 + 200 * ramp(s, 1.0, 4.4), color: K.ink, lw: 5 });
    if (pc && !free) dot(ctx, pc[0], pc[1], 8, K.ink);
    txt(ctx, "the ceiling: 1.5", ax.x + ax.w, ax.Y(1.5) + 34, { size: 24, color: K.ink2, align: "right", alpha: ramp(s, 4.0, 4.6) });
    if (free) {
      var pf = pline(ctx, ax, Hx.tw, Hx.wMean, { upto: tau, color: K.red, lw: 5 });
      if (pf) { dot(ctx, pf[0], pf[1], 8, K.red); txt(ctx, "no ceiling", Math.min(pf[0] + 16, RX - 150), pf[1] - 18, { size: 24, alpha: ramp(s, 7.6, 8.2) }); }
      note(ctx, "ITS ACTIVITY FROM 222 TO 238 S · BRIGHTEST = TOP OF THE RANGE", X0, 716);
      var th = A.hold.th, hi = Math.max(2, Math.round(th.rows * cl((tau - Hx.through.t0) / (th.rows * Hx.through.dt))));
      Dr.heat(ctx, th.data, 8, 0, hi, X0, 732, (RX - X0) * (hi / th.rows), 112, { lut: S.lutDark, vmax: 1, gap: 3 });
      var fr = HD.loop.arms.free;
      txt(ctx, fr.nRhythm === 0 ? "None of " + fr.n + " circuits kept its rhythm." : fr.nRhythm + " of " + fr.n + " circuits kept the rhythm.", X0, 892, { size: 30, alpha: ramp(s, 12.0, 12.6) });
    }
    veil(ctx, 0, 130, W, 790, Math.max(1 - ramp(s, 0, 0.4), ramp(s, 14.1, 14.5)));
  }
  function limitB(ctx, t, s) {                                // the brake
    chapter(ctx, "A BRAKE INSTEAD");
    var Bx = BR.ex, tau = clockBrake(s), done = s >= 21.5, w = rowAt(A.brake.wc, Bx.tw, Math.max(tau, Bx.tw[0]), A.tmp), th = rowAt(A.brake.thc, Bx.tw, Math.max(tau, Bx.tw[0]), A.tmp8), vals = null, k, i;
    if (done) { var e = A.brake.win; k = Math.floor((t * 1000) / 5) % (e.rows - 1); vals = e.data.subarray(k * 8, k * 8 + 8); }
    var pos = network(ctx, N6, w, NET.cx, NET.cy, NET.R, vals, NETW);
    rings(ctx, pos, th, Math.round(NET.R * 0.125));
    label(ctx, "A brake, no ceiling", LX, 196, K.green, 1);
    txt(ctx, "t = " + Math.round(tau).toLocaleString("en-US") + " s", 860, 196, { family: MONO, weight: 500, size: 34, align: "right" });
    note(ctx, "GREEN RING: A POPULATION THAT IS BRAKING", NET.cx, 850, { align: "center" });
    txt(ctx, "The contacts of 24 circuits, each with the brake", X0, 240, { size: 34, weight: 600 });
    var ax = Ax(X0 + 64, 300, RX - X0 - 64, 300, [0, 1600], [0.5, 2.6]), L = BR.lines;
    ctx.fillStyle = S.rgba(K.yellow, 0.2); ctx.fillRect(ax.X(L.burst.on), ax.y, ax.X(L.burst.on + L.burst.dur) - ax.X(L.burst.on), ax.h);
    axes(ctx, ax, { yt: [0.6, 1, 1.5, 2, 2.5], yf: function (v) { return v.toFixed(1); }, xt: [0, 400, 800, 1200, 1600], xl: ["0", "400", "800", "1,200", "1,600 s"], ylabel: "Mean contact strength" });
    pline(ctx, ax, L.t, L.ceil, { upto: tau, color: K.ink2, lw: 3.5, dash: [9, 7] });
    for (i = 0; i < L.brake.length; i++) pline(ctx, ax, L.t, L.brake[i], { upto: tau, color: K.green, lw: 1.6, alpha: 0.5 });
    pline(ctx, ax, L.t, L.brakeMean, { upto: tau, color: K.green, lw: 5.5 });
    var a0 = ramp(s, 19.6, 20.2);
    txt(ctx, "with the ceiling", ax.x + ax.w, ax.Y(1.5) + 32, { size: 22, color: K.ink2, align: "right", alpha: a0 });
    txt(ctx, "with the brake", ax.x + ax.w, ax.Y(2.45), { size: 22, color: K.ink2, align: "right", alpha: a0 });
    var mb = BR.mature.brake, bal = BR.balance.ratioNonzero.mean;
    tile(ctx, X0, 230, mb.present + " of " + BR.n, "settle into a rhythm", false, ramp(s, 22.0, 22.5), 60);
    tile(ctx, X0 + 280, 220, f2(bal), "growth ÷ decay", false, ramp(s, 23.4, 23.9), 60);
    tile(ctx, X0 + 550, 220, f2(BR.mature.ceil.ratio), "at the ceiling", false, ramp(s, 24.4, 24.9), 60);
    veil(ctx, 0, 130, W, 790, Math.max(1 - ramp(s, 14.5, 14.9), ramp(s, 27.6, 28.0)));
  }
  function limitC(ctx, t, s) {                                // the decisive test under three kinds of limit
    chapter(ctx, "THE SAME TEST, THREE LIMITS");
    var U = BR.upkeep, last = BR.exposures.length - 1, cols = [
      ["ceil", 140, "A ceiling", "Contacts cannot grow past 1.5.", "The rhythm keeps itself up.", 28.4, 32.0],
      ["brake", 700, "A brake", "Populations turn themselves down, never up.", "The rhythm keeps itself up.", 30.0, 32.4],
      ["two", 1260, "A two-sided regulator", "Populations turn themselves down or up.", "The regulator keeps it up.", 34.4, 36.6]];
    note(ctx, "CIRCUITS WITH A RHYTHM 200 S AFTER RELEASE · TIMING SCRAMBLED FOR " + Math.round(BR.exposures[last]) + " S", LX, 196, { alpha: ramp(s, 28.4, 29.0) });
    cols.forEach(function (c) {
      var u = U[c[0]], x = c[1], a = ramp(s, c[5], c[5] + 0.6), a2 = ramp(s, c[5] + 0.7, c[5] + 1.3), a3 = ramp(s, c[6], c[6] + 0.6), o = { size: 26, color: K.ink2, alpha: a, lh: 36 };
      seg(ctx, x, 236, x + 480, 236, K.axis, 2, null, a);
      txt(ctx, c[2], x, 306, { family: SERIF, weight: 500, size: 48, alpha: a });
      wrapLines(ctx, c[3], 470, o).forEach(function (ln, i) { txt(ctx, ln, x, 362 + i * 36, o); });
      dot(ctx, x + 9, 482, 9, K.orange, a2); txt(ctx, "contacts free to change", x + 30, 490, { size: 24, color: K.ink2, alpha: a2 });
      txt(ctx, u.arms.plastic.present[last] + " of " + u.n, x, 566, { family: SERIF, weight: 500, size: 76, alpha: a2 });
      var nk = u.arms.plastic.present[last], key = String(last + 1);     // the few that have it again are circuits that can start a rhythm unaided
      if (nk > 0 && nk < u.n / 2 && BR.restarted[c[0]][key]) note(ctx, (nk === 1 ? "IT" : "THEY") + " STARTED AGAIN UNAIDED", x + 2, 597, { alpha: a2 });
      dot(ctx, x + 9, 632, 9, K.aqua, a2); txt(ctx, "contacts frozen", x + 30, 640, { size: 24, color: K.ink2, alpha: a2 });
      txt(ctx, u.arms.frozen.present[last] + " of " + u.n, x, 716, { family: SERIF, weight: 500, size: 76, alpha: a2 });
      seg(ctx, x, 770, x + 480, 770, c[0] === "two" ? K.magenta : K.axis, c[0] === "two" ? 5 : 2, null, a3);
      txt(ctx, c[4], x, 826, { size: 30, weight: 600, alpha: a3 });
    });
    veil(ctx, 0, 130, W, 790, Math.max(1 - ramp(s, 28.0, 28.4), ramp(s, 39.6, 40.0)));
  }
  function sceneLimit(ctx, t) {
    var s = t - L0;
    if (s < 14.5) limitA(ctx, t, s); else if (s < 28.0) limitB(ctx, t, s); else limitC(ctx, t, s);
  }

  // ------------------------------------------------------------------ scene 10: readings, limits, end card (215.5 - 236)
  function reading(ctx, x, head, lines, a) {
    seg(ctx, x, 250, x + 720, 250, K.axis, 2, null, a);
    txt(ctx, head, x, 340, { family: SERIF, weight: 500, size: 57, alpha: a });
    lines.forEach(function (ln, i) { txt(ctx, ln, x, 420 + i * 44, { size: 30, color: K.ink2, alpha: a }); });
  }
  function scene10(ctx, t) {
    t -= LIMIT;                                               // written before the scene on the limit was added; its times are kept
    if (t < 190) {
      chapter(ctx, "TWO WAYS TO READ IT");
      reading(ctx, LX, "A rhythm that builds itself", ["Development: ordinary activity raises a rhythm,", "and the rhythm then holds up its own support."], ramp(t, 175.7, 176.4));
      reading(ctx, 1060, "A rhythm that will not stop", ["Disease: a rhythm that has outlived its use", "repairs whatever is taken away from it."], ramp(t, 177.6, 178.3));
      var a = ramp(t, 183.6, 184.3);
      seg(ctx, LX, 556, RX, 556, K.rule, 2, null, a);
      note(ctx, "WHAT THIS IS", LX, 610, { alpha: a });
      txt(ctx, "A rate model of eight populations, tuned close to the onset of its rhythm, with a limit on its contacts.", LX, 654, { size: 30, alpha: a });
      note(ctx, "WHAT IT IS NOT", LX, 716, { alpha: a });
      txt(ctx, "Evidence that any rhythm in a brain works this way.", LX, 760, { size: 30, alpha: a });
      note(ctx, "WHAT IT LEAVES OPEN", LX, 822, { alpha: a });
      txt(ctx, "Kauffman’s larger claim, that life’s possibilities cannot be listed in advance. Here they all were.", LX, 866, { size: 30, alpha: a });
      veil(ctx, 0, 0, W, 890, Math.max(1 - ramp(t, 175.5, 175.9), ramp(t, 189.5, 190.0)));
    } else {
      var b = Math.min(ramp(t, 190.1, 190.9), 1 - ramp(t, 195.3, 196.0));
      txt(ctx, "SPIKES TO RHYTHMS", LX, 330, { family: MONO, size: 22, weight: 500, color: K.ink2, ls: 3.5, alpha: b });
      titleLines(ctx, LX - 4, 470, 124, b);
      txt(ctx, "The explainer page has every number, the model running live, and the code.", LX, 730, { size: 34, color: K.ink2, alpha: b });
    }
  }

  // ------------------------------------------------------------------ captions and frame
  function captions(ctx, t) {
    var c = null, i;
    for (i = 0; i < S.captions.length; i++) if (t >= S.captions[i].t0 && t < S.captions[i].t1) c = S.captions[i];
    if (!c) return;
    var o = { size: 42, weight: 500, align: "center", alpha: Math.min(ramp(t, c.t0, c.t0 + 0.25), 1 - ramp(t, c.t1 - 0.25, c.t1)) };
    var words = c.text.split(" "), lines = [c.text], best = Infinity, k;
    if (measure(ctx, c.text, o) > 1500) {                     // two balanced lines
      for (k = 1; k < words.length; k++) {
        var l1 = words.slice(0, k).join(" "), l2 = words.slice(k).join(" "), m = Math.max(measure(ctx, l1, o), measure(ctx, l2, o));
        if (m < best) { best = m; lines = [l1, l2]; }
      }
    }
    lines.forEach(function (ln, j) { txt(ctx, ln, W / 2, (lines.length === 1 ? 986 : 958) + j * 58, o); });
  }
  var SCENES = [[0, 14, scene1], [14, 20, scene2], [20, 46, scene3], [46, 72, scene4], [IDEA0, IDEA0 + IDEA, sceneIdea],
    [72 + IDEA, 84 + IDEA, after(scene5)], [84 + IDEA, 135 + IDEA, after(scene6)], [135 + IDEA, 154 + IDEA, after(scene7)], [154 + IDEA, 175.5 + IDEA, after(scene8)],
    [L0 + IDEA, L0 + LIMIT + IDEA, after(sceneLimit)], [L0 + LIMIT + IDEA, 196 + LIMIT + IDEA, after(scene10)]];
  var cv = null, ctx = null;
  function render(t) {
    t = cl2(t, 0, DUR - 1e-6);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.setLineDash([]);
    ctx.fillStyle = K.paper; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < SCENES.length; i++) if (t >= SCENES[i][0] && t < SCENES[i][1]) { ctx.save(); SCENES[i][2](ctx, t); ctx.restore(); }
    captions(ctx, t);
    seg(ctx, LX, 1056, RX, 1056, K.rule, 2);
    seg(ctx, LX, 1056, LX + CW * (t / DUR), 1056, K.muted, 2);
    veil(ctx, 0, 0, W, H, Math.max(1 - ramp(t, 0, 0.4), ramp(t, DUR - 0.5, DUR - 0.05)));
  }

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var faces = ["400 30px 'Libre Franklin'", "500 30px 'Libre Franklin'", "600 30px 'Libre Franklin'", "400 20px 'IBM Plex Mono'", "500 20px 'IBM Plex Mono'", "500 60px 'Newsreader'", "italic 400 60px 'Newsreader'"];
    var wait = Promise.all(faces.map(function (f) { return document.fonts.load(f).catch(function () { return null; }); }));
    return Promise.race([wait, new Promise(function (res) { setTimeout(res, 8000); })]);        // fall back to system fonts after 8 s
  }
  function init() {
    cv = document.getElementById("film");
    cv.width = W; cv.height = H;
    ctx = cv.getContext("2d");
    return fontsReady().then(function () {
      prepare();
      render(0);
      S.film.fonts = !!(document.fonts && document.fonts.check("500 30px 'Libre Franklin'") && document.fonts.check("500 60px 'Newsreader'") && document.fonts.check("400 20px 'IBM Plex Mono'"));
      return true;
    });
  }
  S.film = { fps: FPS, duration: DUR, frames: Math.round(DUR * FPS), render: render, fonts: false };
  window.renderFrame = function (i) { render(i / FPS); return true; };
  window.filmReady = (document.readyState === "loading" ? new Promise(function (res) { document.addEventListener("DOMContentLoaded", res); }) : Promise.resolve()).then(init);
})();
