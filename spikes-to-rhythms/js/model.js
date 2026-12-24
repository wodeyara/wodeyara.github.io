/*
 * model.js - the circuit of "When a neural rhythm begins to sustain itself", in plain JavaScript.
 *
 * A port of the Python package in s2r/ so the simulation can run live in a web page:
 *
 *     tau_E dE_i/dt = -E_i + S(b_i - theta_i + g_E E_i - g_I I_i + sum_j w_ij E_j(t - d_ij) + u_i(t) + xi_i(t))
 *     tau_I dI_i/dt = -I_i + S(c_i + h E_i - k I_i)
 *     tau_m dm_i/dt = E_i - m_i,          e_i = E_i - m_i
 *     tau_w dw_ij/dt = eta e_j(t - d_ij) e_i(t) - (w_ij - w0_ij),     0 <= w_ij <= w_max
 *
 * theta_i is an offset that population i subtracts from its own tonic drive.  It is zero unless one is
 * given or the regulator of fluctuation is at work (DECISIONS.md, section 17, [D-fluct-regulator]):
 *
 *     tau_h dtheta_i/dt = e_i^2 / p_star - 1,      theta_i >= theta_min
 *
 * tau_h = 0, the locked value, means off: offsets already in the state are still applied and simply
 * held.  theta_min = 0 is a brake (excitability is lowered, never raised); theta_min = -Infinity is a
 * two-sided regulator.  The brake that stands in for the ceiling on the weights is BRAKE in
 * s2r/config.py (tau_h, p_star, theta_min = 0, and a w_max too large to bind).  Its values are not
 * repeated in this file: pass them in `params`.
 *
 * The integration kernel repeats s2r/model.py:_kernel operation for operation, so with the same
 * noise the two agree to rounding error.  explainer/build/check_model.py validates this file
 * against the Python package (kernel, rest point, clamp, availability probe, regulator); run it
 * after any change here:   python explainer/build/check_model.py
 * Where it departs from the package is listed in DECISIONS.md, section 18, [D-ex-model].
 *
 * Classic script, no dependencies.  Browser: <script src="js/model.js"></script>, then S2R.model.
 * Node: require("./model.js").  All times are in seconds; one step is params.dt.
 *
 *   var M = S2R.model;
 *   var sim = new M.Sim(net, M.PARAMS, { seed: 1 });    // net = { n, K, pre, post, delaySteps, w0, b, c }
 *   sim.advance(250);                                   // 250 steps = 50 ms, plastic, with noise
 *   sim.E, sim.I, sim.m, sim.xi, sim.w, sim.theta, sim.cov, sim.t   // live state (typed arrays, updated in place)
 *
 *   // with the regulator: the same calls, other parameters.  brake = { tau_h, p_star, theta_min, w_max }
 *   var reg = new M.Sim(net, brake, { seed: 1 });       // opts.theta would start it from given offsets
 *   reg.advance(250);                                   // reg.theta moves with each population's fluctuation
 *   // restPoint() and availability() know nothing of the regulator.  To ask them about the circuit as
 *   // it stands, write the offsets into the tonic drive and switch the regulator off:
 *   M.availability(M.withTheta(net, reg.theta), Object.assign({}, reg.params, { tau_h: 0.0 }), reg.w);
 */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------------------------------
  // Locked values (s2r/config.py)
  // ------------------------------------------------------------------------------------------

  var PARAMS = {
    tau_E: 0.010, tau_I: 0.020,                      // time constants of E and I (s)
    g_E: 10.5, g_I: 12.0, h: 20.0, k: 2.0,           // gains
    b: -2.5, c: -5.0,                                // mean tonic drives; the kernel reads the per-population net.b, net.c
    eta: 600.0, tau_w: 100.0, tau_m: 0.5, w_max: 1.5,  // plasticity
    w_soft: 0.0,                                     // soft-bound variant: > 0 multiplies the correlation term by (1 - w / w_soft); 0 = off
    tau_h: 0.0,                                      // regulator of fluctuation: time constant (s); 0 = off (offsets in sim.theta are then applied and held)
    p_star: 0.0,                                     //   its set point for the mean squared fluctuation e_i^2; must be > 0 when tau_h > 0
    theta_min: 0.0,                                  //   lowest offset: 0 = a brake only, -Infinity = two-sided (JSON cannot carry -Infinity: set it in code)
    sigma: 0.2, tau_xi: 0.005,                       // background drive xi_i: independent Ornstein-Uhlenbeck processes
    dt: 2.0e-4                                       // integration step (s)
  };

  var CONFIG = {
    period: 1.0 / 14.5,                  // nominal period (s)
    pulse: { dur: 0.010, amp: 1.0 },     // the standard brief pulse, to all E populations
    obsPeriods: 50,                      // observation window of the availability probe, in periods
    rThr: 0.024,                         // threshold on the collective amplitude R_A
    band: { f0: 14.5, bw: 4.0, order: 2 }  // the observer's band-pass
  };

  var DRIVE_LEN = 2048;                  // steps of total drive every sim remembers (a power of two)
  var DRIVE_MASK = DRIVE_LEN - 1;
  var NO_OPTS = {};

  /** A fresh object with exactly the fields of PARAMS: those given in `params`, the locked value for the rest. */
  function fillParams(params) {
    var out = Object.assign({}, PARAMS), key;
    if (params) {
      for (key in PARAMS) if (params[key] !== undefined) out[key] = params[key];
    }
    return out;
  }

  /** Python's round() and numpy's rint(): halves go to the even neighbour (Math.round sends them up). */
  function pyRound(x) {
    var r = Math.round(x);
    return (Math.abs(x % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r;
  }

  function sigmoid(v) {
    return 1.0 / (1.0 + Math.exp(-v));
  }

  // ------------------------------------------------------------------------------------------
  // Random numbers: sfc32 (Chris Doty-Humphrey's "small fast counting" generator), 53-bit uniforms,
  // normals by Marsaglia's polar method.  Seeded and repeatable; it does not reproduce numpy's stream.
  // ------------------------------------------------------------------------------------------

  // The state lives in typed arrays so that drawing never allocates.
  function Rng(a, b, c, d) {
    this.s = Int32Array.of(a, b, c, d, 0);   // sfc32 state a, b, c and its counter d; s[4] = 1 while a spare normal is held
    this.g = new Float64Array(2);            // g[0] = the spare (second normal of the last polar pair), g[1] = scratch
    this.q = new Int32Array(4);              // scratch: four outputs of sfc32
  }

  /** Next 32 random bits as an unsigned integer. */
  Rng.prototype.next32 = function () {
    var s = this.s, b = s[1], c = s[2], d = s[3];
    var t = (((s[0] + b) | 0) + d) | 0;
    s[3] = (d + 1) | 0;
    s[0] = b ^ (b >>> 9);
    s[1] = (c + (c << 3)) | 0;
    s[2] = (((c << 21) | (c >>> 11)) + t) | 0;
    return t >>> 0;
  };

  /** Uniform on [0, 1) with 53 random bits. */
  Rng.prototype.uniform = function () {
    var hi = this.next32() >>> 5, lo = this.next32() >>> 6;
    return (hi * 67108864 + lo) / 9007199254740992;
  };

  /**
   * Write `count` standard normals to out[off .. off + count).  Marsaglia's polar method: a point
   * (u, v) uniform in the unit disc gives two independent normals; the second is kept for the next draw.
   */
  Rng.prototype.fillNormal = function (out, off, count) {
    var s = this.s, g = this.g, q = this.q;
    var a = s[0], b = s[1], c = s[2], d = s[3];
    var i = 0, j, t, u, v, r, f;
    if (count > 0 && s[4] !== 0) { out[off] = g[0]; s[4] = 0; i = 1; }
    while (i < count) {
      do {
        for (j = 0; j < 4; j++) {            // four outputs of sfc32 = two uniforms with 53 bits each
          t = (((a + b) | 0) + d) | 0;
          d = (d + 1) | 0;
          a = b ^ (b >>> 9);
          b = (c + (c << 3)) | 0;
          c = (((c << 21) | (c >>> 11)) + t) | 0;
          q[j] = t;
        }
        u = ((q[0] >>> 5) * 67108864 + (q[1] >>> 6)) / 4503599627370496 - 1.0;     // uniform on [-1, 1)
        v = ((q[2] >>> 5) * 67108864 + (q[3] >>> 6)) / 4503599627370496 - 1.0;
        r = u * u + v * v;
      } while (r >= 1.0 || r === 0.0);
      f = Math.sqrt(-2.0 * Math.log(r) / r);
      out[off + i] = u * f;
      i++;
      if (i < count) { out[off + i] = v * f; i++; }
      else { g[0] = v * f; s[4] = 1; }
    }
    s[0] = a; s[1] = b; s[2] = c; s[3] = d;
  };

  /** Standard normal (the same stream as fillNormal). */
  Rng.prototype.normal = function () {
    this.fillNormal(this.g, 1, 1);
    return this.g[1];
  };

  /** Independent copy that continues the same stream. */
  Rng.prototype.clone = function () {
    var r = new Rng(0, 0, 0, 0);
    r.s.set(this.s); r.g.set(this.g);
    return r;
  };

  /**
   * makeRng(seed) -> { uniform(), normal(), fillNormal(out, off, count), next32(), clone() }.
   * `seed` is an integer of up to 53 bits, of either sign; every seed starts a different stream.
   */
  function makeRng(seed) {
    seed = Math.trunc(+seed || 0);
    var mag = Math.abs(seed), x = mag >>> 0, y = (Math.floor(mag / 4294967296) | (seed < 0 ? 0x80000000 : 0)) >>> 0;
    function word() {      // splitmix32 over the low word; the high word and the sign are folded in below
      x = (x + 0x9e3779b9) | 0;
      var t = x ^ (x >>> 16);
      t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15;
      t = Math.imul(t, 0x735a2d97); t ^= t >>> 15;
      return t;
    }
    var rng = new Rng(word(), word() ^ Math.imul(y, 0x85ebca6b), word() ^ y, 1);
    for (var i = 0; i < 15; i++) rng.next32();   // let the seed reach every bit of the state
    return rng;
  }

  // ------------------------------------------------------------------------------------------
  // Rest point: equilibrium of the fast equations with frozen weights (Python: rest_point).
  // Continuation from zero coupling, where every population has a single low-activity equilibrium,
  // up to w in 12 equal steps; each step is solved by Newton's method.  Delays do not move
  // equilibria, and the equilibrium is found whether or not it is stable.
  // ------------------------------------------------------------------------------------------

  /** restPoint(net, params, w) -> { E: Float64Array(n), I: Float64Array(n) }.  w = null means net.w0. */
  function restPoint(net, params, w) {
    var p = fillParams(params);
    var n = net.n, K = net.pre.length, N = 2 * n, steps = 12;
    var pre = net.pre, post = net.post, b = net.b, c = net.c;
    var gE = p.g_E, gI = p.g_I, h = p.h, k = p.k;
    if (w == null) w = net.w0;
    var x = new Float64Array(N), xt = new Float64Array(N), F = new Float64Array(N), dx = new Float64Array(N);
    var J = new Float64Array(N * N), R = new Float64Array(n), wf = new Float64Array(K);
    var sE = new Float64Array(n), sI = new Float64Array(n);
    var i, j, q, r, it, a, f0, ft, t, big, piv, tmp, fac, sum, step;

    // residual of the 2n equations at y (also leaves S(.) of both arguments in sE, sI); returns max |F|
    function residual(y) {
      var worst = 0.0, i, q;
      for (i = 0; i < n; i++) R[i] = 0.0;
      for (q = 0; q < K; q++) R[post[q]] += wf[q] * y[pre[q]];
      for (i = 0; i < n; i++) {
        sE[i] = sigmoid(b[i] + gE * y[i] - gI * y[n + i] + R[i]);
        sI[i] = sigmoid(c[i] + h * y[i] - k * y[n + i]);
        F[i] = -y[i] + sE[i];
        F[n + i] = -y[n + i] + sI[i];
        worst = Math.max(worst, Math.abs(F[i]), Math.abs(F[n + i]));
      }
      return worst;
    }

    for (i = 0; i < n; i++) { x[i] = 0.05; x[n + i] = 0.02; }
    for (var cstep = 0; cstep <= steps; cstep++) {
      var frac = cstep === steps ? 1.0 : cstep * (1.0 / steps);
      for (q = 0; q < K; q++) wf[q] = frac * w[q];
      for (it = 0; it < 60; it++) {
        f0 = residual(x);
        // Jacobian (row-major, unknowns ordered E_0..E_{n-1}, I_0..I_{n-1})
        for (i = 0; i < N * N; i++) J[i] = 0.0;
        for (i = 0; i < n; i++) {
          var dE = sE[i] * (1.0 - sE[i]), dI = sI[i] * (1.0 - sI[i]);
          J[i * N + i] = -1.0 + gE * dE;
          J[i * N + n + i] = -gI * dE;
          J[(n + i) * N + i] = h * dI;
          J[(n + i) * N + n + i] = -1.0 - k * dI;
        }
        for (q = 0; q < K; q++) {
          i = post[q];
          J[i * N + pre[q]] += sE[i] * (1.0 - sE[i]) * wf[q];
        }
        // solve J dx = -F (Gaussian elimination with partial pivoting)
        for (i = 0; i < N; i++) dx[i] = -F[i];
        for (j = 0; j < N; j++) {
          piv = j; big = Math.abs(J[j * N + j]);
          for (r = j + 1; r < N; r++) {
            a = Math.abs(J[r * N + j]);
            if (a > big) { big = a; piv = r; }
          }
          if (big === 0.0) throw new Error("restPoint: singular Jacobian at fraction " + frac.toFixed(2));
          if (piv !== j) {
            for (q = 0; q < N; q++) { tmp = J[j * N + q]; J[j * N + q] = J[piv * N + q]; J[piv * N + q] = tmp; }
            tmp = dx[j]; dx[j] = dx[piv]; dx[piv] = tmp;
          }
          for (r = j + 1; r < N; r++) {
            fac = J[r * N + j] / J[j * N + j];
            if (fac !== 0.0) {
              for (q = j; q < N; q++) J[r * N + q] -= fac * J[j * N + q];
              dx[r] -= fac * dx[j];
            }
          }
        }
        for (j = N - 1; j >= 0; j--) {
          sum = dx[j];
          for (q = j + 1; q < N; q++) sum -= J[j * N + q] * dx[q];
          dx[j] = sum / J[j * N + j];
        }
        // take the step, halving it while it does not reduce the residual
        t = 1.0;
        for (;;) {
          for (i = 0; i < N; i++) xt[i] = x[i] + t * dx[i];
          ft = residual(xt);
          if (ft < f0 || t < 1e-3) break;
          t *= 0.5;
        }
        step = 0.0;
        for (i = 0; i < N; i++) { step = Math.max(step, Math.abs(xt[i] - x[i])); x[i] = xt[i]; }
        if (step < 1e-14) break;       // converged: a further Newton step would change nothing
      }
      if (residual(x) > 1e-9) throw new Error("restPoint: equilibrium continuation failed at fraction " + frac.toFixed(2));
    }
    return { E: x.slice(0, n), I: x.slice(n, N) };
  }

  /**
   * withTheta(net, theta) -> a copy of the net object whose tonic drive is b[i] - theta[i] (Python: with_theta).
   * For restPoint() and availability(), which know nothing of the regulator: they then see the circuit
   * with its offsets frozen in.  Only b is new (a Float64Array); every other field is the one `net`
   * holds, and `net` itself is not changed.
   */
  function withTheta(net, theta) {
    var n = net.n, b = new Float64Array(n), out = Object.assign({}, net), i;
    if (net.b.length !== n || theta.length !== n) throw new Error("withTheta: b and theta must have one entry per population");
    for (i = 0; i < n; i++) b[i] = net.b[i] - theta[i];
    out.b = b;
    return out;
  }

  /** The regulator cannot run without a set point (Python: run() raises ValueError). */
  function checkRegulator(p, who) {
    if (p.tau_h > 0 && !(p.p_star > 0)) throw new Error(who + ": the fluctuation regulator (tau_h > 0) needs a positive set point p_star");
  }

  // ------------------------------------------------------------------------------------------
  // Sim: one circuit with its complete state
  // ------------------------------------------------------------------------------------------

  /**
   * new Sim(net, params, opts)
   *   net    { n, K, pre, post, delaySteps, w0, b, c } (plain or typed arrays; copied).  delaySteps is each
   *          contact's conduction delay in integer steps of params.dt.
   *   params any subset of PARAMS (missing fields take the locked value).  The sim keeps its own copy in
   *          sim.params; its fields (dt excepted) may be changed between advance() calls.
   *   opts   { seed: 0, w: null, E: null, I: null, theta: null }
   *
   * The initial state mirrors Python's init_state: E, I at the rest point for the weights `w`
   * (null = net.w0) unless both are given, m = E, xi = 0, the delay history constant at E, and the
   * history of e = E - m zero.  `theta` (null = zero) is each population's offset from its tonic
   * drive, so the rest point is that of the circuit with b - theta.  None of this is random.  `seed`
   * only seeds the generator of the background drive (sim.rng).
   */
  function Sim(net, params, opts) {
    opts = opts || NO_OPTS;
    var p = this.params = fillParams(params);
    var n = this.n = net.n | 0;
    var K = this.K = net.pre.length;
    var i, q, maxD = 0;
    if (net.post.length !== K || net.delaySteps.length !== K || net.w0.length !== K) throw new Error("Sim: pre, post, delaySteps and w0 must have one entry per contact");
    if (net.b.length !== n || net.c.length !== n) throw new Error("Sim: b and c must have one entry per population");
    this.dt = p.dt;
    // structure (never changed afterwards, shared between clones)
    this._pre = Int32Array.from(net.pre);
    this._post = Int32Array.from(net.post);
    this._dly = Int32Array.from(net.delaySteps);
    this._w0 = Float64Array.from(net.w0);
    this._b = Float64Array.from(net.b);
    this._c = Float64Array.from(net.c);
    for (q = 0; q < K; q++) {
      if (!(this._pre[q] >= 0 && this._pre[q] < n && this._post[q] >= 0 && this._post[q] < n)) throw new Error("Sim: contact " + q + " names a population outside 0.." + (n - 1));
      if (!(net.delaySteps[q] >= 0) || net.delaySteps[q] !== this._dly[q]) throw new Error("Sim: delaySteps must be non-negative integers");
      if (this._dly[q] > maxD) maxD = this._dly[q];
    }
    // state
    this.w = Float64Array.from(opts.w == null ? net.w0 : opts.w);
    if (this.w.length !== K) throw new Error("Sim: w must have one entry per contact");
    this.theta = opts.theta == null ? new Float64Array(n) : Float64Array.from(opts.theta);   // offset subtracted from b_i  [D-fluct-regulator]
    if (this.theta.length !== n) throw new Error("Sim: theta must have one entry per population");
    var rest = (opts.E == null || opts.I == null) ? restPoint(opts.theta == null ? net : withTheta(net, this.theta), p, this.w) : null;
    this.E = Float64Array.from(opts.E == null ? rest.E : opts.E);
    this.I = Float64Array.from(opts.I == null ? rest.I : opts.I);
    this.m = Float64Array.from(this.E);
    this.xi = new Float64Array(n);
    this.cov = new Float64Array(K);      // integral of e_pre(t - d) e_post(t) dt per contact since resetCov()
    this.step = 0;                       // steps taken
    this.t = 0.0;                        // step * dt (s)
    this.rng = makeRng(opts.seed == null ? 0 : opts.seed);
    // delay histories: rings of L rows (a power of two >= longest delay + 2), row _ptr = the present
    var L = 2;
    while (L < maxD + 2) L *= 2;
    this._hmask = L - 1;
    this._ptr = 0;
    this._histE = new Float64Array(L * n);
    this._histe = new Float64Array(L * n);
    // ring of the total drive R_i + xi_i, slot (step mod DRIVE_LEN)
    this._drive = new Float64Array(DRIVE_LEN * n);
    // work arrays of the kernel
    this._R = new Float64Array(n); this._R1 = new Float64Array(n);
    this._kE1 = new Float64Array(n); this._kI1 = new Float64Array(n);
    this._Ep = new Float64Array(n); this._Ip = new Float64Array(n);
    this._xin = new Float64Array(n); this._white = new Float64Array(n);
    this._bth = new Float64Array(n);     // b - theta, as the kernel reads it
    this._cmask = new Uint8Array(n); this._cbase = new Int32Array(n);
    this._tmpU = null; this._tmpW = null;
    this._constantHistory();
  }

  Sim.DRIVE_LEN = DRIVE_LEN;

  /** Histories as if the circuit had always been in its present state (what init_state assumes). */
  Sim.prototype._constantHistory = function () {
    var n = this.n, L = this._hmask + 1, i, q, r;
    for (r = 0; r < L; r++) {
      for (i = 0; i < n; i++) {
        this._histE[r * n + i] = this.E[i];
        this._histe[r * n + i] = this.E[i] - this.m[i];
      }
    }
    var R = this._R;
    for (i = 0; i < n; i++) R[i] = 0.0;
    for (q = 0; q < this.K; q++) R[this._post[q]] += this.w[q] * this.E[this._pre[q]];
    for (r = 0; r < DRIVE_LEN; r++) {
      for (i = 0; i < n; i++) this._drive[r * n + i] = R[i] + this.xi[i];
    }
  };

  /**
   * The integration kernel: Heun's method for E and I, an Euler step for the weights, the running
   * mean m from the average of old and new activity, an exact update of the OU drive and, if the
   * regulator is on (params.tau_h > 0), an Euler step for the offsets theta.  Same steps in the same
   * order as s2r/model.py:_kernel.
   *
   *   white     standard normals, one row of n per step (nSteps * n); null = draw each row from sim.rng
   *             if `draw` is set (used or not, as in Python), or do without if it is not
   *   U         external input, row s at U[s * uStride + i]  (uStride = 0: one row for every step)
   *   srcDrive  drive ring of the clamp's source; sim._cmask / sim._cbase say who reads it and where
   *
   * Nothing is allocated here.
   */
  function kernel(sim, nSteps, plastic, useNoise, white, draw, U, uStride, srcDrive, f32) {
    var p = sim.params, n = sim.n, K = sim.K, dt = sim.dt;
    var tauE = p.tau_E, tauI = p.tau_I, gE = p.g_E, gI = p.g_I, h = p.h, k = p.k;
    var eta = p.eta, wMax = p.w_max, wSoft = p.w_soft;
    var dtw = dt / p.tau_w, dtm = dt / p.tau_m, hdt = 0.5 * dt;
    var ouA = Math.exp(-dt / p.tau_xi), ouB = p.sigma * Math.sqrt(1.0 - ouA * ouA);
    var regulate = p.tau_h > 0.0, dth = regulate ? dt / p.tau_h : 0.0, pStar = p.p_star, thetaMin = p.theta_min;
    var E = sim.E, I = sim.I, m = sim.m, xi = sim.xi, w = sim.w, cov = sim.cov, theta = sim.theta;
    var pre = sim._pre, post = sim._post, dly = sim._dly, w0 = sim._w0, b = sim._b, c = sim._c;
    var histE = sim._histE, histe = sim._histe, hmask = sim._hmask, ptr = sim._ptr;
    var R = sim._R, R1 = sim._R1, kE1 = sim._kE1, kI1 = sim._kI1, Ep = sim._Ep, Ip = sim._Ip, xin = sim._xin, bth = sim._bth;
    var drive = sim._drive, cmask = sim._cmask, cbase = sim._cbase, rng = sim.rng;
    var useU = U !== null, clamped = srcDrive !== null;
    var step = sim.step | 0, uOff = 0, wOff = 0, wStride = n;
    var s, i, q, dq, row, drv, v, prod, relax, gain, wn, kE2, kI2, Eold, en, th;
    if (white === null) { white = sim._white; wStride = 0; }     // one row, refilled at every step
    else draw = false;
    // b_i - theta_i is the first operation of the E equation at both stages.  It is taken here and again
    // whenever the regulator moves theta_i, so a circuit whose offsets stand still pays nothing for them.
    for (i = 0; i < n; i++) bth[i] = b[i] - theta[i];

    for (s = 0; s < nSteps; s++) {
      // ---- recurrent drive at t_n
      for (i = 0; i < n; i++) R[i] = 0.0;
      for (q = 0; q < K; q++) {
        R[post[q]] += w[q] * histE[((ptr - dly[q]) & hmask) * n + pre[q]];
      }
      // total synaptic drive = recurrent input + the population's own background drive; remember it
      if (!useNoise) {
        for (i = 0; i < n; i++) xi[i] = 0.0;
      }
      row = (step & DRIVE_MASK) * n;
      for (i = 0; i < n; i++) drive[row + i] = R[i] + xi[i];

      // ---- stage 1
      for (i = 0; i < n; i++) {
        drv = R[i] + xi[i];
        if (clamped && cmask[i] !== 0) {
          drv = srcDrive[((step + cbase[i]) & DRIVE_MASK) * n + i];
          if (f32) drv = Math.fround(drv);
        }
        v = bth[i] + gE * E[i] - gI * I[i] + drv;
        if (useU) v += U[uOff + i];
        kE1[i] = (-E[i] + 1.0 / (1.0 + Math.exp(-v))) / tauE;
        kI1[i] = (-I[i] + 1.0 / (1.0 + Math.exp(-(c[i] + h * E[i] - k * I[i])))) / tauI;
        Ep[i] = E[i] + dt * kE1[i];
        Ip[i] = I[i] + dt * kI1[i];
      }

      // ---- plasticity (uses e_i(t_n), e_j(t_n - d_ij)); the covariance integral is accumulated for
      //      every contact whether or not the weights move, so frozen runs still report the learning signal
      for (q = 0; q < K; q++) {
        prod = histe[((ptr - dly[q]) & hmask) * n + pre[q]] * (E[post[q]] - m[post[q]]);
        cov[q] += dt * prod;
        if (plastic) {
          relax = -dtw * (w[q] - w0[q]);
          gain = eta;
          if (wSoft > 0.0) gain = eta * Math.max(0.0, 1.0 - w[q] / wSoft);
          wn = w[q] + dtw * gain * prod + relax;
          if (wn > wMax) wn = wMax;
          else if (wn < 0.0) wn = 0.0;
          w[q] = wn;
        }
      }

      // ---- noise at t_{n+1} (exact OU update)
      if (draw) rng.fillNormal(white, 0, n);
      if (useNoise) {
        for (i = 0; i < n; i++) xin[i] = ouA * xi[i] + ouB * white[wOff + i];
      } else {
        for (i = 0; i < n; i++) xin[i] = 0.0;
      }
      wOff += wStride;

      // ---- recurrent drive at t_{n+1} (predictor values for zero-delay contacts), with the new weights
      for (i = 0; i < n; i++) R1[i] = 0.0;
      for (q = 0; q < K; q++) {
        dq = dly[q];
        if (dq === 0) R1[post[q]] += w[q] * Ep[pre[q]];
        else R1[post[q]] += w[q] * histE[((ptr + 1 - dq) & hmask) * n + pre[q]];
      }

      // ---- stage 2 and commit (Heun)
      for (i = 0; i < n; i++) {
        drv = R1[i] + xin[i];
        if (clamped && cmask[i] !== 0) {
          drv = srcDrive[((step + 1 + cbase[i]) & DRIVE_MASK) * n + i];
          if (f32) drv = Math.fround(drv);
        }
        v = bth[i] + gE * Ep[i] - gI * Ip[i] + drv;
        if (useU) v += U[uOff + i];
        kE2 = (-Ep[i] + 1.0 / (1.0 + Math.exp(-v))) / tauE;
        kI2 = (-Ip[i] + 1.0 / (1.0 + Math.exp(-(c[i] + h * Ep[i] - k * Ip[i])))) / tauI;
        Eold = E[i];
        en = Eold - m[i];                  // e_i(t_n), the quantity the learning rule uses
        E[i] = E[i] + hdt * (kE1[i] + kE2);
        I[i] = I[i] + hdt * (kI1[i] + kI2);
        m[i] = m[i] + dtm * (0.5 * (Eold + E[i]) - m[i]);
        xi[i] = xin[i];
        if (regulate) {                    // regulator of fluctuation (explicit Euler, like the weights)
          th = theta[i] + dth * (en * en / pStar - 1.0);
          if (th < thetaMin) th = thetaMin;
          theta[i] = th;
          bth[i] = b[i] - th;
        }
      }

      // ---- the new state enters the delay histories
      ptr = (ptr + 1) & hmask;
      row = ptr * n;
      for (i = 0; i < n; i++) {
        histE[row + i] = E[i];
        histe[row + i] = E[i] - m[i];
      }
      step = (step + 1) | 0;
      uOff += uStride;
    }
    sim._ptr = ptr;
    sim.step += nSteps;
    sim.t = sim.step * dt;
  }

  /** x as a Float64Array: itself if it is one, otherwise copied into a reusable buffer of the sim. */
  Sim.prototype._f64 = function (x, slot) {
    if (x instanceof Float64Array) return x;
    var buf = this[slot], len = x.length, i;
    if (buf === null || buf.length < len) buf = this[slot] = new Float64Array(len);
    for (i = 0; i < len; i++) buf[i] = x[i];
    return buf;
  };

  /**
   * advance(nSteps, opts): run the kernel for nSteps.  opts (all optional):
   *   plastic  true    weights follow the learning rule (cov accumulates either way)
   *   noise    true    include the background drive xi; false sets xi to zero.  The generator is advanced
   *                    by n normals per step either way, as in Python, so clones stay on one realization
   *                    whatever their settings.
   *   u        null    external input added inside S(.) of the E equation, held over each step (the same
   *                    value at both Heun stages): length n = that input at every step of this call, or
   *                    length nSteps * n, row-major = one row per step
   *   white    null    Float64Array(nSteps * n), row-major: standard normals used instead of the generator
   *                    for this call (the generator is then left untouched)
   *   clamp    null    { source, lag, mask, offset, float32 }: the yoked input clamp.  For every population i
   *                    with mask[i] != 0 (all if mask is null) the total drive R_i + xi_i is replaced by the
   *                    drive `source` recorded at its step (s + offset - lag[i]) at stage 1 of this sim's
   *                    step s, and at step (s + 1 + offset - lag[i]) at stage 2.  offset (default 0) is for
   *                    sims whose step counters differ; clones share a counter.  The source must hold
   *                    every step that is read: advance it first, and with the source exactly nSteps
   *                    ahead this needs lag[i] >= 1 and nSteps + lag[i] <= Sim.DRIVE_LEN.
   *                    float32 (default false) rounds the drive read to single precision, which is how
   *                    Python's Reference stores it; only needed to reproduce Python digit for digit.
   * The regulator has no option here: it runs whenever params.tau_h > 0, whatever `plastic` and `noise`
   * say, and advance() throws if it is on without a set point (params.p_star > 0).
   */
  Sim.prototype.advance = function (nSteps, opts) {
    if (!(nSteps >= 0) || nSteps !== Math.floor(nSteps)) throw new Error("advance: nSteps must be a non-negative integer");
    checkRegulator(this.params, "advance");
    if (nSteps === 0) return this;
    opts = opts || NO_OPTS;
    var n = this.n, i;
    var plastic = opts.plastic === undefined ? true : !!opts.plastic;
    var noise = opts.noise === undefined ? true : !!opts.noise;
    var U = null, uStride = 0, white = null, srcDrive = null, f32 = false;
    if (opts.u != null) {
      if (opts.u.length === n) uStride = 0;
      else if (opts.u.length === nSteps * n) uStride = n;
      else throw new Error("advance: u must have length n (" + n + ") or nSteps * n (" + nSteps * n + "), got " + opts.u.length);
      U = this._f64(opts.u, "_tmpU");
    }
    if (opts.white != null) {
      if (opts.white.length !== nSteps * n) throw new Error("advance: white must have length nSteps * n (" + nSteps * n + "), got " + opts.white.length);
      white = this._f64(opts.white, "_tmpW");
    }
    if (opts.clamp != null) {
      var cl = opts.clamp, src = cl.source, off = cl.offset || 0, lag, lo, hi;
      if (!(src instanceof Sim) || src.n !== n) throw new Error("advance: clamp.source must be a Sim with the same number of populations");
      var oldest = src.step - DRIVE_LEN, newest = src.step - 1;     // what the source remembers
      for (i = 0; i < n; i++) {
        this._cmask[i] = (cl.mask == null || cl.mask[i]) ? 1 : 0;
        if (this._cmask[i] === 0) continue;
        lag = cl.lag[i];
        if (lag !== Math.floor(lag)) throw new Error("advance: clamp.lag must hold integers");
        lo = this.step + off - lag;               // read at stage 1 of the first step
        hi = this.step + off - lag + nSteps;      // read at stage 2 of the last step
        if (lo < oldest || hi > newest) {
          throw new RangeError("advance: clamp for population " + i + " (lag " + lag + ") reads source steps " + lo + ".." + hi +
            " but the source holds " + oldest + ".." + newest + "; advance the source first and keep nSteps + lag <= " + DRIVE_LEN);
        }
        this._cbase[i] = off - lag;
      }
      srcDrive = src._drive;
      f32 = !!cl.float32;
    }
    kernel(this, nSteps, plastic, noise && this.params.sigma > 0, white, true, U, uStride, srcDrive, f32);
    return this;
  };

  /**
   * Total drive R_i + xi_i that population i received at stage 1 of step `stepIndex` (the quantity
   * Python records with rec_R).  Valid for step - Sim.DRIVE_LEN <= stepIndex <= step - 1; steps before
   * the sim existed hold the drive of its initial state.  NaN outside that range.
   */
  Sim.prototype.driveAt = function (stepIndex, i) {
    if (!(stepIndex >= this.step - DRIVE_LEN && stepIndex < this.step)) return NaN;
    return this._drive[(stepIndex & DRIVE_MASK) * this.n + i];
  };

  /** Restart the covariance integral. */
  Sim.prototype.resetCov = function () {
    this.cov.fill(0.0);
    return this;
  };

  /** Copy new weights into sim.w (the array object stays the same). */
  Sim.prototype.setWeights = function (w) {
    if (w.length !== this.K) throw new Error("setWeights: need one weight per contact");
    for (var q = 0; q < this.K; q++) this.w[q] = w[q];
    return this;
  };

  /**
   * Overwrite any of E, I, m, xi, w, theta.  The present row of the delay histories follows; older rows
   * are kept, unless constantHistory is true: then the histories (and the remembered drive) are rebuilt
   * as if the circuit had always been in the new state, as at construction.
   */
  Sim.prototype.setState = function (state, constantHistory) {
    var names = ["E", "I", "m", "xi", "w", "theta"], a, i, j;
    for (j = 0; j < names.length; j++) {
      a = state[names[j]];
      if (a == null) continue;
      if (a.length !== this[names[j]].length) throw new Error("setState: " + names[j] + " has the wrong length");
      for (i = 0; i < a.length; i++) this[names[j]][i] = a[i];
    }
    if (constantHistory) {
      this._constantHistory();
    } else {
      for (i = 0; i < this.n; i++) {
        this._histE[this._ptr * this.n + i] = this.E[i];
        this._histe[this._ptr * this.n + i] = this.E[i] - this.m[i];
      }
    }
    return this;
  };

  /**
   * Deep copy: state, weights, regulator offsets, delay histories, remembered drive, cov, params and
   * the generator, so the copy continues exactly as the original would (same noise from here on).
   * Nothing is shared.
   *
   * The copy is made by the constructor and then filled in.  Copying field by field into an empty
   * object gives the same values, but V8 then stores the copy as a dictionary; advance() is slower
   * on such an object and, once it has met one, allocates on every call for every sim.
   */
  Sim.prototype.clone = function () {
    var s = new Sim({ n: this.n, pre: this._pre, post: this._post, delaySteps: this._dly, w0: this._w0, b: this._b, c: this._c },
      this.params, { w: this.w, E: this.E, I: this.I, theta: this.theta });
    s.m.set(this.m); s.xi.set(this.xi); s.cov.set(this.cov);
    s._histE.set(this._histE); s._histe.set(this._histe); s._drive.set(this._drive);
    s._ptr = this._ptr; s.step = this.step; s.t = this.t;
    s.rng = this.rng.clone();
    return s;
  };

  // ------------------------------------------------------------------------------------------
  // The availability probe (s2r/probes.py): frozen weights, no background drive.  Six starting
  // states, each settles, receives the brief pulse, and is watched for a prespecified window.
  // ------------------------------------------------------------------------------------------

  // The three random starting states come from numpy: default_rng(SeedSequence([12345, n])).  To use
  // the very same states this is numpy's SeedSequence and PCG64, reduced to the three calls the panel
  // makes (choice without replacement for n <= 10000, uniform).  BigInt is only touched here.
  function NumpyRng(entropy) {
    var B = BigInt, hc = 0x43b0d7e5, pool = [0, 0, 0, 0], words = [], i, j, v;
    function hashmix(x) {
      x = (x ^ hc) >>> 0; hc = Math.imul(hc, 0x931e8875) >>> 0;
      x = Math.imul(x, hc) >>> 0;
      return (x ^ (x >>> 16)) >>> 0;
    }
    function mix(x, y) {
      var r = (Math.imul(0xca01f9dd, x) - Math.imul(0x4973f715, y)) >>> 0;
      return (r ^ (r >>> 16)) >>> 0;
    }
    for (i = 0; i < 4; i++) pool[i] = hashmix(i < entropy.length ? entropy[i] : 0);
    for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) if (i !== j) pool[j] = mix(pool[j], hashmix(pool[i]));
    for (i = 4; i < entropy.length; i++) for (j = 0; j < 4; j++) pool[j] = mix(pool[j], hashmix(entropy[i]));
    hc = 0x8b51f9dd;                      // generate_state(4, uint64)
    for (i = 0; i < 8; i++) {
      v = (pool[i % 4] ^ hc) >>> 0; hc = Math.imul(hc, 0x58f38ded) >>> 0;
      v = Math.imul(v, hc) >>> 0;
      words.push(B((v ^ (v >>> 16)) >>> 0));
    }
    function u128(k) {                    // words 4k..4k+3 as (high uint64, low uint64)
      return (((words[4 * k + 1] << B(32)) | words[4 * k]) << B(64)) | (words[4 * k + 3] << B(32)) | words[4 * k + 2];
    }
    this.M64 = (B(1) << B(64)) - B(1);
    this.M128 = (B(1) << B(128)) - B(1);
    this.mult = B("0x2360ed051fc65da44385df649fccf645");
    this.inc = ((u128(1) << B(1)) | B(1)) & this.M128;
    this.state = this.inc;                                       // (0 * mult + inc)
    this.state = ((this.state + u128(0)) * this.mult + this.inc) & this.M128;
    this.has32 = false; this.u32 = 0;
  }
  NumpyRng.prototype.next64 = function () {                      // PCG64: XSL-RR output of the advanced state
    var B = BigInt, s = this.state = (this.state * this.mult + this.inc) & this.M128;
    var x = (s >> B(64)) ^ (s & this.M64), rot = s >> B(122);
    return ((x >> rot) | (x << ((B(64) - rot) & B(63)))) & this.M64;
  };
  NumpyRng.prototype.next32 = function () {                      // low half first, high half kept for the next call
    if (this.has32) { this.has32 = false; return this.u32; }
    var x = this.next64();
    this.has32 = true; this.u32 = Number(x >> BigInt(32));
    return Number(x & BigInt(0xffffffff));
  };
  NumpyRng.prototype.double = function () {
    return Number(this.next64() >> BigInt(11)) / 9007199254740992;
  };
  NumpyRng.prototype.bounded = function (max) {                  // integer on [0, max], Lemire's method (max < 2^21 here)
    if (max === 0) return 0;
    var range = max + 1, m = this.next32() * range, left = m % 4294967296;
    if (left < range) {
      var threshold = (4294967295 - max) % range;
      while (left < threshold) { m = this.next32() * range; left = m % 4294967296; }
    }
    return Math.floor(m / 4294967296);
  };
  NumpyRng.prototype.choice = function (pop, size) {             // without replacement: Floyd's algorithm, then a shuffle
    if (pop > 10000) throw new Error("the numpy stream is only ported for up to 10000 populations");
    var idx = [], i, j, v;
    for (j = pop - size; j < pop; j++) {
      v = this.bounded(j);
      idx.push(idx.indexOf(v) < 0 ? v : j);
    }
    for (i = size - 1; i >= 1; i--) { j = this.bounded(i); v = idx[i]; idx[i] = idx[j]; idx[j] = v; }
    return idx;
  };

  /** The random part of the panel: a fixed half of the populations and nRandom starting states. */
  function panelDraws(n, nRandom, panelSeed) {
    var g = new NumpyRng([panelSeed, n]), out = { half: null, E: [], I: [] }, r, i, E, I;
    out.half = g.choice(n, Math.floor(n / 2)).sort(function (a, b) { return a - b; });
    for (r = 0; r < nRandom; r++) {
      E = new Float64Array(n); I = new Float64Array(n);
      for (i = 0; i < n; i++) E[i] = 0.5 * g.double();           // uniform on [0, 0.5)
      for (i = 0; i < n; i++) I[i] = 0.5 * g.double();
      out.E.push(E); out.I.push(I);
    }
    return out;
  }

  /**
   * panelStates(net, params, w) -> the six starting conditions [{ E, I, amp, targets }] (Python: panel_states).
   *   1-3: the equilibrium for these weights, then the standard pulse to all populations (targets null),
   *        a weaker one (0.3 of standard), and the standard one to a fixed half of the populations;
   *   4-6: random activity (uniform on [0, 0.5]) with a constant history, then the standard pulse.
   */
  function panelStates(net, params, w) {
    var rest = restPoint(net, params, w), d = panelDraws(net.n, 3, 12345), r;
    var states = [
      { E: rest.E, I: rest.I, amp: 1.0, targets: null },
      { E: rest.E, I: rest.I, amp: 0.3, targets: null },
      { E: rest.E, I: rest.I, amp: 1.0, targets: d.half }
    ];
    for (r = 0; r < d.E.length; r++) states.push({ E: d.E[r], I: d.I[r], amp: 1.0, targets: null });
    return states;
  }

  /** In-place radix-2 FFT (forward); re and im have a power-of-two length. */
  function fft(re, im) {
    var n = re.length, i, j, k, bit, len, half, ang, wr, wi, tr, ti, tmp;
    for (i = 1, j = 0; i < n; i++) {
      for (bit = n >> 1; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { tmp = re[i]; re[i] = re[j]; re[j] = tmp; tmp = im[i]; im[i] = im[j]; im[j] = tmp; }
    }
    for (len = 2; len <= n; len <<= 1) {
      half = len >> 1;
      for (k = 0; k < half; k++) {
        ang = -2.0 * Math.PI * k / len; wr = Math.cos(ang); wi = Math.sin(ang);
        for (i = k; i < n; i += len) {
          j = i + half;
          tr = re[j] * wr - im[j] * wi; ti = re[j] * wi + im[j] * wr;
          re[j] = re[i] - tr; im[j] = im[i] - ti;
          re[i] += tr; im[i] += ti;
        }
      }
    }
  }

  /**
   * dominantFrequency(x, fs, fmin = 3, fmax = 60): frequency (Hz) of the largest spectral peak of a
   * mean-removed, Hann-windowed trace sampled at fs, refined by parabolic interpolation of the log
   * power (Python: s2r.analysis.dominant_frequency).  NaN for a flat trace.
   */
  function dominantFrequency(x, fs, fmin, fmax) {
    if (fmin == null) fmin = 3.0;
    if (fmax == null) fmax = 60.0;
    var N = x.length, mean = 0.0, flat = true, i;
    for (i = 0; i < N; i++) mean += x[i];
    mean /= N;
    for (i = 0; i < N; i++) if (Math.abs(x[i] - mean) > 1e-8) { flat = false; break; }
    if (flat) return NaN;
    var nfft = 1;
    while (nfft < 4 * N) nfft *= 2;
    var re = new Float64Array(nfft), im = new Float64Array(nfft);
    for (i = 0; i < N; i++) re[i] = (x[i] - mean) * (N > 1 ? 0.5 + 0.5 * Math.cos(Math.PI * (2 * i + 1 - N) / (N - 1)) : 1.0);
    fft(re, im);
    var df = 1.0 / (nfft * (1.0 / fs)), last = nfft / 2, best = 0, bestP = 0.0, P, f;
    function power(j) { return re[j] * re[j] + im[j] * im[j]; }
    for (i = 0; i <= last; i++) {
      f = i * df;
      if (f >= fmin && f <= fmax) {
        P = power(i);
        if (P > bestP) { bestP = P; best = i; }
      }
    }
    var off = 0.0;
    if (best > 0 && best < last) {
      var a = Math.log(power(best - 1) + 1e-300), b = Math.log(power(best) + 1e-300), c = Math.log(power(best + 1) + 1e-300);
      if (a - 2 * b + c !== 0) off = 0.5 * (a - c) / (a - 2 * b + c);
    }
    return best * df + off * df;
  }

  function stdOf(x, from, to) {          // population standard deviation of x[from..to)
    var N = to - from, mean = 0.0, ss = 0.0, i;
    for (i = from; i < to; i++) mean += x[i];
    mean /= N;
    for (i = from; i < to; i++) ss += (x[i] - mean) * (x[i] - mean);
    return Math.sqrt(ss / N);
  }

  /**
   * availability(net, params, w, opts) -> { pRec, available, nCycles, amp, ... }   (Python: s2r.probes.availability)
   *   opts  { period: CONFIG.period, pulse: CONFIG.pulse, obsPeriods: CONFIG.obsPeriods,
   *           settlePeriods: 30, ampMin: 0.003, pops: null }
   *   pRec       fraction of the six starting states from which a sustained cycle was reached
   *   available  every start reaches a sustained cycle and at least two starts share one
   *   nCycles    number of distinct cycles among settled trials
   *   amp        per start: sd of the patch-mean E over the last 10 periods
   * and also, per start: sustained, settled (booleans), ratio (late amplitude / amplitude ten periods
   * earlier), freq (Hz, NaN if not sustained), cycleId (-1 = not settled); and common (every start
   * settled on one and the same cycle).
   *
   * The probe knows nothing of the regulator: every start has theta = 0, and a regulator left on in
   * `params` runs during the probe, as it does in Python.  To probe a circuit as it stands, freeze its
   * offsets in and switch the regulator off (DECISIONS.md, [D-as-it-stands]):
   *   availability(withTheta(net, sim.theta), Object.assign({}, sim.params, { tau_h: 0.0 }), sim.w)
   */
  function availability(net, params, w, opts) {
    opts = opts || NO_OPTS;
    var p = fillParams(params), n = net.n, dt = p.dt;
    checkRegulator(p, "availability");
    if (w == null) w = net.w0;
    var period = opts.period == null ? CONFIG.period : opts.period;
    var pulse = opts.pulse == null ? CONFIG.pulse : opts.pulse;
    var obsPeriods = opts.obsPeriods == null ? CONFIG.obsPeriods : opts.obsPeriods;
    var settlePeriods = opts.settlePeriods == null ? 30 : opts.settlePeriods;
    var ampMin = opts.ampMin == null ? 0.003 : opts.ampMin;
    var pops = opts.pops == null ? null : opts.pops;
    var states = panelStates(net, p, w), Q = states.length;
    var tSettle = settlePeriods * period, tObs = obsPeriods * period;
    var win = pyRound(10 * period / 0.001);                          // ten periods of the 1 ms record
    var sOn = pyRound(tSettle / dt), sOff = sOn + Math.max(1, pyRound(pulse.dur / dt));
    var nTotal = pyRound((tSettle + pulse.dur + tObs) / dt);
    var stride = Math.max(1, pyRound(0.001 / dt)), nRec = Math.floor(nTotal / stride);
    var amp = [], ratio = [], sustained = [], freq = [], settled = [], cycleId = [];
    var x = new Float64Array(nRec), u = new Float64Array(n);
    var q, r, i, s, end, sim, sum, prev, nSustained = 0;

    for (q = 0; q < Q; q++) {
      var st = states[q];
      sim = new Sim(net, p, { seed: 0, w: w, E: st.E, I: st.I });
      for (i = 0; i < n; i++) u[i] = st.targets === null ? st.amp * pulse.amp : 0.0;
      if (st.targets !== null) for (i = 0; i < st.targets.length; i++) u[st.targets[i]] = st.amp * pulse.amp;
      // frozen weights, no noise; the patch-mean E is recorded every `stride` steps (1 ms)
      for (r = 0, s = 0; r < nRec; r++) {
        while (s < (r + 1) * stride) {
          end = (r + 1) * stride;
          if (s < sOn && sOn < end) end = sOn;
          if (s < sOff && sOff < end) end = sOff;
          kernel(sim, end - s, false, false, null, false, (s >= sOn && s < sOff) ? u : null, 0, null, false);
          s = end;
        }
        sum = 0.0;
        if (pops === null) { for (i = 0; i < n; i++) sum += sim.E[i]; x[r] = sum / n; }
        else { for (i = 0; i < pops.length; i++) sum += sim.E[pops[i]]; x[r] = sum / pops.length; }
      }
      amp[q] = stdOf(x, Math.max(0, nRec - win), nRec);
      prev = stdOf(x, Math.max(0, nRec - 2 * win), Math.max(0, nRec - win));
      ratio[q] = amp[q] / Math.max(prev, 1e-12);
      sustained[q] = amp[q] >= ampMin && ratio[q] >= 0.9;
      freq[q] = sustained[q] ? dominantFrequency(x.subarray(Math.max(0, nRec - 3 * win)), 1000.0) : NaN;
      settled[q] = sustained[q] && Math.abs(ratio[q] - 1.0) <= 0.05;
      if (sustained[q]) nSustained++;
    }

    // census: settled trials are the same cycle if amplitude agrees within 5 % and frequency within 1 %
    var reps = [], counts = [], shared = false, allSettled = true, cidx;
    for (q = 0; q < Q; q++) {
      cycleId[q] = -1;
      if (!settled[q]) { allSettled = false; continue; }
      for (cidx = 0; cidx < reps.length; cidx++) {
        r = reps[cidx];
        if (Math.abs(amp[q] - amp[r]) <= 0.05 * amp[r] && Math.abs(freq[q] - freq[r]) <= 0.01 * freq[r]) break;
      }
      if (cidx === reps.length) { reps.push(q); counts.push(0); }
      cycleId[q] = cidx;
      if (++counts[cidx] >= 2) shared = true;
    }
    var pRec = nSustained / Q;
    return {
      pRec: pRec, available: pRec === 1.0 && shared, nCycles: reps.length, amp: amp,
      sustained: sustained, settled: settled, ratio: ratio, freq: freq, cycleId: cycleId,
      common: allSettled && reps.length === 1
    };
  }

  // ------------------------------------------------------------------------------------------

  var api = {
    PARAMS: PARAMS, CONFIG: CONFIG, makeRng: makeRng, restPoint: restPoint, withTheta: withTheta, Sim: Sim, availability: availability,
    panelStates: panelStates, dominantFrequency: dominantFrequency, DRIVE_LEN: DRIVE_LEN,
    _panelDraws: panelDraws      // for check_model: the numpy stream on its own
  };
  root.S2R = root.S2R || {};
  root.S2R.model = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
