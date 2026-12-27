(() => {
  const manifestData = chrome.runtime.getManifest();
  const indexModeNode = document.getElementById("indexMode");
  const sortingModeNode = document.getElementById("sortingMode");
  const customWLNode = document.getElementById("customWL");
  const enableOfficialWLNode = document.getElementById("enableOfficialWL");
  document.getElementById("version").textContent = `v${manifestData.version}`;
  chrome.storage.sync
    .get(["indexMode", "sortingMode", "customWL", "enableOfficialWL"])
    .then((result) => {
      indexModeNode.checked = result.indexMode;
      sortingModeNode.value = result.sortingMode;
      customWLNode.value = result.customWL;
      enableOfficialWLNode.checked = result.enableOfficialWL;
    })
    .catch((error) => console.error("Unable to load settings.", error));
  indexModeNode.addEventListener("click", () => {
    chrome.storage.sync.set({ indexMode: indexModeNode.checked });
  });
  sortingModeNode.addEventListener("change", () => {
    chrome.storage.sync.set({ sortingMode: sortingModeNode.value });
  });
  customWLNode.addEventListener("change", () => {
    chrome.storage.sync.set({ customWL: customWLNode.value });
  });
  enableOfficialWLNode.addEventListener("click", () => {
    chrome.storage.sync.set({ enableOfficialWL: enableOfficialWLNode.checked });
  });

  document.getElementById("clearWL").addEventListener("click", () => {
    const node = document.getElementById("customWL");
    node.value = "";
    node.dispatchEvent(new Event("change"));
  });
})();
