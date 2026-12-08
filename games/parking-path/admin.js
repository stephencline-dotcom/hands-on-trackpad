(() => {
  'use strict';
  const key = 'parkingPathGameActive';
  const input = document.getElementById(key);
  if (!input) return;
  input.disabled = true;
  let ready = false;
  window.ParkingPathSettings = Object.freeze({snapshot() {
    if (!ready) throw new Error('Parking Path settings are still loading. Refresh before saving.');
    return {[key]:input.checked};
  }});
  input.addEventListener('change', () => {
    document.getElementById('soundEnabledToggle')?.dispatchEvent(new Event('change',{bubbles:true}));
  });
  fetch('/api/settings',{cache:'no-store',credentials:'same-origin'}).then(response => {
    if (!response.ok) throw new Error('Settings unavailable');
    return response.json();
  }).then(settings => {
    if (typeof settings[key] !== 'boolean') throw new Error('Parking Path settings unavailable');
    input.checked = settings[key];
    input.disabled = false;
    ready = true;
  }).catch(() => {
    const note = document.createElement('p');
    note.textContent = 'Parking Path availability could not load. Restart the server and refresh.';
    input.closest('label')?.after(note);
  });
})();
