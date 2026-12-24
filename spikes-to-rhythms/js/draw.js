/* Canvas drawing shared by the site and the film: activity heat strips, spike rasters, the network
   graph and plain traces.  Everything takes a 2D context already scaled to CSS pixels. */
(function () {
  "use strict";
  var S = window.S2R, D = (S.draw = {});

  /* Heat strip: rows are populations, columns are time.  F is row-major (T x n). */
  var heatCv = null;
  D.heat = function (ctx, F, n, i0, i1, x, y, w, h, opts) {
    opts = opts || {};
    var lut = opts.lut || S.lutLight, vmax = opts.vmax || 0.42, gap = opts.gap === undefined ? 1 : opts.gap;
    var cols = Math.max(1, Math.min(i1 - i0, Math.round(w * 2)));
    if (!heatCv) heatCv = document.createElement("canvas");
    heatCv.width = cols; heatCv.height = n;
    var hc = heatCv.getContext("2d"), img = hc.createImageData(cols, n), px = img.data, span = (i1 - i0) / cols;
    for (var c = 0; c < cols; c++) {
      var a = i0 + Math.floor(c * span), b = Math.max(a + 1, i0 + Math.floor((c + 1) * span));
      for (var r = 0; r < n; r++) {
        var s = 0;
        for (var k = a; k < b; k++) s += F[k * n + r];
        var u = s / (b - a) / vmax, j = Math.max(0, Math.min(255, Math.round(u * 255))) * 3, o = (r * cols + c) * 4;
        px[o] = lut[j]; px[o + 1] = lut[j + 1]; px[o + 2] = lut[j + 2]; px[o + 3] = 255;
      }
    }
    hc.putImageData(img, 0, 0);
    var smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    var rh = h / n;
    for (var q = 0; q < n; q++) ctx.drawImage(heatCv, 0, q, cols, 1, x, y + q * rh, w, Math.max(1, rh - gap));
    ctx.imageSmoothingEnabled = smooth;
  };

  function lowerBound(t, v) {
    var lo = 0, hi = t.length;
    while (lo < hi) { var m = (lo + hi) >> 1; if (t[m] < v) lo = m + 1; else hi = m; }
    return lo;
  }
  /* Spike raster from S.raster(): one tick per spike, excitatory and inhibitory cells in their own colours. */
  D.raster = function (ctx, ras, t0, t1, x, y, w, h, opts) {
    opts = opts || {};
    var i0 = lowerBound(ras.t, t0), i1 = lowerBound(ras.t, t1), rowH = h / ras.rows, tick = opts.tick || Math.max(1, Math.min(1.6, w / 700));
    var th = opts.tickH || Math.max(1.2, rowH * (opts.fill || 0.82)), sx = w / (t1 - t0), pass, i;
    var gapPop = opts.popGap || 0;
    ctx.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    for (pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? (opts.colE || S.light.blue) : (opts.colI || S.light.orange);
      for (i = i0; i < i1; i++) {
        var r = ras.row[i], isI = r % ras.per >= ras.nE;
        if ((pass === 1) !== isI) continue;
        var pop = (r / ras.per) | 0;
        ctx.fillRect(x + (ras.t[i] - t0) * sx, y + r * rowH + pop * gapPop - (th - rowH) / 2, tick, th);
      }
    }
    ctx.globalAlpha = 1;
  };

  D.trace = function (ctx, F, n, col, i0, i1, x, y, w, h, opts) {
    opts = opts || {};
    var lo = opts.min || 0, hi = opts.max === undefined ? 0.6 : opts.max, m = i1 - i0, step = Math.max(1, Math.floor(m / (w * 2)));
    ctx.beginPath();
    for (var i = i0; i < i1; i += step) {
      var px = x + ((i - i0) / (m - 1)) * w, py = y + h - ((F[i * n + col] - lo) / (hi - lo)) * h;
      if (i === i0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = opts.color || S.light.blue; ctx.lineWidth = opts.lw || 1.5; ctx.lineJoin = "round";
    ctx.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    ctx.stroke(); ctx.globalAlpha = 1;
  };

  /* Network graph.  Populations sit on a circle (same layout as s2r/viz.py); every directed contact is
     a curved arrow whose width and darkness follow its efficacy. */
  D.nodePos = function (n, cx, cy, R) {
    var p = [];
    for (var i = 0; i < n; i++) { var a = Math.PI / 2 - (2 * Math.PI * i) / n; p.push([cx + R * Math.cos(a), cy - R * Math.sin(a)]); }
    return p;
  };
  D.network = function (ctx, net, w, cx, cy, R, opts) {
    opts = opts || {};
    var th = opts.theme || S.light, pos = D.nodePos(net.n, cx, cy, R), nodeR = opts.nodeR || Math.max(7, R * 0.13);
    var wmin = opts.wmin === undefined ? 0.4 : opts.wmin, wmax = opts.wmax || 1.5, lw0 = opts.lwMin || 0.5, lw1 = opts.lwMax || R * 0.02 + 1.0;
    var weak = opts.edgeWeak || (th === S.dark ? "#3a3a37" : "#cfcdc4"), strong = opts.edgeStrong || th.ink, k;
    var order = S.range(net.K).sort(function (a, b) { return w[a] - w[b]; });
    for (var q = 0; q < order.length; q++) {
      k = order[q];
      var a = pos[net.pre[k]], b = pos[net.post[k]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      var u = S.clamp((w[k] - wmin) / (wmax - wmin), 0, 1);
      var mx = (a[0] + b[0]) / 2 - dy * 0.18, my = (a[1] + b[1]) / 2 + dx * 0.18;        // control point (arc3, rad 0.18)
      // trim the curve at the node edges
      var ta = (nodeR + 1) / L, tb = 1 - (nodeR + 5) / L;
      var p0 = quad(a, [mx, my], b, ta), p1 = quad(a, [mx, my], b, tb), pc = quadCtl(a, [mx, my], b, ta, tb);
      var lw = lw0 + (lw1 - lw0) * u;
      ctx.strokeStyle = S.mix(weak, strong, Math.pow(u, 1.2)); ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = lw; ctx.lineCap = "round";
      if (opts.edgeAlpha !== undefined) ctx.globalAlpha = opts.edgeAlpha;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(pc[0], pc[1], p1[0], p1[1]); ctx.stroke();
      // arrowhead
      var ang = Math.atan2(p1[1] - pc[1], p1[0] - pc[0]), ah = 3.5 + lw * 1.5;
      ctx.beginPath();
      ctx.moveTo(p1[0] + Math.cos(ang) * ah * 0.75, p1[1] + Math.sin(ang) * ah * 0.75);
      ctx.lineTo(p1[0] + Math.cos(ang + 2.5) * ah * 0.7, p1[1] + Math.sin(ang + 2.5) * ah * 0.7);
      ctx.lineTo(p1[0] + Math.cos(ang - 2.5) * ah * 0.7, p1[1] + Math.sin(ang - 2.5) * ah * 0.7);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    var lut = opts.lut || (th === S.dark ? S.lutDark : S.lutLight), vmax = opts.vmax || 0.42;
    for (var i = 0; i < net.n; i++) {
      ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], nodeR, 0, 2 * Math.PI);
      ctx.fillStyle = opts.values ? S.rampColor(lut, S.clamp(opts.values[i] / vmax, 0, 1)) : th.paper;
      ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = th.ink; ctx.stroke();
      if (opts.labels) {
        var lit = opts.values && opts.values[i] / vmax > 0.55;
        ctx.fillStyle = th === S.dark ? (lit ? "#0b0b0b" : th.ink2) : (lit ? "#ffffff" : th.ink2);
        ctx.font = "500 " + Math.round(nodeR * 0.95) + "px 'Libre Franklin', system-ui, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), pos[i][0], pos[i][1] + 0.5);
      }
    }
    return pos;
  };
  function quad(a, c, b, t) {
    var s = 1 - t;
    return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]];
  }
  /* control point of the sub-curve between parameters t0 and t1 of a quadratic Bezier */
  function quadCtl(a, c, b, t0, t1) {
    function lerp(p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
    var a1 = lerp(a, c, t0), c1 = lerp(c, b, t0);
    return lerp(a1, c1, t1);
  }

  /* A small labelled time bar for canvas figures that have no axis. */
  D.timeBar = function (ctx, x, y, pxPerSec, seconds, label, th) {
    th = th || S.light;
    ctx.strokeStyle = th.ink2; ctx.lineWidth = 1.5; ctx.lineCap = "butt";
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + pxPerSec * seconds, y); ctx.stroke();
    ctx.fillStyle = th.ink2; ctx.font = "12px 'Libre Franklin', system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(label, x, y + 5);
  };

  D.text = function (ctx, str, x, y, opts) {
    opts = opts || {};
    ctx.fillStyle = opts.color || S.light.ink2;
    ctx.font = (opts.weight || "400") + " " + (opts.size || 12) + "px " + (opts.family || "'Libre Franklin', system-ui, sans-serif");
    ctx.textAlign = opts.align || "left"; ctx.textBaseline = opts.baseline || "alphabetic";
    ctx.fillText(str, x, y);
  };
})();
