#!/usr/bin/env python3
"""Barra de progresso real OpenHands/video: usa progress_pct/stage do backend."""
import pathlib, shutil, time
p = pathlib.Path("/opt/pandora-one/ui-v1/openhands-ui.js")
shutil.copy2(p, "/root/backup-openhands-ui-progresso-" + time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + ".js")
s = p.read_text(encoding="utf-8")
helper = """
  function progressBarHtml(r) {
    var running = r.status === 'running' || (r.exe_info && r.exe_info.status === 'building') ||
      (r.video_info && (r.video_info.status === 'generating_script' || r.video_info.status === 'rendering'));
    if (!running) return '';
    var pct = (typeof r.progress_pct === 'number' && r.progress_pct > 0) ? r.progress_pct : null;
    if (pct === null) {
      var st = r.stage || (r.video_info && r.video_info.status) || '';
      pct = {queued: 3, planning: 8, generating: 35, generating_script: 20, rendering: 60,
             testing: 78, repairing: 85, building_exe: 92, generating_image: 45}[st] || 10;
      if (r.exe_info && r.exe_info.status === 'building') pct = 92;
    }
    pct = Math.max(2, Math.min(99, Math.round(pct)));
    var started = r.at ? Date.parse(r.at) : NaN;
    var elapsed = isNaN(started) ? '' : ' · ' + Math.max(0, Math.round((Date.now() - started) / 1000)) + 's';
    var label = r.progress || stageLabel(r.stage || (r.video_info && r.video_info.status), r.kind) || '';
    return '<div class="oh-progress-wrap" style="margin:8px 0;">' +
      '<div class="oh-row" style="justify-content:space-between;"><span class="oh-muted">' + esc(label) + '</span>' +
      '<strong>' + pct + '%' + elapsed + '</strong></div>' +
      '<div role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" ' +
      'style="height:12px;border-radius:999px;background:rgba(148,163,184,.25);overflow:hidden;">' +
      '<div style="height:100%;width:' + pct + '%;border-radius:999px;background:linear-gradient(90deg,#f59e0b,#22c55e);transition:width .6s ease;"></div>' +
      '</div></div>';
  }
"""
anchor = "  function exeBadgeHtml(r) {"
assert anchor in s and "progressBarHtml" not in s
s = s.replace(anchor, helper + "\n" + anchor, 1)
# detalhe: barra antes dos cards exe/video
old = "      exeCardHtml + videoCardHtml + shareHtml +"
assert old in s
s = s.replace(old, "      progressBarHtml(r) + exeCardHtml + videoCardHtml + shareHtml +", 1)
p.write_text(s, encoding="utf-8")
print("progress bar patch ok")
