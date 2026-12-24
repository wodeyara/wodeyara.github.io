/* Static figures of the explainer page.  Every number comes from explainer/site/data/*.js, which
   explainer/build/export_data.py writes from the stored experiment results. */
(function () {
  "use strict";
  var S = window.S2R, D = S.data, C = S.chart, T = S.light, Dr = S.draw;
  function host(name) { return document.querySelector('[data-fig="' + name + '"]'); }
  function f1(v) { return S.fmt(v, 1); }
  function f2(v) { return S.fmt(v, 2); }
  function f3(v) { return S.fmt(v, 3); }
  function int(v) { return String(Math.round(v)); }
  function secs(v) { return (v < 1 ? S.fmt(v, 2) : int(v)) + " s"; }
  function mean(a) { var s = 0, n = 0; a.forEach(function (v) { if (v !== null && isFinite(v)) { s += v; n++; } }); return s / n; }
  function debounce(fn) { var t; return function () { clearTimeout(t); t = setTimeout(fn, 120); }; }
  function onVisible(el, start, stop) {
    if (!window.IntersectionObserver) { start(); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) start(); else stop(); }); }, { rootMargin: "80px" }).observe(el);
  }
  function guard(name, fn) { try { fn(); } catch (err) { if (window.console) console.error("figure " + name + ":", err); } }

  // ------------------------------------------------------------------ hero
  function hero() {
    var cv = document.getElementById("hero-cv");
    if (!cv) return;
    var W = D.windows, wins = [["before", 0.0], ["onset", 0.55], ["mature", 0.0]], dur = 0.9;
    var ras = wins.map(function (w, k) {
      var d = W[w[0]], E = S.unpack(d.E), I = S.unpack(d.I);
      return S.raster(E.data, I.data, E.rows, E.cols, d.dt, 404 + k, {});
    });
    var avg = wins.map(function (w) {                               // average excitatory activity of the patch
      var E = S.unpack(W[w[0]].E), a = new Float32Array(E.rows);
      for (var i = 0; i < E.rows; i++) { var s = 0; for (var c = 0; c < E.cols; c++) s += E.data[i * E.cols + c]; a[i] = s / E.cols; }
      return a;
    });
    function paint() {
      var w = cv.parentNode.clientWidth, h = w < 560 ? 220 : 300, gap = w < 820 ? 13 : 24, pw = (w - 2 * gap) / 3, ctx = S.fitCanvas(cv, w, h);
      ctx.clearRect(0, 0, w, h);
      var th = w < 560 ? 34 : 46, rh = h - th - 8;
      ras.forEach(function (r, k) {
        var x0 = k * (pw + gap), i0 = Math.round(wins[k][1] / 0.001), i1 = Math.round((wins[k][1] + dur) / 0.001);
        Dr.raster(ctx, r, wins[k][1], wins[k][1] + dur, x0, 2, pw, rh - 4, { colE: T.blue, colI: T.orange, tickH: 3.4, tick: 1.3, alpha: 0.9 });
        ctx.strokeStyle = T.rule; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, h - 0.5); ctx.lineTo(x0 + pw, h - 0.5); ctx.stroke();
        Dr.trace(ctx, avg[k], 1, 0, i0, i1, x0, rh + 8, pw, th - 2, { min: 0.02, max: 0.42, color: T.ink, lw: 1.4 });
      });
    }
    paint();
    window.addEventListener("resize", debounce(paint));
  }

  // ------------------------------------------------------------------ circuit, before and after learning
  function circuit() {
    var cv = document.getElementById("circuit-cv");
    if (!cv) return;
    var net = D.networks.nets["6"], Wd = D.windows, a = S.unpack(Wd.before.E), b = S.unpack(Wd.mature.E), raf = null, t0 = null;
    var still = S.reducedMotion();
    function frame(now) {
      if (t0 === null) t0 = now;
      var slow = 1 / 14, ts = still ? 0.512 : (((now - t0) / 1000) * slow) % 2.6, i = Math.min(a.rows - 1, Math.floor(ts / 0.001));
      var w = cv.parentNode.clientWidth, narrow = w < 620, h = narrow ? 250 : 330, ctx = S.fitCanvas(cv, w, h);
      ctx.clearRect(0, 0, w, h);
      var R = Math.min(narrow ? w * 0.19 : 118, h * 0.36), cx1 = w * 0.25, cx2 = w * 0.75, cy = h * 0.46;
      Dr.network(ctx, net, net.w0, cx1, cy, R, { values: a.data.subarray(i * 8, i * 8 + 8), labels: !narrow, vmax: 0.5 });
      Dr.network(ctx, net, net.wMature, cx2, cy, R, { values: b.data.subarray(i * 8, i * 8 + 8), labels: !narrow, vmax: 0.5 });
      Dr.text(ctx, "Before learning", cx1, h - 26, { align: "center", weight: "600", size: 13, color: T.ink });
      Dr.text(ctx, "populations fire out of step", cx1, h - 9, { align: "center", size: 12 });
      Dr.text(ctx, "After learning", cx2, h - 26, { align: "center", weight: "600", size: 13, color: T.ink });
      Dr.text(ctx, "populations fire together", cx2, h - 9, { align: "center", size: 12 });
      if (!still) { Dr.text(ctx, "slow motion, 14 times slower", w / 2, 14, { align: "center", size: 11.5, color: T.muted }); raf = requestAnimationFrame(frame); }
    }
    if (still) { frame(0); window.addEventListener("resize", debounce(function () { frame(0); })); }
    else onVisible(cv, function () { if (!raf) raf = requestAnimationFrame(frame); }, function () { cancelAnimationFrame(raf); raf = null; });
  }

  // ------------------------------------------------------------------ birth of the rhythm
  function birth() {
    var ex = D.birth.ex["6_spont"], xdom = [0, 1000], xt = [0, 250, 500, 750, 1000];
    var marks = [{ x: ex.tAvail, label: int(ex.tAvail) + " s", align: "end" }, { x: ex.tBout, label: int(ex.tBout) + " s" }];
    var wc = S.unpack(ex.wContacts), series = [], k, i;
    for (k = 0; k < wc.cols; k++) {
      var y = [];
      for (i = 0; i < wc.rows; i++) y.push(wc.data[i * wc.cols + k]);
      series.push({ name: "contact " + (k + 1), x: ex.tw, y: y, color: T.muted, faint: true, lw: 0.8, opacity: 0.5 });
    }
    var tm = ex.tw, wm = tm.map(function (_, r) { var s = 0; for (var c = 0; c < wc.cols; c++) s += wc.data[r * wc.cols + c]; return s / wc.cols; });
    series.push({ name: "mean of 24 contacts", x: tm, y: wm, color: T.ink, lw: 2 });
    C.xy(host("birth-w"), { height: 250, x: { domain: xdom, ticks: xt, label: "time (s)", fmt: int }, y: { domain: [0.4, 1.6], ticks: [0.5, 1.0, 1.5], label: "contact strength", fmt: f1 },
      series: series, refs: marks.concat([{ y: ex.hopfW, label: "a rhythm is possible above " + f2(ex.hopfW) }]), hoverFmt: f2, legend: false,
      table: { every: 5 }, aria: "Mean contact strength of network 6 rising from 0.6 to the ceiling of 1.5 over the first 700 seconds." });
    C.xy(host("birth-frac"), { height: 250, x: { domain: xdom, ticks: xt, label: "time (s)", fmt: int }, y: { domain: [0, 1], ticks: [0, 0.5, 1], label: "share of time in rhythm", fmt: f1 },
      series: [{ name: "share of time in rhythm", x: ex.t, y: ex.fracAbove, color: T.blue }], refs: marks.map(function (m) { return { x: m.x }; }), hoverFmt: S.pct,
      table: { every: 2 }, aria: "Share of time network 6 spends in the rhythm, rising from near zero to one around 450 to 550 seconds." });
    C.xy(host("birth-prec"), { height: 250, x: { domain: xdom, ticks: xt, label: "time (s)", fmt: int }, y: { domain: [0, 1], ticks: [0, 0.5, 1], label: "probability the frozen circuit holds a rhythm", fmt: f1 },
      series: [{ name: "probability", x: ex.tCp, y: ex.pRec, color: T.blue, step: true }], refs: marks.map(function (m) { return { x: m.x }; }), hoverFmt: f2,
      table: { every: 2 }, aria: "Probability that the frozen circuit holds a rhythm when kicked, stepping from zero to one at 380 seconds." });
  }

  function population() {
    var pop = D.birth.pop, n = pop.length, burst = D.birth.burst;
    function lines(arm, tmax) {
      return pop.map(function (q) {
        var ok = q[arm].acquired;
        return { name: "network " + q.seed + (ok ? "" : " (did not acquire it)"), x: q[arm].t, y: q[arm].w, color: ok ? T.blue : T.muted, hlColor: ok ? T.blue : T.ink2, faint: true, hover: true, lw: 1.2, opacity: ok ? 0.55 : 0.9, dash: ok ? null : "4 3" };
      });
    }
    var rows = pop.map(function (q) {
      return ["network " + q.seed, q.spont.acquired ? "yes" : "no", q.spont.tAvail === null ? "never" : int(q.spont.tAvail) + " s", q.induced.tAvail === null ? "never" : int(q.induced.tAvail) + " s", f2(q.hopfW)];
    });
    var tbl = { columns: ["network", "acquired alone", "rhythm first available, alone", "first available, with burst", "mean strength at which a rhythm becomes possible"], rows: rows };
    C.xy(host("pop-spont"), { height: 290, x: { domain: [0, 3000], ticks: [0, 1000, 2000, 3000], label: "time (s)", fmt: int, hoverFmt: function (v) { return "at " + int(v) + " s"; } },
      y: { domain: [0.5, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      series: lines("spont"), hover: "nearest", hoverFmt: f2,
      legendItems: [{ name: "acquired the rhythm (" + D.birth.nSpont + ")", color: T.blue }, { name: "did not within 3,000 s (" + (n - D.birth.nSpont) + ")", color: T.muted, dash: true }],
      table: tbl, aria: "Mean contact strength of 24 networks left alone. Twenty rise to the ceiling at different times; four stay near 0.7." });
    C.xy(host("pop-induced"), { height: 290, x: { domain: [0, 600], ticks: [0, 200, 400, 600], label: "time (s)", fmt: int, hoverFmt: function (v) { return "at " + int(v) + " s"; } },
      y: { domain: [0.5, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      series: lines("induced"), hover: "nearest", hoverFmt: f2, bands: [{ x0: burst.on, x1: burst.on + burst.dur, label: "burst", color: S.rgba(T.yellow, 0.28) }],
      legendItems: [{ name: "acquired the rhythm (" + D.birth.nInduced + ")", color: T.blue }], table: false, aria: "Mean contact strength of 24 networks given a 30 second shared burst at 200 seconds. All rise to the ceiling within about 200 seconds." });
  }

  // ------------------------------------------------------------------ the decisive test
  function matching() {
    var m = D.cf.match.disrupt_plastic, ci = D.cf.match.intact.coh, coh = m.coh.map(function (v, i) { return v / ci[i]; });
    var rows = [["Mean activity", m.mean], ["Variance of activity", m.var], ["Power near 14 Hz", m.band], ["Coherence between\npopulations", coh], ["Learning signal\nto the contacts", m.cov]];
    C.strip(host("match"), { labelW: 190, rowH: 40, x: { domain: [0, 1.2], ticks: [0, 0.25, 0.5, 0.75, 1], label: "scrambled copy as a fraction of the intact copy", fmt: f2 },
      refs: [{ x: 1 }], ids: D.cf.decay.seeds,
      rows: rows.map(function (r) { return { label: r[0], values: r[1], mean: mean(r[1]), color: T.orange, fmt: f3 }; }),
      aria: "Mean activity, variance and 14 Hz power of the scrambled copy equal those of the intact copy. Coherence falls to about a third and the learning signal to 1.4 percent." });
  }

  function example() {
    var ex = D.example, box = document.getElementById("example-strips"), order = ["intact", "disrupt_plastic", "disrupt_frozen", "sham"], cvs = [];
    if (!box) return;
    box.appendChild(S.el("div", { class: "h" }));
    box.appendChild(S.el("div", { class: "h", text: "When the intervention starts (" + ex.wOn + " s shown)" }));
    box.appendChild(S.el("div", { class: "h", text: "Its last " + ex.relLead + " s, then " + ex.wRel + " s after it ends" }));
    order.forEach(function (name) {
      var b = ex.branches[name], dot = S.el("i");
      dot.style.background = T[S.branch[name].key];
      var lab = name === "intact" ? "Left alone" : name === "disrupt_plastic" ? "Scrambled, contacts plastic" : name === "disrupt_frozen" ? "Scrambled, contacts frozen" : "Sham input, same energy";
      box.appendChild(S.el("div", { class: "slab" }, [dot, S.el("span", {}, [lab, S.el("small", { text: "contacts after 200 s: " + f2(b.wEndMean) })])]));
      var c1 = S.el("canvas", { role: "img", "aria-label": lab + ", activity when the intervention starts" }), c2 = S.el("canvas", { role: "img", "aria-label": lab + ", activity around the end of the intervention" });
      box.appendChild(c1); box.appendChild(c2); cvs.push([c1, c2, b]);
    });
    function paint() {
      cvs.forEach(function (row, r) {
        ["on", "rel"].forEach(function (key, k) {
          var cv = row[k], F = S.unpack(row[2][key]), w = cv.clientWidth, h = 62, ctx = S.fitCanvas(cv, w, h);
          cv.style.width = "100%";
          Dr.heat(ctx, F.data, F.cols, 0, F.rows, 0, 0, w, h, { vmax: 0.42 });
          if (k === 1) {
            var x = Math.round((ex.relLead / (ex.relLead + ex.wRel)) * w) + 0.5;
            ctx.strokeStyle = T.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
            if (r === 1) { ctx.fillStyle = T.paper; ctx.fillRect(x + 4, 3, 86, 16); Dr.text(ctx, "scramble ends", x + 8, 15, { size: 11.5, color: T.ink }); }
          }
        });
      });
    }
    paint();
    window.addEventListener("resize", debounce(paint));
    // contacts during the exposure
    var B = ex.branches, st = function (n, extra) { return Object.assign({ name: S.branch[n].label, x: B[n].tw, y: B[n].w, color: T[S.branch[n].key] }, extra || {}); };
    C.xy(host("example-w"), { height: 280, margin: { r: 22 }, x: { domain: [0, 200], ticks: [0, 50, 100, 150, 200], label: "time since the intervention began (s)", fmt: int },
      y: { domain: [0.5, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      series: [st("intact", { lw: 4, opacity: 0.35 }), st("sham", { dash: "5 4" }), st("disrupt_frozen", { lw: 1.5 }), st("disrupt_plastic", { lw: 2.5 })],
      refs: [{ y: ex.hopfW, label: "a rhythm is possible above " + f2(ex.hopfW), labelNarrow: "possible above " + f2(ex.hopfW), align: "end" }], hoverFmt: f2,
      notes: [{ x: 100, y: 1.5, dy: -8, anchor: "middle", text: "left alone, frozen and sham stay at the ceiling", hideNarrow: true }],
      table: { every: 20 }, aria: "Mean contact strength over 200 seconds. Three copies stay at 1.5; the scrambled copy with plastic contacts decays to 0.68, crossing the level needed for a rhythm." });
    // per-population variance, intact against scrambled
    var si = ex.stats.intact, sp = ex.stats.disrupt_plastic, xs = S.range(8);
    C.xy(host("example-var"), { height: 280, x: { domain: [-0.6, 7.6], ticks: xs, tickLabels: xs.map(function (i) { return String(i + 1); }), label: "population" },
      y: { domain: [0, Math.ceil(Math.max.apply(null, si.var.concat(sp.var)) * 1.15)], label: "variance of activity (×10⁻³)", fmt: f1 },
      series: [{ name: "left alone", x: xs.map(function (i) { return i - 0.13; }), y: si.var, color: T.blue, lw: 0, markers: true },
               { name: "scrambled", x: xs.map(function (i) { return i + 0.13; }), y: sp.var, color: T.orange, lw: 0, markers: true, shape: "diamond" }],
      hoverFmt: f2, table: { columns: ["population", "left alone", "scrambled", "ratio"], rows: xs.map(function (i) { return [i + 1, f2(si.var[i]), f2(sp.var[i]), f2(sp.var[i] / si.var[i])]; }) },
      aria: "Variance of each of the eight populations is nearly identical in the intact and scrambled copies." });
  }

  function dose() {
    var cf = D.cf, x = cf.doses, hop = mean(D.birth.pop.map(function (q) { return q.hopfW; }));
    var xax = { type: "log", domain: [0.28, 360], ticks: [0.345, 2, 10, 50, 100, 300], tickLabels: ["0.3", "2", "10", "50", "100", "300"], label: "duration of the intervention (s)", fmt: secs, hoverFmt: function (v) { return "after " + secs(v); } };
    function ser(key, name, extra) {
      return function (b) { var d = cf.dose[b][key]; return Object.assign({ name: S.branch[b].label, x: x, y: d.m, lo: d.lo, hi: d.hi, color: T[S.branch[b].key], markers: true }, extra && extra[b] || {}); };
    }
    var shapes = { intact: { lw: 4, opacity: 0.35, markers: false }, sham: { shape: "diamond", dash: "5 4" }, uniform_shift: { shape: "triangle", lw: 1.5 }, disrupt_frozen: { shape: "square", lw: 1.5 }, disrupt_plastic: { lw: 2.5 } };
    var order = ["intact", "uniform_shift", "sham", "disrupt_frozen", "disrupt_plastic"];
    C.xy(host("dose-p"), { height: 300, x: xax, y: { domain: [0, 1.08], ticks: [0, 0.25, 0.5, 0.75, 1], label: "probability the circuit holds a rhythm", fmt: f2 },
      series: order.map(ser("pRec", "", shapes)), hoverFmt: f2,
      aria: "Probability of holding a rhythm against scramble duration. It stays at one for every copy except the scrambled copy with plastic contacts, which falls to 0.54 at 100 seconds and to zero at 300 seconds." });
    C.xy(host("dose-w"), { height: 300, x: xax, y: { domain: [0.6, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      series: order.map(ser("w", "", shapes)), hoverFmt: f3,
      refs: [{ y: hop, label: "a rhythm is possible above about " + f2(hop) + " (mean over networks)", labelNarrow: "a rhythm is possible above about " + f2(hop) }],
      aria: "Mean contact strength against scramble duration. Only the scrambled copy with plastic contacts decays, from 1.5 to 0.70 at 300 seconds." });
  }

  function rescue() {
    var rp = D.cf.replay, mk = function (k, name, extra) { return Object.assign({ name: name, x: rp[k].t, y: rp[k].w.m, lo: rp[k].w.lo, hi: rp[k].w.hi, color: T[S.branch[k].key] }, extra || {}); };
    C.xy(host("rescue-replay"), { height: 300, margin: { r: 20 }, x: { domain: [0, 260], ticks: [0, 60, 120, 180, 240], label: "time since the scramble ended (s)", fmt: int },
      y: { domain: [0.6, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      bands: [{ x0: 0, x1: D.cf.tReplay, label: "replay" }],
      series: [mk("no_replay", "no replay", { dash: "5 4", lw: 1.5 }), mk("replay_shuffled", "replayed with timing shuffled"), mk("replay_coherent", "replayed as recorded")],
      hoverFmt: f2, table: { every: 10 },
      aria: "After 200 seconds of scrambling, replaying the original input regrows the contacts to the ceiling within 60 seconds. Replaying it with shuffled timing does not." });
    var st = D.cf.structure, rs = D.cf.rescue;
    C.bars(host("rescue-structure"), { labelW: 250, fmt: f2, domain: [0, 1], ticks: [0, 0.5, 1], valueName: "probability of holding a rhythm", itemName: "contact pattern",
      items: [
        { label: "Mature contacts", value: st.fork, color: T.blue },
        { label: "After 200 s of scrambling", value: rs.disrupted, color: T.orange },
        { label: "Decayed, then put back by hand", value: rs.restored, color: T.green },
        { label: "Mature strengths, shuffled\nacross the contacts", value: st.permuted, color: T.muted },
        { label: "Same total strength,\nplaced at random", value: st.random_same_mass, color: T.muted }],
      aria: "Probability of holding a rhythm: 1.00 for mature contacts, 0.04 after scrambling, 1.00 when the contacts are restored by hand, 1.00 when strengths are shuffled across contacts, 0.96 when the same total is placed at random." });
  }

  // ------------------------------------------------------------------ resistance
  function limits() {
    var L = D.limits, rn = L.renewal, lo = Math.min.apply(null, rn.scrambled.lo.concat(rn.decay)), hi = Math.max.apply(null, rn.intact.hi);
    C.xy(host("lim-renewal"), { height: 290, x: { domain: [-420, 320], ticks: [-400, -200, 0, 200], label: "time since the rhythm became available (s)", fmt: int },
      y: { domain: [Math.floor(lo * 10) / 10, Math.ceil(hi * 10) / 10], label: "change in mean strength per 100 s", fmt: f1 },
      series: [{ name: "relaxation alone", x: rn.x, y: rn.decay, color: T.muted, lw: 1.5, dash: "5 4" },
               { name: "timing scrambled", x: rn.x, y: rn.scrambled.m, lo: rn.scrambled.lo, hi: rn.scrambled.hi, color: T.orange, markers: true, shape: "square" },
               { name: "timing intact", x: rn.x, y: rn.intact.m, lo: rn.intact.lo, hi: rn.intact.hi, color: T.blue, markers: true }],
      refs: [{ y: 0 }, { x: 0, label: "available" }], hoverFmt: f3,
      aria: "After a small weakening, contacts of the intact circuit grow back once the rhythm is available, while contacts of the scrambled circuit keep falling." });
    var bs = L.basin;
    C.xy(host("lim-basin"), { height: 290, x: { domain: [0.05, 0.95], ticks: [0.1, 0.3, 0.5, 0.7, 0.9], label: "share of the learned strengthening left in place", fmt: S.pct },
      y: { domain: [0, 1.08], ticks: [0, 0.5, 1], label: "share of circuits that recover", fmt: f1 },
      series: [{ name: "need the burst to start (" + bs.nInduced + ")", x: bs.f, y: bs.induced, color: T.muted, markers: true, shape: "square", dash: "5 4" },
               { name: "acquire the rhythm unaided (" + bs.nSpont + ")", x: bs.f, y: bs.spont, color: T.ink, markers: true }],
      hoverFmt: S.pct, aria: "Share of circuits that return to full strength. All recover when at least half of the learned strengthening is left." });
    var du = L.duty;
    C.xy(host("lim-duty"), { height: 290, x: { domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], label: "share of the time spent scrambled", fmt: S.pct },
      y: { domain: [0, 1.1], ticks: [0, 0.5, 1], label: "fraction", fmt: f1 },
      bands: [{ x0: du.alphaStar.min, x1: du.alphaStar.max, label: "predicted" }],
      series: [{ name: "learning signal, relative to intact", x: du.alpha, y: du.cov.m, lo: du.cov.lo, hi: du.cov.hi, color: T.blue, markers: true },
               { name: "probability the circuit still holds a rhythm", x: du.alpha, y: du.pRec.m, lo: du.pRec.lo, hi: du.pRec.hi, color: T.orange, markers: true, shape: "square" }],
      hoverFmt: f2, aria: "The rhythm survives scrambling up to half of the time and is lost when scrambling exceeds about three quarters of the time, where the prediction places the threshold." });
    var ls = L.lesion;
    C.xy(host("lim-lesion"), { height: 290, x: { domain: [0, 25], ticks: [1, 6, 12, 18, 24], label: "contacts reset when the rhythm is lost (of 24)", fmt: int },
      y: { domain: [0, Math.ceil(Math.max.apply(null, ls.share) * 20) / 20], label: "share of lesion sequences", fmt: S.pct },
      series: [{ name: "share of sequences", x: ls.k, y: ls.share, color: T.blue, col: true }], refs: [{ x: ls.median, label: "median " + int(ls.median), align: "end" }],
      hoverFmt: function (v) { return S.pct(v, 1); }, aria: "Histogram of how many contacts must be reset before the rhythm is lost. The median is 15 of 24, the range 6 to 20." });
  }

  function follow() {
    var F = D.limits.followup, series = F.nets.map(function (q) {
      return { name: "network " + q.seed + (q.spont ? "" : " (needs the burst)"), x: F.t, y: q.w, color: q.spont ? T.orange : T.ink2, faint: true, hover: true, lw: q.spont ? 1.1 : 1.4, opacity: q.spont ? 0.55 : 0.9, dash: q.spont ? null : "4 3" };
    });
    var nS = F.nets.filter(function (q) { return q.spont; }).length, nI = F.nets.length - nS;
    C.xy(host("follow"), { height: 320, x: { domain: [-200, 1000], ticks: [-200, 0, 250, 500, 750, 1000], label: "time since the scramble ended (s)", fmt: int, hoverFmt: function (v) { return "at " + int(v) + " s"; } },
      y: { domain: [0.4, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      bands: [{ x0: -200, x1: 0, label: "timing scrambled" }], series: series, hover: "nearest", hoverFmt: f2,
      legendItems: [{ name: "acquired the rhythm unaided at first (" + nS + ")", color: T.orange }, { name: "needed the burst at first (" + nI + ")", color: T.ink2, dash: true }],
      table: { columns: ["network", "acquired unaided at first"].concat(F.checksT.map(function (t) { return "holds a rhythm " + int(t) + " s after release"; })),
        rows: F.nets.map(function (q) { return ["network " + q.seed, q.spont ? "yes" : "no"].concat(q.checks.map(function (c) { return c ? "yes" : "no"; })); }) },
      aria: "After 200 seconds of scrambling, contacts of every circuit have decayed. Most circuits that first acquired the rhythm unaided climb back within 1,000 seconds; the seven that needed a burst do not." });
    var note = document.getElementById("follow-note");
    if (note) {
      var sh = function (grp, k) { var g = F.nets.filter(function (q) { return q.spont === grp; }); return g.filter(function (q) { return q.checks[k]; }).length / g.length; };
      note.textContent = "Circuits that first acquired the rhythm unaided hold one again in " + S.pct(sh(true, 0)) + " of cases " + int(F.checksT[0]) + " s after release, " + S.pct(sh(true, 1)) + " after " + int(F.checksT[1]) + " s and " + S.pct(sh(true, 2)) + " after " + int(F.checksT[2]).replace(/(\d)(\d{3})$/, "$1,$2") + " s. Of the " + nI + " that needed the burst, " + Math.round(sh(false, 2) * nI) + " recover.";
    }
  }

  // ------------------------------------------------------------------ bifurcation and loop
  function bifurcation() {
    var B = D.bif, up = [], dn = [];
    B.path.nets.forEach(function (q) {
      up.push({ name: "network " + q.seed + ", moved up", x: q.x, y: q.up, color: T.blue, faint: true, lw: 3, opacity: 0.22 });
      dn.push({ name: "network " + q.seed + ", moved back down", x: q.x, y: q.dn, color: T.ink, faint: true, lw: 0.7, opacity: 0.8 });
    });
    var ymax = 0; B.path.nets.forEach(function (q) { q.up.forEach(function (v, i) { if (q.x[i] <= 0.65 && v > ymax) ymax = v; }); });
    C.xy(host("bif-path"), { height: 280, x: { domain: [-0.35, 0.65], ticks: [-0.3, 0, 0.3, 0.6], label: "position along the path, from the onset", fmt: f1 },
      y: { domain: [0, Math.ceil(ymax * 50) / 50], label: "size of the rhythm (s.d. of mean activity)", fmt: f2 },
      series: up.concat(dn), hover: false, refs: [{ x: 0, label: "onset" }],
      legendItems: [{ name: "contacts moved up", color: S.rgba(T.blue, 0.5) }, { name: "moved back down", color: T.ink }],
      table: { columns: ["quantity", "value"], rows: [["networks", B.n], ["largest difference between the upward and downward curves", f3(B.path.maxDiff)], ["first sustained bout when the recorded contact strengths are imposed under new noise, median shift", f1(B.replay.dBoutMedian) + " s"]] },
      aria: "With learning off, the size of the rhythm follows the same curve whether contacts are moved up or down, in all 34 networks." });
    var H = B.hyst, hs = [];
    H.up.forEach(function (row) { hs.push({ name: "up", x: H.eta, y: row, color: T.blue, faint: true, lw: 0.7, opacity: 0.3 }); });
    H.dn.forEach(function (row) { hs.push({ name: "down", x: H.eta, y: row, color: T.ink, faint: true, lw: 0.7, opacity: 0.13 }); });
    hs.push({ name: "gain stepped up", x: H.eta, y: H.upMean, color: T.blue, markers: true });
    hs.push({ name: "gain stepped down", x: H.eta, y: H.dnMean, color: T.ink, markers: true, shape: "square" });
    C.xy(host("bif-hyst"), { height: 280, x: { domain: [80, 820], ticks: [100, 300, 500, 700], label: "learning gain", fmt: int },
      y: { domain: [0.5, 1.6], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength", fmt: f1 },
      series: hs, refs: [{ x: H.etaUsed, label: "value used", dy: 150 }], hoverFmt: f2,
      aria: "With the loop closed, stepping the learning gain up reaches the strong state between 500 and 700, while stepping it down keeps the strong state until about 200 to 250." });
    var dr = B.derail, pc = function (k) { return S.pct(dr.avail[k]); };
    C.strip(host("bif-derail"), { labelW: 250, rowH: 44, unitName: "network", x: { domain: [0.5, 1.55], ticks: [0.6, 0.9, 1.2, 1.5], label: "mean contact strength when the scramble ends", fmt: f2 },
      refs: [{ x: dr.wHopfMean }],
      rows: [{ label: "Undisturbed (" + pc("undisturbed") + " hold a rhythm)", values: dr.wEnd.undisturbed, mean: mean(dr.wEnd.undisturbed), color: T.blue },
             { label: "Scrambled, recorded contacts\nimposed (" + pc("external") + " hold a rhythm)", values: dr.wEnd.external, mean: mean(dr.wEnd.external), color: T.violet },
             { label: "Scrambled, contacts follow\nthe learning rule (" + pc("closed") + ")", values: dr.wEnd.closed, mean: mean(dr.wEnd.closed), color: T.orange }],
      aria: "Scrambling across the transition stops it only when contacts follow the learning rule: mean strength 0.65 and no rhythm, against 1.22 and a rhythm in every network when recorded contacts are imposed." });
  }

  // ------------------------------------------------------------------ what holds the strong state (no ceiling)
  var KIND = { ceil: { color: T.ink2, name: "ceiling at 1.5" }, brake: { color: T.green, name: "brake, no ceiling" }, two: { color: T.magenta, name: "two-sided regulator, no ceiling" } };
  function timeTicks(ctx, labels, x, y, w) {                       // labels: [[fraction of the width, text], ...]
    labels.forEach(function (q, i) { Dr.text(ctx, q[1], x + q[0] * w, y, { size: 11.5, align: i === 0 ? "left" : i === labels.length - 1 ? "right" : "center" }); });
  }
  function hold() {
    var Hd = D.hold, sw = Hd.sweep, lp = Hd.loop, ex = Hd.ex, oc = sw.onset.mean, reg = sw.regimes;
    // growth against decay
    var thin = sw.adds.nets.map(function (y, i) { return { name: "network " + sw.seeds[i], x: sw.s, y: y, color: T.blue, faint: true, lw: 0.8, opacity: 0.35 }; });
    C.xy(host("hold-pull"), { height: 320, x: { domain: [0.6, 4.2], ticks: [1, 1.5, 2, 3, 4], label: "strength of every contact", fmt: f1, hoverFmt: function (v) { return "every contact at " + f2(v); } },
      y: { type: "log", domain: [0.04, 200], ticks: [0.1, 1, 10, 100], label: "change in strength per 100 s", fmt: function (v) { return v < 1 ? f1(v) : int(v); } },
      bands: [{ x0: reg.rhythm[0], x1: reg.rhythm[1], label: "rhythm", align: "start" }],
      series: thin.concat([{ name: "what relaxation removes", x: sw.s.slice(1), y: sw.removes.slice(1), color: T.ink2, lw: 2, dash: "5 4" },
                           { name: "what coordinated activity adds", x: sw.s, y: sw.adds.m, color: T.blue, lw: 2.5 }]),
      refs: [{ x: Hd.wMax, label: "ceiling" }], hoverFmt: f2,
      table: { columns: ["strength of every contact", "the rule adds, per 100 s", "relaxation removes, per 100 s", "ratio"],
        rows: sw.s.map(function (v, i) { return [f2(v), f3(sw.adds.m[i]), f3(sw.removes[i]), sw.ratio[i] === null ? "" : f2(sw.ratio[i])]; }).filter(function (_, i) { return i > 0; }) },
      aria: "On a logarithmic axis, what the learning rule adds exceeds what relaxation removes from a contact strength of 0.65 to about 3.6. At the ceiling of 1.5 it is four times larger." });
    // what the rhythm changes
    var to2 = sw.s.filter(function (v) { return v <= 2.001; }).length, xs2 = sw.s.slice(0, to2), cut = function (a) { return a.slice(0, to2); };
    C.xy(host("hold-rate"), { height: 320, margin: { r: 20 }, x: { domain: [0.6, 2.0], ticks: [0.6, 1, 1.5, 2], label: "strength of every contact", fmt: f1, hoverFmt: function (v) { return "every contact at " + f2(v); } },
      y: { type: "log", domain: [0.7, 150], ticks: [1, 3, 10, 30, 100], label: "relative to the starting circuit", fmt: function (v) { return "×" + int(v); } },
      series: [{ name: "mean activity", x: xs2, y: cut(sw.meanE), color: T.ink, lw: 2.5 },
               { name: "fluctuation of each population", x: xs2, y: cut(sw.popsd), color: T.green, lw: 2 },          // green: the quantity the brake of section 10 reads
               { name: "learning signal", x: xs2, y: cut(sw.cov), color: T.blue, lw: 2 }],
      refs: [{ x: Hd.wMax, label: "ceiling", align: "end" }], hoverFmt: function (v) { return "×" + f2(v); }, table: { every: 2 },
      aria: "From the starting circuit to the ceiling the learning signal rises 40-fold and each population's fluctuation 2.9-fold, while mean activity stays within 2 percent." });
    var note = document.getElementById("pull-note");
    if (note) note.textContent = "A rhythm near 14 Hz exists between about " + f2(reg.rhythm[0]) + " and " + f1(reg.rhythm[1]) + " (shaded), slowing as the contacts strengthen. Above that the circuit oscillates more slowly, with populations reaching the top of their range, and above about " + f1(reg.slow[1]) + " it stops oscillating. At the ceiling the rule adds " + f2(sw.atCeil.ratio) + " times what relaxation removes. Mean activity goes from " + f3(sw.atCeil.meanE0) + " to " + f3(sw.atCeil.meanE1) + ".";
    // closed loop with and without the ceiling
    var A = lp.arms, lines = [];
    A.ceil.w.forEach(function (y, i) { lines.push({ name: "network " + lp.seeds[i] + ", ceiling", x: lp.t, y: y, color: T.ink2, faint: true, hover: true, lw: 1.6, opacity: 0.9 }); });
    A.free.w.forEach(function (y, i) { lines.push({ name: "network " + lp.seeds[i] + ", no ceiling", x: lp.t, y: y, color: T.red, faint: true, hover: true, lw: 1.2, opacity: 0.7 }); });
    C.xy(host("hold-loop"), { height: 320, x: { domain: [0, 3000], ticks: [0, 1000, 2000, 3000], label: "time (s)", fmt: int, hoverFmt: function (v) { return "at " + int(v) + " s"; } },
      y: { domain: [0, 4.5], ticks: [0, 1, 2, 3, 4], label: "mean contact strength", fmt: int },
      series: lines, hover: "nearest", hoverFmt: f2,
      refs: [{ y: reg.rhythm[1], label: "no 14 Hz rhythm above about " + f1(reg.rhythm[1]), align: "end" }, { y: oc, label: "and none below " + f2(oc), align: "end", below: true }],
      legendItems: [{ name: "ceiling at 1.5 (" + A.ceil.nRhythm + " of " + A.ceil.n + " keep the rhythm)", color: T.ink2 }, { name: "no ceiling (" + A.free.nRhythm + " of " + A.free.n + ")", color: T.red }],
      table: { columns: ["network", "mean strength at the end, with the ceiling", "without it"], rows: lp.seeds.map(function (sd, i) { return ["network " + sd, f2(A.ceil.w[i][A.ceil.w[i].length - 1]), f2(A.free.w[i][A.free.w[i].length - 1])]; }) },
      aria: "Mean contact strength of eight networks. With the ceiling they stop at 1.5. Without it they climb past 2 within about 40 seconds and stay near 3." });
    var fn = document.getElementById("free-note");
    if (fn) fn.textContent = "Without the ceiling the mean strength goes from the onset of the rhythm to 2.0 in " + int(A.free.dwell.median) + " s at the median (" + int(A.free.dwell.min) + " to " + int(A.free.dwell.max) + " s). The burst is still on for the first four seconds of the strip. At the end of the run the mean strength is " + f1(A.free.wEnd) + ", with contacts onto the saturated populations near 4 and the others near 1.";
    // the fast activity of the example network
    var th = S.unpack(ex.through.E), en = S.unpack(ex.end.E), bu = S.unpack(ex.rateReg.E);
    var cT = document.getElementById("hold-through"), cE = document.getElementById("hold-end"), cB = document.getElementById("hold-bursts");
    function paint() {
      var w, ctx, k, lab;
      if (cT) {
        w = cT.parentNode.clientWidth; ctx = S.fitCanvas(cT, w, 120); ctx.clearRect(0, 0, w, 120);
        Dr.heat(ctx, th.data, th.cols, th.rows - Math.round(12 / ex.through.dt), th.rows, 0, 0, w, 96, { vmax: 1 });      // the last 12 s of the stored stretch
        lab = []; for (k = 0; k <= 6; k++) lab.push([k / 6, (ex.through.t0 + th.rows * ex.through.dt - 12 + 2 * k) + " s"]);
        timeTicks(ctx, lab, 0, 114, w);
      }
      if (cE) {
        w = cE.parentNode.clientWidth; ctx = S.fitCanvas(cE, w, 74); ctx.clearRect(0, 0, w, 74);
        Dr.heat(ctx, en.data, en.cols, 0, Math.round(2 / ex.end.dt), 0, 0, w, 50, { vmax: 1 });
        timeTicks(ctx, [[0, int(ex.end.t0).replace(/(\d)(\d{3})$/, "$1,$2") + " s"], [1, "2 s later"]], 0, 68, w);
      }
      if (cB) {
        w = cB.parentNode.clientWidth; ctx = S.fitCanvas(cB, w, 120); ctx.clearRect(0, 0, w, 120);
        Dr.heat(ctx, bu.data, bu.cols, 0, bu.rows, 0, 0, w, 96, { vmax: 1 });
        timeTicks(ctx, [[0, "0"], [0.25, "50"], [0.5, "100"], [0.75, "150"], [1, "200 s"]], 0, 114, w);
      }
    }
    paint();
    window.addEventListener("resize", debounce(paint));
    var bn = document.getElementById("bursts-note");
    if (bn) bn.textContent = "Over these 200 s the circuit’s average activity is " + f2(ex.rateReg.meanE) + ", against " + f2(sw.atCeil.meanE0) + " in the starting circuit. It gets there with " + ex.rateReg.nEpisodes + " episodes of full activity, " + S.pct(ex.rateReg.shareHigh) + " of the time, and silence in between.";
    // where each version of the circuit spends its time
    var names = { ceil: "Ceiling", ceil_reg20: "Ceiling and rate\nregulator (20 s)", free: "No ceiling", free_reg5: "No ceiling, rate\nregulator (5 s)", free_reg20: "No ceiling, rate\nregulator (20 s)", free_reg100: "No ceiling, rate\nregulator (100 s)" };
    C.stack(host("hold-states"), { labelW: 150, itemName: "version of the circuit",
      parts: [{ name: "14 Hz rhythm", color: T.blue }, { name: "populations at the top of their range", color: T.red }, { name: "silent", color: T.ink2 },
              { name: "starting state, no rhythm", color: T.axis, ink: T.ink }, { name: "other", color: T.rule, ink: T.ink }],
      rows: lp.order.map(function (k) { return { label: names[k], values: A[k].share }; }),
      aria: "With the ceiling the circuit spends all its time in the 14 Hz rhythm, with or without a rate regulator. Without the ceiling it spends none: it saturates, or alternates between saturation and silence, or returns to the starting state." });
  }

  // ------------------------------------------------------------------ a brake in place of the ceiling
  function ringNet(ctx, net, w, theta, cx, cy, R) {                 // network diagram on a common strength scale, braking populations ringed
    var nodeR = Math.max(8, R * 0.14), pos = Dr.network(ctx, net, w, cx, cy, R, { wmin: 0, wmax: 4, lwMin: 0.4, lwMax: R * 0.075, nodeR: nodeR, labels: true }), i;
    for (i = 0; i < net.n; i++) {
      if (!(theta[i] > 0.05)) continue;
      ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], nodeR + 3 + 1.5 * Math.min(theta[i], 1.5), 0, 2 * Math.PI);
      ctx.strokeStyle = T.green; ctx.lineWidth = 2 + 2.5 * Math.min(theta[i], 1.5); ctx.stroke();
    }
  }
  function braking(theta) { var a = []; theta.forEach(function (v, i) { if (v > 0.05) a.push(i + 1); }); return a; }
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
  function arms(host3, U, n) {                                      // the decisive test again: one small chart
    var x = D.brake.exposures, sh = function (a) { return a.map(function (v) { return v / n; }); }, cnt = function (v) { return Math.round(v * n) + " of " + n; };
    C.xy(host3, { height: 250, legend: false, x: { domain: [60, 340], ticks: x, label: "timing scrambled for (s)", fmt: int, hoverFmt: function (v) { return "scrambled for " + int(v) + " s"; } },
      y: { domain: [0, 1.08], ticks: [0, 0.5, 1], label: "share with a rhythm afterwards", fmt: f1 },
      series: [{ name: S.branch.intact.label, x: x, y: sh(U.arms.intact.present), color: T.blue, lw: 5, opacity: 0.35 },
               { name: S.branch.disrupt_frozen.label, x: x, y: sh(U.arms.frozen.present), color: T.aqua, lw: 1.5, markers: true, shape: "square" },
               { name: S.branch.disrupt_plastic.label, x: x, y: sh(U.arms.plastic.present), color: T.orange, lw: 2.5, markers: true }],
      hoverFmt: cnt,
      table: { columns: ["scrambled for", "left alone", "scrambled, contacts frozen", "scrambled, contacts plastic", "plastic, tested as it stands when the scramble ends", "mean strength then"],
        rows: x.map(function (v, i) { return [int(v) + " s", U.arms.intact.present[i] + " of " + n, U.arms.frozen.present[i] + " of " + n, U.arms.plastic.present[i] + " of " + n, U.arms.plastic.available[i] + " of " + n, f2(U.arms.plastic.w[i])]; }) },
      aria: "Share of " + n + " networks with a rhythm 200 seconds after release. Left alone: " + U.arms.intact.present.join(", ") + ". Frozen: " + U.arms.frozen.present.join(", ") + ". Plastic: " + U.arms.plastic.present.join(", ") + ", after 100, 200 and 300 seconds of scrambling." });
  }
  function brake() {
    var B = D.brake, net = D.networks.nets[String(B.ex.seed)], ex = B.ex, P = B.params, mk, L = B.lines;
    // the climb ends on its own
    var series = L.brake.map(function (y, i) { return { name: "network " + B.seeds[i] + ", brake", x: L.t, y: y, color: T.green, faint: true, hover: true, lw: 1, opacity: 0.45 }; });
    series.push({ name: "main model, mean of " + B.n, x: L.t, y: L.ceil, color: T.ink2, lw: 2, dash: "5 4" });
    series.push({ name: "brake, mean of " + B.n, x: L.t, y: L.brakeMean, color: T.green, lw: 2.5 });
    C.xy(host("brake-lines"), { height: 320, x: { domain: [0, 1600], ticks: [0, 400, 800, 1200, 1600], label: "time (s)", fmt: int, hoverFmt: function (v) { return "at " + int(v) + " s"; } },
      y: { domain: [0.5, 2.6], ticks: [0.6, 1, 1.5, 2, 2.5], label: "mean contact strength", fmt: f1 },
      bands: [{ x0: L.burst.on, x1: L.burst.on + L.burst.dur, color: S.rgba(T.yellow, 0.28) }], series: series, hover: "nearest", hoverFmt: f2,
      legendItems: [{ name: "brake, no ceiling: each network and their mean", color: T.green }, { name: "main model, ceiling at 1.5", color: T.ink2, dash: true }],
      table: { every: 16, columns: ["time (s)", "main model, mean", "brake, mean"], rows: L.t.map(function (v, i) { return [int(v), f2(L.ceil[i]), f2(L.brakeMean[i])]; }).filter(function (_, i) { return i % 16 === 15; }) },
      aria: "Mean contact strength of 24 networks with the brake. After the burst they rise past the old ceiling of 1.5 and level off near 1.9, each at its own value." });
    // each contact follows its own signal
    var st = B.structure, lo = -2.3, hi = 3.7;
    C.xy(host("brake-scatter"), { height: 320, margin: { r: 20 }, x: { domain: [lo, hi], ticks: [-2, -1, 0, 1, 2, 3], label: "learning gain × the contact’s learning signal", fmt: int },
      y: { domain: [-1, hi], ticks: [-1, 0, 1, 2, 3], label: "strength above the starting strength", fmt: int },
      series: [{ name: "equal", x: [-1, hi], y: [-1, hi], color: T.muted, lw: 1, dash: "4 3", faint: true },
               { name: "contact", x: st.x, y: st.y, color: T.green, points: true, faint: true, hover: true }],
      refs: [{ y: P.wMaxLocked - 0.6, label: "the old ceiling", align: "end" }], hover: "nearest", hoverFmt: f2, legend: false,
      notes: [{ x: -2.2, y: -0.6, dy: 18, text: "contacts at zero: their signal is negative", hideNarrow: true }],
      table: { columns: ["quantity", "value"], rows: [["contacts", st.nContacts], ["correlation", f3(st.r)], ["slope", f2(st.slope)], ["share of contacts above the old ceiling", S.pct(B.balance.aboveCeiling)],
        ["share below their starting strength", S.pct(B.balance.belowBaseline)], ["share at zero", S.pct(B.balance.atZero)]] },
      aria: "Across 576 contacts, the strengthening of each contact equals the learning gain times its own learning signal, with a correlation of 0.99. Contacts at zero fall below the line." });
    // one circuit under the ceiling and under the brake
    var box = document.getElementById("brake-cmp"), rowsC = [];
    if (box) {
      var w15 = net.K ? net.w0.map(function () { return P.wMaxLocked; }) : [];
      [{ key: "ceil", w: w15, theta: [0, 0, 0, 0, 0, 0, 0, 0], head: "Main model", sub: "every contact at " + f1(P.wMaxLocked) + " · " + f1(ex.ceil.freq) + " Hz · coherence " + f2(ex.ceil.coh) },
       { key: "brake", w: ex.w, theta: ex.theta, head: "Brake, no ceiling", sub: "contacts from " + f2(Math.min.apply(null, ex.w)) + " to " + f2(Math.max.apply(null, ex.w)) + " · populations " + list(braking(ex.theta)) + " brake · " + f1(ex.freq) + " Hz · coherence " + f2(ex.coh) }
      ].forEach(function (q) {
        var cn = S.el("canvas", { role: "img", "aria-label": q.head + ": diagram of the contacts of network " + ex.seed }), cs = S.el("canvas", { role: "img", "aria-label": q.head + ": two seconds of activity of the eight populations" }), dot = S.el("i");
        dot.style.background = KIND[q.key].color;
        box.appendChild(cn);
        box.appendChild(S.el("div", {}, [S.el("div", { class: "nlab" }, [dot, S.el("span", {}, [q.head, S.el("small", { text: q.sub })])]), cs]));
        rowsC.push([cn, cs, q]);
      });
    }
    var two = document.getElementById("brake-two");
    function paint() {
      rowsC.forEach(function (rw) {
        var cn = rw[0], cs = rw[1], q = rw[2], w = cn.clientWidth || 200, h = Math.round(w * 0.92), ctx = S.fitCanvas(cn, w, h);
        cn.style.width = "100%";
        ctx.clearRect(0, 0, w, h);
        ringNet(ctx, net, q.w, q.theta, w / 2, h / 2, Math.min(w, h) * 0.36);
        var F = S.unpack(ex.win[q.key].E), w2 = cs.clientWidth || 300, c2 = S.fitCanvas(cs, w2, 96);
        cs.style.width = "100%";
        Dr.heat(c2, F.data, F.cols, 0, F.rows, 0, 0, w2, 96, { vmax: 0.42 });
      });
      if (two) {
        var W = two.parentNode.clientWidth, narrow = W < 420, H = narrow ? 460 : 270, cx = S.fitCanvas(two, W, H), R = narrow ? Math.min(W * 0.3, 92) : Math.min(W * 0.17, 88), alt = ex.again[0];
        cx.clearRect(0, 0, W, H);
        [[ex.w, ex.theta, "First noise history"], [alt.w, alt.theta, "Second noise history"]].forEach(function (q, k) {
          var x0 = narrow ? W / 2 : W * (0.25 + 0.5 * k), y0 = narrow ? 105 + k * 230 : 112;
          ringNet(cx, net, q[0], q[1], x0, y0, R);
          Dr.text(cx, q[2], x0, y0 + R + 44, { align: "center", weight: "600", size: 13, color: T.ink });
          Dr.text(cx, "populations " + list(braking(q[1])) + " brake", x0, y0 + R + 61, { align: "center", size: 12 });
        });
      }
    }
    paint();
    window.addEventListener("resize", debounce(paint));
    // the decisive test under three kinds of limit
    ["ceil", "brake", "two"].forEach(function (k) { arms(host("upkeep-" + k), B.upkeep[k], B.upkeep[k].n); });
    var fu = document.querySelector("#fig-upkeep .panels");
    if (fu) {
      var lg = S.el("div"); fu.parentNode.insertBefore(lg, fu);
      C.legend(lg, [{ name: S.branch.intact.label, color: S.rgba(T.blue, 0.5) }, { name: S.branch.disrupt_frozen.label, color: T.aqua }, { name: S.branch.disrupt_plastic.label, color: T.orange }]);
    }
    var un = document.getElementById("upkeep-note"), ub = B.upkeep.brake, uc = B.upkeep.ceil, ut = B.upkeep.two;
    var of = function (U) { var a = U.arms.plastic.available; return a.every(function (v) { return v === 0; }) ? "none" : a.slice(0, -1).join(", ") + " and " + a[a.length - 1] + " of " + U.n + " networks"; };
    if (un) un.textContent = "Each circuit is scored after it has run freely, so a circuit that restarts its rhythm unaided counts as having one: that is what the few plastic copies still counted after 200 and 300 s are. " +
      "Tested instead as it stands when the scramble ends, as in section 05, the plastic copy holds a rhythm in " + of(uc) + " with the ceiling (after " + B.exposures.map(int).join(", ").replace(/, (\d+)$/, " and $1") + " s) and in " + of(ub) + " with the brake. " +
      "Under scrambling the learning signal falls to " + S.pct(uc.signal, 1) + " of its usual size with the ceiling, " + S.pct(ub.signal, 1) + " with the brake and " + S.pct(ut.signal, 1) + " with the two-sided regulator.";
    // two states, or one
    ["ceil", "brake", "two"].forEach(function (k) {
      var G = B.gain.kinds[k], col = KIND[k].color, n = B.n, cnt = function (v) { return Math.round(v * n) + " of " + n; };
      C.xy(host("gain-" + k), { height: 250, legend: false, x: { domain: [150, 850], ticks: [200, 400, 600, 800], label: "learning gain", fmt: int },
        y: { domain: [0, 1.08], ticks: [0, 0.5, 1], label: "share of networks with a rhythm", fmt: f1 },
        series: [{ name: "gain stepped up", x: B.gain.eta, y: G.up, color: col, lw: 2.5, markers: true },
                 { name: "stepped back down", x: B.gain.eta, y: G.down, color: col, lw: 1.5, dash: "5 4", markers: true, shape: "square" }],
        refs: [{ x: D.hold.eta, label: k === "ceil" ? "value used" : null, dy: 120 }], hoverFmt: cnt,
        table: { columns: ["learning gain", "with a rhythm, stepping up", "stepping back down", "mean strength, up", "down"],
          rows: B.gain.eta.map(function (e, i) { return [int(e), cnt(G.up[i]), cnt(G.down[i]), f2(G.wUp[i]), f2(G.wDown[i])]; }) },
        aria: KIND[k].name + ": share of networks with a rhythm as the learning gain is stepped up (" + G.up.map(function (v) { return Math.round(v * n); }).join(", ") + ") and back down (" + G.down.map(function (v) { return Math.round(v * n); }).join(", ") + ") for gains " + B.gain.eta.map(int).join(", ") + "." });
    });
    var fg = document.querySelector("#fig-gain .panels");
    if (fg) { var lg2 = S.el("div"); fg.parentNode.insertBefore(lg2, fg); C.legend(lg2, [{ name: "gain stepped up", color: T.ink }, { name: "stepped back down", color: T.ink, dash: true }]); }
    // stable over time, not unique
    C.strip(host("brake-patterns"), { labelW: 150, rowH: 46, x: { domain: [-0.4, 1.02], ticks: [-0.25, 0, 0.25, 0.5, 0.75, 1], label: "correlation with the pattern at 1,600 s", fmt: f2 },
      refs: [{ x: 0.5 }, { x: 0.9 }], ids: B.seeds,
      rows: [{ label: "The same run,\n" + (st.later.tau * 100).toLocaleString("en-US") + " s later", values: st.later.r, mean: st.later.mean, color: T.green },
             { label: "Another noise\nhistory", values: st.again.perNet, mean: st.again.mean, color: T.green }],
      table: { columns: ["network", "same run, 1,400 s later", "second noise history", "third noise history"], rows: B.seeds.map(function (sd, i) { return ["network " + sd, f2(st.later.r[i]), f2(st.again.r[i][0]), f2(st.again.r[i][1])]; }) },
      aria: "Each network's pattern of contact strengths correlates 0.99 with itself 1,400 seconds later. Against the pattern reached on other noise the correlation ranges from minus 0.27 to 1.00: 13 networks above 0.9 and 5 below 0.5." });
    // the brake switched off
    var nb = B.noBrake, sec = function (v) { return (v < 10 ? f1(v) : int(v)) + " s"; };
    C.strip(host("brake-off"), { labelW: 170, rowH: 50, x: { type: "log", domain: [0.03, 300], ticks: [0.1, 1, 10, 100], label: "seconds until a population reaches the top of its range", fmt: function (v) { return v < 1 ? f1(v) : int(v); } },
      ids: B.seeds,
      rows: [{ label: "Offsets cleared\n(" + nb.removed.nSat + " of " + nb.removed.n + " networks)", values: nb.removed.tSat, mean: nb.removed.median, color: T.green, fmt: sec },
             { label: "Offsets frozen in place\n(" + nb.held.nSat + " of " + nb.held.n + " networks)", values: nb.held.tSat, mean: nb.held.median, color: T.ink2, fmt: sec }],
      table: { columns: ["how the brake was switched off", "networks in which a population reaches the top", "median time", "shortest", "longest", "mean strength before", "300 s later"],
        rows: [["offsets cleared", nb.removed.nSat + " of " + nb.removed.n, sec(nb.removed.median), sec(nb.removed.min), sec(nb.removed.max), f2(nb.removed.wStart), f2(nb.removed.wEnd)],
               ["offsets frozen in place", nb.held.nSat + " of " + nb.held.n, sec(nb.held.median), sec(nb.held.min), sec(nb.held.max), f2(nb.held.wStart), f2(nb.held.wEnd)]] },
      aria: "With the brake switched off and its offsets cleared, a population reaches the top of its range in all 24 networks after a median of 2.3 seconds. With the offsets frozen in place, in 13 of 24 after a median of 93 seconds." });
    // the set point
    var sp = B.setpoint, lo2 = sp.wmean.map(function (v, i) { return v - sp.wsd[i]; }), hi2 = sp.wmean.map(function (v, i) { return v + sp.wsd[i]; });
    C.xy(host("brake-setpoint"), { height: 300, x: { domain: [0.3, 1.3], ticks: sp.f, label: "set point (× the fluctuation at the old ceiling)", fmt: f1 },
      y: { domain: [0, 4.2], ticks: [0, 1, 2, 3, 4], label: "contact strength", fmt: int },
      series: [{ name: "mean contact strength", x: sp.f, y: sp.wmean, lo: lo2, hi: hi2, color: T.green, markers: true }],
      refs: [{ y: P.wMaxLocked, label: "the old ceiling" }, { x: sp.locked, label: "value used", dy: 20 }],
      notes: sp.f.map(function (v, i) { return { x: v, y: 0.2, anchor: "middle", text: String(sp.present[i]) }; }).concat([{ x: 0.31, y: 0.56, text: "networks with a rhythm, of " + B.n + ":" }]),
      hoverFmt: f2, table: { columns: ["set point", "networks with a rhythm", "mean strength", "spread across contacts", "frequency (Hz)", "largest activity reached"],
        rows: sp.f.map(function (v, i) { return [f1(v), sp.present[i] + " of " + B.n, f2(sp.wmean[i]), f2(sp.wsd[i]), f1(sp.freq[i]), f2(sp.maxE[i])]; }) },
      aria: "Mean contact strength rises with the set point of the brake, from 1.30 at 0.4 to 2.29 at 1.2. A rhythm is present in all 24 networks up to a set point of 1.0 and in 16 at 1.2." });
  }

  // ------------------------------------------------------------------ second patch
  function patchB() {
    var P = D.patchB, n = P.n, col = { live: T.blue, coherent: T.violet, shifted: T.red, no_rhythm: T.muted, alone: T.axis };
    var name = { live: "Live connection to A", coherent: "A’s output replayed\nas recorded", shifted: "Replayed, each source\nshifted by its own offset", no_rhythm: "Connected, but A\nhas no rhythm", alone: "No connection" };
    C.bars(host("patch-bars"), { labelW: 200, domain: [0, n], axis: false, valueW: 84, valueName: "pairs", itemName: "what B receives from A",
      items: P.arms.map(function (k) { return { label: name[k], value: P.counts[k], color: col[k], valueLabel: P.counts[k] + " of " + n }; }),
      aria: "Patch B ends with its own rhythm in 33 of 34 pairs with a live connection or a faithful replay, 1 of 34 with time-shifted replay, and none otherwise." });
    C.xy(host("patch-w"), { height: 300, margin: { r: 20 }, x: { domain: [0, 600], ticks: [0, 200, 400, 600], label: "time since A received its burst (s)", fmt: int },
      y: { domain: [0.4, 1.6], ticks: [0.45, 0.9, 1.2, 1.5], label: "mean strength of B’s contacts", fmt: f2 },
      bands: [{ x0: 0, x1: P.burst.dur, color: S.rgba(T.yellow, 0.28) }],
      series: ["alone", "no_rhythm", "shifted", "coherent", "live"].map(function (k) {
        return { name: name[k].replace("\n", " "), x: P.t, y: P.meanW[k].m, lo: P.meanW[k].lo, hi: P.meanW[k].hi, color: col[k], dash: k === "coherent" ? "6 4" : null, lw: k === "live" ? 2.5 : 2 };
      }), hoverFmt: f2, table: { every: 6 },
      aria: "Mean strength of patch B's contacts over 600 seconds. It climbs to the ceiling with a live connection or faithful replay and stays near 0.45 otherwise." });
  }

  // ------------------------------------------------------------------ collective variable
  function handle() {
    var K = D.collective, xs = S.range(K.stages.length), names = { early: "early", pre: "100 s before", onset: "first available", post: "60 s after", mature: "mature" };
    var tl = K.stages.map(function (s) { return names[s]; }), clip = function (a) { return a.map(function (v) { return Math.max(v, -0.1); }); };
    var xax = { domain: [-0.3, 4.3], ticks: xs, tickLabels: tl, label: "stage of the learning history" };
    C.xy(host("handle-r2"), { height: 310, x: xax, y: { domain: [-0.1, 1], ticks: [0, 0.25, 0.5, 0.75, 1], label: "variance explained (held-out networks)", fmt: f2 },
      series: [{ name: "resting state only", x: xs, y: clip(K.r2.base), color: T.axis, markers: true, shape: "diamond", lw: 1.5 },
               { name: "+ an unrelated pair of numbers", x: xs, y: clip(K.r2.base_unrel), color: T.muted, markers: true, shape: "triangle", lw: 1.5, dash: "4 3" },
               { name: "+ collective amplitude alone", x: xs, y: clip(K.r2.base_R), color: T.aqua, markers: true, shape: "square", lw: 1.5 },
               { name: "+ recent history of every rate (20 numbers)", x: xs, y: clip(K.r2.base_hist), color: T.ink, markers: true, lw: 1.5 },
               { name: "+ collective amplitude and phase (2 numbers)", x: xs, y: clip(K.r2.base_Z), color: T.blue, markers: true, lw: 2.5 }],
      refs: [{ y: 0 }], hoverFmt: f2, marginNarrow: { b: 46 },
      aria: "Held-out variance explained by five descriptions of the circuit's state across five stages. Amplitude and phase rise from 0.33 to 0.86, approaching the full recent history at 0.93." });
    var ct = K.ctrl, s = function (k, name, color, extra) { return Object.assign({ name: name, x: xs, y: ct[k].p.m, lo: ct[k].p.lo, hi: ct[k].p.hi, color: color, markers: true }, extra || {}); };
    C.xy(host("handle-ctrl"), { height: 310, x: xax, y: { domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], label: "probability of a large burst", fmt: f2 },
      series: [s("fixed", "pulse at a fixed moment", T.axis, { shape: "diamond", lw: 1.5 }), s("random", "pulse at a random moment", T.muted, { shape: "triangle", lw: 1.5, dash: "4 3" }),
               s("zA_other", "timed by phase, rule learned on other networks", T.violet, { shape: "square", lw: 1.5 }), s("zA_own", "timed by the collective phase", T.blue, { lw: 2.5 })],
      hoverFmt: f2, aria: "Probability of a large burst after one pulse. Timing the pulse by the collective phase raises it from 0.54 early to 0.88 at maturity, against about 0.30 for random timing." });
  }

  // ------------------------------------------------------------------ robustness table
  function robust() {
    var box = document.getElementById("robust-table"), R = D.robust;
    if (!box) return;
    var meta = [
      ["tau_w", "Synaptic time constant (s)", "Induced in every network at every value. Slower turnover does not weaken the effect. Time simply rescales."],
      ["sigma", "Background input (s.d.)", "Holds throughout. The input level decides who acquires the rhythm unaided: no network at 0.05 to 0.1, all of them at 0.3."],
      ["eta", "Learning gain", "Below 450 the standard burst no longer induces the rhythm. Above it the effect holds."],
      ["w0", "Starting strength", "Below 0.5 the burst no longer induces the rhythm. Above it the effect holds."],
      ["w_max", "Ceiling", "Holds at 1.2 and 1.5. At 1.8 about a fifth of networks still have the rhythm after the scramble, because there is further to fall. With no ceiling at all the result changes in kind (section 09)."],
      ["g_E", "Local excitatory gain", "At 10 the rhythm cannot be induced. At 11 the starting circuit sits so close to the onset that two thirds stay above it after the scramble."],
      ["delay", "Conduction delays (× 1–4 ms)", "Halved, nothing changes. Doubled, the rhythm is rarely acquired. Longer delays are discussed below."],
      ["bound", "Upper bound on strength", "With a soft bound in place of the hard ceiling the rhythm was induced in 9 of 12 networks, and all nine lost it when scrambled with plastic contacts. So the bound need not be hard. It cannot simply be left out (sections 09 and 10)."]];
    var tb = S.el("tbody");
    meta.forEach(function (m) {
      var cells = S.el("div", { class: "rcells" });
      R.variants.filter(function (v) { return v.name === m[0]; }).forEach(function (v) {
        var bar = S.el("i"); bar.style.height = Math.round(v.effect * 100) + "%";
        var c = S.el("div", { class: "rcell" + (v.effect === 0 ? " zero" : "") + (v.locked ? " locked" : ""), tabindex: "0",
          title: "Value " + v.value + ": full effect in " + Math.round(v.effect * v.n) + " of " + v.n + " networks. Rhythm induced in " + v.nInduced + ", acquired unaided in " + Math.round(v.spont * v.n) + "." },
          [bar, S.el("span", { text: String(v.value) })]);
        cells.appendChild(c);
      });
      tb.appendChild(S.el("tr", {}, [S.el("th", { scope: "row", text: m[1] }), S.el("td", { class: "cells" }, [cells]), S.el("td", { class: "say", text: m[2] })]));
    });
    box.appendChild(S.el("table", { class: "rtable" }, [S.el("thead", {}, [S.el("tr", {}, [S.el("th", { text: "Changed" }), S.el("th", { text: "Share of 12 networks with the full effect, by value" }), S.el("th", { text: "What happened" })])]), tb]));
    C.table(box, { columns: ["parameter", "value", "full effect", "rhythm induced", "acquired unaided"],
      rows: R.variants.map(function (v) { return [v.name, v.value, Math.round(v.effect * v.n) + " of " + v.n, v.nInduced + " of " + v.n, Math.round(v.spont * v.n) + " of " + v.n]; }) });
  }

  function transcript() {
    var ol = document.getElementById("transcript");
    if (!ol || !S.captions) return;
    S.captions.forEach(function (c) { ol.appendChild(S.el("li", { text: c.text })); });
  }

  function init() {
    guard("hero", hero); guard("circuit", circuit); guard("birth", birth); guard("population", population);
    guard("matching", matching); guard("example", example); guard("dose", dose); guard("rescue", rescue);
    guard("limits", limits); guard("follow", follow); guard("bifurcation", bifurcation); guard("hold", hold); guard("brake", brake); guard("patchB", patchB);
    guard("handle", handle); guard("robust", robust); guard("transcript", transcript);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  // Text drawn on a canvas keeps the font it was drawn with: unlike text in the page, it does not
  // change when a web font arrives later.  Every canvas here repaints on "resize", so ask for one
  // whenever fonts finish loading.  [D-ex-type]
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener("loadingdone", function () { window.dispatchEvent(new Event("resize")); });
  }
})();
