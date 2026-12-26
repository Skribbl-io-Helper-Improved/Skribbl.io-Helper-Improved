const wordListURL = 'https://wlay.me/Skribblio-Word-Bank/';
const supportedWordListLanguages = new Set(['en', 'de', 'es', 'fr', 'kr']);
const wordListCache = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'skribblio-helper:get-word-list') return;

  const language = message.language;
  if (!supportedWordListLanguages.has(language)) {
    sendResponse({ error: `Unsupported word-list language: ${language}` });
    return;
  }

  if (wordListCache.has(language)) {
    sendResponse({ wordList: wordListCache.get(language) });
    return;
  }

  fetch(`${wordListURL}words_${language}_v1.0.0.json`)
    .then(response => {
      if (!response.ok) throw new Error(`Word list request failed: ${response.status}`);
      return response.json();
    })
    .then(wordList => {
      if (!wordList || typeof wordList !== 'object' || Array.isArray(wordList)) {
        throw new Error('The official word list has an invalid format.');
      }
      wordListCache.set(language, wordList);
      sendResponse({ wordList });
    })
    .catch(error => {
      console.error(`Unable to load the ${language} word list.`, error);
      sendResponse({ error: error.message });
    });
  return true;
});

chrome.storage.sync.get('indexMode', result => {
  if (result.indexMode === undefined) {
    chrome.storage.sync.set({ indexMode: true });
  }
});

chrome.storage.sync.get('sortingMode', result => {
  if (result.sortingMode === undefined) {
    chrome.storage.sync.set({ sortingMode: 0 });
  }
});

chrome.storage.sync.get('customWL', result => {
  if (result.customWL === undefined) {
    chrome.storage.sync.set({ customWL: '' });
  }
});

chrome.storage.sync.get('enableOfficialWL', result => {
  if (result.enableOfficialWL === undefined) {
    chrome.storage.sync.set({ enableOfficialWL: true });
  }
});