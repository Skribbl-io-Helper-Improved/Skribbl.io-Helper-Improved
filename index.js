(() => {
  const manifestData = chrome.runtime.getManifest();
  const indexModeNode = document.getElementById("indexMode");
  const sortingModeNode = document.getElementById("sortingMode");
  const customWLNode = document.getElementById("customWL");
  const enableOfficialWLNode = document.getElementById("enableOfficialWL");
  const colorCodeGuessesNode = document.getElementById("colorCodeGuesses");
  const themeNode = document.getElementById("theme");
  const themes = new Set(["light", "dark", "catppuccin"]);
  const resizeCustomWords = () => {
    const maxHeight = 210;
    customWLNode.style.height = "auto";
    const contentHeight = customWLNode.scrollHeight + 2;
    customWLNode.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    customWLNode.style.overflowY =
      contentHeight > maxHeight ? "auto" : "hidden";
  };
  document.getElementById("version").textContent = `v${manifestData.version}`;
  chrome.storage.sync
    .get([
      "indexMode",
      "sortingMode",
      "customWL",
      "enableOfficialWL",
      "theme",
      "colorCodeGuesses",
    ])
    .then((result) => {
      indexModeNode.checked = result.indexMode !== false;
      sortingModeNode.value = result.sortingMode ?? 0;
      customWLNode.value =
        typeof result.customWL === "string" ? result.customWL : "";
      enableOfficialWLNode.checked = result.enableOfficialWL !== false;
      colorCodeGuessesNode.checked = result.colorCodeGuesses === true;
      themeNode.value = themes.has(result.theme) ? result.theme : "light";
      document.body.dataset.theme = themeNode.value;
      resizeCustomWords();
    })
    .catch((error) => console.error("Unable to load settings.", error));
  indexModeNode.addEventListener("click", () => {
    chrome.storage.sync.set({ indexMode: indexModeNode.checked });
  });
  sortingModeNode.addEventListener("change", () => {
    chrome.storage.sync.set({ sortingMode: sortingModeNode.value });
  });
  customWLNode.addEventListener("change", () => {
    resizeCustomWords();
    chrome.storage.sync.set({ customWL: customWLNode.value });
  });
  customWLNode.addEventListener("input", resizeCustomWords);
  enableOfficialWLNode.addEventListener("click", () => {
    chrome.storage.sync.set({ enableOfficialWL: enableOfficialWLNode.checked });
  });
  colorCodeGuessesNode.addEventListener("change", () => {
    chrome.storage.sync.set({
      colorCodeGuesses: colorCodeGuessesNode.checked,
    });
  });
  themeNode.addEventListener("change", () => {
    document.body.dataset.theme = themeNode.value;
    chrome.storage.sync.set({ theme: themeNode.value });
  });

  document.getElementById("clearWL").addEventListener("click", () => {
    const node = document.getElementById("customWL");
    node.value = "";
    node.dispatchEvent(new Event("change"));
  });
})();
