/* Uses the existing shared settings save request + localStorage sync for Hidden Pictures. */
(() => {
  'use strict';
  const STORAGE_KEY = 'hiddenPicturesAdminLocks_v1';
  const keys = [
    'hiddenPicturesGameActive',
    'hpLevelEasyEnabled',
    'hpLevelMediumEnabled',
    'hpLevelHardEnabled',
    'hpPuzzleHayrideEnabled',
    'hpPuzzleAutumnDayEnabled',
    'hpPuzzleBeachEnabled',
    'hpPuzzleSpringEnabled',
    'hpPuzzleAirportEnabled',
    'hpPuzzleBedroomEnabled',
    'hpPuzzleMarketEnabled',
    'hiddenPicturesHintsEnabled',
    'hiddenPicturesAutoHintEnabled'
  ];
  const controls = keys.map(id => document.getElementById(id));
  let ready = false;

  function readLocal() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function writeLocal(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {}
  }

  function buildSnapshot() {
    const snap = {};
    keys.forEach((key, i) => {
      const def = key === 'hiddenPicturesHintsEnabled',
    'hiddenPicturesAutoHintEnabled' ? false : true;
      snap[key] = controls[i] ? controls[i].checked : def;
    });
    return snap;
  }

  for (const control of controls) {
    if (!control) continue;
    control.disabled = true;
    control.addEventListener('change', () => {
      document.querySelector('.admin-task-card')?.setAttribute('data-dirty', 'true');
      writeLocal(buildSnapshot());
      document.getElementById('soundEnabledToggle')?.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  window.HiddenPicturesSettings = {
    snapshot() {
      if (!ready) throw Error('Hidden Pictures settings have not loaded. Refresh before saving.');
      const snap = buildSnapshot();
      writeLocal(snap);
      return snap;
    }
  };

  function applySettings(s) {
    const local = readLocal();
    const merged = { ...local, ...(s || {}) };
    controls.forEach((control, i) => {
      if (!control) return;
      const key = keys[i];
      control.checked = key === 'hiddenPicturesHintsEnabled',
    'hiddenPicturesAutoHintEnabled' ? merged[key] === true : merged[key] !== false;
      control.disabled = false;
    });
    writeLocal(buildSnapshot());
    ready = true;
  }

  fetch('/api/settings', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw Error('Settings unavailable'); return r.json(); })
    .then(s => applySettings(s))
    .catch(() => applySettings({}));
})();






