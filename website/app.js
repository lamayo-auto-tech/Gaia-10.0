'use strict';
(() => {
  const toggle = document.getElementById('menu-toggle');
  const nav = document.getElementById('menu-links');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.setAttribute('aria-label', expanded ? 'Abrir menu' : 'Fechar menu');
      nav.classList.toggle('is-open', !expanded);
    });
    for (const link of nav.querySelectorAll('a')) {
      link.addEventListener('click', () => {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Abrir menu');
      });
    }
  }

  // Only publish a genuine Windows installer from a versioned public HTTPS
  // artifact URL after the release manifest and checksum are verified.
  const directDownload = document.getElementById('gaia-direct-download');
  if (directDownload) {
    const disabled = () => {
      directDownload.removeAttribute('href');
      directDownload.setAttribute('aria-disabled', 'true');
    };
    disabled();
    fetch('release.json', {cache:'no-store'})
      .then(response => {
        if (!response.ok) throw new Error('release-unavailable');
        return response.json();
      })
      .then(release => {
        if (release.publicDownloadAvailable !== true ||
            release.signed !== true ||
            release.windowsExecutionValidated !== true ||
            release.publisherApprovalPending !== false ||
            !/^[a-f0-9]{64}$/i.test(release.sha256 ?? '') ||
            typeof release.downloadUrl !== 'string' ||
            !/^gaia-[a-zA-Z0-9._-]+-windows-x64\.exe$/.test(release.artifact ?? ''))
          return;
        let url;
        try { url = new URL(release.downloadUrl); } catch { return; }
        if (url.protocol !== 'https:' || url.username || url.password ||
            url.hash || url.search ||
            url.hostname === 'github.com' ||
            url.hostname.endsWith('.github.com') ||
            !url.pathname.endsWith('/' + release.artifact))
          return;
        directDownload.href = url.href;
        directDownload.hidden = false;
        directDownload.removeAttribute('aria-hidden');
        directDownload.removeAttribute('tabindex');
        directDownload.setAttribute('aria-disabled','false');
        directDownload.removeAttribute('style');
        directDownload.removeAttribute('aria-label');
        directDownload.textContent = 'Baixar GAIA Windows (.exe) ↗';
      })
      .catch(disabled);
  }

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
