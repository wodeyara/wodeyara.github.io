/* Live model on the explainer page: the three-regime kick demo and the twin-circuit lab.
   Both run the JavaScript port of the simulation kernel (js/model.js) on the main thread.

   The lab keeps two copies of one circuit in lockstep on the same noise.  Twin A is never touched.
   Twin B can have its timing scrambled: each of its populations then receives the total input that
   the same population of twin A received a little earlier, with its own lag, re-drawn every couple of
   seconds (the browser form of the yoked clamp of the study; see DECISIONS.md, section 18, [D-ex-clamp]).

   The lab can run three versions of the circuit: with the ceiling on the contacts (the main model), with
   no ceiling and a brake on each population's fluctuation (DECISIONS.md, section 17), and with no limit at
   all (section 16).  [D-ex-lab-limit] */
(function () {
  "use strict";
  var S = window.S2R, M = S.model, D = S.data, T = S.light, Dr = S.draw;
  if (!M || !D.networks) return;
  var PRM = Object.assign({}, M.PARAMS, D.networks.params), CFG = D.networks.config;
  var DT = PRM.dt, SUB = Math.round(0.001 / DT);                 // kernel steps per millisecond sample
  var PERIOD_STEPS = Math.round(CFG.period / DT);
  var BRK = D.brake ? D.brake.params : null;
  var LIMIT = { ceil: {}, free: { w_max: 1e6 },                    // what each version changes in the locked parameters
    brake: BRK ? { w_max: BRK.w_max, tau_h: BRK.tau_h, p_star: BRK.p_star, theta_min: BRK.theta_min } : null };

  // ================================================================ three regimes  [D-ex-kick]
  function regimes() {
    var cvs = Array.prototype.slice.call(document.querySelectorAll("canvas[data-regime]")), btn = document.getElementById("regime-pulse");
    if (!cvs.length) return;
    var net = D.networks.nets["6"], n = net.n, PRE = 100, POST = 1000, NP = Math.round(CFG.pulse.dur / 0.001), runs = {}, raf = null;
    function simulate(kind) {
      var w = new Float64Array(net.K), k, s, i;
      for (k = 0; k < net.K; k++) w[k] = kind === "isolated" ? 0 : kind === "baseline" ? net.w0[k] : PRM.w_max;
      var sim = new M.Sim(net, PRM, { seed: 1, w: w }), tr = new Float32Array((PRE + POST) * n), mean = new Float32Array(PRE + POST);
      var u = new Float64Array(n); u.fill(CFG.pulse.amp);
      for (s = 0; s < PRE + POST; s++) {
        sim.advance(SUB, { plastic: false, noise: false, u: s >= PRE && s < PRE + NP ? u : null });
        var m = 0;
        for (i = 0; i < n; i++) { tr[s * n + i] = sim.E[i]; m += sim.E[i]; }
        mean[s] = m / n;
      }
      // read the outcome off the trace
      var rest = mean[PRE - 1], peaks = [], first = 0;
      for (s = PRE + NP; s < PRE + POST - 1; s++) if (mean[s] > mean[s - 1] && mean[s] >= mean[s + 1] && mean[s] - rest > 0.004) peaks.push(s);
      if (peaks.length) first = mean[peaks[0]] - rest;
      var big = peaks.filter(function (p) { return mean[p] - rest >= 0.05 * first; }), late = peaks.filter(function (p) { return p > PRE + POST - 400; }), verdict;
      if (late.length >= 3 && mean[late[late.length - 1]] - rest > 0.3 * first) {
        var f = (late.length - 1) / ((late[late.length - 1] - late[0]) * 0.001);
        verdict = "still going after 1 s, at " + f.toFixed(1) + " Hz";
      } else if (big.length >= 2) verdict = "rings for " + big.length + " cycles, then stops";
      else verdict = "one overshoot, then rest";
      return { tr: tr, mean: mean, verdict: verdict };
    }
    function paint(cv, run, upto) {
      var w = cv.clientWidth, h = 150, ctx = S.fitCanvas(cv, w, h), t0 = -PRE, t1 = POST, X = function (ms) { return ((ms - t0) / (t1 - t0)) * w; }, i;
      cv.style.width = "100%";
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = S.rgba(T.yellow, 0.3); ctx.fillRect(X(0), 0, Math.max(2, X(NP) - X(0)), h);
      var hi = Math.max(1, Math.min(PRE + POST, Math.round(upto)));
      for (i = 0; i < n; i++) Dr.trace(ctx, run.tr, n, i, 0, hi, 0, 8, (hi / (PRE + POST)) * w, h - 26, { min: 0, max: 0.72, color: T.blue, lw: 1, alpha: 0.5 });
      Dr.trace(ctx, run.mean, 1, 0, 0, hi, 0, 8, (hi / (PRE + POST)) * w, h - 26, { min: 0, max: 0.72, color: T.ink, lw: 1.6 });
      [0, 500, 1000].forEach(function (ms) { Dr.text(ctx, ms === 0 ? "kick" : ms / 1000 + " s", Math.min(w - 2, X(ms) + (ms === 0 ? 4 : 0)), h - 4, { size: 11, align: ms === 1000 ? "right" : ms === 0 ? "left" : "center", color: T.ink2 }); });
    }
    function show(upto, done) {
      cvs.forEach(function (cv) {
        var r = runs[cv.getAttribute("data-regime")];
        paint(cv, r, upto);
        cv.parentNode.querySelector(".verdict").textContent = done ? r.verdict : "";
      });
    }
    cvs.forEach(function (cv) { runs[cv.getAttribute("data-regime")] = simulate(cv.getAttribute("data-regime")); });
    show(PRE + POST, true);
    window.addEventListener("resize", function () { if (!raf) show(PRE + POST, true); });
    if (btn) btn.addEventListener("click", function () {
      if (S.reducedMotion()) { show(PRE + POST, true); return; }
      cancelAnimationFrame(raf);
      var start = null, dur = 2600;
      (function step(now) {
        if (start === null) start = now;
        var u = Math.min(1, (now - start) / dur);
        show(PRE * 0.9 + u * (POST + PRE * 0.1), u >= 1);
        raf = u < 1 ? requestAnimationFrame(step) : null;
      })(performance.now());
    });
  }

  // ================================================================ twin lab
  function Demod(n) {                                            // [D-ex-readout] the study's causal band-pass (s2r.observe.analytic_causal), sample by sample
    this.n = n; this.a = Math.exp((-2 * Math.PI * 4.0) / 1000); this.k = 0;
    this.r1 = new Float64Array(n); this.i1 = new Float64Array(n); this.r2 = new Float64Array(n); this.i2 = new Float64Array(n);
    this.R = 0; this.coh = 0; this.on = 0;
    this.Rs = 0; this.cs = 0;                                    // the same two, averaged over the last second (shown as numbers)
  }
  Demod.prototype.push = function (sim) {
    var ph = -2 * Math.PI * CFG.f0 * this.k * 0.001, c = Math.cos(ph), s = Math.sin(ph), a = this.a, b = 1 - a, zr = 0, zi = 0, ab = 0, i;
    for (i = 0; i < this.n; i++) {
      var e = sim.E[i] - sim.m[i];
      this.r1[i] = a * this.r1[i] + b * e * c; this.i1[i] = a * this.i1[i] + b * e * s;
      this.r2[i] = a * this.r2[i] + b * this.r1[i]; this.i2[i] = a * this.i2[i] + b * this.i1[i];
      zr += this.r2[i]; zi += this.i2[i]; ab += Math.hypot(this.r2[i], this.i2[i]);
    }
    this.k++;
    this.R = (2 * Math.hypot(zr, zi)) / this.n;                  // collective amplitude R_A
    this.coh = ab > 0 ? Math.hypot(zr, zi) / ab : 0;             // share of the band-limited activity that is collective
    this.on += ((this.R > CFG.rThr ? 1 : 0) - this.on) / 700;    // share of the last second or so spent above threshold
    var g = this.k < 1000 ? 1 / this.k : 0.001;                  // a plain mean over the first second, then a 1 s exponential average
    this.Rs += (this.R - this.Rs) * g; this.cs += (this.coh - this.cs) * g;
  };

  function lab() {
    var root = document.getElementById("lab-root");
    if (!root) return;
    var el = S.el, HIST = 1500, st = null, raf = null, lastNow = 0, visible = false, paused = S.reducedMotion(), speed = 1, script = null;
    var netKey = "9", startKind = "mature", limitKind = "ceil", PL = PRM;

    // ---------------- DOM
    function seg(items, cur, on) {
      var box = el("span", { class: "seg", role: "group" });
      items.forEach(function (it) {
        var b = el("button", { type: "button", text: it[1], "aria-pressed": String(it[0] === cur) });
        b.addEventListener("click", function () { Array.prototype.forEach.call(box.children, function (c) { c.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); on(it[0]); });
        box.appendChild(b);
      });
      box.set = function (v) { Array.prototype.forEach.call(box.children, function (c, i) { c.setAttribute("aria-pressed", String(items[i][0] === v)); }); };
      return box;
    }
    function btn(text, cls, on, color) {
      var b = el("button", { type: "button", class: "btn " + (cls || ""), text: text });
      if (color) b.style.setProperty("--on", color);
      b.addEventListener("click", on);
      return b;
    }
    var clock = el("span", { class: "clock", "aria-live": "off" });
    var segNet = seg([["9", "Network 9 · needs a push"], ["6", "Network 6 · self-starter"]], netKey, function (v) { netKey = v; reset(); });
    var segStart = seg([["mature", "After learning"], ["baseline", "Before learning"]], startKind, function (v) { startKind = v; reset(); });
    var segLimit = seg([["ceil", "Ceiling at 1.5"]].concat(LIMIT.brake && M.withTheta ? [["brake", "Brake"]] : []).concat([["free", "No limit"]]), limitKind, function (v) { limitKind = v; reset(); });
    var segSpeed = seg([[1, "1×"], [10, "10×"], [40, "40×"], [0, "max"]], speed, function (v) { speed = v; });
    var bPause = btn(paused ? "Play" : "Pause", "small", function () { paused = !paused; bPause.textContent = paused ? "Play" : "Pause"; kick(); });
    var bar = el("div", { class: "lab-bar" }, [segNet, segStart, el("span", { class: "lab-grp" }, [el("span", { text: "limit" }), segLimit]), el("span", { class: "lab-grp" }, [el("span", { text: "speed" }), segSpeed, bPause])]);
    function twin(title, color, sub) {
      var dot = el("i"); dot.style.background = color;
      var cv = el("canvas", { role: "img", "aria-label": title + ": network diagram and recent activity" }), state = el("p", { class: "state", text: sub });
      var r = [el("b"), el("b"), el("b")];
      var read = el("div", { class: "read" }, [el("div", {}, [r[0], "mean contact strength"]), el("div", {}, [r[1], "rhythm strength"]), el("div", {}, [r[2], "coordination"])]);
      return { box: el("div", { class: "twin" }, [el("h4", {}, [dot, title]), state, cv, read]), cv: cv, state: state, r: r };
    }
    var tA = twin("Twin A · never touched", T.blue, "Left alone."), tB = twin("Twin B · yours", T.orange, "Left alone, so far.");
    var plotCv = el("canvas", { role: "img", "aria-label": "Mean contact strength and rhythm strength of both twins over time" });
    function swatch(c, block) { var s = el("span", { class: "lg-sw" + (block ? " block" : "") }); s.style.setProperty("--c", c); return s; }
    var lgBrake = el("span", { class: "lg-item" }, [swatch(T.green, true), "green ring: a population that is braking"]);
    var plot = el("div", { class: "lab-plot" }, [el("div", { class: "cap" }, [
      el("span", { class: "lg-item" }, [swatch(T.blue), "twin A"]), el("span", { class: "lg-item" }, [swatch(T.orange), "twin B"]),
      el("span", { class: "lg-item" }, [swatch(S.rgba(T.orange, 0.25), true), "timing scrambled"]), el("span", { class: "lg-item" }, [swatch(S.rgba(T.aqua, 0.3), true), "scrambled, contacts frozen"]),
      el("span", { class: "lg-item" }, [swatch(S.rgba(T.magenta, 0.3), true), "shifted together"]), lgBrake, clock]), plotCv]);
    var bRun = btn("Run the test", "primary", function () { runTest(false); });
    var bRunF = btn("Repeat with synapses frozen", "", function () { runTest(true); });
    var bScr = btn("Scramble timing", "", function () { setMode(st.mode === "scramble" ? "off" : "scramble"); }, T.orange);
    var bUni = btn("Shift all together", "", function () { setMode(st.mode === "uniform" ? "off" : "uniform"); }, T.magenta);
    var bFrz = btn("Freeze synapses", "", function () { st.frozen = !st.frozen; sync(); say(st.frozen ? "Twin B’s contacts are frozen. They cannot change until you unfreeze them." : "Twin B’s contacts are free to change again."); }, T.aqua);
    var bKick = btn("Kick twin B", "", function () { st.pulse = Math.round(CFG.pulse.dur / DT); say("Twin B gets a 10 ms kick to every population."); });
    var bBurst = btn("30 s burst to both", "", function () { st.burst = Math.round(30 / DT); say("Both twins receive the same irregular input for 30 s, shared by all their populations."); });
    var bProbe = btn("Probe both", "", probe);
    var ctl = el("div", { class: "lab-ctl" }, [
      el("div", { class: "grp" }, [el("span", { class: "lbl", text: "Guided" }), bRun, bRunF]), el("span", { class: "div" }),
      el("div", { class: "grp" }, [el("span", { class: "lbl", text: "By hand" }), bScr, bUni, bFrz, bKick, bBurst, bProbe])]);
    var log = el("div", { class: "lab-log", role: "status", "aria-live": "polite" });
    root.innerHTML = "";
    root.appendChild(el("div", { class: "lab" }, [bar, el("div", { class: "twins" }, [tA.box, tB.box]), plot, ctl, log]));
    function say(html) { log.innerHTML = html; }

    // ---------------- state
    function reset() {
      var net = D.networks.nets[netKey], w = startKind === "mature" ? net.wMature : net.w0, i, A;
      PL = Object.assign({}, PRM, LIMIT[limitKind]);
      var grown = limitKind === "brake" && startKind === "mature" ? D.brake.lab[netKey] : null, hold = limitKind === "free";
      if (grown) {                                                   // the circuit the study grew with the brake: its contacts, offsets and activity at 1,600 s
        A = new M.Sim(net, PL, { seed: 20260 + Number(netKey), w: grown.w, theta: grown.theta, E: grown.E, I: grown.I });
        A.setState({ m: grown.m }, true);
      } else A = new M.Sim(net, PL, { seed: 20260 + Number(netKey), w: w });
      for (i = 0; i < 3000; i++) A.advance(SUB, { plastic: !hold });  // let the fast activity settle (3 s); with no limit the contacts wait
      var B = A.clone();
      st = { net: net, A: A, B: B, t0: A.step, mode: "off", frozen: false, hold: hold, score: null, pulse: 0, burst: 0, ou: 0, og: S.rng(77 + Number(netKey)),
        lag: new Int32Array(net.n), nextJump: new Float64Array(net.n), sg: S.rng(4242 + Number(netKey)),
        dA: new Demod(net.n), dB: new Demod(net.n), hA: new Float32Array(HIST * net.n), hB: new Float32Array(HIST * net.n), hp: 0,
        ser: { t: [], wA: [], wB: [], rA: [], rB: [] }, spans: [], uBuf: new Float64Array(SUB * net.n), uPulse: new Float64Array(SUB * net.n), scratch: new Float32Array(HIST * net.n) };
      for (i = 0; i < HIST; i++) tick();                             // fill the filters and the strip before showing anything
      st.ser = { t: [], wA: [], wB: [], rA: [], rB: [] }; st.t0 = st.A.step; st.spans = []; st.hold = false;
      script = null; speed = 1; segSpeed.set(1); sync();
      bRun.disabled = bRunF.disabled = limitKind === "free";
      lgBrake.style.display = limitKind === "brake" ? "" : "none";
      var unaided = netKey === "9" ? "This network does not find the rhythm unaided. Give both a burst and switch the speed up." : "This network finds the rhythm unaided within a few hundred seconds. Switch the speed up, or give both a burst.";
      if (limitKind === "ceil") say(startKind === "mature"
        ? "Both twins hold a mature rhythm on the same noise. Press <b>Run the test</b>, or use the controls by hand."
        : "Both twins start at their starting strengths, before any learning. " + unaided);
      else if (limitKind === "brake") say(startKind === "mature"
        ? "No ceiling. Both twins hold the weaker rhythm that settled under a brake: their contacts run from " + min(st.A.w).toFixed(2) + " to " + max(st.A.w).toFixed(2) + ", and " + braking(st.A) + " of 8 populations are braking. Press <b>Run the test</b>: it scrambles twin B for " + T_BRAKE + " s, then watches it for 200 s."
        : "No ceiling, and a brake on every population. Both twins start before any learning. " + unaided + " The contacts will stop on their own.");
      else say(startKind === "mature"
        ? "The ceiling has just been taken away from a mature circuit, and nothing replaces it. Watch the contacts of both twins."
        : "No ceiling and no brake, before any learning. " + (netKey === "9" ? "Give both twins a burst and switch the speed up" : "Switch the speed up, or give both twins a burst") + ": the contacts climb through the rhythm and keep going.");
      draw();
    }
    function min(a) { var v = Infinity; for (var i = 0; i < a.length; i++) if (a[i] < v) v = a[i]; return v; }
    function max(a) { var v = -Infinity; for (var i = 0; i < a.length; i++) if (a[i] > v) v = a[i]; return v; }
    function braking(sim) { var k = 0; for (var i = 0; i < sim.n; i++) if (sim.theta[i] > 0.05) k++; return k; }
    function now() { return (st.A.step - st.t0) * DT; }
    function sync() {
      bScr.setAttribute("aria-pressed", String(st.mode === "scramble")); bUni.setAttribute("aria-pressed", String(st.mode === "uniform")); bFrz.setAttribute("aria-pressed", String(st.frozen));
      tB.state.textContent = (st.mode === "scramble" ? "Timing scrambled: every population hears twin A’s input at its own lag." : st.mode === "uniform" ? "Whole circuit shifted together: one common lag for all populations." : "Running on its own.") + (st.frozen ? " Contacts frozen." : "");
    }
    function redraw(i, t) {                                          // [D-ex-clamp] a new lag for population i, held about 2 s (at least 0.5 s)
      st.lag[i] = 1 + Math.floor(st.sg.uniform() * PERIOD_STEPS);
      st.nextJump[i] = t + Math.max(0.5, -2.0 * Math.log(1 - st.sg.uniform()));
    }
    function setMode(m) {
      var t = now(), i;
      if (st.mode !== "off" && st.spans.length) st.spans[st.spans.length - 1].t1 = t;
      st.mode = m;
      if (m === "scramble") for (i = 0; i < st.net.n; i++) redraw(i, t);
      if (m === "uniform") { redraw(0, t); for (i = 1; i < st.net.n; i++) { st.lag[i] = st.lag[0]; st.nextJump[i] = st.nextJump[0]; } }
      if (m !== "off") st.spans.push({ t0: t, t1: null, kind: m === "uniform" ? "uniform" : st.frozen ? "frozen" : "scramble" });
      sync();
      if (!script) say(m === "scramble" ? "Twin B’s timing is scrambled. Each population still gets real input with the usual statistics. Watch its contacts." : m === "uniform" ? "Twin B’s whole input is shifted by one common lag. The timing between its populations is untouched." : "Twin B is released and runs on its own input again.");
    }

    // ---------------- one millisecond of both twins
    function tick() {
      var n = st.net.n, A = st.A, B = st.B, u = null, i, s, t = now();
      if (st.burst > 0 || st.pulse > 0) {
        var ub = st.uBuf, a = Math.exp(-DT / 0.005), b = 0.3 * Math.sqrt(1 - a * a);
        for (s = 0; s < SUB; s++) {
          var v = 0;
          if (st.burst > 0) { st.ou = a * st.ou + b * st.og.normal(); v = st.ou; st.burst--; }
          for (i = 0; i < n; i++) ub[s * n + i] = v;
        }
        u = ub;
      }
      A.advance(SUB, { u: u, plastic: !st.hold });
      var uB = u;
      if (st.pulse > 0) {
        uB = st.uPulse;
        for (s = 0; s < SUB; s++) { var p = st.pulse > 0 ? CFG.pulse.amp : 0; if (st.pulse > 0) st.pulse--; for (i = 0; i < n; i++) uB[s * n + i] = (u ? u[s * n + i] : 0) + p; }
      }
      if (st.mode !== "off") {
        if (st.mode === "scramble") { for (i = 0; i < n; i++) if (t >= st.nextJump[i]) redraw(i, t); }
        else if (t >= st.nextJump[0]) { redraw(0, t); for (i = 1; i < n; i++) { st.lag[i] = st.lag[0]; st.nextJump[i] = st.nextJump[0]; } }
        B.advance(SUB, { u: uB, plastic: !st.frozen, clamp: { source: A, lag: st.lag, mask: null } });
      } else B.advance(SUB, { u: uB, plastic: !st.frozen && !st.hold });
      st.dA.push(A); st.dB.push(B);
      if (st.score) { st.score.n++; if (st.dA.R > CFG.rThr) st.score.a++; if (st.dB.R > CFG.rThr) st.score.b++; }
      var o = st.hp * n;
      for (i = 0; i < n; i++) { st.hA[o + i] = A.E[i]; st.hB[o + i] = B.E[i]; }
      st.hp = (st.hp + 1) % HIST;
      if (st.dA.k % 250 === 0) { var q = st.ser; q.t.push(now()); q.wA.push(mean(A.w)); q.wB.push(mean(B.w)); q.rA.push(st.dA.R); q.rB.push(st.dB.R); }
    }
    function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

    // ---------------- guided runs
    var T_BRAKE = 300, T_SETTLE = 100, T_SCORE = 100;               // [D-ex-verdict] the study's longest exposure and its release test (exp08_brake.upkeep)
    function runTest(frozen) {
      if (limitKind === "free") return;
      if (startKind !== "mature") { startKind = "mature"; segStart.set("mature"); }
      reset();
      st.frozen = frozen; setMode("scramble");
      speed = 40; segSpeed.set(40); paused = false; bPause.textContent = "Pause";
      script = { t1: now() + (limitKind === "brake" ? T_BRAKE : 200), frozen: frozen, phase: "scramble", brake: limitKind === "brake", w0: mean(st.B.w) };
      kick();
    }
    function brakeStep() {                                          // with the brake: scramble, release, let it run, then score 100 s by the share of time in rhythm
      var t = now(), pc = function (v) { return Math.round(100 * v) + "%"; };
      if (script.phase === "scramble") {
        say("Scrambling twin B’s timing" + (script.frozen ? " with its contacts frozen" : "") + ": <b>" + Math.min(T_BRAKE, Math.round(T_BRAKE - (script.t1 - t))) + " of " + T_BRAKE + " s</b>. Mean contact strength " + mean(st.B.w).toFixed(2) + (script.frozen ? "." : ", against " + mean(st.A.w).toFixed(2) + " in twin A.") + " The brakes stay on.");
        if (t >= script.t1) { script.wEnd = mean(st.B.w); st.frozen = false; setMode("off"); script.phase = "settle"; script.t1 = t + T_SETTLE; }
      } else if (script.phase === "settle") {
        say("Released, with contacts at " + script.wEnd.toFixed(2) + ". Letting twin B run for " + T_SETTLE + " s before it is scored: <b>" + Math.min(T_SETTLE, Math.round(T_SETTLE - (script.t1 - t))) + " s</b>.");
        if (t >= script.t1) { script.phase = "score"; script.t1 = t + T_SCORE; st.score = { n: 0, a: 0, b: 0 }; }
      } else {
        say("Scoring the next " + T_SCORE + " s: the share of the time each twin spends with its rhythm above threshold. <b>" + Math.min(T_SCORE, Math.round(T_SCORE - (script.t1 - t))) + " s</b>.");
        if (t >= script.t1) {
          var a = st.score.a / st.score.n, b = st.score.b / st.score.n, ok = b >= BRK.rhythmShare, w = script.wEnd.toFixed(2), wn = mean(st.B.w).toFixed(2);
          var tail = " Over the scored " + T_SCORE + " s twin B was in rhythm " + pc(b) + " of the time and twin A " + pc(a) + "; a rhythm counts as present from " + pc(BRK.rhythmShare) + ".";
          if (script.frozen) say(ok ? "<b>The rhythm is back.</b> The contacts were frozen at " + w + ", so " + T_BRAKE + " s of scrambling removed nothing." + tail + " The scramble does no damage of its own here either."
                                    : "Twin B’s contacts are intact at " + w + ", and its rhythm is weak for now." + tail);
          else say(ok ? "Twin B has a rhythm again. Its contacts fell from " + script.w0.toFixed(2) + " to " + w + " during the scramble and are at " + wn + " now." + tail + " Circuits that can start a rhythm unaided find it again like this."
                      : "<b>The rhythm does not return.</b> During the scramble twin B’s contacts fell from " + script.w0.toFixed(2) + " to " + w + ". Once it was released its brakes let go, and no rhythm took hold." + tail + (netKey === "6" ? " This network can start a rhythm unaided, so set the speed to max and wait." : " Press <b>Repeat with synapses frozen</b> for the control, or give both twins a burst to bring the rhythm back."));
          st.score = null; script = null; speed = 1; segSpeed.set(1);
        }
      }
    }
    function scriptStep() {
      var t = now();
      if (script.brake) { brakeStep(); return; }
      if (script.phase === "scramble") {
        say("Scrambling twin B’s timing" + (script.frozen ? " with its contacts frozen" : "") + ": <b>" + Math.min(200, Math.round(200 - (script.t1 - t))) + " of 200 s</b>. Mean contact strength " + mean(st.B.w).toFixed(2) + (script.frozen ? "." : ", against " + mean(st.A.w).toFixed(2) + " in twin A."));
        if (t >= script.t1) {
          script.wEnd = mean(st.B.w); st.frozen = false; setMode("off");
          script.phase = "watch"; script.t1 = t + 6; speed = 1; segSpeed.set(1);
        }
      } else if (script.phase === "watch") {
        say("Released. Watching twin B for a few seconds…");
        if (t >= script.t1) {
          // [D-ex-verdict] the study's assay: freeze twin B's contacts and kick a fresh copy from six starting states
          var pr = M.availability(st.net, PL, st.B.w), six = Math.round(pr.pRec * 6) + " of 6", w = script.wEnd.toFixed(2), hop = st.net.hopfW.toFixed(2);
          var assay = " Kicked from six starting states, a fresh copy with twin B’s contacts holds a rhythm in " + six + ".";
          if (script.frozen) say(pr.available ? "<b>The rhythm is back at once.</b> The contacts were frozen at " + w + ", so 200 s of scrambling removed nothing." + assay + " The scramble does no damage of its own."
                                              : "Twin B’s contacts are intact at " + w + "." + assay);
          else say(pr.available ? "Twin B can still hold a rhythm: its contacts ended at " + w + ", and this network needs about " + hop + "." + assay + " Run it again, or scramble for longer by hand."
                                : "<b>The rhythm does not return.</b> Twin B’s contacts decayed to " + w + ", below the " + hop + " this network needs." + assay + " Twin A, on the same noise, never stopped." + (netKey === "6" ? " This network can start a rhythm unaided, so set the speed to max and wait: its contacts climb back." : " Press <b>Repeat with synapses frozen</b> for the control, or give both twins a burst to bring the rhythm back."));
          script = null;
        }
      }
    }
    function probe() {
      say("Probing: freezing each twin’s contacts and kicking a fresh copy of the circuit from six starting states…");
      setTimeout(function () {
        var p0 = Object.assign({}, PL, { tau_h: 0 }), off = limitKind === "brake";
        var one = function (sim) {                                  // with a brake, its offsets are frozen too: the circuit as it stands
          try {
            var r = M.availability(off ? M.withTheta(st.net, sim.theta) : st.net, p0, sim.w), k = " (" + Math.round(r.pRec * 6) + " of 6 starts)";
            var fs = r.freq.filter(isFinite).sort(function (a, b) { return a - b; }), f = fs.length ? fs[Math.floor(fs.length / 2)] : NaN;
            if (!r.available) return "does not hold a rhythm" + k;
            // without a ceiling a kicked circuit can also hold the slower oscillation of section 09: say which it is (band of D-noceiling)
            return (f >= 11 && f <= 16 ? "holds a rhythm" : "holds an oscillation at " + f.toFixed(1) + " Hz, which is not the 14 Hz rhythm") + k;
          } catch (e) { return "has no resting state to probe from"; }
        };
        say("With its present contacts" + (off ? " and brakes" : "") + ", twin A " + one(st.A) + ". Twin B " + one(st.B) + ".");
      }, 30);
    }

    // ---------------- drawing
    function strip(ctx, hist, x, y, w, h) {
      var n = st.net.n, sc = st.scratch, first = st.hp * n;
      sc.set(hist.subarray(first), 0); sc.set(hist.subarray(0, first), hist.length - first);
      Dr.heat(ctx, sc, n, 0, HIST, x, y, w, h, { vmax: 0.42 });
    }
    function drawTwin(tw, sim, hist, dm) {
      var w = tw.cv.clientWidth, narrow = w < 380, h = narrow ? 120 : 168, ctx = S.fitCanvas(tw.cv, w, h), gw = narrow ? 0 : Math.min(180, w * 0.36);
      tw.cv.style.width = "100%";
      ctx.clearRect(0, 0, w, h);
      if (gw) {
        var wide = limitKind !== "ceil", pos = Dr.network(ctx, st.net, sim.w, gw / 2, h / 2 - 6, gw * 0.39, { values: sim.E, vmax: 0.5, nodeR: 7, lwMax: wide ? 4.2 : 2.3, edgeAlpha: 0.9, wmin: wide ? 0 : undefined, wmax: wide ? 4 : undefined });
        if (limitKind === "brake") for (var i = 0; i < sim.n; i++) if (sim.theta[i] > 0.05) {
          ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], 10 + Math.min(sim.theta[i], 1.5), 0, 2 * Math.PI); ctx.strokeStyle = T.green; ctx.lineWidth = 1.5 + 1.6 * Math.min(sim.theta[i], 1.5); ctx.stroke();
        }
      }
      strip(ctx, hist, gw + (gw ? 10 : 0), 8, w - gw - (gw ? 10 : 0), h - 34);
      Dr.text(ctx, "last 1.5 s of activity, eight populations", gw + (gw ? 10 : 0), h - 9, { size: 11.5 });
      tw.r[0].textContent = mean(sim.w).toFixed(2); tw.r[1].textContent = dm.Rs.toFixed(3); tw.r[2].textContent = dm.cs.toFixed(2);
    }
    function drawPlot() {
      var w = plotCv.clientWidth, h = 236, ctx = S.fitCanvas(plotCv, w, h), q = st.ser, ml = 40, mr = 12, pw = w - ml - mr, tmax = Math.max(40, now() * 1.04);
      plotCv.style.width = "100%";
      ctx.clearRect(0, 0, w, h);
      var X = function (t) { return ml + (t / tmax) * pw; };
      var top = 1.6, wt = [0.6, 0.9, 1.2, 1.5], k;
      if (limitKind !== "ceil") {                                    // no ceiling: the axis follows the contacts
        for (k = 0; k < q.wA.length; k++) top = Math.max(top, q.wA[k], q.wB[k]);
        top = top <= 2.4 ? 2.6 : Math.ceil(top * 1.08 * 2) / 2;
        wt = (top <= 2.6 ? [1, 1.5, 2, 2.5] : top <= 4.5 ? [1, 2, 3, 4] : [2, 4, 6, 8]).filter(function (v) { return v <= top; });
      }
      var panes = [{ y: 22, h: 100, lo: 0.5, hi: top, a: q.wA, b: q.wB, ticks: wt, ref: limitKind === "ceil" ? st.net.hopfW : PRM.w_max, refLab: limitKind === "ceil" ? "a rhythm is possible above " + st.net.hopfW.toFixed(2) : "the old ceiling", name: "Mean contact strength" },
                   { y: 154, h: 56, lo: 0, hi: 0.15, a: q.rA, b: q.rB, ticks: [0, 0.1], ref: CFG.rThr, refLab: "threshold", name: "Rhythm strength (collective amplitude)" }];
      st.spans.forEach(function (sp) {
        ctx.fillStyle = sp.kind === "uniform" ? S.rgba(T.magenta, 0.2) : sp.kind === "frozen" ? S.rgba(T.aqua, 0.2) : S.rgba(T.orange, 0.16);
        var x0 = X(sp.t0), x1 = X(sp.t1 === null ? now() : sp.t1);
        ctx.fillRect(x0, 22, Math.max(1, x1 - x0), 188);
      });
      panes.forEach(function (p) {
        var Y = function (v) { return p.y + p.h - ((S.clamp(v, p.lo, p.hi) - p.lo) / (p.hi - p.lo)) * p.h; };
        p.ticks.forEach(function (v) {
          ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ml, Math.round(Y(v)) + 0.5); ctx.lineTo(ml + pw, Math.round(Y(v)) + 0.5); ctx.stroke();
          Dr.text(ctx, String(v), ml - 7, Y(v) + 4, { align: "right", size: 11.5 });
        });
        ctx.setLineDash([4, 3]); ctx.strokeStyle = T.muted; ctx.beginPath(); ctx.moveTo(ml, Y(p.ref)); ctx.lineTo(ml + pw, Y(p.ref)); ctx.stroke(); ctx.setLineDash([]);
        Dr.text(ctx, p.refLab, ml + pw - 4, Y(p.ref) - 4, { align: "right", size: 11 });
        Dr.text(ctx, p.name, ml, p.y - 8, { size: 12, color: T.ink, weight: "600" });
        [[p.a, T.blue, 3.5, 0.45], [p.b, T.orange, 2, 1]].forEach(function (sr) {
          var a = sr[0], step = Math.max(1, Math.floor(a.length / (pw * 1.5))), i;
          if (a.length < 2) return;
          ctx.beginPath();
          for (i = 0; i < a.length; i += step) { if (i === 0) ctx.moveTo(X(q.t[i]), Y(a[i])); else ctx.lineTo(X(q.t[i]), Y(a[i])); }
          ctx.lineTo(X(q.t[a.length - 1]), Y(a[a.length - 1]));
          ctx.strokeStyle = sr[1]; ctx.lineWidth = sr[2]; ctx.globalAlpha = sr[3]; ctx.lineJoin = "round"; ctx.stroke(); ctx.globalAlpha = 1;
        });
      });
      var step = tmax <= 60 ? 10 : tmax <= 300 ? 50 : tmax <= 1200 ? 200 : 500, t;
      for (t = 0; t <= tmax; t += step) Dr.text(ctx, t + (t === 0 ? " s" : ""), X(t), h - 6, { align: t === 0 ? "left" : "center", size: 11.5 });
    }
    function draw() {
      drawTwin(tA, st.A, st.hA, st.dA); drawTwin(tB, st.B, st.hB, st.dB); drawPlot();
      clock.textContent = "t = " + now().toFixed(1) + " s";
    }

    // ---------------- main loop
    function frame(t) {
      raf = null;
      if (!visible || paused) { lastNow = 0; return; }
      var dtWall = lastNow ? Math.min(0.1, (t - lastNow) / 1000) : 0.016, t0 = performance.now(), budget = speed === 0 ? 22 : 16, want = speed === 0 ? 1e9 : Math.max(1, Math.round(speed * dtWall * 1000)), done = 0;
      lastNow = t;
      run(want, t0 + budget);
      raf = requestAnimationFrame(frame);
    }
    function run(want, deadline) {                                  // advance up to `want` milliseconds of model time, then draw
      var done = 0, sp = speed;
      while (done < want) {
        tick(); done++;
        if (script && (done & 63) === 0) { scriptStep(); if (!script || speed !== sp) break; }
        if (deadline && (done & 15) === 0 && performance.now() > deadline) break;
      }
      if (script) scriptStep();
      draw();
      return done;
    }
    function kick() { if (!raf && visible && !paused) raf = requestAnimationFrame(frame); }
    reset();
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; kick(); }, { rootMargin: "60px" }).observe(root);
    else { visible = true; kick(); }
    window.addEventListener("resize", function () { if (st) draw(); });
    S.lab = { state: function () { return st; }, log: function () { return log.textContent; },        // for checks from the console
      run: function (seconds) { var left = Math.round(seconds * 1000); while (left > 0) left -= run(Math.min(left, 4000), 0); return now(); } };
  }

  function init() {
    try { regimes(); } catch (e) { if (window.console) console.error("regimes:", e); }
    try { lab(); } catch (e2) { if (window.console) console.error("lab:", e2); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
