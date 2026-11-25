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

  // A permanent public download entrypoint, independent of installer version.
  // Never expose a stale or blocked Render URL to visitors.
  const customerLink = document.getElementById('gaia-latest-exe');
  const candidateLink = document.getElementById('gaia-candidate-exe');
  const customerMessage = document.getElementById('gaia-download-message');
  if (customerLink && customerMessage) {
    const unavailable = () => {
      customerLink.hidden = true;
      customerLink.removeAttribute('href');
      if (candidateLink) {
        candidateLink.hidden = true;
        candidateLink.removeAttribute('href');
      }
      customerMessage.textContent =
        'O download está temporariamente indisponível. Nosso atendimento pode orientar você.';
    };
    unavailable();
    fetch('download-channel.json', { cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('download-channel-unavailable');
        return response.json();
      })
      .then(channel => {
        // An unsigned, no-payments Candidate is a separate download tier.
        // It NEVER satisfies the commercial release gate below.
        const trial = channel.candidate;
        if (channel.schema === 'gaia.public.download-channel.v1' &&
            candidateLink && trial && trial.available === true &&
            trial.channel === 'evaluation' &&
            trial.version === channel.latestVersion &&
            trial.publicDownloadVerified === true &&
            trial.signed === false &&
            trial.windowsExecutionValidated === false &&
            trial.paymentUseAllowed === false &&
            Number.isSafeInteger(trial.sizeBytes) &&
            trial.sizeBytes > 50 * 1024 * 1024 &&
            /^[a-f0-9]{64}$/i.test(trial.sha256 ?? '') &&
            /^[a-f0-9]{40}$/i.test(trial.sourceCommit ?? '') &&
            /^gaia-\d+\.\d+\.\d+-candidate-[a-f0-9]{12}-windows-x64\.exe$/.test(trial.artifact ?? '') &&
            trial.artifact.includes(trial.sourceCommit.slice(0, 12)) &&
            typeof trial.downloadUrl === 'string') {
          let url;
          try { url = new URL(trial.downloadUrl); } catch { url = undefined; }
          if (url &&
              url.protocol === 'https:' &&
              !url.username && !url.password && !url.hash &&
              (url.search === '' || url.search === '?download=1') &&
              url.hostname.endsWith('.public.blob.vercel-storage.com') &&
              url.pathname.endsWith('/' + trial.artifact)) {
            candidateLink.href = url.href;
            candidateLink.hidden = false;
            candidateLink.textContent = 'Baixar GAIA ' + trial.version + ' (.exe) ↓';
            customerMessage.textContent =
              'GAIA ' + trial.version + ' disponível para avaliação. Sem assinatura digital, pagamentos desabilitados e ainda sem teste nativo no Windows.';
          }
        }
        if (channel.schema !== 'gaia.public.download-channel.v1' ||
            channel.downloadAvailable !== true ||
            channel.publisherApproved !== true ||
            channel.windowsExecutionValidated !== true ||
            channel.signed !== true ||
            !/^\d+\.\d+\.\d+$/.test(channel.latestVersion ?? '') ||
            !/^[a-f0-9]{64}$/i.test(channel.sha256 ?? '') ||
            typeof channel.downloadUrl !== 'string' ||
            !/^gaia-[a-zA-Z0-9._-]+-windows-x64\.exe$/.test(channel.artifact ?? ''))
          return;
        let url;
        try { url = new URL(channel.downloadUrl); } catch { return; }
        if (url.protocol !== 'https:' || url.username || url.password ||
            url.search || url.hash || url.hostname === 'github.com' ||
            url.hostname.endsWith('.github.com') ||
            !url.pathname.endsWith('/' + channel.artifact)) return;
        customerLink.href = url.href;
        customerLink.hidden = false;
        customerLink.rel = 'noopener noreferrer';
        customerLink.textContent = 'Baixar GAIA ' + channel.latestVersion + ' para Windows ↓';
        customerMessage.textContent = 'Download disponível para Windows 10/11, 64 bits.';
      }).catch(unavailable);
  }

  // Keep version labels current without changing the official customer URL.
  const homeVersion = document.getElementById('gaia-current-version');
  const downloadVersion = document.getElementById('gaia-download-current-version');
  if (homeVersion || downloadVersion) {
    fetch('download-channel.json', { cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('channel-unavailable');
        return response.json();
      })
      .then(channel => {
        if (channel.schema !== 'gaia.public.download-channel.v1' ||
            !/^\d+\.\d+\.\d+$/.test(channel.latestVersion ?? '')) return;
        if (homeVersion) homeVersion.textContent = channel.latestVersion;
        if (downloadVersion) downloadVersion.textContent = channel.latestVersion;
      })
      .catch(() => {}); // Keep last known version visible while offline.
  }

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
