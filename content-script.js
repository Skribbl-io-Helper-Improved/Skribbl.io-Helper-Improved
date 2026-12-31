const findCurrentWord = () => {
  const currentWord = document.getElementById("game-word");
  if (currentWord?.getClientRects().length) return currentWord;
  const visibleWord = Array.from(document.querySelectorAll("#game-word")).find(
    (node) => node.getClientRects().length > 0,
  );
  return visibleWord ?? currentWord;
};
const currentWord = findCurrentWord();
const inputForm = document.querySelector("#game-chat > .chat-form");
const findChatInput = (form) => {
  const inputs = Array.from(
    form.querySelectorAll('input:not([type="hidden"])'),
  );
  return (
    inputs.find((input) => input.getClientRects().length > 0) ??
    inputs[0] ??
    null
  );
};
const inputChatReal = findChatInput(inputForm);
const submitBtn = document.createElement("button");
const config = { attributes: true, childList: true, subtree: true };
const language = document.querySelector(".container-name-lang > select");
const languages = {
  0: "en",
  1: "de",
  24: "es",
  7: "fr",
  14: "kr",
};
const wordBankURL = "https://wlay.me/Skribblio-Word-Bank/";

class Chat {
  /** @type {HTMLInputElement} */
  #input;
  /** @type {Element} */
  #submitBtn;

  /**
   * @param {HTMLInputElement} inputNode
   * @param {Element} submitBtnNode
   */
  constructor(inputNode, submitBtnNode) {
    this.#input = inputNode;
    this.#submitBtn = submitBtnNode;
  }

  setInput(inputNode) {
    this.#input = inputNode;
  }

  isInput(node) {
    return node === this.#input;
  }

  focus() {
    this.#input.focus();
  }

  /**
   * Writes a message to the chat.
   * @param {String} text Message
   */
  write(text) {
    this.#input.value = text;
  }

  /**
   * Clears the chat.
   */
  clear() {
    this.write("");
  }

  /**
   * Submits the chat.
   */
  submit() {
    this.#submitBtn.click();
  }

  /**
   * Returns the text in the chat.
   */
  text() {
    return this.#input.value;
  }
}

class Bot {
  /** @type {Chat} */
  #chat;
  /** @type {Element} */
  #suggContainer;
  /** @type {Element} */
  #sizeAdjuster;
  /** @type {Object[]} */
  #words;
  /** @type {Object[]} */
  #officialWords;
  /** @type {Element} */
  #currentWord;
  /** @type {Boolean} */
  #indexMode;
  /** @type {Boolean} */
  #useOfficialWL;
  /** @type {Boolean} */
  #colorCodeGuesses;
  /** @type {Number} */
  #sortingMode;
  #currentSolutions = [];
  /** @type {Set<String>} */
  #submittedWords;
  /** @type {Set<String>} */
  #chatGuesses;
  /** @type {String} */
  #customWLString;
  /** @type {String} */
  #language;
  /** @type {Map<string, {wordCount: number, lens: number[], letters: string}>} */
  #wordLookup;
  /** @type {Number} */
  #suggSize;
  /** @type {Number} */
  #maxSuggSize;
  /** @type {Number} */
  #minSuggSize;

  /**
   * @param {Element} realChatNode
   * @param {Element} submitBtn
   * @param {Element} inputForm
   */
  constructor(realChatNode, submitBtn, inputForm, currentWord) {
    this.#chat = new Chat(realChatNode, submitBtn);
    this.#currentWord = currentWord;
    this.#indexMode = true;
    this.#useOfficialWL = true;
    this.#colorCodeGuesses = false;
    this.#sortingMode = 3;
    this.#words = {};
    this.#officialWords = {};
    this.#submittedWords = new Set();
    this.#chatGuesses = new Set();
    this.#customWLString = "";
    this.#wordLookup = new Map();
    this.#language =
      languages[language.value] === undefined
        ? "en"
        : languages[language.value];
    this.#suggSize = 0.9;
    this.#maxSuggSize = 2;
    this.#minSuggSize = 0.4;

    const getClueShape = (clue) => {
      const lens = clue.split(/[\s-]/).map((part) => part.length);
      const letters = clue.replace(/[\s-]/g, "");
      return {
        wordCount: clue.split(" ").length,
        lens,
        letters,
        hasLength: lens.some((length) => length > 0),
        isFullyRevealed: letters.length > 0 && !/[_?]/.test(letters),
      };
    };
    const matchesClueLetters = (wordLetters, clueLetters) => {
      for (let index = 0; index < clueLetters.length; index++) {
        const letter = clueLetters[index];
        if (
          letter !== "_" &&
          letter !== "?" &&
          wordLetters.charAt(index).toLowerCase() !== letter.toLowerCase()
        ) {
          return false;
        }
      }
      return true;
    };
    let lastObservedClue = this.getCurrentWord();
    let currentClueShape = getClueShape(lastObservedClue);
    const updateSuggestion = () => {
      const word = this.getCurrentWord();
      lastObservedClue = word;
      currentClueShape = getClueShape(word);
      const letters = word.replace(/[\s-]/g, "");
      if (letters.length > 0 && /^[_?]+$/.test(letters)) {
        this.#submittedWords.clear();
        this.#chatGuesses.clear();
      }
      this.updateSolutions();
    };

    const scrollChat = () => {
      const chat = document.querySelector(".chat-content");
      if (chat) chat.scrollTo(0, chat.scrollHeight);
    };

    const setGuessColor = (guessNode, guess, wasAlreadySubmitted) => {
      if (!this.#colorCodeGuesses) return;
      const word = this.#wordLookup.get(guess.toLowerCase());
      const matchesClue =
        word !== undefined &&
        (!currentClueShape.hasLength ||
          (word.wordCount === currentClueShape.wordCount &&
            word.lens.length === currentClueShape.lens.length &&
            word.lens.every(
              (length, index) => length === currentClueShape.lens[index],
            ))) &&
        (currentClueShape.isFullyRevealed ||
          matchesClueLetters(word.letters, currentClueShape.letters));
      const isMistake = matchesClue && wasAlreadySubmitted;
      guessNode.classList.toggle(
        "skribblio-helper-guessed",
        matchesClue && !isMistake,
      );
      guessNode.classList.toggle("skribblio-helper-mistake", isMistake);
      guessNode.classList.toggle(
        "skribblio-helper-wrong-clue",
        word !== undefined && !matchesClue,
      );
      if (word === undefined) return;

      const icon = document.createElement("img");
      icon.className = "skribblio-helper-guess-icon";
      const iconType = !matchesClue
        ? "blunder"
        : isMistake
          ? "mistake"
          : "inaccuracy";
      icon.src = chrome.runtime.getURL(`images/${iconType}.svg`);
      icon.alt =
        iconType === "inaccuracy"
          ? "Inaccuracy"
          : iconType[0].toUpperCase() + iconType.slice(1);
      icon.title = icon.alt;
      guessNode.append(icon);
    };

    const isGuessChatMessage = (message) =>
      /--color_chat_text_guesschat/i.test(message.getAttribute("style") ?? "");
    const clearGuessColor = (guessNode) => {
      guessNode.classList.remove(
        "skribblio-helper-guessed",
        "skribblio-helper-wrong-clue",
        "skribblio-helper-mistake",
      );
      guessNode.querySelector(".skribblio-helper-guess-icon")?.remove();
    };

    const processedChatMessages = new WeakMap();
    const processChatMessage = (message) => {
      const playerName = message.querySelector(":scope > b");
      const guessNode = message.querySelector(":scope > span");
      const guess = guessNode?.textContent.trim();
      if (!playerName || !guess) return false;

      const isGuessChat = isGuessChatMessage(message);
      if (isGuessChat) clearGuessColor(guessNode);
      const normalizedGuess = guess.toLowerCase();
      const previousGuess = processedChatMessages.get(message);
      if (previousGuess === normalizedGuess) return false;
      if (previousGuess === undefined && !isGuessChat)
        setGuessColor(guessNode, guess, this.#chatGuesses.has(normalizedGuess));
      processedChatMessages.set(message, normalizedGuess);
      this.#chatGuesses.add(normalizedGuess);
      if (this.#submittedWords.has(normalizedGuess)) return false;
      this.#submittedWords.add(normalizedGuess);

      const previousCount = this.#currentSolutions.length;
      this.removeSolution(guess);
      return this.#currentSolutions.length !== previousCount;
    };
    const processChatNode = (node) => {
      const element = node instanceof Element ? node : node.parentElement;
      if (!element) return false;

      let suggestionsChanged = false;
      const message = element.closest(".chat-content > p");
      if (message) suggestionsChanged = processChatMessage(message);
      if (node instanceof Element) {
        node.querySelectorAll(".chat-content > p").forEach((nestedMessage) => {
          suggestionsChanged =
            processChatMessage(nestedMessage) || suggestionsChanged;
        });
      }
      return suggestionsChanged;
    };
    let observedChatContent = null;
    const hintObserver = new MutationObserver(() => {
      if (this.getCurrentWord() !== lastObservedClue) updateSuggestion();
    });
    const checkCurrentClue = () => {
      const currentWordNode = findCurrentWord();
      if (!currentWordNode) return;
      if (currentWordNode !== this.#currentWord) {
        this.#currentWord = currentWordNode;
        hintObserver.disconnect();
        hintObserver.observe(currentWordNode, config);
        updateSuggestion();
        return;
      }
      if (this.getCurrentWord() !== lastObservedClue) updateSuggestion();
    };
    setInterval(checkCurrentClue, 500);
    const handleChatMutations = (mutations) => {
      if (mutations.some((mutation) => mutation.type === "childList"))
        scrollChat();
      let suggestionsChanged = false;
      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          suggestionsChanged =
            processChatNode(mutation.target) || suggestionsChanged;
        }
        if (
          mutation.type === "attributes" &&
          mutation.attributeName === "style" &&
          mutation.target instanceof Element &&
          mutation.target.matches(".chat-content > p")
        ) {
          suggestionsChanged =
            processChatMessage(mutation.target) || suggestionsChanged;
        }
        for (const node of mutation.addedNodes) {
          suggestionsChanged = processChatNode(node) || suggestionsChanged;
        }
      }
      if (suggestionsChanged) this.displaySolutions();
    };
    const chatObserver = new MutationObserver(handleChatMutations);
    const observeChatContent = () => {
      const chatContent = document.querySelector(".chat-content");
      if (chatContent === observedChatContent) return;
      const pendingMutations = chatObserver.takeRecords();
      if (pendingMutations.length > 0) handleChatMutations(pendingMutations);
      chatObserver.disconnect();
      observedChatContent = chatContent;
      if (chatContent) {
        chatObserver.observe(chatContent, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["style"],
        });
      }
    };
    this.#suggContainer = document.createElement("div");
    this.#sizeAdjuster = document.createElement("div");
    const applyTheme = (theme) => {
      const selectedTheme = ["light", "dark", "catppuccin"].includes(theme)
        ? theme
        : "light";
      this.#suggContainer.dataset.theme = selectedTheme;
      this.#sizeAdjuster.dataset.theme = selectedTheme;
    };
    applyTheme("light");

    const loadOfficialWordList = () => {
      const requestedLanguage = this.#language;
      const fetchWordList = () =>
        fetch(`${wordBankURL}words_${requestedLanguage}_v1.0.0.json`).then(
          (response) => {
            if (!response.ok)
              throw new Error(`Word list request failed: ${response.status}`);
            return response.json();
          },
        );

      chrome.runtime
        .sendMessage({
          type: "skribblio-helper:get-word-list",
          language: requestedLanguage,
        })
        .then((response) => {
          if (response?.wordList) return response.wordList;
          throw new Error(
            response?.error ?? "The background returned no word list.",
          );
        })
        .catch((error) => {
          console.warn(
            "Background word-list request failed; retrying directly.",
            error,
          );
          return fetchWordList();
        })
        .then((wordList) => {
          if (
            !wordList ||
            typeof wordList !== "object" ||
            Array.isArray(wordList)
          ) {
            throw new Error("The official word list has an invalid response.");
          }
          if (requestedLanguage !== this.#language) return;
          this.#officialWords = wordList;
          this.updateWordList();
        })
        .catch((error) =>
          console.error("Unable to load the official word list.", error),
        );
    };
    loadOfficialWordList();

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "sync") return;
      for (const key of Object.keys(changes)) {
        if (key === "indexMode") {
          if (typeof changes[key].newValue !== "boolean") {
            console.error("Ignoring invalid index mode setting.");
            continue;
          }
          this.changeIndexMode(changes[key].newValue);
          this.displaySolutions();
        } else if (key === "sortingMode") {
          const mode = parseInt(changes[key].newValue);
          if (!isNaN(mode)) this.changeSortingMode(mode);
          this.updateSolutions();
        } else if (key === "customWL") {
          const customWL = changes[key].newValue;
          if (customWL === undefined || customWL === null) {
            this.#customWLString = "";
          } else if (typeof customWL === "string") {
            this.#customWLString = customWL;
          } else {
            console.error("Ignoring invalid custom word-list setting.");
            continue;
          }
          this.updateWordList();
        } else if (key === "enableOfficialWL") {
          if (typeof changes[key].newValue !== "boolean") {
            console.error("Ignoring invalid official word-list setting.");
            continue;
          }
          this.#useOfficialWL = changes[key].newValue;
          this.updateWordList();
        } else if (key === "colorCodeGuesses") {
          if (typeof changes[key].newValue !== "boolean") {
            console.error("Ignoring invalid guess color setting.");
            continue;
          }
          this.#colorCodeGuesses = changes[key].newValue;
        } else if (key === "theme") {
          applyTheme(changes[key].newValue);
        }
      }
    });

    chrome.storage.sync
      .get([
        "indexMode",
        "theme",
        "sortingMode",
        "enableOfficialWL",
        "customWL",
        "colorCodeGuesses",
      ])
      .then((result) => {
        if (typeof result.indexMode === "boolean")
          this.changeIndexMode(result.indexMode);
        applyTheme(result.theme);
        const mode = parseInt(result.sortingMode, 10);
        if (!isNaN(mode)) this.changeSortingMode(mode);
        if (typeof result.enableOfficialWL === "boolean")
          this.#useOfficialWL = result.enableOfficialWL;
        if (typeof result.colorCodeGuesses === "boolean")
          this.#colorCodeGuesses = result.colorCodeGuesses;
        if (typeof result.customWL === "string") {
          this.#customWLString = result.customWL;
        } else if (result.customWL === undefined || result.customWL === null) {
          this.#customWLString = "";
        } else {
          console.error("Ignoring invalid custom word-list setting.");
          this.#customWLString = "";
        }
        this.updateWordList();
      })
      .catch((error) =>
        console.error("Unable to load extension settings.", error),
      );

    hintObserver.observe(this.#currentWord, config);
    this.#suggContainer.id = "skribblio-helper-suggestions";
    this.#suggContainer.setAttribute("class", "suggestions");
    this.#sizeAdjuster.setAttribute("class", "size-adjuster");
    inputForm.append(this.#suggContainer);
    submitBtn.type = "submit";
    this.#suggContainer.append(submitBtn);
    inputForm.parentNode.append(this.#sizeAdjuster);

    const boundInputs = new WeakSet();
    const bindChatInput = (chatInput) => {
      if (boundInputs.has(chatInput)) return;
      boundInputs.add(chatInput);
      chatInput.addEventListener(
        "input",
        () => {
          if (!this.#chat.isInput(chatInput)) return;
          const guess = this.#chat.text().trim();
          if (this.#indexMode && /^\d+$/.test(guess)) return;
          this.displaySolutions();
        },
        true,
      );
      chatInput.addEventListener("keydown", (e) => {
        if (!this.#chat.isInput(chatInput) || e.key !== "Enter") return;
        e.preventDefault();
        const guess = this.#chat.text().trim();
        const choices = this.#suggContainer.querySelectorAll(".solution");
        if (this.#indexMode && /^\d+$/.test(guess)) {
          const choice = choices[Number(guess)];
          if (choice) this.submit(choice.dataset.word);
        } else if (guess !== "") {
          this.submit(guess);
        }
      });
    };

    const ensureChatUI = () => {
      observeChatContent();
      const form = document.querySelector("#game-chat > .chat-form");
      if (!form) return;
      const chatInput = findChatInput(form);
      if (!chatInput) return;
      this.#chat.setInput(chatInput);
      bindChatInput(chatInput);
      if (this.#suggContainer.parentElement !== form)
        form.append(this.#suggContainer);
      if (submitBtn.parentElement !== this.#suggContainer)
        this.#suggContainer.append(submitBtn);
      if (
        form.parentElement &&
        this.#sizeAdjuster.parentElement !== form.parentElement
      ) {
        form.parentElement.append(this.#sizeAdjuster);
      }
    };
    ensureChatUI();
    const containsChatUI = (nodes) => {
      for (const node of nodes) {
        if (
          node instanceof Element &&
          (node.matches("#game-chat, #game-chat > .chat-form, .chat-content") ||
            node.querySelector(
              "#game-chat, #game-chat > .chat-form, .chat-content",
            ))
        ) {
          return true;
        }
      }
      return false;
    };
    const chatUIObserver = new MutationObserver((mutations) => {
      const relevantChange = mutations.some(
        ({ target, addedNodes, removedNodes }) =>
          (target instanceof Element &&
            !target.closest(
              ".chat-content, #skribblio-helper-suggestions, .size-adjuster",
            ) &&
            (target.id === "game-chat" ||
              target.closest("#game-chat > .chat-form"))) ||
          containsChatUI(addedNodes) ||
          containsChatUI(removedNodes),
      );
      if (relevantChange) ensureChatUI();
    });
    chatUIObserver.observe(document.body, { childList: true, subtree: true });

    const zoomInBtn = document.createElement("button");
    const zoomOutBtn = document.createElement("button");
    zoomInBtn.innerHTML = "+";
    zoomInBtn.addEventListener("click", () => {
      this.#suggSize = Math.min(this.#maxSuggSize, this.#suggSize + 0.2);
      this.displaySolutions();
    });
    zoomOutBtn.innerHTML = "-";
    zoomOutBtn.addEventListener("click", () => {
      this.#suggSize = Math.max(this.#minSuggSize, this.#suggSize - 0.2);
      this.displaySolutions();
    });
    this.#sizeAdjuster.append(zoomOutBtn);
    this.#sizeAdjuster.append(zoomInBtn);

    document.addEventListener("keydown", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (e.code === "Backspace" && e.shiftKey) {
        e.preventDefault();
        this.#chat.focus();
        this.#chat.clear();
        this.displaySolutions();
      }
      const choices = this.#suggContainer.querySelectorAll(".solution");
      if (
        e.key === "Tab" &&
        choices.length > 0 &&
        target === choices[choices.length - 1]
      ) {
        e.preventDefault();
        choices[0].focus();
      }
      if (
        e.key === "Enter" &&
        !this.#chat.isInput(target) &&
        !target.classList.contains("solution")
      ) {
        e.preventDefault();
        this.#chat.focus();
      }
    });

    document
      .querySelector(".container-name-lang > select")
      .addEventListener("change", () => {
        this.#language =
          languages[language.value] === undefined
            ? "en"
            : languages[language.value];
        this.#officialWords = {};
        this.updateWordList();
        loadOfficialWordList();
      });
  }

  /**
   * Turns a DOM node that contains the hint into a string
   * that is interruptable by the program.
   * @param {Node} node The node containing the hint
   * @returns {String} A clue interruptable by findSolutions()
   */
  unwrapClue(node) {
    const container =
      node.querySelector(".hints > .container") ??
      node.querySelector(".hints .container") ??
      node.querySelector(".hints");
    if (!container) return "";

    const hints = Array.from(container.querySelectorAll(".hint"))
      .filter((hint) => !hint.closest(".typo-hints-overlay"))
      .map((hint) => hint.textContent);
    const lengths = container
      .querySelector(".word-length")
      ?.textContent.trim()
      .split(/\s+/)
      .map(Number);
    if (
      !lengths ||
      lengths.some((length) => !Number.isInteger(length) || length <= 0) ||
      lengths.reduce((total, length) => total + length, 0) !== hints.length
    ) {
      return hints.join("");
    }

    let offset = 0;
    return lengths
      .map((length) => {
        const word = hints.slice(offset, offset + length).join("");
        offset += length;
        return word;
      })
      .join(" ");
  }

  /**
   * Finds a list of pontential answers by filtering out wrong guesses with a clue.
   * @param {String} clue The hint used to search for answers
   * @returns {String[]} A list of potential answers
   */
  findSolutions(clue) {
    const numWords = clue.split(" ").length;
    const lens = clue.split(/[\s-]/).map((word) => word.length);
    const letters = clue.replaceAll(" ", "").replaceAll("-", "");
    if (
      this.#words[numWords] !== undefined &&
      this.#words[numWords][letters.length] !== undefined
    ) {
      const guesses = this.#words[numWords][letters.length].filter((guess) => {
        if (
          !guess.lens.every((length, index) => length === lens[index]) ||
          this.#submittedWords.has(guess.word.toLowerCase())
        ) {
          return false;
        }
        for (let index = 0; index < letters.length; index++) {
          const letter = letters[index];
          if (
            letter !== "_" &&
            letter !== "?" &&
            guess.letters.charAt(index).toLowerCase() !== letter.toLowerCase()
          ) {
            return false;
          }
        }
        return true;
      });
      return this.sortSolutions(guesses);
    } else {
      return [];
    }
  }

  /**
   * Displays the list of potential solutions under the chat bar.
   */
  displaySolutions() {
    const text = this.#chat.text();
    const searchText = text.toLowerCase();
    const fragment = document.createDocumentFragment();
    let i = 0;
    this.#suggContainer
      .querySelectorAll(".solution")
      .forEach((choice) => choice.remove());
    for (const word of this.#currentSolutions) {
      if (!word.word.toLowerCase().includes(searchText)) continue;
      const choice = document.createElement("div");
      const submit = () => {
        this.submit(word.word);
      };
      choice.textContent = word.word;
      choice.addEventListener("mousedown", submit);
      choice.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      });
      choice.setAttribute("class", "solution");
      choice.setAttribute("tabindex", "0");
      choice.dataset.word = word.word;
      choice.addEventListener("focus", () => {
        this.#chat.write(word.word);
      });
      choice.style.fontSize = `${this.#suggSize}rem`;
      if (this.#indexMode) {
        const index = document.createElement("span");
        index.textContent = i;
        choice.append(index);
      }
      fragment.append(choice);
      i++;
    }
    this.#suggContainer.append(fragment);
  }

  /**
   * Removes a possible solution from the suggestion list.
   * @param {String} solution
   */
  removeSolution(solution) {
    const submitted = solution.toLowerCase();
    this.#currentSolutions = this.#currentSolutions.filter(
      (candidate) => candidate.word.toLowerCase() !== submitted,
    );
  }

  /**
   * Extracts the hint from the website.
   * @returns {String} The hint
   */
  getCurrentWord() {
    return this.unwrapClue(this.#currentWord);
  }

  /**
   * Updates the index mode according to chrome.storage.
   * @param {Boolean} mode
   */
  changeIndexMode(mode) {
    this.#indexMode = mode;
  }

  /**
   * Updates the index mode according to chrome.storage.
   * @param {Number} mode
   */
  changeSortingMode(mode) {
    if (mode < 0) return;
    this.#sortingMode = mode;
  }

  /**
   * Sorts the solutions according to this.#sortingMode.
   * @param {Object} solutions
   */
  sortSolutions(solutions) {
    switch (this.#sortingMode) {
      case 0:
        return solutions.sort((w1, w2) => w1.word.localeCompare(w2.word));
      case 1:
        return solutions.sort((w1, w2) => w2.picked - w1.picked);
      case 2:
        return solutions.sort((w1, w2) => w2.difficulty - w1.difficulty);
      case 3:
        return solutions.sort((w1, w2) =>
          w2.picked - w1.picked === 0
            ? w2.difficulty - w1.difficulty
            : w2.picked - w1.picked,
        );
    }
    return solutions;
  }

  /**
   * Refreshes the list of solutions using the hint.
   */
  updateSolutions() {
    this.#currentSolutions = this.findSolutions(this.getCurrentWord());
    this.displaySolutions();
  }

  /**
   * Convert a string consists of words delimited by the comma character(,)
   * into an word searchable by the bot.
   * @param {String} wordString e.g. JavaScript, React, Node.js
   */
  addWordList(wordString) {
    if (wordString === "") return;
    const words = wordString.split(/,\s*/);
    for (let word of words) {
      word = word.trim().replace(/\s+/g, " ");
      const letters = word.replace(/[\s-]/g, "").toLowerCase();
      if (letters === "") continue;
      const obj = {
        word: word,
        letters: letters,
        lens: word.split(/[\s-]/).map((w) => w.length),
        picked: 10000000000, //Prioritize custom words over official words
        difficulty: 1,
      };
      const wordCount = word.split(" ").length;
      if (this.#words[wordCount] === undefined) this.#words[wordCount] = {};
      if (this.#words[wordCount][letters.length] === undefined)
        this.#words[wordCount][letters.length] = [];
      if (
        this.#words[wordCount][letters.length].findIndex(
          (existing) => existing.word.toLowerCase() === word.toLowerCase(),
        ) === -1
      ) {
        this.#words[wordCount][letters.length].push(obj);
      }
    }
  }

  /**
   * Submits a word.
   * @param {String} word
   */
  submit(word) {
    this.#chat.write(word);
    this.#submittedWords.add(word.toLowerCase());
    this.removeSolution(word);
    this.#chat.submit();
    this.displaySolutions();
  }

  /**
   * Refreshes the word list with the current configuration.
   */
  updateWordList() {
    this.#words = {};
    if (this.#useOfficialWL) {
      for (const [wordCount, buckets] of Object.entries(this.#officialWords)) {
        this.#words[wordCount] = Object.fromEntries(
          Object.entries(buckets).map(([length, words]) => [
            length,
            words.slice(),
          ]),
        );
      }
    }
    this.addWordList(this.#customWLString);
    this.#wordLookup.clear();
    for (const [wordCount, buckets] of Object.entries(this.#words)) {
      for (const words of Object.values(buckets)) {
        for (const word of words) {
          this.#wordLookup.set(word.word.toLowerCase(), {
            wordCount: Number(wordCount),
            lens: word.lens,
            letters: word.letters,
          });
        }
      }
    }
    this.updateSolutions();
  }
}

new Bot(inputChatReal, submitBtn, inputForm, currentWord);
