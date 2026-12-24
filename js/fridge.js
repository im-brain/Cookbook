// ======================================================================
// "What's in my fridge?" (Version 37; a saved list with dates since Version 41)
// Saved recipes are ranked by how many of their ingredients you have.
// The saved list lives on the phone under "cookbook.fridge" (never rename it) as
//   { items: [{ id, name, date: "2026-12-26" or null, addedAt }] }
// Everything happens on the phone. This file only works things out; js/fridge-ui.js saves and shows them.
//
// Rules (the user's choices):
//   - basics (salt, pepper, water, oil) never count, as have or as missing
//   - optional ingredients and section headings are left out
//   - things marked "I always have this" on the Shopping list count as already in the fridge
//   - only "my version" of a recipe is looked at
// A plain script (no build step). Also runs in Node: node tests/fridge.test.js
// ======================================================================

const fridgeShop = (typeof module !== "undefined" && module.exports) ? require("./shopping.js") : null;
const fridgePlan = (typeof module !== "undefined" && module.exports) ? require("./plan.js") : null;

const FRIDGE_KEY = "cookbook.fridge";   // never rename
const FRIDGE_SOON_DAYS = 3;             // "use soon" = due today or within this many days

// Words that make an ingredient a "basic" (all of its words must be in this list).
const BASIC_WORDS = ["salt", "pepper", "black", "white", "ground", "kosher", "sea", "fine", "coarse", "table",
  "freshly", "cracked", "water", "cold", "hot", "warm", "ice", "oil", "olive", "vegetable", "cooking", "canola",
  "extra", "virgin", "light", "neutral", "spray", "and", "of"];

// Names where the second word changes the food ("peanut butter" is not "butter").
// If either side has one of these, the other side must have it too.
const COMPOUND_NAMES = ["peanut butter", "almond butter", "nut butter", "sour cream", "ice cream", "cream cheese",
  "coconut milk", "coconut cream", "almond milk", "oat milk", "soy milk", "brown sugar", "powdered sugar",
  "bell pepper", "sweet potato", "green onion", "tomato paste", "tomato sauce", "soy sauce", "fish sauce",
  "baking powder", "baking soda", "corn starch", "cornstarch", "whipping cream", "heavy cream"];

function fridgeKey(name) {
  return fridgeShop ? fridgeShop.shopKey(name) : shopKey(name);
}

function fridgeWritten(text) {
  return fridgeShop ? fridgeShop.writtenName(text) : writtenName(text);
}

// "chicken thighs" → ["chicken", "thigh"]  (every word made singular)
function fridgeWords(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9%&' -]/g, " ").split(/\s+/).filter(Boolean)
    .map(function (w) { return fridgeKey(w); }).filter(Boolean);
}

// What the person typed → a list of items ("eggs, milk\n2 onions" → ["eggs", "milk", "onions"]).
// A leading amount or bullet is dropped; the same food twice is kept once.
function parseFridgeText(text) {
  const parts = String(text || "").split(/[\n,;]+|\band\b|&|•|·/i);
  const items = [];
  const seen = {};
  parts.forEach(function (part) {
    const cleaned = part.replace(/^[\s\-–—*\d.\/½¼¾⅓⅔⅛]+/, "").replace(/\s+/g, " ").trim().slice(0, 60);
    const key = fridgeWords(cleaned).join(" ");
    if (key === "" || seen[key]) { return; }
    seen[key] = true;
    items.push(cleaned);
  });
  return items;
}

function isBasicName(words) {
  return words.length > 0 && words.every(function (w) { return BASIC_WORDS.indexOf(w) !== -1; });
}

function compoundsIn(words) {
  const joined = " " + words.join(" ") + " ";
  return COMPOUND_NAMES.filter(function (c) { return joined.indexOf(" " + fridgeWords(c).join(" ") + " ") !== -1; });
}

// Does a fridge item (a list of words) stand for an ingredient (a list of words)?
function fridgeMatches(fridgeList, ingredientList) {
  if (fridgeList.length === 0 || ingredientList.length === 0) { return false; }
  const inIngredient = function (w) { return ingredientList.indexOf(w) !== -1; };
  const inFridge = function (w) { return fridgeList.indexOf(w) !== -1; };
  // "chicken" has "chicken thighs"; "red onion" has "onion".
  if (!fridgeList.every(inIngredient) && !ingredientList.every(inFridge)) { return false; }
  // But "butter" does not have "peanut butter".
  const bad = function (compoundList, otherList) {
    return compoundList.some(function (c) {
      return !fridgeWords(c).every(function (w) { return otherList.indexOf(w) !== -1; });
    });
  };
  if (bad(compoundsIn(ingredientList), fridgeList)) { return false; }
  if (bad(compoundsIn(fridgeList), ingredientList)) { return false; }
  return true;
}

// The name to match and to show for one ingredient record (or an old plain line).
function fridgeIngredientName(ingredient) {
  if (typeof ingredient === "string") { return fridgeWritten(ingredient); }
  if (!ingredient || ingredient.heading) { return ""; }
  const item = typeof ingredient.item === "string" ? ingredient.item.trim() : "";
  return fridgeWritten(item !== "" ? item : ingredient.text);
}

// ---------- The saved list (Version 41) ----------

function fridgeIsDate(text) { return fridgePlan ? fridgePlan.isDateText(text) : isDateText(text); }

// Tidies saved or imported data. Always returns { items: [...] }; anything unusable is dropped.
function cleanFridge(raw) {
  const seen = {};
  const items = [];
  (raw && Array.isArray(raw.items) ? raw.items : []).forEach(function (x) {
    if (!x || typeof x.id !== "string" || x.id === "" || seen[x.id] || typeof x.name !== "string") { return; }
    const name = x.name.replace(/\s+/g, " ").trim().slice(0, 60);
    if (name === "") { return; }
    seen[x.id] = true;
    items.push({ id: x.id, name: name, date: fridgeIsDate(x.date) ? x.date : null, addedAt: fridgeIsDate(x.addedAt) ? x.addedAt : null });
  });
  return { items: items };
}

// Whole days from today to a date: 0 = today, negative = past, null = no date.
function fridgeDaysLeft(date, today) {
  if (!date) { return null; }
  const day = function (t) { const p = t.split("-"); return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])); };
  return Math.round((day(date) - day(today)) / 86400000);
}

function fridgeDateLabel(date, today) {
  const days = fridgeDaysLeft(date, today);
  if (days === null) { return "No date"; }
  if (days < 0) { return "Past date"; }
  if (days === 0) { return "Use today"; }
  return days + (days === 1 ? " day left" : " days left");
}

// Soonest date first; things without a date last, A to Z.
function sortFridge(items) {
  return items.slice().sort(function (a, b) {
    if (a.date !== b.date) { return a.date === null ? 1 : b.date === null ? -1 : (a.date < b.date ? -1 : 1); }
    const x = a.name.toLowerCase(), y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

// Adds names with one date (or null). Returns a new list and how many entries were added or got a date.
// The same food again: fills in a missing date; a different date becomes a second entry (two packs).
function addToFridge(fridge, names, date, today, makeNewId) {
  const items = fridge.items.map(function (x) { return Object.assign({}, x); });
  let changed = 0;
  names.forEach(function (name) {
    const key = fridgeWords(name).join(" ");
    const same = items.filter(function (x) { return fridgeWords(x.name).join(" ") === key; });
    if (same.length > 0 && (!date || same.some(function (x) { return x.date === date; }))) { return; }
    const undated = same.find(function (x) { return x.date === null; });
    if (undated) { undated.date = date; } else { items.push({ id: makeNewId(), name: name, date: date || null, addedAt: today }); }
    changed++;
  });
  return { fridge: { items: items }, changed: changed };
}

function changeFridgeDate(fridge, id, date) {
  return { items: fridge.items.map(function (x) { return x.id === id ? Object.assign({}, x, { date: date || null }) : x; }) };
}

function removeFromFridge(fridge, id) {
  return { items: fridge.items.filter(function (x) { return x.id !== id; }) };
}

// Backup import: adds the file's items the phone doesn't have (by id). The phone's copy wins; nothing is deleted.
function mergeFridge(phone, file) {
  const extra = file.items.filter(function (x) { return !phone.items.some(function (y) { return y.id === x.id; }); });
  return { fridge: { items: phone.items.concat(extra) }, added: extra.length };
}

// What needs using: past its date, or due within FRIDGE_SOON_DAYS. Soonest first.
function fridgeDue(fridge, today) {
  return sortFridge(fridge.items).filter(function (x) {
    const days = fridgeDaysLeft(x.date, today);
    return days !== null && days <= FRIDGE_SOON_DAYS;
  });
}

// "chicken (today), spinach (2 days) + 1 more", or "" when nothing is due.
function fridgeDueText(fridge, today) {
  const due = fridgeDue(fridge, today);
  const words = due.slice(0, 3).map(function (x) {
    const days = fridgeDaysLeft(x.date, today);
    return x.name + " (" + (days < 0 ? "past date" : days === 0 ? "today" : days === 1 ? "1 day" : days + " days") + ")";
  });
  return words.join(", ") + (due.length > 3 ? " + " + (due.length - 3) + " more" : "");
}

// What the suggestions may use: food past its date is left out.
function fridgeUsable(fridge, today) {
  return sortFridge(fridge.items).filter(function (x) { return x.date === null || x.date >= today; });
}

// ---------- Ranking ----------

// Ranks recipes. fridgeItems: typed names. pantryNames: "I always have this" names (may be empty).
// Returns [{ recipe, have: [names], missing: [names], total }] with at least one match, best first:
// fewest missing, then the biggest share, then A to Z.
// soonItems (optional): saved items due soon, soonest first. Recipes using one come before all others,
// and each result's "uses" lists the ones it uses.
function rankByFridge(recipes, fridgeItems, pantryNames, soonItems) {
  const soon = (soonItems || []).map(function (x) { return { item: x, words: fridgeWords(x.name) }; });
  const owned = (fridgeItems || []).concat(pantryNames || []).map(fridgeWords).filter(function (w) { return w.length > 0; });
  const typed = (fridgeItems || []).map(fridgeWords).filter(function (w) { return w.length > 0; });
  if (typed.length === 0) { return []; }
  const results = [];
  (recipes || []).forEach(function (recipe) {
    if (!recipe || !recipe.current || !Array.isArray(recipe.current.ingredients)) { return; }
    const have = [], missing = [], seen = {}, needed = [];
    let usesTyped = false;
    recipe.current.ingredients.forEach(function (ingredient) {
      if (ingredient && (ingredient.heading || ingredient.optional === true)) { return; }
      const name = fridgeIngredientName(ingredient);
      const words = fridgeWords(name);
      if (words.length === 0 || isBasicName(words)) { return; }
      const key = words.join(" ");
      if (seen[key]) { return; }
      seen[key] = true;
      needed.push(words);
      if (owned.some(function (f) { return fridgeMatches(f, words); })) {
        have.push(name);
        if (typed.some(function (f) { return fridgeMatches(f, words); })) { usesTyped = true; }
      } else {
        missing.push(name);
      }
    });
    // Only recipes that use something you typed (pantry items alone are not a reason to show one).
    if (!usesTyped) { return; }
    const uses = soon.filter(function (s) { return needed.some(function (w) { return fridgeMatches(s.words, w); }); })
      .map(function (s) { return s.item; });
    results.push({ recipe: recipe, have: have, missing: missing, total: have.length + missing.length, uses: uses });
  });
  results.sort(function (a, b) {
    if ((a.uses.length > 0) !== (b.uses.length > 0)) { return a.uses.length > 0 ? -1 : 1; }
    if (a.missing.length !== b.missing.length) { return a.missing.length - b.missing.length; }
    const shareA = a.have.length / a.total, shareB = b.have.length / b.total;
    if (shareA !== shareB) { return shareB - shareA; }
    return a.recipe.current.title.toLowerCase() < b.recipe.current.title.toLowerCase() ? -1 : 1;
  });
  return results;
}

// Lets the Node checks load this file.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseFridgeText: parseFridgeText, rankByFridge: rankByFridge, fridgeMatches: fridgeMatches, fridgeWords: fridgeWords,
    isBasicName: isBasicName, fridgeIngredientName: fridgeIngredientName,
    cleanFridge: cleanFridge, fridgeDaysLeft: fridgeDaysLeft, fridgeDateLabel: fridgeDateLabel, sortFridge: sortFridge,
    addToFridge: addToFridge, changeFridgeDate: changeFridgeDate, removeFromFridge: removeFromFridge, mergeFridge: mergeFridge,
    fridgeDue: fridgeDue, fridgeDueText: fridgeDueText, fridgeUsable: fridgeUsable };
}
