'use strict';

const toggle = document.getElementById('enabled');
const status = document.getElementById('status');

chrome.storage.local.get({ enabled: true }, (settings) => {
  toggle.checked = Boolean(settings.enabled);
  status.textContent = toggle.checked
    ? 'PHANTOM is ready on webpages.'
    : 'PHANTOM is currently disabled.';
});

toggle.addEventListener('change', () => {
  const enabled = toggle.checked;
  chrome.storage.local.set({ enabled }, () => {
    status.textContent = enabled
      ? 'PHANTOM enabled. Refresh an open page to activate it.'
      : 'PHANTOM disabled on webpages.';
  });
});