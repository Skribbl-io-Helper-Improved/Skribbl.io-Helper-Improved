const wordListURL = "https://wlay.me/Skribblio-Word-Bank/";
const supportedWordListLanguages = new Set(["en", "de", "es", "fr", "kr"]);
const wordListCache = new Map();
const wordListRequests = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "skribblio-helper:get-word-list") return;

  const language = message.language;
  if (!supportedWordListLanguages.has(language)) {
    sendResponse({ error: `Unsupported word-list language: ${language}` });
    return;
  }

  if (wordListCache.has(language)) {
    sendResponse({ wordList: wordListCache.get(language) });
    return;
  }

  let request = wordListRequests.get(language);
  if (!request) {
    request = fetch(`${wordListURL}words_${language}_v1.0.0.json`)
      .then((response) => {
        if (!response.ok)
          throw new Error(`Word list request failed: ${response.status}`);
        return response.json();
      })
      .then((wordList) => {
        if (
          !wordList ||
          typeof wordList !== "object" ||
          Array.isArray(wordList)
        ) {
          throw new Error("The official word list has an invalid format.");
        }
        wordListCache.set(language, wordList);
        return wordList;
      })
      .finally(() => wordListRequests.delete(language));
    wordListRequests.set(language, request);
  }

  request
    .then((wordList) => sendResponse({ wordList }))
    .catch((error) => {
      console.error(`Unable to load the ${language} word list.`, error);
      sendResponse({ error: error.message });
    });
  return true;
});

const defaultSettings = {
  indexMode: true,
  sortingMode: 0,
  customWL: "",
  enableOfficialWL: true,
  theme: "light",
  colorCodeGuesses: false,
};

chrome.storage.sync.get(Object.keys(defaultSettings), (result) => {
  const missingSettings = Object.fromEntries(
    Object.entries(defaultSettings).filter(
      ([key]) => result[key] === undefined,
    ),
  );
  if (Object.keys(missingSettings).length > 0) {
    chrome.storage.sync.set(missingSettings);
  }
});
