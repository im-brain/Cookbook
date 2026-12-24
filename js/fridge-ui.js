// ======================================================================
// "What's in my fridge?" screen part (Version 37; saved list with dates since Version 41).
// The working-out is in js/fridge.js. Loaded after app.js and js/shopping-ui.js.
// The list is saved on this device only. Text that is typed but not added is never saved.
// ======================================================================

const fridgeCard = document.getElementById("fridge-card");
const fridgeInput = document.getElementById("fridge-input");
const fridgeResults = document.getElementById("fridge-results");
const fridgeMessage = document.getElementById("fridge-message");
const fridgeList = document.getElementById("fridge-list");
const fridgeUndo = document.getElementById("fridge-undo");
const fridgeDateBox = document.getElementById("fridge-date");
const fridgeAddMessage = document.getElementById("fridge-add-message");

let fridgeOpenId = null;      // the item whose choices are open
let fridgeRemoved = null;     // the last removed item, for Undo
let fridgeShownDay = localDateText();

// ---------- Saving ----------

// The saved list, or null if it can't be read. When it is null, never write (it could still be rescued).
function loadFridge() {
  try {
    const raw = localStorage.getItem(FRIDGE_KEY);
    if (raw === null) { return cleanFridge(null); }
    const parsed = JSON.parse(raw);
    return parsed && Array.isArray(parsed.items) ? cleanFridge(parsed) : null;
  } catch (error) {
    return null;
  }
}

function storeFridge(fridge) {
  try {
    localStorage.setItem(FRIDGE_KEY, JSON.stringify(fridge));
    return true;
  } catch (error) {
    return false;
  }
}

function showFridgeNote(text) {
  fridgeAddMessage.textContent = text;
  fridgeAddMessage.hidden = !text;
}

// Load the list, change it with "change" (which returns a new list), and save. True if it worked.
function updateFridge(change) {
  const fridge = loadFridge();
  if (fridge === null) {
    showFridgeNote("Sorry, your fridge list couldn't be read, so nothing was changed. Please tell Claude.");
    return false;
  }
  if (!storeFridge(change(fridge))) {
    showFridgeNote("Sorry, that couldn't be saved. The phone's storage for the cookbook may be full.");
    return false;
  }
  showFridgeNote("");
  return true;
}

// ---------- Drawing ----------

function renderFridge() {
  renderFridgeNudge();
  if (fridgeCard.hidden) { return; }
  renderFridgeList();
  renderFridgeResults();
}

// The "Use soon" note on the Cookbook screen.
function renderFridgeNudge() {
  const fridge = loadFridge();
  const text = fridge ? fridgeDueText(fridge, localDateText()) : "";
  document.getElementById("fridge-nudge-text").textContent = text;
  document.getElementById("fridge-nudge").hidden = text === "";
}

function fillFridgeWhen(element, date) {
  const days = fridgeDaysLeft(date, localDateText());
  element.textContent = fridgeDateLabel(date, localDateText());
  element.className = "fridge-when" + (days === null ? "" : days < 0 ? " past" : days <= FRIDGE_SOON_DAYS ? " soon" : "");
}

function renderFridgeList() {
  const fridge = loadFridge();
  fridgeList.innerHTML = "";
  if (fridge === null) { showFridgeNote("Sorry, your fridge list couldn't be read. Please tell Claude."); }
  const items = fridge ? sortFridge(fridge.items) : [];
  fridgeList.hidden = items.length === 0;

  items.forEach(function (item) {
    const open = item.id === fridgeOpenId;
    const line = document.createElement("li");
    const row = document.createElement("button");
    row.type = "button";
    row.className = "fridge-row";
    row.setAttribute("aria-expanded", String(open));
    const name = document.createElement("span");
    name.className = "fridge-name";
    name.textContent = item.name;
    const when = document.createElement("span");
    fillFridgeWhen(when, item.date);
    const arrow = document.querySelector("#fridge-nudge .chevron").cloneNode(true);
    arrow.setAttribute("aria-hidden", "true");
    row.append(name, when, arrow);
    row.addEventListener("click", function () {
      fridgeOpenId = open ? null : item.id;
      renderFridgeList();
      focusFridgeRow(item.id);
    });
    line.dataset.id = item.id;
    line.append(row);
    if (open) { line.append(buildFridgePanel(item, when)); }
    fridgeList.append(line);
  });
}

// Redrawing replaces the buttons, so put the keyboard / VoiceOver position back.
function focusFridgeRow(id) {
  const line = Array.from(fridgeList.children).find(function (x) { return x.dataset.id === id; });
  if (line) { line.querySelector(".fridge-row").focus({ preventScroll: true }); }
}

function fridgeButton(text, className, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  button.addEventListener("click", action);
  return button;
}

// The choices under an opened item: another date, Used it, Tossed it.
function buildFridgePanel(item, whenLabel) {
  const panel = document.createElement("div");
  panel.className = "fridge-panel";

  const chips = document.createElement("div");
  chips.className = "chips";
  [["2 days", 2], ["5 days", 5], ["1 week", 7], ["No date", null]].forEach(function (choice) {
    const chip = document.createElement("label");
    chip.className = "chip";
    const date = choice[1] === null ? null : addDays(localDateText(), choice[1]);
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "fridge-item-when";
    radio.checked = item.date === date;
    radio.addEventListener("change", function () {
      if (!updateFridge(function (f) { return changeFridgeDate(f, item.id, date); })) { return; }
      fridgeOpenId = null;
      renderFridge();
      focusFridgeRow(item.id);
    });
    const text = document.createElement("span");
    text.textContent = choice[0];
    chip.append(radio, text);
    chips.append(chip);
  });

  const label = document.createElement("label");
  label.className = "fridge-date-label";
  label.append("Or pick a date");
  const box = document.createElement("input");
  box.type = "date";
  box.value = item.date || "";
  // The iPhone's calendar reports every tap, so the list isn't redrawn here (that would close the calendar).
  box.addEventListener("change", function () {
    const date = box.value || null;
    if (!updateFridge(function (f) { return changeFridgeDate(f, item.id, date); })) { return; }
    fillFridgeWhen(whenLabel, date);
    chips.querySelectorAll("input").forEach(function (radio) { radio.checked = false; });
    renderFridgeNudge();
    renderFridgeResults();
  });
  label.append(box);

  const buttons = document.createElement("div");
  buttons.className = "fridge-panel-buttons";
  buttons.append(
    fridgeButton("Used it", "button button-secondary", function () { takeFromFridge(item.id, "Used"); }),
    fridgeButton("Tossed it", "button button-secondary", function () { takeFromFridge(item.id, "Tossed"); })
  );
  panel.append(chips, label, buttons);
  return panel;
}

function hideFridgeUndo() {
  fridgeRemoved = null;
  fridgeUndo.hidden = true;
}

function takeFromFridge(id, word) {
  let removed = null;
  const saved = updateFridge(function (f) {
    removed = f.items.find(function (x) { return x.id === id; }) || null;
    return removeFromFridge(f, id);
  });
  if (!saved) { return; }
  fridgeOpenId = null;
  fridgeRemoved = removed;
  if (removed) {
    document.getElementById("fridge-undo-text").textContent = word + ": " + removed.name;
    fridgeUndo.hidden = false;
  }
  renderFridge();
  document.getElementById("fridge-undo-button").focus({ preventScroll: true });
}

document.getElementById("fridge-undo-button").addEventListener("click", function () {
  const item = fridgeRemoved;
  if (!item || !updateFridge(function (f) { return mergeFridge(f, { items: [item] }).fridge; })) { return; }
  hideFridgeUndo();
  renderFridge();
  focusFridgeRow(item.id);
});

// ---------- What you could cook ----------

function renderFridgeResults() {
  const title = document.getElementById("fridge-results-title");
  fridgeResults.innerHTML = "";
  fridgeMessage.hidden = true;
  title.hidden = true;

  const today = localDateText();
  const fridge = loadFridge() || cleanFridge(null);
  const typed = parseFridgeText(fridgeInput.value);
  const usable = fridgeUsable(fridge, today);
  const pastCount = fridge.items.length - usable.length;
  if (typed.length === 0 && fridge.items.length === 0) { return; }

  function say(text) {
    fridgeMessage.textContent = text;
    fridgeMessage.hidden = false;
  }
  const pastNote = pastCount > 0 ? "Food past its date isn't counted here." : "";

  const recipes = loadRecipes();
  if (recipes === null) { say("Sorry, your saved recipes couldn't be read."); return; }
  const shopping = loadShopping();   // null if damaged: we only read, so that is fine
  const pantry = shopping ? shopping.pantry : [];
  const soon = usable.filter(function (x) { return x.date !== null && fridgeDaysLeft(x.date, today) <= FRIDGE_SOON_DAYS; });
  const names = usable.map(function (x) { return x.name; }).concat(typed);
  const ranked = rankByFridge(recipes, names, pantry, soon);

  title.hidden = false;
  if (ranked.length === 0) {
    say(names.length === 0 ? pastNote
      : ("No saved recipe uses these yet. Try a simpler word, like “chicken” instead of “chicken breast”. " + pastNote).trim());
    return;
  }

  ranked.slice(0, 20).forEach(function (result) {
    const block = document.createElement("div");
    block.className = "fridge-result";

    const box = document.createElement("div");
    box.className = "pick-result";
    box.append(makeRecipeButton(result.recipe));
    block.append(box);

    if (result.uses.length > 0) {
      const uses = document.createElement("p");
      uses.className = "fridge-status soon";
      uses.textContent = "Uses your " + result.uses.map(function (x) {
        return x.name + " (" + fridgeDateLabel(x.date, today).toLowerCase() + ")";
      }).join(", ");
      block.append(uses);
    }

    const status = document.createElement("p");
    status.className = "fridge-status";
    if (result.missing.length === 0) {
      status.classList.add("complete");
      status.textContent = "You have everything (" + result.have.length + " of " + result.total + ")";
    } else {
      status.textContent = "You have " + result.have.length + " of " + result.total + ". Missing: " + result.missing.join(", ");
    }
    block.append(status);
    fridgeResults.append(block);
  });

  const more = ranked.length > 20 ? "Showing the best 20 of " + ranked.length + " recipes. " : "";
  if (more + pastNote) { say((more + pastNote).trim()); }
}

// ---------- Adding ----------

function chosenFridgeWhen() {
  return document.querySelector('input[name="fridge-when"]:checked').value;
}

document.getElementById("fridge-when").addEventListener("change", function () {
  const pick = chosenFridgeWhen() === "pick";
  fridgeDateBox.hidden = !pick;
  if (pick && !fridgeDateBox.value) { fridgeDateBox.value = localDateText(); }
});

document.getElementById("fridge-add").addEventListener("click", function () {
  hideFridgeUndo();
  const names = parseFridgeText(fridgeInput.value);
  if (names.length === 0) { showFridgeNote("Type a food first, like “spinach”."); return; }
  const when = chosenFridgeWhen();
  if (when === "pick" && !fridgeDateBox.value) { showFridgeNote("Pick a date first, or choose “No date”."); return; }
  const today = localDateText();
  const date = when === "" ? null : when === "pick" ? fridgeDateBox.value : addDays(today, Number(when));

  let changed = 0;
  const saved = updateFridge(function (f) {
    const result = addToFridge(f, names, date, today, makeId);
    changed = result.changed;
    return result.fridge;
  });
  if (!saved) { return; }
  // Start fresh for the next food.
  fridgeInput.value = "";
  document.querySelector('input[name="fridge-when"][value=""]').checked = true;
  fridgeDateBox.value = "";
  fridgeDateBox.hidden = true;
  renderFridge();
  showFridgeNote(changed === 0 ? "That's already on your list." : "✓ Added to your fridge.");
});

fridgeInput.addEventListener("input", function () {
  showFridgeNote("");
  renderFridgeResults();
});

// ---------- Opening and closing ----------

function openFridge() {
  homeMessage.hidden = true;
  pickCard.hidden = true;
  fridgeOpenId = null;
  hideFridgeUndo();
  showFridgeNote("");
  fridgeCard.hidden = false;
  renderFridge();
  // With a saved list, show it; the keyboard would cover it. With nothing saved, start typing.
  if (fridgeList.hidden) {
    fridgeInput.focus();
  } else {
    document.getElementById("fridge-title").focus({ preventScroll: true });
    fridgeCard.scrollIntoView({ block: "start" });
  }
}

document.getElementById("fridge-button").addEventListener("click", openFridge);
document.getElementById("fridge-nudge").addEventListener("click", openFridge);
document.getElementById("fridge-close").addEventListener("click", function () {
  fridgeCard.hidden = true;
});
// Opening the dice closes the fridge box, so only one box is open.
document.getElementById("pick-button").addEventListener("click", function () {
  fridgeCard.hidden = true;
});

// The app can stay open overnight: work out "days left" again when it comes back on a new day.
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible" && fridgeShownDay !== localDateText()) {
    fridgeShownDay = localDateText();
    renderFridge();
  }
});

renderFridgeNudge();
