// app.js: how the cookbook BEHAVES.
// index.html = what's on the page, style.css = how it looks, this file = what it does.

// ---------- Home Screen check ----------
// Your recipes must be saved inside the Home Screen app, not in a Safari tab
// (they keep separate storage, and Safari may clear its copy). So we check
// which one you're in and show the right message.

// "standalone" means "opened from the Home Screen icon, without Safari's address bar".
// iPhones report it with navigator.standalone; other browsers use the display-mode check.
const openedFromHomeScreen =
  window.navigator.standalone === true ||
  window.matchMedia("(display-mode: standalone)").matches;

// Find the two messages in index.html by their id.
const installHelp = document.getElementById("install-help");
const installedNote = document.getElementById("installed-note");

// Show one message and hide the other.
// ("hidden = false" means "show it"; "hidden = true" means "hide it".)
if (openedFromHomeScreen) {
  installedNote.hidden = false;
  installHelp.hidden = true;
} else {
  installHelp.hidden = false;
  installedNote.hidden = true;
}

// ---------- Switching screens ----------
// The app has "screens" (home, recipe page, recipe form). We show one and hide the others.

const homeScreen = document.getElementById("home-screen");
const formScreen = document.getElementById("recipe-form-screen");
const viewScreen = document.getElementById("recipe-view-screen");
const cookingScreen = document.getElementById("cooking-screen");
const settingsScreen = document.getElementById("settings-screen");
const planScreen = document.getElementById("plan-screen");   // This Week (Version 31, js/plan-ui.js)
const shopScreen = document.getElementById("shop-screen");   // Shopping (Version 34, js/shopping-ui.js)
const plannerScreen = document.getElementById("planner-screen");   // Plan for me (Version 39, js/planner-ui.js)

// The tab bar (iPhone) / sidebar (iPad) buttons (Version 23).
const cookbookTab = document.getElementById("tab-cookbook");
const settingsTab = document.getElementById("tab-settings");
const planTab = document.getElementById("tab-plan");
const shopTab = document.getElementById("tab-shop");

// True while a recipe was opened from This Week, so its Back button returns there (Version 31, js/plan-ui.js).
let backToPlan = false;
// True while a recipe was opened from "Plan for me", so its Back button returns to the suggestion (Version 39).
let backToPlanner = false;

// A "function" is a named set of instructions we can reuse.
// This one shows the screen you give it and hides the rest.
function showScreen(screenToShow) {
  homeScreen.hidden = screenToShow !== homeScreen;
  formScreen.hidden = screenToShow !== formScreen;
  viewScreen.hidden = screenToShow !== viewScreen;
  cookingScreen.hidden = screenToShow !== cookingScreen;
  settingsScreen.hidden = screenToShow !== settingsScreen;
  planScreen.hidden = screenToShow !== planScreen;
  shopScreen.hidden = screenToShow !== shopScreen;
  plannerScreen.hidden = screenToShow !== plannerScreen;
  if (screenToShow !== viewScreen && screenToShow !== cookingScreen && screenToShow !== formScreen) { backToPlanner = false; }
  // Leaving the recipe / cooking / form screens for a main screen forgets "came from This Week".
  if (screenToShow === homeScreen || screenToShow === settingsScreen || screenToShow === planScreen || screenToShow === shopScreen || screenToShow === plannerScreen) { backToPlan = false; }

  // Tell style.css which screen is showing. It hides the tab bar on the form
  // (so a half-typed recipe isn't left by accident) and while cooking (more room).
  document.body.dataset.screen = screenToShow.id;

  // Light up the right tab. Everything except This Week, Shopping and Settings belongs to the Cookbook tab.
  const activeTab = screenToShow === settingsScreen ? settingsTab : (screenToShow === planScreen || screenToShow === plannerScreen ? planTab : (screenToShow === shopScreen ? shopTab : cookbookTab));
  [cookbookTab, planTab, shopTab, settingsTab].forEach(function (tab) {
    if (tab === activeTab) { tab.setAttribute("aria-current", "page"); } else { tab.removeAttribute("aria-current"); }
  });
  window.scrollTo(0, 0); // jump back to the top of the page
  if (screenToShow === homeScreen) {
    flowRestore(); // a hidden Cover Flow forgets where it was; put it back (js/cookbook-views.js)
  }
}

// Tapping a tab. "Cookbook" always goes back to the list, even from a recipe page.
cookbookTab.addEventListener("click", function () {
  homeMessage.hidden = true;
  showScreen(homeScreen);
});
planTab.addEventListener("click", function () {
  showScreen(planScreen);
  if (typeof openPlanScreen === "function") { openPlanScreen(); }   // js/plan-ui.js
});
shopTab.addEventListener("click", function () {
  showScreen(shopScreen);
  if (typeof openShopScreen === "function") { openShopScreen(); }   // js/shopping-ui.js
});
settingsTab.addEventListener("click", function () {
  backupMessage.hidden = true; // an old "✓ Backup saved" message would be confusing later
  showScreen(settingsScreen);
  if (typeof updatePhotoLine === "function") { updatePhotoLine(); }   // js/sync-ui.js
});

// ---------- The recipe form ----------

const form = document.getElementById("recipe-form");
const sourceField = document.getElementById("source-field");
const formMessage = document.getElementById("form-message");
const formHeading = document.getElementById("form-heading");
const kindField = document.getElementById("kind-field");
const tagChips = document.getElementById("tag-chips");

// Which recipe the form is editing. null means "a new recipe".
let editingId = null;

// ---------- The photo box on the form (Version 30) ----------
// formPhoto is the note { id, w, h } of the photo the form would save, or null for none.
// A newly picked picture is shrunk and stored on the phone right away; the recipe only keeps it on Save.
let formPhoto = null;
const formPhotoImage = document.getElementById("form-photo");
const photoHint = document.getElementById("photo-hint");
const photoRemoveButton = document.getElementById("photo-remove");

function showPhotoHint(text) {
  photoHint.textContent = text;
  photoHint.hidden = !text;
}

function setFormPhoto(note) {
  formPhoto = note ? { id: note.id, w: note.w, h: note.h } : null;
  formPhotoImage.hidden = true;
  formPhotoImage.removeAttribute("src");
  photoRemoveButton.hidden = formPhoto === null;
  document.getElementById("photo-take").textContent = formPhoto ? "Take a new photo" : "Take photo";
  showPhotoHint("");
  if (formPhoto) {
    const wanted = formPhoto.id;
    photoUrl(wanted).then(function (url) {
      if (formPhoto && formPhoto.id === wanted) {
        if (url) { formPhotoImage.src = url; formPhotoImage.hidden = false; }
        else { showPhotoHint("This photo is still coming from the cloud. It will show here once it has arrived."); }
      }
    });
  }
}

function pickedPhoto(input) {
  const file = input.files && input.files[0];
  input.value = "";                      // so picking the same picture twice still works
  if (!file) { return; }
  showPhotoHint("Getting your photo ready…");
  shrinkPhoto(file).then(function (shrunk) {
    const id = makeId().replace(/[^A-Za-z0-9_-]/g, "");
    return photoStore.put(id, shrunk.blob).then(function () {
      setFormPhoto({ id: id, w: shrunk.w, h: shrunk.h });
    });
  }).catch(function () {
    showPhotoHint("Sorry, that photo couldn't be used. Try another one.");
  });
}

document.getElementById("photo-take").addEventListener("click", function () {
  document.getElementById("photo-input-camera").click();
});
document.getElementById("photo-choose").addEventListener("click", function () {
  document.getElementById("photo-input-library").click();
});
document.getElementById("photo-input-camera").addEventListener("change", function (event) { pickedPhoto(event.target); });
document.getElementById("photo-input-library").addEventListener("change", function (event) { pickedPhoto(event.target); });
photoRemoveButton.addEventListener("click", function () { setFormPhoto(null); });

// "Add a recipe" button → open an empty form.
document.getElementById("add-recipe-button").addEventListener("click", function () {
  editingId = null;
  formHeading.textContent = "New recipe";
  kindField.hidden = false;    // a new recipe asks where it's from
  form.reset();                // empty all the boxes
  renderTagChips([]);          // all known tags, none ticked
  resetList(ingredientsList);  // back to one empty ingredient box
  resetList(stepsList);        // back to one empty step box
  updateSourceField();         // hide the Source box again
  formMessage.hidden = true;   // hide any old message
  homeMessage.hidden = true;   // and the "Saved" message on the home screen
  autofillCard.hidden = false; // "Fill in automatically" is only for new recipes
  autofillMessage.hidden = true;
  updateAutofillButton();      // "Fill in" (the box is empty again)
  quickAdding = null;
  setFormPhoto(null);
  showScreen(formScreen);
});

// "Cancel" button → go back without saving: to the recipe if editing, otherwise home.
document.getElementById("cancel-button").addEventListener("click", function () {
  if (editingId) {
    showRecipe(editingId, false);
  } else {
    showScreen(homeScreen);
  }
});

// Show the Source box only for recipes "From somewhere else".
function updateSourceField() {
  const kind = form.elements.kind.value; // "mine" or "elsewhere"
  sourceField.hidden = kind !== "elsewhere";
}
// Run it whenever one of the kind choices changes.
form.addEventListener("change", function (event) {
  if (event.target.name === "kind") {
    updateSourceField();
  }
});

// "Save recipe" button. The browser first checks that a title was typed (because of "required").
form.addEventListener("submit", function (event) {
  // Normally a form "sends" itself and reloads the page. We stop that.
  event.preventDefault();

  // A tag typed in the "New tag" box but not added yet still counts.
  addTypedTag();

  // Collect everything from the form into one "recipe" (see recipeFromForm below).
  const recipe = recipeFromForm();
  if (event.submitter) { quickAdding = null; }   // tapped Save itself, not "Add"

  // A title of only spaces doesn't count.
  if (recipe.current.title === "") {
    formMessage.textContent = "Please give the recipe a title.";
    formMessage.hidden = false;
    form.elements.title.focus();
    return;
  }

  if (formPhoto) { recipe.photo = formPhoto; }    // last field, only when there is a photo

  // Editing? Save the changes into the existing recipe instead (see saveEditedRecipe below).
  if (editingId) {
    const editResult = saveEditedRecipe(editingId, recipe);
    if (!editResult.ok) {
      formMessage.textContent = editResult.problem;
      formMessage.hidden = false;
      return;
    }
    refreshHome();
    showRecipe(editingId, false);
    showViewMessage("✓ Changes saved.");
    return;
  }

  // Try to save it. If something goes wrong, stay on the form and explain, so nothing is lost.
  const result = saveNewRecipe(recipe);
  if (!result.ok) {
    formMessage.textContent = result.problem;
    formMessage.hidden = false;
    return;
  }

  // Saved! Go home and say so.
  if (quickAdding) {
    showHomeMessage("✓ Saved “" + recipe.current.title + "”" +
      (quickAdding.guessed ? " with a guess at its main ingredients" : "") +
      ". Open it and tap Edit to add more any time.");
    quickAdding = null;
  } else {
    showHomeMessage("✓ Saved “" + recipe.current.title + "”.");
  }
  refreshHome();
  showScreen(homeScreen);
});

// ---------- Tags ----------
// The starter tags are always offered. Your own tags are remembered simply by being
// on a saved recipe: every tag used on any recipe is offered next time.

const STARTER_TAGS = ["breakfast", "lunch", "dinner", "dessert", "quick", "vegetarian"];
const newTagBox = document.getElementById("new-tag");

// Tidy a typed tag: lower case, no extra spaces, at most 30 letters. "  Soup  " → "soup".
function cleanTag(text) {
  return text.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 30);
}

// Every tag to offer: the starter tags first, then your own tags A to Z.
function knownTags() {
  const own = [];
  (loadRecipes() || []).forEach(function (recipe) {
    [recipe.current, recipe.original].forEach(function (version) {
      if (!version) {
        return;
      }
      version.tags.forEach(function (tag) {
        if (STARTER_TAGS.indexOf(tag) === -1 && own.indexOf(tag) === -1) {
          own.push(tag);
        }
      });
    });
  });
  own.sort(function (a, b) { return a.localeCompare(b); });
  return STARTER_TAGS.concat(own);
}

// Make one tag chip (a checkbox that looks like a pill) and add it to the form.
function addTagChip(tag, checked) {
  const chip = document.createElement("label");
  chip.className = "chip";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.name = "tags";
  box.value = tag;
  box.checked = checked;
  const text = document.createElement("span");
  text.textContent = tag;
  chip.append(box, text);
  tagChips.append(chip);
}

// Fill the tag area with every known tag, ticking the ones in "selected".
function renderTagChips(selected) {
  tagChips.innerHTML = "";
  knownTags().forEach(function (tag) {
    addTagChip(tag, selected.indexOf(tag) !== -1);
  });
  // A recipe's tag that isn't known yet (shouldn't happen, but just in case) still gets a chip.
  selected.forEach(function (tag) {
    if (knownTags().indexOf(tag) === -1) {
      addTagChip(tag, true);
    }
  });
  newTagBox.value = "";
}

// Add the tag typed in the "New tag" box: tick its chip, making one if it's new.
function addTypedTag() {
  const tag = cleanTag(newTagBox.value);
  newTagBox.value = "";
  if (tag === "") {
    return;
  }
  const existing = Array.from(tagChips.querySelectorAll('input[name="tags"]')).find(function (box) {
    return box.value === tag;
  });
  if (existing) {
    existing.checked = true;
  } else {
    addTagChip(tag, true);
  }
}

document.getElementById("add-tag-button").addEventListener("click", function () {
  addTypedTag();
  newTagBox.focus(); // ready for another one
});

// The keyboard's Done key in the "New tag" box adds the tag (instead of saving the whole form).
newTagBox.addEventListener("keydown", function (event) {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    addTypedTag();
  }
});

// ---------- Ingredient and step lists ----------
// Instead of one big box, ingredients and steps get one box each.
// "+ Add ingredient" / "+ Add step" (or the keyboard's Next key) adds the next box.

const ingredientsList = document.getElementById("ingredients-list");
const stepsList = document.getElementById("steps-list");

// Add one row (a typing box + a remove button) to a list.
// "afterRow" is optional: if given, the new row goes right after it instead of at the end.
function addRow(list, afterRow) {
  const name = list.dataset.name;       // "ingredients" or "steps" (from data-name in index.html)
  const item = list.dataset.item;       // "ingredient" or "step"

  // Build the row: <li> <textarea> <button>×</button> </li>
  const row = document.createElement("li");

  const box = document.createElement("textarea");
  box.name = name;
  box.rows = 1;
  box.enterKeyHint = "next";            // the iPhone keyboard shows "next" instead of "return"
  // The very first box shows an example; later boxes just say what goes there.
  box.placeholder = list.children.length === 0 ? list.dataset.example : "Next " + item;
  box.setAttribute("aria-label", item);

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "remove-row";
  removeButton.textContent = "×";
  removeButton.setAttribute("aria-label", "Remove this " + item);

  row.append(box);
  if (name === "ingredients") {
    // Ingredient rows also get a ••• button, a strip showing how the line was understood,
    // and a panel (hidden until ••• is tapped) for adjusting the parts.
    const moreButton = document.createElement("button");
    moreButton.type = "button";
    moreButton.className = "more-row";
    moreButton.textContent = "•••";
    moreButton.hidden = true;
    moreButton.setAttribute("aria-expanded", "false");
    moreButton.setAttribute("aria-label", "Adjust the parts of this ingredient");
    row.append(moreButton, removeButton);

    const strip = document.createElement("p");
    strip.className = "understood";
    strip.hidden = true;
    row.append(strip, buildIngredientPanel());
  } else {
    row.append(removeButton);
  }

  // Put the row in the list: after "afterRow" if given, otherwise at the end.
  if (afterRow) {
    afterRow.after(row);
  } else {
    list.append(row);
  }
  numberRows(list);
  return box;
}

// A line ending with ":" ("Brined Lamb:", "For the sauce:") is a section heading, not an
// ingredient or step. `isSectionHeading(line)` lives in js/ingredients.js.

// In the form: show a row as a section heading (no bullet or number) when its text ends with ":".
function markSectionRow(box) {
  box.closest("li").classList.toggle("section-row", isSectionHeading(box.value));
  numberRows(box.closest("ol, ul"));
}

// Write each row's step number (1, 2, 3...) into data-number; style.css shows it.
// After a section heading the numbers start again at 1.
function numberRows(list) {
  let number = 0;
  Array.from(list.children).forEach(function (row) {
    if (row.classList.contains("section-row")) {
      number = 0;
      row.dataset.number = "";
    } else {
      number += 1;
      row.dataset.number = number;
    }
  });
}

// Empty a list and give it a single blank row.
function resetList(list) {
  list.innerHTML = "";
  addRow(list);
}

// Make a typing box exactly as tall as its text, so long steps wrap instead of scrolling.
function fitHeight(box) {
  box.style.height = "auto";
  box.style.height = box.scrollHeight + 2 + "px";
}

// "+ Add ingredient" and "+ Add step" buttons.
document.querySelectorAll(".add-row").forEach(function (button) {
  button.addEventListener("click", function () {
    const list = document.getElementById(button.dataset.list);
    const newBox = addRow(list);
    newBox.focus();   // put the cursor in the new box, ready to type
  });
});

// Things that happen inside the lists. One "listener" per list handles every row in it.
[ingredientsList, stepsList].forEach(function (list) {

  // Keyboard's Next/Return key → start the next row instead of a new line.
  list.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && event.target.tagName === "INPUT") {
      event.preventDefault();   // Enter in the ••• panel must not submit the whole form
      event.target.blur();
    } else if (event.key === "Enter" && !event.isComposing && event.target.tagName === "TEXTAREA") {
      event.preventDefault();
      const currentRow = event.target.closest("li");
      const newBox = addRow(list, currentRow);
      newBox.focus();
    }
  });

  // Typing → grow the box if the text wraps onto more lines.
  list.addEventListener("input", function (event) {
    if (event.target.tagName === "TEXTAREA") {
      fitHeight(event.target);
      markSectionRow(event.target);
      if (list === ingredientsList) {
        refreshIngredientRow(event.target.closest("li"));
      }
    } else if (event.target.closest(".ingredient-panel")) {
      applyIngredientPanel(event.target.closest("li"));
    }
  });

  // ••• button → open or close the parts panel; Done closes it.
  list.addEventListener("click", function (event) {
    const row = event.target.closest("li");
    if (event.target.classList.contains("more-row")) {
      toggleIngredientPanel(row);
    } else if (event.target.classList.contains("panel-done")) {
      toggleIngredientPanel(row, false);
    }
  });

  // × button → remove that row. If it's the only row left, just empty it.
  list.addEventListener("click", function (event) {
    if (event.target.classList.contains("remove-row")) {
      const row = event.target.closest("li");
      if (list.children.length > 1) {
        row.remove();
        numberRows(list);
      } else {
        const box = row.querySelector("textarea");
        box.value = "";
        box.ingredient = null;
        fitHeight(box);
        markSectionRow(box);
        if (list === ingredientsList) {
          refreshIngredientRow(row);
        }
      }
    }
  });
});

// ---------- Ingredient rows: "understood" strip and ••• panel (Version 27) ----------
// Each ingredient box can carry `box.ingredient`, the record for its line. It is only trusted
// while its words (`text`) still match the box. Type something else and the line is read again.

function ingredientOfBox(box) {
  const text = box.value.trim();
  if (text === "") {
    return null;
  }
  if (!box.ingredient || box.ingredient.text !== text) {
    box.ingredient = parseIngredient(text);
  }
  return box.ingredient;
}

// What the form saves for ingredients: a record per non-empty box.
function readIngredients() {
  return Array.from(ingredientsList.querySelectorAll("textarea"))
    .map(ingredientOfBox)
    .filter(function (record) { return record !== null; });
}

function amountBoxText(value) {
  return typeof value === "number" ? amountText(value) : "";
}

// Show how a line was understood: "2 · cup · flour · sifted" (+ a Check tag if unsure).
function refreshIngredientRow(row) {
  const box = row.querySelector("textarea");
  const strip = row.querySelector(".understood");
  const more = row.querySelector(".more-row");
  const record = ingredientOfBox(box);
  if (record === null || record.heading) {
    strip.hidden = true;
    more.hidden = true;
    toggleIngredientPanel(row, false);
    return;
  }
  more.hidden = false;
  strip.hidden = false;
  strip.textContent = "";
  if (record.check === "as-written") {
    strip.append("No amount, so it is used as written");
  } else {
    const bits = [];
    if (record.amount) {
      bits.push(amountText(record.amount.from) +
        (record.amount.to !== record.amount.from ? "-" + amountText(record.amount.to) : ""));
    }
    if (record.unit) { bits.push(record.unit); }
    if (record.size) { bits.push("(" + record.size + ")"); }
    if (record.item) { bits.push(record.item); }
    if (record.prep) { bits.push(record.prep); }
    if (record.optional) { bits.push("optional"); }
    strip.append(bits.join(" · "));
  }
  if (record.check === "please-check") {
    const flag = document.createElement("span");
    flag.className = "check-flag";
    flag.textContent = "Check";
    strip.append(" ", flag);
  }
  if (!row.querySelector(".ingredient-panel").hidden) {
    fillIngredientPanel(row);
  }
}

const PANEL_FIELDS = [
  { key: "from", label: "Amount", hint: "e.g. 2 or 1½", half: true },
  { key: "to", label: "Up to (a range)", hint: "optional", half: true },
  { key: "unit", label: "Unit", hint: "e.g. cup, tbsp, g" },
  { key: "item", label: "Ingredient", hint: "e.g. flour" },
  { key: "size", label: "Package size", hint: "e.g. 14 oz" },
  { key: "prep", label: "Prep", hint: "e.g. chopped" }
];

function buildIngredientPanel() {
  const panel = document.createElement("div");
  panel.className = "ingredient-panel";
  panel.hidden = true;
  let pair = null;
  PANEL_FIELDS.forEach(function (field) {
    const label = document.createElement("label");
    label.className = "panel-field";
    const name = document.createElement("span");
    name.textContent = field.label;
    const input = document.createElement("input");
    input.type = "text";
    input.dataset.part = field.key;
    input.placeholder = field.hint;
    if (field.key === "from" || field.key === "to") {
      input.inputMode = "decimal";
    }
    input.autocomplete = "off";
    label.append(name, input);
    if (field.half) {
      if (!pair) {
        pair = document.createElement("div");
        pair.className = "panel-pair";
        panel.append(pair);
      }
      pair.append(label);
    } else {
      panel.append(label);
    }
  });
  const optionalLabel = document.createElement("label");
  optionalLabel.className = "panel-optional";
  const optionalBox = document.createElement("input");
  optionalBox.type = "checkbox";
  optionalBox.dataset.part = "optional";
  optionalLabel.append(optionalBox, " Optional");
  const done = document.createElement("button");
  done.type = "button";
  done.className = "button button-secondary panel-done";
  done.textContent = "Done";
  panel.append(optionalLabel, done);
  return panel;
}

function fillIngredientPanel(row) {
  const record = ingredientOfBox(row.querySelector("textarea"));
  const panel = row.querySelector(".ingredient-panel");
  if (!record || record.heading) {
    return;
  }
  const values = {
    from: record.amount ? amountBoxText(record.amount.from) : "",
    to: record.amount && record.amount.to !== record.amount.from ? amountBoxText(record.amount.to) : "",
    unit: record.unit, item: record.item, size: record.size, prep: record.prep
  };
  panel.querySelectorAll("input[data-part]").forEach(function (input) {
    if (input.dataset.part === "optional") {
      input.checked = record.optional === true;
    } else if (document.activeElement !== input) {
      input.value = values[input.dataset.part];
    }
  });
}

function toggleIngredientPanel(row, open) {
  const panel = row.querySelector(".ingredient-panel");
  const more = row.querySelector(".more-row");
  if (!panel) {
    return;
  }
  const show = open === undefined ? panel.hidden : open;
  if (show) {
    // Only one panel is open at a time.
    ingredientsList.querySelectorAll("li").forEach(function (other) {
      if (other !== row) { toggleIngredientPanel(other, false); }
    });
    fillIngredientPanel(row);
  }
  panel.hidden = !show;
  more.setAttribute("aria-expanded", String(show));
}

// A panel box changed → rebuild the record and the words of the line from the parts.
function applyIngredientPanel(row) {
  const panel = row.querySelector(".ingredient-panel");
  const box = row.querySelector("textarea");
  const get = function (key) { return panel.querySelector('[data-part="' + key + '"]').value; };
  const number = function (text) { return text.trim() === "" ? null : amountToNumber(text.trim()); };
  const record = ingredientFromParts({
    from: number(get("from")),
    to: number(get("to")),
    unit: get("unit"),
    item: get("item"),
    size: get("size"),
    prep: get("prep"),
    optional: panel.querySelector('[data-part="optional"]').checked
  });
  box.value = record ? record.text : "";
  box.ingredient = record;
  fitHeight(box);
  markSectionRow(box);
  refreshIngredientRow(row);
}

// Read what's typed in a list, skipping empty boxes. Step 6 uses this when saving.
function readList(list) {
  return Array.from(list.querySelectorAll("textarea"))
    .map(function (box) { return box.value.trim(); })
    .filter(function (text) { return text !== ""; });
}

// Start each list with one empty row.
resetList(ingredientsList);
resetList(stepsList);

// ======================================================================
// ---------- Saving recipes on the phone ----------
// The phone has a small storage box for each website, called "localStorage".
// It only stores text, so we turn our list of recipes into text (called JSON) to save it,
// and turn it back into a list when we read it.
// ======================================================================

// The name of our "drawer" in the storage box. Never change it, or saved recipes would seem to vanish.
const STORAGE_KEY = "cookbook.recipes";

// Read all saved recipes. Returns a list (empty if nothing saved yet),
// or null if the saved text is damaged. In that case we must NOT overwrite it.
function loadRecipes() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text === null) {
      return []; // nothing saved yet
    }
    const recipes = JSON.parse(text);
    if (!Array.isArray(recipes)) {
      return null;
    }
    upgradeRecipes(recipes);   // old plain ingredient lines become ingredients (in memory)
    return recipes;
  } catch (error) {
    return null;
  }
}

// Version 26: ingredients are small records that keep the original wording (js/ingredients.js).
// Turn any old plain lines into records. Returns true if something was converted.
function upgradeRecipes(recipes) {
  let changed = false;
  recipes.forEach(function (recipe) {
    if (recipe && upgradeIngredients(recipe.current)) { changed = true; }
    if (recipe && upgradeIngredients(recipe.original)) { changed = true; }
  });
  return changed;
}

// Once, when the app opens: save the converted recipes. Before the first conversion, the
// untouched old data is copied to a second drawer (never read by the app), as a safety copy.
const BEFORE_STRUCTURED_KEY = "cookbook.recipesBeforeStructured";
function convertSavedIngredients() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return;
    }
    const recipes = JSON.parse(raw);
    if (!Array.isArray(recipes) || !upgradeRecipes(recipes)) {
      return;                  // damaged (never write) or nothing to convert
    }
    if (localStorage.getItem(BEFORE_STRUCTURED_KEY) === null) {
      localStorage.setItem(BEFORE_STRUCTURED_KEY, raw);   // if this fails, we stop here
    }
    storeRecipes(recipes);
  } catch (error) {
    // leave the saved recipes exactly as they were
  }
}

// Write the whole list of recipes back into storage. Returns true if it worked.
function storeRecipes(recipes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
    if (typeof recipesChanged === "function") { recipesChanged(); }   // js/sync-ui.js: send the change to the cloud soon
    return true;
  } catch (error) {
    return false; // e.g. the phone's storage for this site is full
  }
}

// Make a unique label for each recipe, so we can find it again later.
function makeId() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Today's date on your phone, as text like "2026-10-31".
function todayAsText() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0"); // months count from 0, so add 1
  const day = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + day;
}

// Read the form and build a recipe in the shape described in PLAN.md.
function recipeFromForm() {
  const kind = form.elements.kind.value; // "mine" or "elsewhere"
  const servings = parseInt(form.elements.servings.value, 10);
  const minutes = parseInt(form.elements.time.value, 10);
  const today = todayAsText(); // e.g. "2026-10-31"

  // "current" is the version you see and edit.
  const current = {
    title: form.elements.title.value.trim(),
    ingredients: readIngredients(),   // each box's record (kept if adjusted with •••)
    steps: readList(stepsList),
    servings: Number.isNaN(servings) ? null : servings,  // null = left empty
    timeMinutes: Number.isNaN(minutes) ? null : minutes,
    tags: Array.from(form.querySelectorAll('input[name="tags"]:checked')).map(function (box) {
      return box.value;
    })
  };

  return {
    id: makeId(),
    kind: kind,
    source: kind === "elsewhere" ? form.elements.source.value.trim() : "",
    current: current,
    // For recipes from somewhere else, keep an untouched copy as the "original".
    // (JSON.parse(JSON.stringify(...)) makes a separate copy, so later edits don't change it.)
    original: kind === "elsewhere" ? JSON.parse(JSON.stringify(current)) : null,
    notes: form.elements.notes.value.trim(),
    createdAt: today,
    updatedAt: today
  };
}

// Add one new recipe to the saved list. Returns { ok: true } or { ok: false, problem: "..." }.
function saveNewRecipe(recipe) {
  const recipes = loadRecipes();
  if (recipes === null) {
    return { ok: false, problem: "Sorry, your saved recipes couldn't be read, so nothing was changed. Please tell Claude." };
  }
  recipes.push(recipe);
  if (!storeRecipes(recipes)) {
    return { ok: false, problem: "Sorry, the recipe couldn't be saved. The phone's storage for the cookbook may be full." };
  }
  return { ok: true };
}

// ---------- Home screen messages ----------

const homeMessage = document.getElementById("home-message");
const recipeCount = document.getElementById("recipe-count");

function showHomeMessage(text) {
  homeMessage.textContent = text;
  homeMessage.hidden = false;
}

// Show how many recipes are saved, e.g. "1 recipe saved" or "3 recipes saved".
function updateRecipeCount() {
  const recipes = loadRecipes();
  if (recipes === null) {
    recipeCount.textContent = "Your saved recipes couldn't be read.";
  } else if (recipes.length === 0) {
    recipeCount.textContent = "No recipes saved yet.";
  } else if (recipes.length === 1) {
    recipeCount.textContent = "1 recipe saved";
  } else {
    recipeCount.textContent = recipes.length + " recipes saved";
  }
}

// ======================================================================
// ---------- The list of recipes (home screen) ----------
// ======================================================================

const recipeList = document.getElementById("recipe-list");
const emptyNote = document.getElementById("empty-note");

// Turn minutes into friendly text: 30 → "30 min", 75 → "1 hr 15 min".
function describeTime(minutes) {
  if (!minutes) {
    return "";
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return rest + " min";
  }
  return hours + " hr" + (rest ? " " + rest + " min" : "");
}

// Build a short details line like "30 min · Serves 4 · dinner, quick". Empty parts are left out.
function describeRecipe(recipe, includeTags) {
  const parts = [];
  if (recipe.current.timeMinutes) {
    parts.push(describeTime(recipe.current.timeMinutes));
  }
  if (recipe.current.servings) {
    parts.push("Serves " + recipe.current.servings);
  }
  if (includeTags && recipe.current.tags.length > 0) {
    parts.push(recipe.current.tags.join(", "));
  }
  return parts.join(" · ");
}

// ---------- Search ----------
// Typing in the search box shows only recipes whose title, ingredients or tags contain
// every word you typed. Upper/lower case and accents don't matter ("jalapeno" finds "Jalapeño").

const searchForm = document.getElementById("search-form");
const searchBox = document.getElementById("search-box");
const searchClear = document.getElementById("search-clear");
const searchResult = document.getElementById("search-result");

// Make text easy to compare: lower case, accents removed. "Jalapeño" → "jalapeno".
function simplify(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Does this recipe match all the typed words? (Only "my version" is searched, not the original.)
function matchesSearch(recipe, words) {
  const c = recipe.current;
  const haystack = simplify([c.title].concat(ingredientTexts(c.ingredients), c.tags).join("\n"));
  return words.every(function (word) { return haystack.indexOf(word) !== -1; });
}

// Re-filter the list on every letter typed.
searchBox.addEventListener("input", function () {
  renderRecipeList();
});

// × button → empty the box and show everything again.
searchClear.addEventListener("click", function () {
  searchBox.value = "";
  renderRecipeList();
  searchBox.focus();
});

// The keyboard's Search key → just hide the keyboard (the list is already filtered).
searchForm.addEventListener("submit", function (event) {
  event.preventDefault();
  searchBox.blur();
});

// Fill the home screen list with every saved recipe, A to Z.
// Note: we only ever set "textContent" (plain text), never raw HTML,
// so unusual characters in a recipe can't break the page.
function renderRecipeList() {
  recipeList.innerHTML = ""; // start from an empty list
  const recipes = loadRecipes();
  if (recipes === null) {
    emptyNote.hidden = true; // the count line at the top already says they couldn't be read
    renderCookbookViews([], [], recipeList); // (js/cookbook-views.js) hides every view
    return;
  }
  emptyNote.hidden = recipes.length > 0;

  // Search: only offer it once there are recipes, then keep only the matching ones.
  searchForm.hidden = recipes.length === 0;
  const typed = searchBox.value.trim();
  const words = simplify(typed).split(/\s+/).filter(Boolean);
  // The tag chosen in the filter row (viewTag, from js/cookbook-views.js) narrows it further.
  // It is checked against the tags actually in use first, so a tag nobody has any more is dropped.
  const tagInUse = viewTag !== "" && recipes.some(function (r) { return r.current.tags.indexOf(viewTag) !== -1; });
  const tagWanted = tagInUse ? viewTag : "";
  const shown = recipes.filter(function (recipe) {
    return (words.length === 0 || matchesSearch(recipe, words)) &&
      (tagWanted === "" || recipe.current.tags.indexOf(tagWanted) !== -1);
  });
  searchClear.hidden = searchBox.value === "";
  searchResult.hidden = (words.length === 0 && tagWanted === "") || recipes.length === 0;
  if (shown.length === 0) {
    searchResult.textContent = words.length === 0
      ? "Nothing here yet."
      : "Nothing matches “" + typed + "”.";
  } else {
    searchResult.textContent = shown.length + " of " + recipesWord(recipes.length);
  }

  // Sort A to Z by title, ignoring upper/lower case.
  const sorted = shown.slice().sort(function (a, b) {
    return a.current.title.localeCompare(b.current.title, undefined, { sensitivity: "base" });
  });

  // Draw them in the chosen view: Cover Flow, Grid or List (js/cookbook-views.js).
  renderCookbookViews(sorted, recipes, recipeList);
}

// Build one tappable recipe row: title, details underneath, and "›". Tapping opens the recipe.
// Used by the list and by "What should I cook?".
function makeRecipeButton(recipe) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "recipe-row";

  const title = document.createElement("span");
  title.className = "recipe-row-title";
  title.textContent = recipe.current.title;
  button.append(title);

  const detailsText = describeRecipe(recipe, true);
  if (detailsText) {
    const details = document.createElement("span");
    details.className = "recipe-row-details";
    details.textContent = detailsText;
    button.append(details);
  }

  // Tapping the row opens that recipe.
  button.addEventListener("click", function () {
    showRecipe(recipe.id);
  });

  return button;
}

// ======================================================================
// ---------- One recipe's page ----------
// ======================================================================

// Fill a list (<ul> or <ol>) with one item per line of text.
// Steps also get their number in "data-number", which style.css shows in a circle (Version 23).
function fillList(listElement, items) {
  listElement.innerHTML = "";
  let afterHeading = false;
  let number = 0;
  let sawCheck = false;
  items.forEach(function (entry) {
    const text = ingredientText(entry);     // an ingredient record or a plain step line
    const item = document.createElement("li");
    item.textContent = text;
    if (typeof entry === "object" && entry.check === "please-check") {
      const flag = document.createElement("span");   // "Check": the reader wasn't sure of this line
      flag.className = "check-flag";
      flag.textContent = "Check";
      item.append(" ", flag);
      sawCheck = true;
    }
    if (isSectionHeading(text)) {
      item.className = "section-heading";   // bold, no bullet or number
      afterHeading = true;
      number = 0;                            // numbers start again at 1 after a heading
    } else {
      if (afterHeading) {
        item.value = 1;
        afterHeading = false;
      }
      number = number + 1;
      item.dataset.number = number;
    }
    listElement.append(item);
  });
  return sawCheck;   // true if any line got a "Check" tag
}

// Which recipe the recipe page is showing, and whether it's showing the original.
let shownRecipeId = null;
let showingOriginal = false;

// Open the page for the recipe with this id.
// If "original" is true (recipes from somewhere else only), show the original instead of my version.
function showRecipe(id, original) {
  const recipes = loadRecipes() || [];
  const recipe = recipes.find(function (r) { return r.id === id; });
  if (!recipe) {
    return; // shouldn't happen, but don't crash if it does
  }
  const hasOriginal = recipe.kind === "elsewhere" && recipe.original !== null;
  shownRecipeId = id;
  showingOriginal = Boolean(original) && hasOriginal;
  viewMessage.hidden = true;

  // "current" is the version we're about to show: the original, or my version.
  const current = showingOriginal ? recipe.original : recipe.current;

  document.getElementById("view-title").textContent = current.title;

  const details = document.getElementById("view-details");
  details.textContent = describeRecipe({ current: current }, false);
  details.hidden = details.textContent === "";

  // Source: "From: ..." If it's a web link, make it tappable (opens in Safari).
  const source = document.getElementById("view-source");
  source.innerHTML = "";
  source.hidden = !(recipe.kind === "elsewhere" && recipe.source);
  if (!source.hidden) {
    source.append("From: ");
    if (/^https?:\/\//i.test(recipe.source)) {
      const link = document.createElement("a");
      link.href = recipe.source;
      link.textContent = recipe.source;
      link.target = "_blank";       // open in Safari, not inside the app
      link.rel = "noopener";
      source.append(link);
    } else {
      source.append(recipe.source);
    }
  }

  // Tags as pills.
  const tags = document.getElementById("view-tags");
  tags.innerHTML = "";
  current.tags.forEach(function (tag) {
    const pill = document.createElement("span");
    pill.className = "tag";
    pill.textContent = tag;
    tags.append(pill);
  });
  tags.hidden = current.tags.length === 0;

  // The photo belongs to my version, so it's hidden while looking at the original.
  const viewPhoto = document.getElementById("view-photo");
  viewPhoto.hidden = true;
  viewPhoto.removeAttribute("src");
  if (recipe.photo && !showingOriginal) {
    const wanted = recipe.photo.id;
    photoUrl(wanted).then(function (url) {
      if (url && shownRecipeId === id && !showingOriginal) { viewPhoto.src = url; viewPhoto.hidden = false; }
    });
  }

  // Notes (only if there are any).
  document.getElementById("view-notes").textContent = recipe.notes;
  document.getElementById("view-notes-box").hidden = !recipe.notes;

  // Ingredients and steps (each section hidden if empty).
  document.getElementById("view-check-hint").hidden =
    !fillList(document.getElementById("view-ingredients"), current.ingredients);
  document.getElementById("view-ingredients-section").hidden = current.ingredients.length === 0;
  fillList(document.getElementById("view-steps"), current.steps);
  document.getElementById("view-steps-section").hidden = current.steps.length === 0;

  // Buttons: which ones make sense right now?
  const changed = hasOriginal && fingerprint(recipe.current) !== fingerprint(recipe.original);
  document.getElementById("original-banner").hidden = !showingOriginal;
  document.getElementById("edit-button").hidden = showingOriginal;
  document.getElementById("view-original-button").hidden = showingOriginal || !hasOriginal;
  document.getElementById("back-to-mine-button").hidden = !showingOriginal;
  document.getElementById("reset-button").hidden = !showingOriginal || !changed;
  document.getElementById("unchanged-note").hidden = !showingOriginal || changed;
  document.getElementById("delete-button").hidden = showingOriginal;
  document.getElementById("start-cooking-button").hidden = showingOriginal;

  showScreen(viewScreen);
}

const viewMessage = document.getElementById("view-message");

function showViewMessage(text) {
  viewMessage.textContent = text;
  viewMessage.hidden = false;
}

// Refresh everything on the home screen after saved recipes change.
function refreshHome() {
  updateRecipeCount();
  renderRecipeList();
  updateBackupReminder();
  pickCard.hidden = true; // an old pick might be out of date now
  if (typeof renderFridge === "function") { renderFridge(); } // fridge results may be out of date too
}

// Find one recipe, change it with "change", and store everything again.
// Returns { ok: true } or { ok: false, problem: "..." }, like saveNewRecipe.
function changeRecipe(id, change) {
  const recipes = loadRecipes();
  if (recipes === null) {
    return { ok: false, problem: "Sorry, your saved recipes couldn't be read, so nothing was changed. Please tell Claude." };
  }
  const index = recipes.findIndex(function (r) { return r.id === id; });
  if (index === -1) {
    return { ok: false, problem: "Sorry, that recipe couldn't be found. Nothing was changed." };
  }
  change(recipes, index);
  if (!storeRecipes(recipes)) {
    return { ok: false, problem: "Sorry, the change couldn't be saved. The phone's storage for the cookbook may be full." };
  }
  return { ok: true };
}

// ======================================================================
// ---------- Edit, delete, original ----------
// ======================================================================

// Fill a list of typing boxes (ingredients or steps) with saved items.
function fillEditList(list, items) {
  list.innerHTML = "";
  if (items.length === 0) {
    addRow(list);
    return;
  }
  items.forEach(function (entry) {
    const box = addRow(list);
    box.value = ingredientText(entry);   // ingredient records show their original wording
    markSectionRow(box);
    if (list === ingredientsList) {
      // Keep the saved record (so a fix made with ••• survives); plain text gets read.
      box.ingredient = typeof entry === "object" ? cleanIngredient(entry) : null;
      refreshIngredientRow(box.closest("li"));
    }
  });
}

// "Edit recipe" → open the form, filled in with my version of the recipe.
document.getElementById("edit-button").addEventListener("click", function () {
  const recipe = (loadRecipes() || []).find(function (r) { return r.id === shownRecipeId; });
  if (!recipe) {
    return;
  }
  const c = recipe.current;
  editingId = recipe.id;
  formHeading.textContent = "Edit recipe";
  kindField.hidden = true;     // the kind stays as it was saved
  autofillCard.hidden = true;  // no "Fill in automatically" when editing
  form.reset();
  formMessage.hidden = true;

  form.elements.kind.value = recipe.kind;
  updateSourceField();
  form.elements.source.value = recipe.source;
  form.elements.title.value = c.title;
  fillEditList(ingredientsList, c.ingredients);
  fillEditList(stepsList, c.steps);
  form.elements.servings.value = c.servings === null ? "" : c.servings;
  form.elements.time.value = c.timeMinutes === null ? "" : c.timeMinutes;
  renderTagChips(c.tags);      // all known tags, with this recipe's ticked
  form.elements.notes.value = recipe.notes;
  setFormPhoto(recipe.photo || null);

  showScreen(formScreen);
  // Boxes can only measure their height once they're on screen, so size them now.
  form.querySelectorAll(".list-editor textarea").forEach(fitHeight);
});

// Save the edited form into the existing recipe. Its id, kind, original and createdAt stay the same.
function saveEditedRecipe(id, fromForm) {
  return changeRecipe(id, function (recipes, index) {
    const recipe = recipes[index];
    recipe.source = fromForm.source;
    recipe.current = fromForm.current;
    recipe.notes = fromForm.notes;
    recipe.updatedAt = todayAsText();
    if (fromForm.photo) { recipe.photo = fromForm.photo; } else { delete recipe.photo; }
  });
}

// "View original" / "Back to my version"
document.getElementById("view-original-button").addEventListener("click", function () {
  showRecipe(shownRecipeId, true);
});
document.getElementById("back-to-mine-button").addEventListener("click", function () {
  showRecipe(shownRecipeId, false);
});

// "Reset to original" → asks first, then makes my version a copy of the original. Notes are kept.
document.getElementById("reset-button").addEventListener("click", function () {
  const ok = window.confirm("Reset to the original?\n\nYour changes to this recipe will be lost. Your notes stay.");
  if (!ok) {
    return;
  }
  const result = changeRecipe(shownRecipeId, function (recipes, index) {
    const recipe = recipes[index];
    recipe.current = JSON.parse(JSON.stringify(recipe.original)); // a separate copy
    recipe.updatedAt = todayAsText();
  });
  if (!result.ok) {
    showViewMessage(result.problem);
    return;
  }
  refreshHome();
  showRecipe(shownRecipeId, false);
  showViewMessage("✓ Reset to the original.");
});

// "Delete recipe" → asks first, then removes it and goes home.
document.getElementById("delete-button").addEventListener("click", function () {
  const recipe = (loadRecipes() || []).find(function (r) { return r.id === shownRecipeId; });
  if (!recipe) {
    return;
  }
  const ok = window.confirm("Delete “" + recipe.current.title + "”?\n\nIt will stay in “Recently deleted” in Settings for 30 days, so you can get it back.");
  if (!ok) {
    return;
  }
  const result = deleteRecipeToTrash(shownRecipeId);
  if (!result.ok) {
    showViewMessage(result.problem);
    return;
  }
  refreshHome();
  showHomeMessage("Deleted “" + recipe.current.title + "”.");
  showScreen(homeScreen);
});

// "‹ My Cookbook" button → back to the list.
document.getElementById("back-button").addEventListener("click", function () {
  if (backToPlanner) {
    showScreen(plannerScreen);   // js/planner-ui.js: the suggestion is still there
    return;
  }
  if (backToPlan) {
    showScreen(planScreen);
    openPlanScreen(true);   // js/plan-ui.js: same week as before
    return;
  }
  homeMessage.hidden = true;
  showScreen(homeScreen);
});

// ======================================================================
// ---------- Cooking screen (step 13) ----------
// ======================================================================

// Finds cooking times in a step, e.g. "20 minutes", "1 1/2 hours", "10-15 min", "30 secs".
// (No "look-behind" in this pattern on purpose: older iPhones don't understand it,
// and one pattern they can't read would stop the whole app from working.)
const NUMBER = "(?:\\d+(?:[.,]\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|[½¼¾⅓⅔])";
const TIME_PATTERN = new RegExp(
  NUMBER + "(?:\\s*(?:-|–|—|to)\\s*" + NUMBER + ")?" +
  "\\s*-?\\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)\\b",
  "gi"
);

// Put a step's text into "element", with every cooking time in bold.
// Only textContent and real elements are used, so odd characters can't break the page.
function appendWithBoldTimes(element, text) {
  let last = 0;
  TIME_PATTERN.lastIndex = 0;
  let match;
  while ((match = TIME_PATTERN.exec(text)) !== null) {
    element.append(text.slice(last, match.index));
    const strong = document.createElement("strong");
    strong.className = "cook-time";
    strong.textContent = match[0];
    element.append(strong);
    last = match.index + match[0].length;
  }
  element.append(text.slice(last));
}

// Fill a cooking list: one big tappable item per line. Tapping ticks it off (or back on).
function fillCookList(listElement, items, boldTimes) {
  listElement.innerHTML = "";
  let number = 0;                         // step numbers start again at 1 after a heading
  items.forEach(function (text, index) {
    const item = document.createElement("li");
    if (isSectionHeading(text)) {
      item.className = "cook-section";    // a section heading: not tickable, not numbered
      item.textContent = text;
      listElement.append(item);
      number = 0;
      return;
    }
    number += 1;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cook-item";
    button.setAttribute("aria-pressed", "false"); // tells screen readers "not ticked"
    button.dataset.number = number;               // shown in the circle for steps (style.css)
    const words = document.createElement("span"); // keeps the text together, next to the tick circle
    words.className = "cook-text";
    words.dataset.index = index;                   // which saved line this is (scaling uses it)
    if (boldTimes) {
      appendWithBoldTimes(words, text);
    } else {
      words.textContent = text;
    }
    button.append(words);
    button.addEventListener("click", function () {
      const done = item.classList.toggle("done");
      button.setAttribute("aria-pressed", done ? "true" : "false");
    });
    item.append(button);
    listElement.append(item);
  });
}

// ----- Keep the screen awake while cooking -----
// "Wake Lock" asks the phone not to dim or lock. Older iPhones don't have it; then nothing happens.
let wakeLock = null;

async function keepAwake() {
  if (!("wakeLock" in navigator) || wakeLock !== null) {
    return;
  }
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", function () { wakeLock = null; });
  } catch (error) {
    wakeLock = null; // e.g. Low Power Mode: the screen just dims as usual
  }
}

function letSleep() {
  if (wakeLock !== null) {
    wakeLock.release().catch(function () {});
    wakeLock = null;
  }
}

// The phone drops the wake lock when you switch apps. Ask again when you come back to cooking.
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible" && !cookingScreen.hidden) {
    keepAwake();
  }
});

// "Start cooking" → open the cooking screen with my version of the recipe. Ticks start empty.
document.getElementById("start-cooking-button").addEventListener("click", function () {
  const recipe = (loadRecipes() || []).find(function (r) { return r.id === shownRecipeId; });
  if (!recipe) {
    return;
  }
  const c = recipe.current;
  document.getElementById("cook-title").textContent = c.title;
  document.getElementById("cook-notes").textContent = recipe.notes;
  document.getElementById("cook-notes-box").hidden = !recipe.notes;
  fillCookList(document.getElementById("cook-ingredients"), ingredientTexts(c.ingredients), false);
  document.getElementById("cook-ingredients-section").hidden = c.ingredients.length === 0;
  fillCookList(document.getElementById("cook-steps"), c.steps, true);
  document.getElementById("cook-steps-section").hidden = c.steps.length === 0;

  // Scaling starts at the saved amounts (1×) every time.
  cookIngredients = c.ingredients;
  cookBaseServings = c.servings;   // a number, or null if the recipe doesn't say
  cookServings = c.servings;
  document.querySelector(".scale-card").hidden = c.ingredients.length === 0;
  document.getElementById("servings-row").hidden = c.servings === null;
  setCookFactor(1);
  closeConverter();   // the converter starts closed each time

  showScreen(cookingScreen);
  keepAwake();
});

// ----- Scaling the recipe (step 14) -----
// Only while cooking: the saved recipe never changes.

let cookIngredients = [];     // the ingredient lines as saved
let cookBaseServings = null;  // servings as saved (or null)
let cookServings = null;      // servings shown right now
let cookFactor = 1;           // 1 = as saved, 2 = double, 0.5 = half, ...

// The amount helpers (AMOUNT, LEADING_AMOUNT, amountToNumber, readAmount, kitchenNumber)
// and scaleIngredient() live in js/ingredients.js.

// Change the amounts on the cooking screen. The ingredient boxes are updated in place,
// so anything already ticked off stays ticked.
function setCookFactor(factor) {
  cookFactor = factor;
  const texts = document.querySelectorAll("#cook-ingredients .cook-text");
  texts.forEach(function (span) {
    const ingredient = cookIngredients[Number(span.dataset.index)];
    span.innerHTML = ""; // empty it (no recipe text goes in through innerHTML)
    const amount = factor === 1 ? null : scaleIngredient(ingredient, factor);
    if (amount === null) {
      span.textContent = ingredientText(ingredient);   // as saved: 1×, or no amount to scale
      return;
    }
    const strong = document.createElement("strong");
    strong.className = "scaled";
    strong.textContent = amount.scaled;
    span.append(amount.before, strong, amount.rest);
  });

  // Servings number, and the − button can't go below 1.
  if (cookBaseServings !== null) {
    document.getElementById("cook-servings").textContent = kitchenNumber(cookServings);
    document.getElementById("servings-less").disabled = cookServings <= 1;
  }

  // Highlight the ×-button that matches (none for, say, 6 of 4 servings).
  document.querySelectorAll(".scale-button").forEach(function (button) {
    const matches = Math.abs(Number(button.dataset.factor) - factor) < 0.0001;
    button.setAttribute("aria-pressed", matches ? "true" : "false");
  });
}

// − / + change the servings by one; the amounts follow.
function changeServings(step) {
  cookServings = Math.max(1, Math.round(cookServings) + step);
  setCookFactor(cookServings / cookBaseServings);
}
document.getElementById("servings-less").addEventListener("click", function () { changeServings(-1); });
document.getElementById("servings-more").addEventListener("click", function () { changeServings(1); });

// ½× 1× 2× 3×
document.querySelectorAll(".scale-button").forEach(function (button) {
  button.addEventListener("click", function () {
    const factor = Number(button.dataset.factor);
    if (cookBaseServings !== null) {
      cookServings = cookBaseServings * factor;
    }
    setCookFactor(factor);
  });
});

// "Done cooking" (top or bottom) → back to the recipe page; the screen may sleep again.
function doneCooking() {
  letSleep();
  showRecipe(shownRecipeId, false);
}
document.getElementById("done-cooking-top").addEventListener("click", doneCooking);
document.getElementById("done-cooking-bottom").addEventListener("click", doneCooking);

// ======================================================================
// ---------- Backup: Export and Import ----------
// Export puts every recipe into one file. You save it in iCloud Drive, so the recipes
// survive even if the phone is lost. Import reads that file back in.
// ======================================================================

// A second "drawer" in the storage box, remembering what the last backup contained.
// Never rename it either, or the reminder would think you never backed up.
const BACKUP_KEY = "cookbook.lastBackup";

const backupReminder = document.getElementById("backup-reminder");
const backupStatus = document.getElementById("backup-status");
const backupMessage = document.getElementById("backup-message");
const importFile = document.getElementById("import-file");

// Turn a recipe into a short "fingerprint" (a number written as text).
// If anything in the recipe changes, the fingerprint changes too. We keep only
// fingerprints (not whole copies) of the backup, so it uses almost no storage.
function fingerprint(recipe) {
  const text = JSON.stringify(recipe);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(36);
}

// Remember "this is what the backup contains": the date and one fingerprint per recipe.
function rememberBackup(recipes) {
  const fingerprints = {};
  recipes.forEach(function (recipe) {
    fingerprints[recipe.id] = fingerprint(recipe);
  });
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ date: todayAsText(), fingerprints: fingerprints }));
  } catch (error) {
    // Not serious: the reminder will just say the recipes aren't backed up.
  }
}

// Read what the last backup contained, or null if there has never been one.
function loadLastBackup() {
  try {
    const saved = JSON.parse(localStorage.getItem(BACKUP_KEY));
    return saved && saved.fingerprints ? saved : null;
  } catch (error) {
    return null;
  }
}

// Count recipes that are new, edited or deleted since the last backup.
function countChangesSinceBackup(recipes, lastBackup) {
  let changes = 0;
  const stillHere = {};
  recipes.forEach(function (recipe) {
    stillHere[recipe.id] = true;
    if (lastBackup.fingerprints[recipe.id] !== fingerprint(recipe)) {
      changes++; // new or edited
    }
  });
  Object.keys(lastBackup.fingerprints).forEach(function (id) {
    if (!stillHere[id]) {
      changes++; // deleted
    }
  });
  return changes;
}

// "1 recipe" / "3 recipes"
function recipesWord(number) {
  return number + (number === 1 ? " recipe" : " recipes");
}

// Show the warning ("N recipes changed since your last backup") or the quiet "all backed up" line.
// The same warning also shows on the home screen as a button that opens Settings (Version 23),
// because Backup itself now lives in Settings.
const backupNudge = document.getElementById("backup-nudge");
const backupNudgeText = document.getElementById("backup-nudge-text");

function showBackupWarning(text) {
  backupReminder.textContent = text;
  backupReminder.hidden = false;
  backupNudgeText.textContent = text;
  backupNudge.hidden = false;
}

function updateBackupReminder() {
  const recipes = loadRecipes();
  const lastBackup = loadLastBackup();
  backupReminder.hidden = true;
  backupStatus.hidden = true;
  backupNudge.hidden = true;
  if (recipes === null) {
    return; // the top of the screen already says the recipes couldn't be read
  }

  if (lastBackup === null) {
    if (recipes.length > 0) {
      showBackupWarning("You haven't made a backup yet. " +
        recipesWord(recipes.length) + (recipes.length === 1 ? " isn't" : " aren't") + " backed up.");
    }
    return;
  }

  const changes = countChangesSinceBackup(recipes, lastBackup);
  if (changes > 0) {
    showBackupWarning(recipesWord(changes) + " changed since your last backup (" + lastBackup.date + ").");
  } else {
    backupStatus.textContent = "✓ All recipes backed up (last backup " + lastBackup.date + ").";
    backupStatus.hidden = false;
  }
}

function showBackupMessage(text) {
  backupMessage.textContent = text;
  backupMessage.hidden = false;
}

// ----- Export -----
document.getElementById("export-button").addEventListener("click", function () {
  homeMessage.hidden = true;
  backupMessage.hidden = true;
  shareReadyButton.hidden = true;

  const recipes = loadRecipes();
  if (recipes === null) {
    showBackupMessage("Sorry, your saved recipes couldn't be read, so there's nothing to export. Please tell Claude.");
    return;
  }
  if (recipes.length === 0) {
    showBackupMessage("There are no recipes to back up yet.");
    return;
  }

  buildBackupFile(recipes).then(function (file) {
    finishExport(file, recipes);
  }).catch(function () {
    showBackupMessage("Sorry, the backup file couldn't be made. Please tell Claude.");
  });
});

// The file's contents: a label saying what it is, the date, every recipe, and (Version 30) each photo as text.
async function buildBackupFile(recipes) {
  const photos = {};
  for (const recipe of recipes) {
    if (recipe.photo && recipe.photo.id && !photos[recipe.photo.id]) {
      const blob = await photoStore.get(recipe.photo.id).catch(function () { return null; });
      if (blob) { photos[recipe.photo.id] = await blobToBase64(blob); }
    }
  }
  const backup = {
    app: "my-cookbook",
    formatVersion: 6,   // 6 = fridge list (Version 41); 5 = shopping list choices (Version 34); 4 = meal plan (Version 31); 3 = photos (Version 30); 2 = structured ingredients (Version 26); older files still import
    exportedAt: todayAsText(),
    recipes: recipes
  };
  if (Object.keys(photos).length > 0) { backup.photos = photos; }
  // Version 31: the meal plan goes along (left out while the plan is empty).
  const plan = typeof loadPlan === "function" ? loadPlan() : null;
  if (plan && plan.entries.length > 0) { backup.plan = plan; }
  // Version 34: ticks, extras, pantry and aisle choices go along (left out while there are none).
  const shopping = typeof loadShopping === "function" ? loadShopping() : null;
  if (shopping && !isShoppingEmpty(shopping)) { backup.shopping = shopping; }
  // Version 41: the fridge list goes along (left out while it is empty).
  const fridge = typeof loadFridge === "function" ? loadFridge() : null;
  if (fridge && fridge.items.length > 0) { backup.fridge = fridge; }
  const fileName = "cookbook-backup-" + todayAsText() + ".json";
  return new File([JSON.stringify(backup, null, 2)], fileName, { type: "application/json" });
}

const shareReadyButton = document.getElementById("share-ready-button");
let preparedBackup = null;     // { file, recipes } while waiting for a fresh tap

// On iPhone, open the Share menu with the file, so you can tap "Save to Files".
function shareBackup(file, recipes) {
  navigator.share({ files: [file] })
    .then(function () {
      // You finished sharing (e.g. saved it to Files): count this as a backup.
      preparedBackup = null;
      shareReadyButton.hidden = true;
      rememberBackup(recipes);
      updateBackupReminder();
      showBackupMessage("✓ Backup of " + recipesWord(recipes.length) + " made. Check it's in iCloud Drive (Files app).");
    })
    .catch(function (error) {
      if (error.name === "AbortError") {
        showBackupMessage("Backup cancelled. Nothing was saved.");
      } else if (error.name === "NotAllowedError") {
        // The phone wants a fresh tap (making a file with photos takes a moment).
        preparedBackup = { file: file, recipes: recipes };
        shareReadyButton.hidden = false;
        showBackupMessage("The backup file is ready. Tap “Share the backup file”.");
      } else {
        showBackupMessage("Sorry, the backup file couldn't be shared. Please tell Claude.");
      }
    });
}

shareReadyButton.addEventListener("click", function () {
  if (preparedBackup) { shareBackup(preparedBackup.file, preparedBackup.recipes); }
});

function finishExport(file, recipes) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    shareBackup(file, recipes);
    return;
  }

  // Other browsers (e.g. a computer): download the file instead.
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(link.href); }, 10000);
  rememberBackup(recipes);
  updateBackupReminder();
  showBackupMessage("✓ Backup file of " + recipesWord(recipes.length) + " downloaded.");
}

// ----- Import -----

// The Import button opens the phone's file picker (the hidden file box).
document.getElementById("import-button").addEventListener("click", function () {
  homeMessage.hidden = true;
  backupMessage.hidden = true;
  importFile.value = ""; // so picking the same file twice still works
  importFile.click();
});

// Check one recipe from a file has the parts we need, and fill in anything missing.
// Returns the tidied recipe, or null if it's not usable.
function cleanImportedRecipe(recipe) {
  if (!recipe || typeof recipe.id !== "string" || !recipe.current ||
      typeof recipe.current.title !== "string" || recipe.current.title.trim() === "") {
    return null;
  }
  const c = recipe.current;
  function textList(value) {
    return Array.isArray(value) ? value.filter(function (x) { return typeof x === "string"; }) : [];
  }
  function cleanPart(part) {
    return {
      title: String(part.title || ""),
      ingredients: cleanIngredientList(part.ingredients),   // old text lines (format 1) are read too
      steps: textList(part.steps),
      servings: typeof part.servings === "number" ? part.servings : null,
      timeMinutes: typeof part.timeMinutes === "number" ? part.timeMinutes : null,
      tags: textList(part.tags)
    };
  }
  const cleaned = {
    id: recipe.id,
    kind: recipe.kind === "elsewhere" ? "elsewhere" : "mine",
    source: typeof recipe.source === "string" ? recipe.source : "",
    current: cleanPart(c),
    original: recipe.original ? cleanPart(recipe.original) : null,
    notes: typeof recipe.notes === "string" ? recipe.notes : "",
    createdAt: typeof recipe.createdAt === "string" ? recipe.createdAt : todayAsText(),
    updatedAt: typeof recipe.updatedAt === "string" ? recipe.updatedAt : todayAsText()
  };
  const photo = cleanPhotoNote(recipe.photo);
  if (photo) { cleaned.photo = photo; }     // last, only when there is one (same as the sync code)
  return cleaned;
}

// When a file is picked, read it and merge its recipes in.
importFile.addEventListener("change", function () {
  const picked = importFile.files[0];
  if (!picked) {
    return; // you closed the picker without choosing
  }
  picked.text().then(function (text) {
    importBackupText(text);
  }).catch(function () {
    showBackupMessage("Sorry, that file couldn't be opened.");
  });
});

// Merge the recipes in a backup file into the ones on the phone.
// Rule: nothing on the phone is ever deleted. Recipes missing from the phone are added back.
// If a recipe is in both, the one changed more recently is kept (if it's a tie, the phone's copy stays).
function importBackupText(text) {
  const onPhone = loadRecipes();
  if (onPhone === null) {
    showBackupMessage("Sorry, your saved recipes couldn't be read, so nothing was changed. Please tell Claude.");
    return;
  }

  // Read the file. It should be a cookbook backup (or, just in case, a plain list of recipes).
  let fileRecipes;
  let filePhotos = {};
  let filePlan = { entries: [] };
  let fileShopping = cleanShopping(null);
  let fileFridge = cleanFridge(null);
  try {
    const data = JSON.parse(text);
    if (data && !Array.isArray(data) && data.plan && typeof loadPlan === "function") { filePlan = cleanPlan(data.plan); }
    if (data && !Array.isArray(data) && data.shopping) { fileShopping = cleanShopping(data.shopping); }
    if (data && !Array.isArray(data) && data.fridge) { fileFridge = cleanFridge(data.fridge); }
    fileRecipes = Array.isArray(data) ? data : (data && data.app === "my-cookbook" ? data.recipes : null);
    if (data && data.photos && typeof data.photos === "object" && !Array.isArray(data.photos)) { filePhotos = data.photos; }
  } catch (error) {
    fileRecipes = null;
  }
  if (!Array.isArray(fileRecipes)) {
    showBackupMessage("That file isn't a cookbook backup. Nothing was changed.");
    return;
  }

  const cleaned = fileRecipes.map(cleanImportedRecipe).filter(function (r) { return r !== null; });
  const skipped = fileRecipes.length - cleaned.length;
  if (cleaned.length === 0) {
    showBackupMessage("No usable recipes were found in that file. Nothing was changed.");
    return;
  }

  // Work out what would happen, before changing anything.
  const merged = onPhone.slice();
  let added = 0;
  let updated = 0;
  let same = 0;
  cleaned.forEach(function (fromFile) {
    const index = merged.findIndex(function (r) { return r.id === fromFile.id; });
    if (index === -1) {
      merged.push(fromFile);
      added++;
    } else if (fingerprint(merged[index]) === fingerprint(fromFile)) {
      same++;
    } else if (fromFile.updatedAt > merged[index].updatedAt) {
      merged[index] = fromFile; // the file's copy is newer
      updated++;
    } else {
      same++; // the phone's copy is newer (or same day): keep it
    }
  });

  // Version 31: dinners planned in the file that the phone doesn't have yet are added (nothing is deleted).
  const phonePlan = typeof loadPlan === "function" ? loadPlan() : null;
  const planMerge = phonePlan && filePlan.entries.length > 0 ? mergePlans(phonePlan, filePlan) : { plan: phonePlan, added: 0 };

  // Version 34: shopping-list choices in the file that the phone doesn't have yet are added too.
  const phoneShopping = typeof loadShopping === "function" ? loadShopping() : null;
  const shopMerge = phoneShopping && !isShoppingEmpty(fileShopping) ? mergeShopping(phoneShopping, fileShopping) : { shopping: phoneShopping, added: 0 };

  // Version 41: fridge items in the file that the phone doesn't have are added too.
  const phoneFridge = loadFridge();   // null if damaged: then it is left alone
  const fridgeMerge = phoneFridge ? mergeFridge(phoneFridge, fileFridge) : { fridge: null, added: 0 };

  if (added === 0 && updated === 0 && planMerge.added === 0 && shopMerge.added === 0 && fridgeMerge.added === 0) {
    rememberBackup(cleaned); // the file is a backup of these recipes
    updateBackupReminder();
    showBackupMessage("Everything in that backup is already on your phone. Nothing to add.");
    return;
  }

  // Ask first.
  let question = "This backup has " + recipesWord(cleaned.length) + ".\n";
  if (added) question += "• " + recipesWord(added) + " will be added.\n";
  if (updated) question += "• " + recipesWord(updated) + " will be replaced by the newer copy in the file.\n";
  if (same) question += "• " + recipesWord(same) + " already on your phone " + (same === 1 ? "stays as it is" : "stay as they are") + ".\n";
  if (planMerge.added) question += "• " + planMerge.added + (planMerge.added === 1 ? " planned meal" : " planned meals") + " will be added to This Week.\n";
  if (shopMerge.added) question += "• " + shopMerge.added + (shopMerge.added === 1 ? " shopping list item or choice" : " shopping list items and choices") + " will be added.\n";
  if (fridgeMerge.added) question += "• " + fridgeMerge.added + (fridgeMerge.added === 1 ? " fridge item" : " fridge items") + " will be added.\n";
  question += "Nothing on your phone will be deleted. Go ahead?";
  if (!window.confirm(question)) {
    showBackupMessage("Import cancelled. Nothing was changed.");
    return;
  }

  // Photos first: put the file's pictures on the phone (only for recipes that end up using them).
  const photoJobs = [];
  merged.forEach(function (recipe) {
    const id = recipe.photo && recipe.photo.id;
    if (id && typeof filePhotos[id] === "string" && filePhotos[id]) {
      photoJobs.push(photoStore.get(id).then(function (have) {
        if (!have) { return photoStore.put(id, base64ToBlob(filePhotos[id])); }
      }).catch(function () { /* the recipe still imports; its photo can come from the cloud */ }));
    }
  });
  Promise.all(photoJobs).then(function () { refreshHome(); });

  if (!storeRecipes(merged)) {
    showBackupMessage("Sorry, the recipes couldn't be saved. The phone's storage for the cookbook may be full. Nothing was changed.");
    return;
  }
  rememberBackup(cleaned); // the file is a backup of these recipes
  if (planMerge.added > 0) { savePlan(planMerge.plan); }
  if (shopMerge.added > 0) { writeShopping(shopMerge.shopping); }
  const fridgeSaved = fridgeMerge.added > 0 && storeFridge(fridgeMerge.fridge);

  let done = "✓ Imported: " + recipesWord(added) + " added";
  if (updated) done += ", " + updated + " replaced";
  if (planMerge.added) done += ", " + planMerge.added + (planMerge.added === 1 ? " planned meal" : " planned meals") + " added";
  if (shopMerge.added) done += ", " + shopMerge.added + " shopping list " + (shopMerge.added === 1 ? "item" : "items") + " added";
  if (fridgeSaved) done += ", " + fridgeMerge.added + " fridge " + (fridgeMerge.added === 1 ? "item" : "items") + " added";
  done += ".";
  if (skipped) done += " " + recipesWord(skipped) + " in the file couldn't be read and were skipped.";
  showBackupMessage(done);
  refreshHome();
}

// ======================================================================
// ---------- "What should I cook?" ----------
// Picks a random recipe, optionally only from one tag. Never the same one twice in a row
// (unless it's the only choice).
// ======================================================================

const pickCard = document.getElementById("pick-card");
const pickHeading = document.getElementById("pick-heading");
const pickResult = document.getElementById("pick-result");
const pickMessage = document.getElementById("pick-message");
const pickAgain = document.getElementById("pick-again");

let lastPickedId = null; // so we don't suggest the same recipe twice in a row
// The tag to pick from is the one chosen in the filter row on the home screen (viewTag).

// Choose a recipe and show it.
function pickRecipe() {
  pickCard.hidden = false;
  pickResult.innerHTML = "";
  pickMessage.hidden = true;
  pickHeading.hidden = true;

  const recipes = loadRecipes();
  if (recipes === null) {
    pickMessage.textContent = "Sorry, your saved recipes couldn't be read.";
    pickMessage.hidden = false;
    pickAgain.hidden = true;
    return;
  }
  if (recipes.length === 0) {
    pickMessage.textContent = "Your cookbook is empty, so there's nothing to pick yet. Add a few recipes and I'll choose one for you!";
    pickMessage.hidden = false;
    pickAgain.hidden = true;
    return;
  }

  const choices = recipes.filter(function (r) {
    return viewTag === "" || r.current.tags.indexOf(viewTag) !== -1;
  });

  // Leave out the last pick, if there's anything else to choose.
  const fresh = choices.length > 1
    ? choices.filter(function (r) { return r.id !== lastPickedId; })
    : choices;
  const picked = fresh[Math.floor(Math.random() * fresh.length)];
  lastPickedId = picked.id;

  pickHeading.hidden = false;
  pickResult.append(makeRecipeButton(picked));
  pickAgain.hidden = choices.length < 2; // "Pick another" only if there is another
  if (choices.length === 1) {
    pickMessage.textContent = viewTag === ""
      ? "It's your only recipe so far!"
      : "It's your only “" + viewTag + "” recipe.";
    pickMessage.hidden = false;
  }
}

document.getElementById("pick-button").addEventListener("click", function () {
  homeMessage.hidden = true;
  pickRecipe();
});
pickAgain.addEventListener("click", pickRecipe);
document.getElementById("pick-close").addEventListener("click", function () {
  pickCard.hidden = true;
});


// ======================================================================
// ---------- Fill in automatically from pasted text (step 16) ----------
// ======================================================================
// Reads a recipe copied from a website (or anywhere) and fills in the form.
// Everything happens on the phone; nothing is sent anywhere. Nothing is saved until you tap Save.

const autofillCard = document.getElementById("autofill-card");
const autofillText = document.getElementById("autofill-text");
const autofillGo = document.getElementById("autofill-go");
const autofillMessage = document.getElementById("autofill-message");

// Headings that start a part of the recipe. They must be short lines, e.g. "Ingredients" or "Instructions:".
const INGREDIENTS_HEADING = /^ingredients?\b/i;
const STEPS_HEADING = /^(instructions|directions|method|steps|preparation|how to make it)\b/i;
const STOP_HEADING = /^(notes?|recipe notes|nutrition|tips|video)\b/i;  // the rest isn't part of the recipe

// Info lines like "Prep Time: 15 mins", "Servings: 4", "Course: Dinner".
const INFO_LINE = /^((prep|cook|total|active|inactive|additional|resting|chill)\s*time|servings?|serves|yield|makes|course|cuisine|keywords?|author|calories|equipment)\b/i;

// Website button text that gets copied along: "1x 2x 3x", "US Customary Metric", "Print Recipe", ...
const JUNK_LINE = /^((\d+(\.\d+)?x\s*)+|((us customary|metric)\s*[|/–-]?\s*)+|(print|pin|save|share|rate|jump to|email) (this )?recipe|print)$/i;

function isHeading(line, pattern) {
  return line.length <= 30 && pattern.test(line);
}

// Turn "1 hr 15 mins" into 75. null if there's no time in the text.
function textToMinutes(text) {
  const hours = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  const minutes = text.match(/(\d+)\s*(?:m|min|mins|minute|minutes)\b/i);
  if (!hours && !minutes) {
    return null;
  }
  return Math.round((hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0));
}

// Remove bullets and tick boxes at the start of a line ("• ", "▢ ", "- ").
function stripBullet(line) {
  return line.replace(/^[•\-*▢☐□◦·–—]+\s*/, "").trim();
}

// Remove step numbers ("1. ", "2) ", "Step 3: "). "1.5 cups" is left alone (a space must follow).
function stripStepNumber(line) {
  return line.replace(/^(step\s*)?\d+[.):]\s+/i, "").replace(/^step\s*\d+\s*[:.\-–]?\s*/i, "").trim();
}

// Does this line look like an ingredient ("2 cups flour", "Salt and pepper")?
function looksLikeIngredient(line) {
  if (/^(step\s*)?\d+[.):]\s+/i.test(line)) {
    return false;                         // "1. Preheat the oven" is a numbered step
  }
  if (LEADING_AMOUNT.test(line) && line.length <= 80) {
    return true;                          // starts with an amount (same reader as scaling)
  }
  return line.length <= 40 && !/[.!?]$/.test(line);  // short, and not a sentence
}

// The main reader. Returns { title, ingredients, steps, servings, timeMinutes, source, guessed }.
function parseRecipeText(text) {
  // 1. Split into lines; tidy spaces; drop empty lines.
  let lines = text.split(/\r?\n/).map(function (line) {
    return stripBullet(line.replace(/\s+/g, " ").trim());
  }).filter(function (line) { return line !== ""; });

  // 2. Some sites put a label and its value on separate lines ("Prep Time" / "15 mins"). Join them.
  const joined = [];
  lines.forEach(function (line) {
    const previous = joined[joined.length - 1];
    if (previous !== undefined && INFO_LINE.test(previous) && /^[^:]*:?$/.test(previous) &&
        previous.length <= 20 && /^\d/.test(line) && line.length <= 20) {
      joined[joined.length - 1] = previous.replace(/:$/, "") + ": " + line;
    } else {
      joined.push(line);
    }
  });
  lines = joined;

  // 3. Servings and time, from the info lines anywhere in the text.
  let servings = null;
  let total = null;
  let prep = null;
  let cook = null;
  lines.forEach(function (line) {
    const serves = line.match(/^(?:servings?|serves|yield|makes)\s*:?\s*(\d+)/i) || line.match(/^(\d+)\s*servings?\b/i);
    if (serves && servings === null) {
      servings = Number(serves[1]);
    }
    if (/^total\s*time/i.test(line) && total === null) {
      total = textToMinutes(line);
    } else if (/^prep\s*time/i.test(line) && prep === null) {
      prep = textToMinutes(line);
    } else if (/^cook\s*time/i.test(line) && cook === null) {
      cook = textToMinutes(line);
    }
  });
  let timeMinutes = total;
  if (timeMinutes === null && (prep !== null || cook !== null)) {
    timeMinutes = (prep || 0) + (cook || 0);
  }

  // 4. A web link anywhere in the text becomes the source.
  const link = text.match(/https?:\/\/[^\s<>"]+/i);
  const source = link ? link[0].replace(/[.,;:)\]]+$/, "") : "";

  // 5. Walk through the lines, sorting them into parts by the headings.
  let part = "top";            // "top" (before the headings), "ingredients", "steps" or "skip"
  let title = "";
  const loose = [];            // lines that aren't under a heading
  const ingredients = [];
  const steps = [];
  let sawIngredients = false;
  let sawSteps = false;
  lines.forEach(function (line) {
    const plain = line.replace(/[:\s]+$/, "");
    if (isHeading(plain, INGREDIENTS_HEADING)) { part = "ingredients"; sawIngredients = true; return; }
    if (isHeading(plain, STEPS_HEADING)) { part = "steps"; sawSteps = true; return; }
    if (isHeading(plain, STOP_HEADING)) { part = "skip"; return; }
    if (INFO_LINE.test(line) || JUNK_LINE.test(line) || line === source || /^step\s*\d+[:.]?$/i.test(line)) {
      return;                  // info lines, website buttons, the bare link and lone "Step 1" labels aren't recipe text
    }
    if (part === "top") {
      if (title === "") {
        title = line;          // the first line is the title
      } else {
        loose.push(line);      // a description, or ingredients/steps without headings
      }
    } else if (part === "ingredients") {
      ingredients.push(line);
    } else if (part === "steps") {
      steps.push(stripStepNumber(line));
    }
  });

  // 6. No headings (or only one)? Guess which loose lines are ingredients and which are steps.
  //    With both headings, the lines before them are just a description and are left out.
  let guessed = false;
  if (!(sawIngredients && sawSteps)) {
    guessed = true;
    loose.forEach(function (line) {
      if (!sawIngredients && looksLikeIngredient(line)) {
        ingredients.push(line);
      } else if (!sawSteps) {
        steps.push(stripStepNumber(line));
      }
    });
  }

  return {
    title: title.slice(0, 200),
    ingredients: ingredients,
    steps: steps.filter(function (step) { return step !== ""; }),
    servings: servings,
    timeMinutes: timeMinutes,
    source: source,
    guessed: guessed
  };
}

// Has anything been typed in the boxes that "Fill in" would replace?
function formHasContent() {
  const f = form.elements;
  return [f.title, f.source, f.servings, f.time].some(function (box) { return box.value.trim() !== ""; }) ||
    readList(ingredientsList).length > 0 || readList(stepsList).length > 0;
}

// Put a read recipe into the form. Notes and tags are left as they are (they're yours).
function fillFormFromRecipe(recipe) {
  const f = form.elements;
  f.kind.value = "elsewhere";       // from somewhere else, so the original is kept
  updateSourceField();
  f.source.value = recipe.source;
  f.title.value = recipe.title;
  f.servings.value = recipe.servings === null ? "" : recipe.servings;
  f.time.value = recipe.timeMinutes === null ? "" : recipe.timeMinutes;
  fillEditList(ingredientsList, recipe.ingredients);
  fillEditList(stepsList, recipe.steps);
  form.querySelectorAll(".list-editor textarea").forEach(fitHeight);
}

function showAutofillMessage(text) {
  autofillMessage.textContent = text;
  autofillMessage.hidden = false;
}

// ---------- Quick add (Version 40) ----------
// Type just a dish's name in the box (one short line, not a link) and the button
// says "Add": it saves the recipe at once, with the name as its title and a guess
// at its main ingredients (see guessIngredientsFromName in js/ingredients.js).
let quickAdding = null;   // set while "Add" is saving, for the "Saved" message

function isQuickName(text) {
  const trimmed = text.trim();
  return trimmed !== "" && trimmed.indexOf("\n") === -1 && trimmed.length <= 120 &&
    !/^https?:\/\//i.test(trimmed);
}

function updateAutofillButton() {
  autofillGo.textContent = isQuickName(autofillText.value) ? "Add" : "Fill in";
}
autofillText.addEventListener("input", function () {
  updateAutofillButton();
  autofillMessage.hidden = true;
});

// A ready-made "My own" recipe with just a name (used by This Week's "+ Add as a new recipe").
// Same fields, in the same order, as recipeFromForm.
function makeQuickRecipe(name) {
  const today = todayAsText();
  const title = name.trim().replace(/\s+/g, " ").slice(0, 200);
  return {
    id: makeId(),
    kind: "mine",
    source: "",
    current: {
      title: title,
      ingredients: parseIngredients(guessIngredientsFromName(title)),
      steps: [],
      servings: null,
      timeMinutes: null,
      tags: []
    },
    original: null,
    notes: "",
    createdAt: today,
    updatedAt: today
  };
}

// "Add": put the name in the Title box (and guessed ingredients if none were typed), then save
// through the normal Save, so anything already chosen below (tags, notes…) is kept.
function quickAddFromForm(name) {
  const title = name.trim().replace(/\s+/g, " ");
  const titleBox = form.elements.title;
  if (titleBox.value.trim() !== "" && titleBox.value.trim() !== title &&
      !window.confirm("Use “" + title + "” as the title?\n\nIt replaces “" + titleBox.value.trim() + "”.")) {
    return;
  }
  titleBox.value = title;
  let guessed = false;
  if (readList(ingredientsList).length === 0) {
    const guess = guessIngredientsFromName(title);
    if (guess.length > 0) {
      fillEditList(ingredientsList, guess);
      ingredientsList.querySelectorAll("textarea").forEach(fitHeight);
      guessed = true;
    }
  }
  quickAdding = { guessed: guessed };
  form.requestSubmit();
}

// "Fill in" button (says "Add" when the box holds just a name).
document.getElementById("autofill-go").addEventListener("click", function () {
  const text = autofillText.value.trim();
  if (text === "") {
    showAutofillMessage("First paste a recipe, or type a dish's name, in the box above.");
    return;
  }
  if (isQuickName(text)) {
    quickAddFromForm(text);
    return;
  }
  if (/^https?:\/\/\S+$/i.test(text)) {
    fillFromLink(text, false);   // a web link: ask the helper (step 17)
    return;
  }
  const recipe = parseRecipeText(text);
  if (recipe.ingredients.length === 0 && recipe.steps.length === 0) {
    showAutofillMessage("Sorry, I couldn't find a recipe in that text. Check that you copied the ingredients and steps too.");
    return;
  }
  if (formHasContent() && !window.confirm("Replace what you've typed?\n\nThe title, source, servings, time, ingredients and steps will be replaced. Notes and tags stay.")) {
    return;
  }
  fillFormFromRecipe(recipe);
  let message = "✓ Filled in. Check everything below, add tags or notes, then tap Save.";
  if (recipe.guessed) {
    message += " Please check the ingredients and steps: I had to guess which is which.";
  }
  showAutofillMessage(message);
});

// ======================================================================
// ---------- Fill in from a web link (step 17) ----------
// ======================================================================
// A web page can't read other websites, so a small helper on Cloudflare does it
// (its code is in worker/recipe-helper.js). It sends back only the recipe parts.
// This address isn't secret: the helper only answers the cookbook's own website.
const HELPER_URL = "https://cookbook-helper.heydenberkbrian.workers.dev/";   // set up on Cloudflare (step 17)


// Are two links the same recipe page? Ignores http/https, "www.", a final "/", and "#..." at the end.
function sameLink(a, b) {
  function tidy(link) {
    return String(link || "").trim().toLowerCase()
      .replace(/#.*$/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  }
  return tidy(a) !== "" && tidy(a) === tidy(b);
}

// Show a message with buttons in the Fill-in box (e.g. "Open it" / "Fill in anyway").
function showAutofillChoice(text, choices) {
  autofillMessage.innerHTML = "";          // empty it; the text goes in with textContent below
  const words = document.createElement("span");
  words.textContent = text;
  const row = document.createElement("span");
  row.className = "autofill-choices";
  choices.forEach(function (choice) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button" + (choice.secondary ? " button-secondary" : "");
    button.textContent = choice.label;
    button.addEventListener("click", choice.action);
    row.append(button);
  });
  autofillMessage.append(words, row);
  autofillMessage.hidden = false;
}

// Tick website categories that match a tag chip; add new ones as unticked chips.
// Tags you already ticked stay ticked.
function suggestTags(categories) {
  let added = 0;
  categories.forEach(function (category) {
    const tag = cleanTag(String(category));
    if (tag === "") {
      return;
    }
    const existing = Array.from(tagChips.querySelectorAll('input[name="tags"]')).find(function (box) {
      return box.value === tag;
    });
    if (existing) {
      existing.checked = true;
    } else {
      addTagChip(tag, false);
      added += 1;
    }
  });
  return added;
}

// Only keep text lists from the helper's answer (just in case).
function textList(value) {
  return Array.isArray(value) ? value.filter(function (item) { return typeof item === "string" && item.trim() !== ""; }) : [];
}
function wholeNumberOrNull(value) {
  return typeof value === "number" && value > 0 && value < 100000 ? Math.round(value) : null;
}

// Ask the helper for the recipe at "link" and fill in the form.
// "anyway" = true skips the "you already have this recipe" check.
async function fillFromLink(link, anyway) {
  if (HELPER_URL === "") {
    showAutofillMessage("The link helper isn't set up yet. For now, open the recipe in Safari, copy its text, and paste that here.");
    return;
  }

  // Already saved a recipe from this link?
  if (!anyway) {
    const existing = (loadRecipes() || []).find(function (r) { return sameLink(r.source, link); });
    if (existing) {
      showAutofillChoice("You already have “" + existing.current.title + "” from this link.", [
        { label: "Open it", secondary: true, action: function () { showRecipe(existing.id, false); } },
        { label: "Fill in anyway", action: function () { fillFromLink(link, true); } }
      ]);
      return;
    }
  }

  // Ask the helper. Give up after 20 seconds.
  autofillGo.disabled = true;
  autofillGo.textContent = "Reading…";
  showAutofillMessage("Reading the recipe from the website…");
  const stopper = new AbortController();
  const timer = setTimeout(function () { stopper.abort(); }, 20000);
  let answer;
  try {
    const response = await fetch(HELPER_URL + "?url=" + encodeURIComponent(link), { signal: stopper.signal });
    answer = await response.json();
  } catch (error) {
    answer = null;
  } finally {
    clearTimeout(timer);
    autofillGo.disabled = false;
    autofillGo.textContent = "Fill in";
  }

  if (answer === null || typeof answer !== "object") {
    showAutofillMessage("Couldn't reach the link helper. Check your internet connection and try again.");
    return;
  }
  if (!answer.ok || !answer.recipe) {
    const reasons = {
      "blocked": "This website didn't let the cookbook read it. Open the recipe in Safari, copy its text, and paste that here instead.",
      "no-recipe": "I couldn't find a recipe on that page. Open it in Safari, copy the recipe's text, and paste that here instead.",
      "not-found": "That page doesn't exist any more (or the link is incomplete). Check the link and try again.",
      "bad-link": "That doesn't look like a web link. Copy it again from Safari (Share → Copy)."
    };
    showAutofillMessage(reasons[answer.reason] || "Something went wrong reading that page. Try copying the recipe's text instead.");
    return;
  }

  const found = answer.recipe;
  const recipe = {
    title: typeof found.title === "string" ? found.title.slice(0, 200) : "",
    ingredients: textList(found.ingredients),
    steps: textList(found.steps),
    servings: wholeNumberOrNull(found.servings),
    timeMinutes: wholeNumberOrNull(found.timeMinutes),
    source: link
  };
  if (formHasContent() && !window.confirm("Replace what you've typed?\n\nThe title, source, servings, time, ingredients and steps will be replaced. Notes and tags stay.")) {
    autofillMessage.hidden = true;
    return;
  }
  fillFormFromRecipe(recipe);
  const newTags = suggestTags(textList(found.categories));
  let message = "✓ Filled in from the website. Check everything below, add notes, then tap Save.";
  if (newTags > 0) {
    message += " New tags from the website are shown unticked; tick any you want.";
  }
  showAutofillMessage(message);
}

// "📋 Paste" button. The iPhone shows a small "Paste" bubble to confirm; tap it.
document.getElementById("autofill-paste").addEventListener("click", async function () {
  try {
    const text = await navigator.clipboard.readText();
    if (text.trim() === "") {
      showAutofillMessage("Nothing copied yet. Copy a recipe in Safari first.");
      return;
    }
    autofillText.value = text;
    autofillMessage.hidden = true;
    updateAutofillButton();
  } catch (error) {
    showAutofillMessage("Couldn't paste. Press and hold in the box, then tap Paste.");
  }
});

// ======================================================================
// ---------- Converter on the cooking screen (step 15) ----------
// ======================================================================
// A calculator only: nothing is saved. US measures (1 cup = 240 ml).

// Every unit: what kind it is, and its size in ml (volume), g (weight).
// "kitchen" units are shown as fractions (1½); the others as plain numbers.
const UNITS = {
  cup:  { kind: "volume", size: 240,    one: "cup",    many: "cups",   kitchen: true },
  tbsp: { kind: "volume", size: 15,     one: "tbsp",   many: "tbsp",   kitchen: true },
  tsp:  { kind: "volume", size: 5,      one: "tsp",    many: "tsp",    kitchen: true },
  floz: { kind: "volume", size: 30,     one: "fl oz",  many: "fl oz",  kitchen: true },
  ml:   { kind: "volume", size: 1,      one: "ml",     many: "ml" },
  l:    { kind: "volume", size: 1000,   one: "liter",  many: "liters", big: true },
  oz:   { kind: "weight", size: 28.35,  one: "oz",     many: "oz",     kitchen: true },
  lb:   { kind: "weight", size: 453.6,  one: "lb",     many: "lb",     kitchen: true },
  g:    { kind: "weight", size: 1,      one: "g",      many: "g" },
  kg:   { kind: "weight", size: 1000,   one: "kg",     many: "kg",     big: true },
  f:    { kind: "temp",   one: "°F", many: "°F" },
  c:    { kind: "temp",   one: "°C", many: "°C" }
};

// How many grams one US cup of each ingredient weighs (common published values).
const GRAMS_PER_CUP = {
  flour: 120, sugar: 200, brownsugar: 213, powderedsugar: 120, butter: 227, rice: 185,
  oats: 90, cocoa: 85, milk: 240, honey: 340, oil: 218, cheese: 113
};

const convertCard = document.getElementById("convert-card");
const convertButton = document.getElementById("convert-button");
const convertAmount = document.getElementById("convert-amount");
const convertFrom = document.getElementById("convert-from");
const convertIngredient = document.getElementById("convert-ingredient");
const convertIngredientField = document.getElementById("convert-ingredient-field");
const convertResults = document.getElementById("convert-results");

// Write one answer, e.g. "1½ cups", "355 ml", "0.24 liters". Returns null if it's too tiny to be useful.
function describeAmount(value, unitId) {
  const unit = UNITS[unitId];
  let number;
  if (unit.kitchen) {
    if (value < 0.1) {
      return null;            // e.g. "0.02 cups" helps nobody
    }
    number = kitchenNumber(value);
  } else if (unit.big) {
    if (value < 0.01) {
      return null;
    }
    number = String(Math.round(value * 100) / 100);  // up to 2 decimals
  } else {
    number = value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
  }
  return number + " " + (number === "1" ? unit.one : unit.many);
}

// The list of answers for an amount in one unit (and maybe an ingredient for cups ↔ grams).
function convert(amount, fromId, ingredient) {
  const from = UNITS[fromId];
  if (from.kind === "temp") {
    const other = fromId === "f" ? "c" : "f";
    const value = fromId === "f" ? (amount - 32) * 5 / 9 : amount * 9 / 5 + 32;
    return [Math.round(value) + " " + UNITS[other].one];
  }
  const answers = [];
  const base = amount * from.size;   // in ml (volume) or g (weight)
  Object.keys(UNITS).forEach(function (id) {
    const unit = UNITS[id];
    if (id !== fromId && unit.kind === from.kind) {
      answers.push(describeAmount(base / unit.size, id));
    }
  });
  // With an ingredient picked, also cross over between volume and weight.
  if (ingredient) {
    const gramsPerMl = GRAMS_PER_CUP[ingredient] / UNITS.cup.size;
    const otherKind = from.kind === "volume" ? "weight" : "volume";
    const otherBase = from.kind === "volume" ? base * gramsPerMl : base / gramsPerMl;
    Object.keys(UNITS).forEach(function (id) {
      if (UNITS[id].kind === otherKind) {
        answers.push(describeAmount(otherBase / UNITS[id].size, id));
      }
    });
  }
  return answers.filter(function (text) { return text !== null; });
}

// Read the boxes and show the answers.
function showConversions() {
  const fromId = convertFrom.value;
  const isTemp = UNITS[fromId].kind === "temp";
  convertIngredientField.hidden = isTemp;

  const typed = convertAmount.value.trim().replace(",", ".");
  // Amounts like "1 1/2" or "½" use the same reader as scaling. Temperatures may also be 0 or below zero.
  let amount = amountToNumber(typed);
  if (amount === null && isTemp && typed !== "" && Number.isFinite(Number(typed))) {
    amount = Number(typed);
  }

  convertResults.innerHTML = "";
  if (amount === null) {
    const item = document.createElement("li");
    item.className = "convert-hint";
    item.textContent = "Type an amount, e.g. 1.5";
    convertResults.append(item);
    return;
  }
  const ingredient = isTemp ? "" : convertIngredient.value;
  convert(amount, fromId, ingredient).forEach(function (text) {
    const item = document.createElement("li");
    item.textContent = "= " + text;
    convertResults.append(item);
  });
}

function closeConverter() {
  convertCard.hidden = true;
  convertButton.setAttribute("aria-expanded", "false");
}

convertButton.addEventListener("click", function () {
  const opening = convertCard.hidden;
  convertCard.hidden = !opening;
  convertButton.setAttribute("aria-expanded", opening ? "true" : "false");
  if (opening) {
    showConversions();
  }
});
convertAmount.addEventListener("input", showConversions);
convertFrom.addEventListener("change", showConversions);
convertIngredient.addEventListener("change", showConversions);

// "Back up in Settings" on the home screen → open Settings.
backupNudge.addEventListener("click", function () {
  backupMessage.hidden = true;
  showScreen(settingsScreen);
});

// When the app opens: convert old ingredient lines once (with a safety copy), then show the
// count, the list and the backup reminder straight away.
convertSavedIngredients();
refreshHome();
showScreen(homeScreen); // also lights up the Cookbook tab
