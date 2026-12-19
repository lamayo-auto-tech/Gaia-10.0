/* GAIA-10.0 Home 3D Original Loader — Desktop & Mobile (no mobile-lite hijack, no runtime overlay) */
(function () {
  'use strict';
  var appScript = document.createElement('script');
  appScript.type = 'module';
  appScript.crossOrigin = 'anonymous';
  appScript.src = '/assets/index-DYuQTR4L.js';
  document.head.appendChild(appScript);

  ['/gaia-nexus.js?v=20261218c1', '/auth-app.js?v=20261218c1'].forEach(function (src) {
    var s = document.createElement('script');
    s.src = src;
    s.defer = true;
    document.head.appendChild(s);
  });
})();
