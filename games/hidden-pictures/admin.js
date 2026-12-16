/* Uses the existing shared settings save request + localStorage sync for Hidden Pictures. */
(() => {
  'use strict';
  const STORAGE_KEY = 'hiddenPicturesAdminLocks_v1';
  const defaultFalseKeys = new Set([
    'hiddenPicturesHintsEnabled',
    'hiddenPicturesAutoHintEnabled'
  ]);
  const keys = [
    'hiddenPicturesGameActive',
    'hiddenPicturesHintsEnabled',
    'hiddenPicturesAutoHintEnabled',
    'hpLevelEasyEnabled',
    'hpLevelMediumEnabled',
    'hpLevelHardEnabled',
    'hpPuzzleHayrideEnabled',
    'hpPuzzleAutumnDayEnabled',
    'hpPuzzleBeachEnabled',
    'hpPuzzleSpringEnabled',
    'hpPuzzleAirportEnabled',
    'hpPuzzleKitchenEnabled',
    'hpPuzzleSchoolEnabled',
    'hpPuzzleSnowballEnabled',
    'hpPuzzleStoreEnabled',
    'hpPuzzleLivingRoomEnabled',
    'hpPuzzleJuly4Enabled',
    'hpPuzzleRoadEnabled',
    'hpPuzzleCircusEnabled',
    'hpPuzzleIceRinkEnabled',
    'hpPuzzleForestEnabled',
    'hpPuzzleBedroomEnabled',
    'hpPuzzleMarketEnabled'
  ];
  const controls = keys.map(id => document.getElementById(id));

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
      localStorage.setItem('hiddenPicturesGameActive', String(data.hiddenPicturesGameActive !== false));
      localStorage.setItem('hiddenPicturesHintsEnabled', String(data.hiddenPicturesHintsEnabled === true));
      localStorage.setItem('hiddenPicturesAutoHintEnabled', String(data.hiddenPicturesAutoHintEnabled === true));
    } catch {}
  }

  function buildSnapshot() {
    const snap = {};
    keys.forEach((key, i) => {
      const def = defaultFalseKeys.has(key) ? false : true;
      snap[key] = controls[i] ? Boolean(controls[i].checked) : def;
    });
    return snap;
  }

  for (const control of controls) {
    if (!control) continue;
    control.addEventListener('change', () => {
      document.querySelector('.admin-task-card')?.setAttribute('data-dirty', 'true');
      writeLocal(buildSnapshot());
    });
  }

  window.HiddenPicturesSettings = {
    snapshot() {
      const snap = buildSnapshot();
      writeLocal(snap);
      return snap;
    }
  };

  function applySettings(s, hasServer) {
    const local = readLocal();
    const source = hasServer ? (s || {}) : local;
    controls.forEach((control, i) => {
      if (!control) return;
      const key = keys[i];
      control.checked = defaultFalseKeys.has(key)
        ? source[key] === true
        : source[key] !== false;
      control.disabled = false;
    });
    writeLocal(buildSnapshot());
  }

  fetch('/api/settings', { cache: 'no-store', credentials: 'same-origin' })
    .then(r => { if (!r.ok) throw Error('Settings unavailable'); return r.json(); })
    .then(s => applySettings(s, true))
    .catch(() => applySettings({}, false));
})();
