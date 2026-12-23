/* Contador proprio Gaia - beacon invisivel (2026-12-23, ordem do David).
   Sem cookie, sem terceiros, sem armazenamento local, sem IP.
   Envia 1 hit por carregamento: pagina, origem/campanha (utm/referrer),
   idioma, dispositivo e fingerprint hash (UA+tela+fuso) para visitante
   unico aproximado do dia. Nao altera aparencia nem comportamento. */
(function () {
  "use strict";
  if (window.__gaiaTrafficBeaconSent) return;
  window.__gaiaTrafficBeaconSent = 1;
  try {
    var TRACKED = { "/": 1, "/pandora-one": 1, "/pandora-one/": 1,
      "/cadastro.html": 1, "/cliente.html": 1, "/termos.html": 1,
      "/privacidade.html": 1 };
    var path = location.pathname;
    if (!TRACKED[path]) return;
    var q = new URLSearchParams(location.search);
    var ua = navigator.userAgent || "";
    var seed = [ua, navigator.language || "", screen.width + "x" + screen.height,
      (Intl.DateTimeFormat().resolvedOptions().timeZone || ""),
      navigator.platform || "", navigator.hardwareConcurrency || ""].join("|");
    function send(fp) {
      var payload = {
        path: path === "/pandora-one/" ? "/pandora-one" : path,
        ua: ua.slice(0, 512),
        referrer: (document.referrer || "").slice(0, 512),
        utm_source: (q.get("utm_source") || "").slice(0, 60),
        utm_campaign: (q.get("utm_campaign") || "").slice(0, 60),
        campaign: (q.get("utm_campaign") || "").slice(0, 60),
        lang: q.get("lang") === "en" ? "en" : "pt",
        device: /mobi|android|iphone|ipad/i.test(ua) ? "mobile" : "desktop",
        beacon: { fingerprint: fp, webdriver: !!navigator.webdriver }
      };
      fetch("/api/public/traffic-beacon", {
        method: "POST", keepalive: true, credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch(function () {});
    }
    if (crypto && crypto.subtle && crypto.subtle.digest) {
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed))
        .then(function (buf) {
          var hex = Array.from(new Uint8Array(buf)).map(function (b) {
            return b.toString(16).padStart(2, "0");
          }).join("");
          send(hex);
        }).catch(function () { send(""); });
    } else {
      var h = 0;
      for (var i = 0; i < seed.length; i++) h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
      send("h" + (h >>> 0).toString(16));
    }
  } catch (e) { /* contador nunca quebra a pagina */ }
})();
