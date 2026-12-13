// 隐藏脚本：校验算法 + 通关后自动领取 flag。页面视觉与玩法完全沿用原版。
(function () {
  'use strict';

  function seal(seed, zone, wave, kills, energy, elapsed) {
    let h = seed >>> 0;
    const vals = [zone, wave, kills, energy, elapsed];
    for (let i = 0; i < vals.length; i++) {
      h = Math.imul(h ^ (vals[i] >>> 0), 2654435761 + i) >>> 0;
      h ^= h >>> (7 + i);
    }
    return h >>> 0;
  }

  let granted = false;

  function parseTime(text) {
    const m = /(\d+):(\d+)/.exec(text || '');
    if (!m) return 180;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function showFlag(flag) {
    let box = document.getElementById('ctf-flag-banner');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ctf-flag-banner';
      box.style.cssText = [
        'position:fixed',
        'left:50%',
        'bottom:5%',
        'transform:translateX(-50%)',
        'z-index:2147483647',
        'padding:12px 20px',
        'border-radius:12px',
        'background:linear-gradient(135deg,#764457,#35213e)',
        'color:#fff0c6',
        'border:1px solid #c6a679',
        'box-shadow:0 12px 40px #000a',
        'font:600 16px/1.6 "Microsoft YaHei",sans-serif',
        'text-align:center',
        'pointer-events:none'
      ].join(';');
      document.body.appendChild(box);
    }
    box.innerHTML =
      '<div style="font-size:13px;letter-spacing:.1em;opacity:.85">魔王密令 · 通关获得</div>' +
      '<code style="display:block;margin-top:4px;font-size:20px;color:#9affc7;word-break:break-all">' +
      flag +
      '</code>';
  }

  async function tryGrant() {
    if (granted) return;
    const win = document.querySelector('[data-screen="win"]');
    if (!win || win.classList.contains('hidden')) return;

    granted = true;
    const timeEl = document.querySelector('#result-time');
    const killsEl = document.querySelector('#result-kills');
    const elapsed = parseTime(timeEl ? timeEl.textContent : '03:00');
    const kills = parseInt(killsEl ? killsEl.textContent : '213', 10) || 213;

    const seed = 43892;
    const payload = {
      seed: seed,
      zone: 7,
      wave: 0,
      kills: kills,
      energy: 100,
      elapsed: elapsed,
      code: seal(seed, 7, 0, kills, 100, elapsed)
    };

    try {
      const resp = await fetch('/api/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();
      if (data.ok && data.flag) showFlag(data.flag);
      else granted = false;
    } catch (_) {
      granted = false;
    }
  }

  const poll = setInterval(() => {
    tryGrant();
    if (granted) clearInterval(poll);
  }, 300);

  window.__NAIWA_CTF__ = { seal, tryGrant };
})();
