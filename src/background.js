'use strict';

const DEFAULT_SETTINGS = {
  enabled: true,
  autoAnswers: true,
  orbPosition: null
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS), (stored) => {
    const missing = {};
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      if (typeof stored[key] === 'undefined') missing[key] = value;
    }
    if (Object.keys(missing).length) chrome.storage.local.set(missing);
  });
});