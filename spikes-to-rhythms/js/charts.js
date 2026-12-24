/* A small SVG chart helper for the explainer: line charts with intervals, horizontal bars, stacked
   bars and dot strips, each with a hover readout and a table view.  Marks are thin, grids are hairlines,
   text is always in ink (the coloured mark beside it carries identity). */
(function () {
  "use strict";
  var S = window.S2R, C = (S.chart = {}), T = S.light, svg = S.svg;
  var FONT = "'Libre Franklin', system-ui, sans-serif";

  // ---------------------------------------------------------------- tooltip
  var tip = null;
  function showTip(html, cx, cy) {
    if (!tip) { tip = S.el("div", { class: "tip", role: "status" }); document.body.appendChild(tip); }
    tip.innerHTML = html; tip.style.display = "block";
    var w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth;
    var x = cx + 14, y = cy - h - 12;
    if (x + w > vw - 8) x = cx - w - 14;
    if (x < 8) x = 8;
    if (y < 8) y = cy + 18;
    tip.style.left = x + window.scrollX + "px"; tip.style.top = y + window.scrollY + "px";
  }
  function hideTip() { if (tip) tip.style.display = "none"; }
  C.showTip = showTip; C.hideTip = hideTip;
  function sw(color, shape) {
    return '<span class="tip-sw' + (shape === "line" ? " line" : "") + '" style="background:' + color + '"></span>';
  }

  // ---------------------------------------------------------------- scales
  function scale(type, d0, d1, r0, r1) {
    if (type === "log") {
      var a = Math.log(d0), b = Math.log(d1);
      return function (v) { return r0 + ((Math.log(Math.max(v, 1e-12)) - a) / (b - a)) * (r1 - r0); };
    }
    return function (v) { return r0 + ((v - d0) / (d1 - d0)) * (r1 - r0); };
  }
  function ticksFor(d0, d1, n) {
    var span = d1 - d0, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
    if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
    var out = [], v = Math.ceil(d0 / step - 1e-9) * step;
    for (; v <= d1 + 1e-9; v += step) out.push(Math.abs(v) < 1e-12 ? 0 : +v.toPrecision(12));
    return out;
  }
  function defFmt(v) {
    if (Math.abs(v) >= 1000) return String(Math.round(v));
    return String(+v.toFixed(3)).replace("-", "\u2212");
  }

  function marker(shape, x, y, r, color) {
    var a = { fill: color, stroke: T.paper, "stroke-width": 2 };
    if (shape === "square") return svg("rect", Object.assign({ x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8, rx: 1 }, a));
    if (shape === "diamond") return svg("path", Object.assign({ d: "M" + x + "," + (y - r * 1.25) + "L" + (x + r * 1.25) + "," + y + "L" + x + "," + (y + r * 1.25) + "L" + (x - r * 1.25) + "," + y + "Z" }, a));
    if (shape === "triangle") return svg("path", Object.assign({ d: "M" + x + "," + (y - r * 1.2) + "L" + (x + r * 1.15) + "," + (y + r * 0.9) + "L" + (x - r * 1.15) + "," + (y + r * 0.9) + "Z" }, a));
    return svg("circle", Object.assign({ cx: x, cy: y, r: r }, a));
  }

  function legend(host, items) {
    var box = S.el("div", { class: "legend" });
    items.forEach(function (it) {
      var s = S.el("span", { class: "lg-sw" + (it.dash ? " dash" : "") + (it.kind === "dot" ? " dot" : "") + (it.kind === "block" ? " block" : "") });
      s.style.setProperty("--c", it.color);
      box.appendChild(S.el("span", { class: "lg-item" }, [s, S.el("span", { text: it.name })]));
    });
    host.appendChild(box);
  }
  C.legend = legend;

  /* Table view of the same numbers (every figure offers one). */
  C.table = function (host, t) {
    var det = S.el("details", { class: "tblview" }), tbl = S.el("table"), i;
    det.appendChild(S.el("summary", { text: t.summary || "Show the numbers" }));
    if (t.caption) tbl.appendChild(S.el("caption", { text: t.caption }));
    var thead = S.el("thead"), tr = S.el("tr");
    t.columns.forEach(function (c, k) { tr.appendChild(S.el("th", { text: c, scope: "col", class: k ? "num" : "" })); });
    thead.appendChild(tr); tbl.appendChild(thead);
    var tb = S.el("tbody");
    t.rows.forEach(function (row) {
      var r = S.el("tr");
      for (i = 0; i < row.length; i++) r.appendChild(S.el(i ? "td" : "th", { text: String(row[i]), class: i ? "num" : "", scope: i ? null : "row" }));
      tb.appendChild(r);
    });
    tbl.appendChild(tb);
    det.appendChild(S.el("div", { class: "tblwrap" }, [tbl]));
    host.appendChild(det);
  };

  // ---------------------------------------------------------------- row labels
  var mctx = null;
  function textW(str, size) {
    if (!mctx) mctx = document.createElement("canvas").getContext("2d");
    mctx.font = "400 " + size + "px " + FONT;
    return mctx.measureText(str).width;
  }
  function wrap(text, maxW, size) {
    var words = String(text).replace(/\n/g, " ").split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (cur && textW(t, size) > maxW) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  /* Row labels sit beside the marks when there is room and above them when there is not (phones). */
  function labelLayout(labels, W, wanted, rw, size) {          // [D-ex-narrow]
    var need = 0;
    labels.forEach(function (lb) { String(lb).split("\n").forEach(function (ln) { need = Math.max(need, textW(ln, size) + 16); }); });
    var lw = Math.max(wanted, Math.ceil(need));
    return W < 460 || W - lw - rw < 150 ? { stacked: true, lw: 0 } : { stacked: false, lw: lw };
  }

  function mount(host, render) {
    var plot = S.el("div", { class: "plot" });
    host.appendChild(plot);
    var last = 0;
    function go() {
      var w = Math.floor(plot.clientWidth);
      if (w < 40 || w === last) return;
      last = w; plot.innerHTML = ""; render(plot, w);
    }
    go();
    if (window.ResizeObserver) new ResizeObserver(go).observe(plot); else window.addEventListener("resize", go);
    return plot;
  }

  // ---------------------------------------------------------------- line / interval chart
  C.xy = function (host, spec) {
    host.classList.add("chart");
    var named = spec.series.filter(function (s) { return !s.faint && s.legend !== false; });
    if (spec.legend !== false && (named.length >= 2 || spec.legendItems)) {
      legend(host, spec.legendItems || named.map(function (s) { return { name: s.name, color: s.color, dash: !!s.dash }; }));
    }
    mount(host, function (plot, W) {
      var H = spec.height || 280, m = Object.assign({ l: 46, r: 18, t: spec.y.label ? 26 : 12, b: spec.x.label ? 46 : 28 }, spec.margin || {});
      var narrow = W < 460;
      if (narrow && spec.marginNarrow) m = Object.assign(m, spec.marginNarrow);
      var pw = W - m.l - m.r, xs = spec.x, ys = spec.y;
      var X = scale(xs.type === "log" ? "log" : "lin", xs.domain[0], xs.domain[1], m.l, m.l + pw);
      var xt = xs.ticks || ticksFor(xs.domain[0], xs.domain[1], narrow ? 4 : 6), yt = ys.ticks || ticksFor(ys.domain[0], ys.domain[1], 4);
      var xf = xs.fmt || defFmt, yf = ys.fmt || defFmt;
      // x tick labels that would run into each other go on two rows, every second one lower
      var xl = xt.map(function (v, i) { return xs.tickLabels ? xs.tickLabels[i] : xf(v); }), stagger = false, i0;
      for (i0 = 1; i0 < xt.length; i0++) if (X(xt[i0 - 1]) + textW(xl[i0 - 1], 12) / 2 + 6 > X(xt[i0]) - textW(xl[i0], 12) / 2) stagger = true;
      if (stagger) { H += 14; m.b += 14; }
      var ph = H - m.t - m.b;
      var Y = scale(ys.type === "log" ? "log" : "lin", ys.domain[0], ys.domain[1], m.t + ph, m.t);
      var root = svg("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": spec.aria || "" });
      var g = svg("g", { "font-family": FONT, "font-size": 12, fill: T.ink2 });
      root.appendChild(g);
      // bands (shaded spans of the x axis)
      (spec.bands || []).forEach(function (b) {
        var x0 = X(Math.max(b.x0, xs.domain[0])), x1 = X(Math.min(b.x1, xs.domain[1]));
        g.appendChild(svg("rect", { x: x0, y: m.t, width: Math.max(1, x1 - x0), height: ph, fill: b.color || T.wash }));
        if (b.label) g.appendChild(svg("text", { x: b.align === "start" ? x0 + 5 : (x0 + x1) / 2, y: m.t + 13, "text-anchor": b.align === "start" ? "start" : "middle", "font-size": 11.5, text: b.label }));
      });
      // grid and axes
      yt.forEach(function (v) {
        var y = Math.round(Y(v)) + 0.5;
        g.appendChild(svg("line", { x1: m.l, x2: m.l + pw, y1: y, y2: y, stroke: v === ys.domain[0] ? T.axis : T.grid, "stroke-width": 1 }));
        g.appendChild(svg("text", { x: m.l - 8, y: y + 4, "text-anchor": "end", text: yf(v) }));
      });
      xt.forEach(function (v, i) {
        var x = Math.round(X(v)) + 0.5, low = stagger && i % 2 ? 14 : 0;
        g.appendChild(svg("line", { x1: x, x2: x, y1: m.t + ph, y2: m.t + ph + 4 + low, stroke: T.axis, "stroke-width": 1 }));
        g.appendChild(svg("text", { x: x, y: m.t + ph + 18 + low, "text-anchor": "middle", text: xl[i] }));
      });
      if (ys.label) g.appendChild(svg("text", { x: 0, y: 12, "text-anchor": "start", fill: T.ink2, text: ys.label }));
      if (xs.label) g.appendChild(svg("text", { x: m.l + pw / 2, y: H - 6, "text-anchor": "middle", text: xs.label }));
      // reference lines: dashed, named, with their number
      (spec.refs || []).forEach(function (rf) {
        var rlab = narrow && rf.labelNarrow ? rf.labelNarrow : rf.label;
        if (rf.y !== undefined) {
          var y = Math.round(Y(rf.y)) + 0.5;
          g.appendChild(svg("line", { x1: m.l, x2: m.l + pw, y1: y, y2: y, stroke: T.muted, "stroke-width": 1, "stroke-dasharray": "4 3" }));
          if (rlab) g.appendChild(svg("text", { x: rf.align === "end" ? m.l + pw - 4 : m.l + 5, y: y + (rf.below ? 14 : -5), "text-anchor": rf.align === "end" ? "end" : "start", "font-size": 11.5, text: rlab, "paint-order": "stroke", stroke: T.paper, "stroke-width": 3 }));
        } else {
          var x = Math.round(X(rf.x)) + 0.5;
          g.appendChild(svg("line", { x1: x, x2: x, y1: m.t, y2: m.t + ph, stroke: T.muted, "stroke-width": 1, "stroke-dasharray": "4 3" }));
          if (rlab) g.appendChild(svg("text", { x: x + (rf.align === "end" ? -5 : 5), y: m.t + (rf.dy || 12), "text-anchor": rf.align === "end" ? "end" : "start", "font-size": 11.5, text: rlab, "paint-order": "stroke", stroke: T.paper, "stroke-width": 3 }));
        }
      });
      // series
      var clipId = "clip" + Math.random().toString(36).slice(2);
      root.appendChild(svg("defs", {}, [svg("clipPath", { id: clipId }, [svg("rect", { x: m.l, y: m.t - 2, width: pw, height: ph + 4 })])]));
      var layer = svg("g", { "clip-path": "url(#" + clipId + ")" }), top = svg("g", {});
      g.appendChild(layer); g.appendChild(top);
      function path(s, ya) {
        var d = "", pen = false, i, px, py, prev;
        for (i = 0; i < s.x.length; i++) {
          if (ya[i] === null || ya[i] === undefined || s.x[i] === null) { pen = false; continue; }
          px = X(s.x[i]); py = Y(ya[i]);
          if (!pen) d += "M" + px.toFixed(1) + "," + py.toFixed(1);
          else d += (s.step ? "H" + px.toFixed(1) + "V" + py.toFixed(1) : "L" + px.toFixed(1) + "," + py.toFixed(1));
          pen = true; prev = py;
        }
        return d;
      }
      spec.series.forEach(function (s) {
        if (s.lo && s.hi) {
          var d = "", i, n = s.x.length;
          for (i = 0; i < n; i++) d += (i ? "L" : "M") + X(s.x[i]).toFixed(1) + "," + Y(s.hi[i]).toFixed(1);
          for (i = n - 1; i >= 0; i--) d += "L" + X(s.x[i]).toFixed(1) + "," + Y(s.lo[i]).toFixed(1);
          layer.appendChild(svg("path", { d: d + "Z", fill: s.color, opacity: 0.14 }));
        }
      });
      spec.series.forEach(function (s) {
        if (s.col) {                                             // columns: thin, rounded at the data end, anchored to the baseline
          var bw = Math.abs(X(s.x[1]) - X(s.x[0])) * 0.7, yb = Y(ys.domain[0]);
          s.x.forEach(function (v, i) {
            if (!s.y[i]) return;
            var x0 = X(v) - bw / 2, x1 = X(v) + bw / 2, y0 = Y(s.y[i]), rr = Math.min(4, bw / 2, (yb - y0) / 2);
            layer.appendChild(svg("path", { d: "M" + x0 + "," + yb + "V" + (y0 + rr) + "Q" + x0 + "," + y0 + " " + (x0 + rr) + "," + y0 + "H" + (x1 - rr) + "Q" + x1 + "," + y0 + " " + x1 + "," + (y0 + rr) + "V" + yb + "Z", fill: s.color }));
          });
          return;
        }
        if (s.lw === 0 || s.points) return;
        layer.appendChild(svg("path", { d: path(s, s.y), fill: "none", stroke: s.color, "stroke-width": s.lw || (s.faint ? 1 : 2), opacity: s.opacity || (s.faint ? 0.45 : 1),
          "stroke-dasharray": s.dash || null, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      });
      spec.series.forEach(function (s) {
        if (s.markers) for (var i = 0; i < s.x.length; i++) if (s.y[i] !== null && s.y[i] !== undefined) top.appendChild(marker(s.shape, X(s.x[i]), Y(s.y[i]), 4, s.color));
        if (s.points) for (var j = 0; j < s.x.length; j++) if (s.y[j] !== null && s.y[j] !== undefined) layer.appendChild(svg("circle", { cx: X(s.x[j]).toFixed(1), cy: Y(s.y[j]).toFixed(1), r: s.pointR || 2.4, fill: s.color, "fill-opacity": s.pointOpacity || 0.5 }));
        if (s.endLabel && !narrow) {
          var k = s.x.length - 1;
          while (k > 0 && (s.y[k] === null || s.y[k] === undefined)) k--;
          var at = s.endAt === undefined ? k : s.endAt;
          top.appendChild(svg("text", { x: X(s.x[at]) + (s.endDx === undefined ? 8 : s.endDx), y: Y(s.y[at]) + (s.endDy === undefined ? 4 : s.endDy), "text-anchor": s.endAnchor || "start", fill: T.ink, "font-size": 12,
            text: s.endLabel, "paint-order": "stroke", stroke: T.paper, "stroke-width": 3 }));
        }
      });
      (spec.notes || []).forEach(function (nt) {
        if (narrow && nt.hideNarrow) return;
        top.appendChild(svg("text", { x: X(nt.x) + (nt.dx || 0), y: Y(nt.y) + (nt.dy || 0), "text-anchor": nt.anchor || "start", fill: T.ink2, "font-size": 11.5, text: nt.text,
          "paint-order": "stroke", stroke: T.paper, "stroke-width": 3 }));
      });
      // hover layer: crosshair snapping to the nearest x among the named series
      if (spec.hover !== false) {
        var hov = spec.series.filter(function (s) { return !s.faint || s.hover; }), cross = svg("line", { y1: m.t, y2: m.t + ph, stroke: T.ink2, "stroke-width": 1, visibility: "hidden" });
        var dots = svg("g", {}), xsAll = [];
        hov.forEach(function (s) { s.x.forEach(function (v) { if (v !== null && xsAll.indexOf(v) < 0) xsAll.push(v); }); });
        g.appendChild(cross); g.appendChild(dots);
        var hit = svg("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent", style: "touch-action:pan-y" });
        g.appendChild(hit);
        var hl = svg("path", { fill: "none", "stroke-width": 2.5, "stroke-linejoin": "round", visibility: "hidden" });
        layer.appendChild(hl);
        var nearest = function (ev) {                            // many lines: pick the single nearest one
          var rc = root.getBoundingClientRect(), px = ev.clientX - rc.left, py = ev.clientY - rc.top, bs = null, bi = -1, bd = 1e12;
          hov.forEach(function (s) {
            for (var i = 0; i < s.x.length; i++) {
              if (s.y[i] === null || s.y[i] === undefined) continue;
              var dx = X(s.x[i]) - px, dy = Y(s.y[i]) - py, d = dx * dx + dy * dy;
              if (d < bd) { bd = d; bs = s; bi = i; }
            }
          });
          if (!bs) return;
          hl.setAttribute("d", path(bs, bs.y)); hl.setAttribute("stroke", bs.hlColor || bs.color); hl.setAttribute("visibility", "visible");
          dots.innerHTML = "";
          dots.appendChild(svg("circle", { cx: X(bs.x[bi]), cy: Y(bs.y[bi]), r: 4.5, fill: bs.hlColor || bs.color, stroke: T.paper, "stroke-width": 2 }));
          showTip('<div class="tip-h">' + bs.name + '</div><div class="tip-r">' + sw(bs.hlColor || bs.color, "line") + "<span>" + (xs.hoverFmt ? xs.hoverFmt(bs.x[bi]) : xf(bs.x[bi])) + "</span><b>" + (spec.hoverFmt || yf)(bs.y[bi]) + "</b></div>", ev.clientX, ev.clientY);
        };
        var move = spec.hover === "nearest" ? nearest : function (ev) {
          var rc = root.getBoundingClientRect(), px = ev.clientX - rc.left, best = null, bd = 1e9;
          xsAll.forEach(function (v) { var d = Math.abs(X(v) - px); if (d < bd) { bd = d; best = v; } });
          if (best === null) return;
          var x = X(best), html = '<div class="tip-h">' + (xs.hoverFmt ? xs.hoverFmt(best) : (xs.label ? xs.label + ": " : "") + xf(best)) + "</div>";
          cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
          dots.innerHTML = "";
          hov.forEach(function (s) {
            var i = s.x.indexOf(best);
            if (i < 0 || s.y[i] === null || s.y[i] === undefined) return;
            dots.appendChild(svg("circle", { cx: x, cy: Y(s.y[i]), r: 4.5, fill: s.color, stroke: T.paper, "stroke-width": 2 }));
            var val = (spec.hoverFmt || yf)(s.y[i]);
            if (s.lo && s.hi) val += ' <span class="tip-ci">(' + (spec.hoverFmt || yf)(s.lo[i]) + " to " + (spec.hoverFmt || yf)(s.hi[i]) + ")</span>";
            html += '<div class="tip-r">' + sw(s.color, "line") + "<span>" + s.name + "</span><b>" + val + "</b></div>";
          });
          showTip(html, ev.clientX, ev.clientY);
        };
        hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
        hit.addEventListener("pointerleave", function () { cross.setAttribute("visibility", "hidden"); hl.setAttribute("visibility", "hidden"); dots.innerHTML = ""; hideTip(); });
      }
      plot.appendChild(root);
    });
    if (spec.table !== false) {
      var tb = spec.table || {}, cols, rows;
      if (tb.columns) { cols = tb.columns; rows = tb.rows; }
      else {
        var ss = spec.series.filter(function (s) { return !s.faint; }), base = ss[0], xf2 = spec.x.fmt || defFmt, yf2 = spec.hoverFmt || spec.y.fmt || defFmt;
        cols = [spec.x.label || "x"].concat(ss.map(function (s) { return s.name; }));
        rows = base.x.map(function (v, i) {
          return [spec.x.tickLabels ? spec.x.tickLabels[i] : xf2(v)].concat(ss.map(function (s) { var j = s.x.indexOf(v); return j < 0 || s.y[j] === null ? "" : yf2(s.y[j]); }));
        });
        if (tb.every) rows = rows.filter(function (_, i) { return i % tb.every === 0; });
      }
      C.table(host, { columns: cols, rows: rows, caption: tb.caption, summary: tb.summary });
    }
  };

  // ---------------------------------------------------------------- horizontal bars
  C.bars = function (host, spec) {
    host.classList.add("chart");
    mount(host, function (plot, W) {
      var bh = spec.barH || 16, gap = spec.gap || 14, top = spec.axis === false ? 6 : 8, rw = spec.valueW || 78, FS = 12.5, LH = 15;
      var lay = labelLayout(spec.items.map(function (it) { return it.label; }), W, spec.labelW || 220, rw, FS), lw = lay.lw, pw = W - lw - rw;
      var yc = top, rows = spec.items.map(function (it) {             // where each label and bar goes
        var r = { lines: lay.stacked ? wrap(it.label, W - 4, FS) : String(it.label).split("\n") };
        if (lay.stacked) { r.ly = yc + 11; r.y = yc + r.lines.length * LH + 3; } else r.y = yc;
        yc = r.y + bh + gap;
        return r;
      });
      var H = yc + (spec.axis === false ? 0 : 26);
      var d0 = spec.domain ? spec.domain[0] : 0, d1 = spec.domain ? spec.domain[1] : 1, X = scale("lin", d0, d1, lw, lw + pw), fmt = spec.fmt || defFmt;
      var root = svg("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": spec.aria || "" });
      var g = svg("g", { "font-family": FONT, "font-size": 12.5, fill: T.ink2 }); root.appendChild(g);
      if (spec.axis !== false) (spec.ticks || ticksFor(d0, d1, 4)).forEach(function (v) {
        var x = Math.round(X(v)) + 0.5;
        g.appendChild(svg("line", { x1: x, x2: x, y1: top - 4, y2: H - 24, stroke: v === d0 ? T.axis : T.grid, "stroke-width": 1 }));
        g.appendChild(svg("text", { x: x < 14 ? 0 : x, y: H - 8, "text-anchor": x < 14 ? "start" : "middle", "font-size": 12, text: (spec.tickFmt || fmt)(v) }));
      });
      spec.items.forEach(function (it, i) {
        var R = rows[i], y = R.y, lines = R.lines, x1 = X(it.value), wbar = Math.max(it.value > d0 ? 3 : 0, x1 - X(d0)), r = Math.min(4, wbar / 2);
        lines.forEach(function (ln, k) {
          if (lay.stacked) g.appendChild(svg("text", { x: 0, y: R.ly + k * LH, "text-anchor": "start", fill: T.ink, text: ln, "paint-order": "stroke", stroke: T.paper, "stroke-width": 4 }));
          else g.appendChild(svg("text", { x: lw - 10, y: y + bh / 2 + 4 + (k - (lines.length - 1) / 2) * 14, "text-anchor": "end", fill: T.ink, text: ln }));
        });
        var bar = svg("path", { d: "M" + X(d0) + "," + y + "h" + (wbar - r) + "a" + r + "," + r + " 0 0 1 " + r + "," + r + "v" + (bh - 2 * r) + "a" + r + "," + r + " 0 0 1 -" + r + "," + r + "h-" + (wbar - r) + "Z", fill: it.color || T.blue });
        g.appendChild(bar);
        g.appendChild(svg("text", { x: X(d0) + wbar + 8, y: y + bh / 2 + 4, fill: T.ink, "font-weight": 600, text: it.valueLabel || fmt(it.value) }));
        var hy = lay.stacked ? R.ly - 12 : y - gap / 2, hit = svg("rect", { x: 0, y: hy, width: W, height: y + bh + gap / 2 - hy, fill: "transparent" });
        hit.addEventListener("pointermove", function (ev) {
          showTip('<div class="tip-h">' + String(it.label).replace("\n", " ") + '</div><div class="tip-r">' + sw(it.color || T.blue) + "<span>" + (spec.valueName || "value") + "</span><b>" + (it.tip || it.valueLabel || fmt(it.value)) + "</b></div>", ev.clientX, ev.clientY);
        });
        hit.addEventListener("pointerleave", hideTip);
        g.appendChild(hit);
      });
      plot.appendChild(root);
    });
    if (spec.table !== false) C.table(host, spec.table || { columns: [spec.itemName || "condition", spec.valueName || "value"], rows: spec.items.map(function (it) { return [String(it.label).replace("\n", " "), it.tip || it.valueLabel || (spec.fmt || defFmt)(it.value)]; }) });
  };

  // ---------------------------------------------------------------- stacked horizontal bars (shares of a whole)
  /* rows: [{ label, values: [...] }], parts: [{ name, color, ink }] in the order of the values.  Segments are
     separated by a 2 px gap and carry their percentage where it fits; the legend names the parts. */
  C.stack = function (host, spec) {
    host.classList.add("chart");
    legend(host, spec.parts.map(function (p) { return { name: p.name, color: p.color, kind: "block" }; }));
    mount(host, function (plot, W) {
      var bh = spec.barH || 20, gap = spec.gap || 15, top = 6, FS = 12.5, LH = 15, pct = spec.fmt || function (v) { return Math.round(v * 100) + "%"; };
      var lay = labelLayout(spec.rows.map(function (r) { return r.label; }), W, spec.labelW || 220, 6, FS), lw = lay.lw, pw = W - lw - 2;
      var yc = top, rows = spec.rows.map(function (row) {
        var r = { lines: lay.stacked ? wrap(row.label, W - 4, FS) : String(row.label).split("\n") };
        if (lay.stacked) { r.ly = yc + 11; r.y = yc + r.lines.length * LH + 3; } else r.y = yc;
        yc = r.y + bh + gap;
        return r;
      });
      var H = yc - gap + 6, root = svg("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": spec.aria || "" });
      var g = svg("g", { "font-family": FONT, "font-size": FS, fill: T.ink2 }); root.appendChild(g);
      spec.rows.forEach(function (row, i) {
        var R = rows[i], y = R.y, x = lw, tot = 0;
        R.lines.forEach(function (ln, k) {
          if (lay.stacked) g.appendChild(svg("text", { x: 0, y: R.ly + k * LH, "text-anchor": "start", fill: T.ink, text: ln }));
          else g.appendChild(svg("text", { x: lw - 10, y: y + bh / 2 + 4 + (k - (R.lines.length - 1) / 2) * 14, "text-anchor": "end", fill: T.ink, text: ln }));
        });
        row.values.forEach(function (v) { tot += v; });
        row.values.forEach(function (v, k) {
          if (!(v > 0)) return;
          var p = spec.parts[k], wseg = (v / tot) * pw, rect = svg("rect", { x: x + 1, y: y, width: Math.max(1, wseg - 2), height: bh, rx: 3, fill: p.color });
          g.appendChild(rect);
          if (wseg > 38) g.appendChild(svg("text", { x: x + wseg / 2, y: y + bh / 2 + 4, "text-anchor": "middle", fill: p.ink || "#ffffff", "font-weight": 600, "font-size": 12, text: pct(v), "pointer-events": "none" }));
          rect.addEventListener("pointermove", function (ev) {
            showTip('<div class="tip-h">' + String(row.label).replace("\n", " ") + '</div><div class="tip-r">' + sw(p.color) + "<span>" + p.name + "</span><b>" + pct(v) + "</b></div>", ev.clientX, ev.clientY);
          });
          rect.addEventListener("pointerleave", hideTip);
          x += wseg;
        });
      });
      plot.appendChild(root);
    });
    if (spec.table !== false) C.table(host, spec.table || { columns: [spec.itemName || "condition"].concat(spec.parts.map(function (p) { return p.name; })),
      rows: spec.rows.map(function (row) { return [String(row.label).replace("\n", " ")].concat(row.values.map(function (v) { return (spec.fmt || function (q) { return Math.round(q * 100) + "%"; })(v); })); }) });
  };

  // ---------------------------------------------------------------- dot strips (one dot per network)
  C.strip = function (host, spec) {
    host.classList.add("chart");
    mount(host, function (plot, W) {
      var rw = 64, rowH = spec.rowH || 36, top = 10, FS = 12.5, LH = 15;
      var lay = labelLayout(spec.rows.map(function (row) { return row.label; }), W, spec.labelW || 200, rw, FS), lw = lay.stacked ? 6 : lay.lw, pw = W - lw - rw;
      var yc = top, rws = spec.rows.map(function (row) {              // where each label and row of dots goes
        var r = { lines: lay.stacked ? wrap(row.label, W - 4, FS) : String(row.label).split("\n") };
        if (lay.stacked) { r.ly = yc + 12; yc += r.lines.length * LH + 2; }
        r.y = yc + rowH / 2; yc += rowH;
        return r;
      });
      var H = yc + 44, xs = spec.x, X = scale(xs.type === "log" ? "log" : "lin", xs.domain[0], xs.domain[1], lw, lw + pw), fmt = xs.fmt || defFmt;
      var root = svg("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": spec.aria || "" });
      var g = svg("g", { "font-family": FONT, "font-size": 12.5, fill: T.ink2 }); root.appendChild(g);
      (xs.ticks || ticksFor(xs.domain[0], xs.domain[1], 5)).forEach(function (v) {
        var x = Math.round(X(v)) + 0.5;
        g.appendChild(svg("line", { x1: x, x2: x, y1: top, y2: H - 40, stroke: T.grid, "stroke-width": 1 }));
        g.appendChild(svg("text", { x: x < 14 ? 0 : x, y: H - 24, "text-anchor": x < 14 ? "start" : "middle", "font-size": 12, text: fmt(v) }));
      });
      if (xs.label) g.appendChild(svg("text", { x: lw + pw / 2, y: H - 5, "text-anchor": "middle", "font-size": 12, text: xs.label }));
      (spec.refs || []).forEach(function (rf) {
        var x = Math.round(X(rf.x)) + 0.5;
        g.appendChild(svg("line", { x1: x, x2: x, y1: top - 4, y2: H - 40, stroke: T.muted, "stroke-width": 1, "stroke-dasharray": "4 3" }));
      });
      var rg = S.rng(7);
      spec.rows.forEach(function (row, i) {
        var R = rws[i], y = R.y, lines = R.lines;
        lines.forEach(function (ln, k) {
          if (lay.stacked) g.appendChild(svg("text", { x: 0, y: R.ly + k * LH, "text-anchor": "start", fill: T.ink, text: ln, "paint-order": "stroke", stroke: T.paper, "stroke-width": 4 }));
          else g.appendChild(svg("text", { x: lw - 12, y: y + 4 + (k - (lines.length - 1) / 2) * 14, "text-anchor": "end", fill: T.ink, text: ln }));
        });
        row.values.forEach(function (v, k) {
          if (v === null) return;
          var c = svg("circle", { cx: X(S.clamp(v, xs.domain[0], xs.domain[1])), cy: y + (rg.uniform() - 0.5) * (rowH - 18), r: 4, fill: row.color, "fill-opacity": 0.55, stroke: T.paper, "stroke-width": 1 });
          c.addEventListener("pointermove", function (ev) {
            showTip('<div class="tip-h">' + String(row.label).replace("\n", " ") + '</div><div class="tip-r">' + sw(row.color) + "<span>" + (spec.unitName || "network") + " " + (spec.ids ? spec.ids[k] : k + 1) + "</span><b>" + (row.fmt || fmt)(v) + "</b></div>", ev.clientX, ev.clientY);
          });
          c.addEventListener("pointerleave", hideTip);
          g.appendChild(c);
        });
        var mx = Math.round(X(row.mean)) + 0.5;
        g.appendChild(svg("line", { x1: mx, x2: mx, y1: y - rowH / 2 + 5, y2: y + rowH / 2 - 5, stroke: T.ink, "stroke-width": 2 }));
        g.appendChild(svg("text", { x: lw + pw + 10, y: y + 4, fill: T.ink, "font-weight": 600, text: (row.fmt || fmt)(row.mean) }));
      });
      plot.appendChild(root);
    });
    if (spec.table !== false) C.table(host, spec.table || { columns: ["quantity", "mean", "lowest", "highest"], rows: spec.rows.map(function (row) {
      var f = row.fmt || spec.x.fmt || defFmt, v = row.values.filter(function (q) { return q !== null; });
      return [String(row.label).replace("\n", " "), f(row.mean), f(Math.min.apply(null, v)), f(Math.max.apply(null, v))];
    }) });
  };
})();
