"use strict";
var ctx = null;
var w = 56;
var h = 16;
var phase = 0;

self.onmessage = function (ev) {
  var msg = ev.data || {};
  if (msg.type === "init" && msg.canvas) {
    ctx = msg.canvas.getContext("2d");
    w = msg.canvas.width || 56;
    h = msg.canvas.height || 16;
  } else if (msg.type === "tick") {
    phase += 0.28 + (msg.boost ? 0.35 : 0);
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = msg.light ? "#1d4ed8" : "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var x = 0; x <= w; x += 3) {
        var amp = msg.boost ? 5.5 : 3.2;
        var y = h * 0.5 + Math.sin(x * 0.19 + phase) * amp * Math.sin((x / w) * Math.PI);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    self.postMessage({
      type: "stats",
      label: (msg.webgl ? "WebGL" : "2D") + " · Worker " + (msg.peers || 1) + " sessão(ões)"
    });
  }
};
