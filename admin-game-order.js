/* Presentation-only ordering for teacher activity and game-settings lists. */
(() => {
  'use strict';
  if (window.trackpadAdminGameOrder || !document.body.classList.contains('admin-settings-page')) return;
  const collator = new Intl.Collator('en', {sensitivity:'base', numeric:true, ignorePunctuation:true});
  function label(node) {
    return (node.querySelector('span') || node).textContent.replace(/\s+/g,' ').trim();
  }
  function order(parent, selector) {
    if (!parent) return;
    const children = Array.from(parent.children);
    const games = children.filter(node => node.matches(selector));
    const sorted = games.slice().sort((a,b) => collator.compare(label(a),label(b)));
    let next = 0;
    const desired = children.map(node => node.matches(selector) ? sorted[next++] : node);
    desired.forEach((node,index) => {
      if (parent.children[index] !== node) parent.insertBefore(node,parent.children[index] || null);
    });
  }
  function sort() {
    order(document.querySelector('#adminAvailabilitySection .classroom-game-grid'),'label.admin-toggle-row');
    const tabs = document.querySelector('.admin-tab-group-buttons[role="tablist"]');
    // Correct an existing copied tab key without changing the settings panel.
    const penguin = document.getElementById('tabPenguinDrop');
    if (penguin && penguin.getAttribute('aria-controls') === 'panelPenguinDrop' && penguin.dataset.tab === 'melonheist') {
      penguin.dataset.tab = 'penguindrop';
    }
    order(tabs,'button.admin-tab-button');
  }
  window.trackpadAdminGameOrder = Object.freeze({sort});
  sort();
})();
