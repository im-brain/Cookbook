// Checks for js/fridge.js ("What's in my fridge?"). Run: node tests/fridge.test.js
const ing = require("../js/ingredients.js");
const f = require("../js/fridge.js");
let passed = 0, failed = 0;
function check(name, ok, extra) { if (ok) { passed++; } else { failed++; console.log("FAIL:", name, extra === undefined ? "" : JSON.stringify(extra)); } }
function eq(name, got, want) { check(name, JSON.stringify(got) === JSON.stringify(want), { got: got, want: want }); }
function recipe(id, title, lines) {
  return { id: id, current: { title: title, ingredients: ing.parseIngredients(lines), steps: [], servings: null, timeMinutes: null, tags: [] } };
}
function rank(recipes, text, pantry) { return f.rankByFridge(recipes, f.parseFridgeText(text), pantry || []); }
function titles(r) { return r.map(function (x) { return x.recipe.current.title; }); }

// ----- typing -----
eq("commas, lines, and", f.parseFridgeText("eggs, milk\n2 onions and rice"), ["eggs", "milk", "onions", "rice"]);
eq("bullets and repeats", f.parseFridgeText("- Eggs\n• egg\n  \n* Milk"), ["Eggs", "Milk"]);
eq("empty", f.parseFridgeText("  ,, \n"), []);

// ----- matching -----
const m = function (a, b) { return f.fridgeMatches(f.fridgeWords(a), f.fridgeWords(b)); };
check("plural", m("eggs", "egg"));
check("chicken has chicken thighs", m("chicken", "boneless chicken thighs"));
check("red onion has onion", m("red onion", "onion"));
check("butter is not peanut butter", !m("butter", "peanut butter"));
check("peanut butter is not butter", !m("peanut butter", "butter"));
check("cream is not sour cream", !m("cream", "sour cream"));
check("milk is not coconut milk", !m("milk", "coconut milk"));
check("peanut butter matches itself", m("peanut butter", "peanut butter"));
check("pepper is not bell pepper", !m("pepper", "bell pepper"));
check("unrelated", !m("tomato", "onion"));

// ----- ranking -----
const omelet = recipe("a", "Omelet", ["3 eggs", "1 tbsp butter", "salt to taste", "1/4 cup cheddar cheese"]);
const pasta = recipe("b", "Pasta", ["200 g spaghetti", "2 cloves garlic", "olive oil", "1 tsp pepper", "parsley (optional)"]);
const toast = recipe("c", "Toast", ["2 slices bread", "1 tbsp butter"]);
const soup = recipe("d", "Soup", ["For the broth:", "2 onions", "1 carrot", "6 cups water", "2 tbsp olive oil"]);
const all = [omelet, pasta, toast, soup];

let r = rank(all, "eggs, butter, bread");
eq("order: fewest missing first", titles(r), ["Toast", "Omelet"]);
eq("toast is complete", r[0].missing, []);
eq("omelet is missing cheese", r[1].missing, ["cheddar cheese"]);
eq("omelet has", r[1].have, ["eggs", "butter"]);
eq("basics never count", r[1].total, 3);

r = rank(all, "spaghetti, garlic");
eq("basics and optional ignored", [titles(r), r[0].missing], [["Pasta"], []]);

r = rank(all, "onion");
eq("headings skipped, water and oil ignored", [titles(r), r[0].have, r[0].missing, r[0].total], [["Soup"], ["onions"], ["carrot"], 2]);

eq("nothing typed", rank(all, ""), []);
eq("nothing matches", rank(all, "dragonfruit"), []);

r = rank(all, "bread", ["butter"]);
eq("pantry counts as already had", [titles(r), r[0].missing], [["Toast"], []]);
eq("pantry alone does not list a recipe", titles(rank(all, "dragonfruit", ["butter"])), []);

const a1 = recipe("e", "Zucchini bake", ["1 zucchini", "1 egg", "1 onion"]);
const a2 = recipe("f", "Apple cake", ["1 apple", "1 egg", "1 cup flour"]);
eq("tie goes A to Z", titles(rank([a1, a2], "egg")), ["Apple cake", "Zucchini bake"]);
const big = recipe("g", "Big", ["1 egg", "1 a1", "1 b1", "1 c1", "1 d1"]);
const small = recipe("h", "Small", ["1 egg", "1 a1"]);
eq("same missing: bigger share first", titles(rank([small, big], "egg, a1")), ["Small", "Big"]);
eq("damaged recipes are skipped", titles(rank([null, {}, { current: {} }, toast], "bread")), ["Toast"]);

// ----- the saved list and its dates (Version 41) -----
const today = "2026-12-30";
let n = 0;
const id = function () { return "i" + (++n); };
const names = function (list) { return list.map(function (x) { return x.name; }); };
eq("days left", ["2026-12-29", today, "2026-12-31", "2027-01-02", null].map(function (d) { return f.fridgeDaysLeft(d, today); }), [-1, 0, 1, 3, null]);
eq("days left over a clock change", f.fridgeDaysLeft("2026-03-09", "2026-03-07"), 2);
eq("labels", ["2026-12-29", today, "2026-12-31", "2027-01-02", null].map(function (d) { return f.fridgeDateLabel(d, today); }),
  ["Past date", "Use today", "1 day left", "3 days left", "No date"]);
let step = f.addToFridge({ items: [] }, ["rice", "spinach"], null, today, id);
eq("adds several", [step.changed, names(step.fridge.items)], [2, ["rice", "spinach"]]);
const before = JSON.stringify(step.fridge);
let next = f.addToFridge(step.fridge, ["Spinach"], "2027-01-01", today, id);
eq("same food fills in its date", [next.changed, next.fridge.items.length, next.fridge.items[1].date], [1, 2, "2027-01-01"]);
eq("the old list is not changed", JSON.stringify(step.fridge), before);
eq("same food, same date: nothing", f.addToFridge(next.fridge, ["spinach"], "2027-01-01", today, id).changed, 0);
eq("same food, no date: nothing", f.addToFridge(next.fridge, ["spinach"], null, today, id).changed, 0);
eq("a second pack with another date", f.addToFridge(next.fridge, ["spinach"], "2027-01-05", today, id).fridge.items.length, 3);
const list = { items: [
  { id: "1", name: "rice", date: null, addedAt: today }, { id: "2", name: "carrot", date: "2027-01-02", addedAt: today },
  { id: "3", name: "bread", date: "2026-12-28", addedAt: today }, { id: "4", name: "eggs", date: "2027-01-03", addedAt: today },
  { id: "5", name: "spaghetti", date: today, addedAt: today }, { id: "6", name: "apples", date: null, addedAt: today }] };
eq("sorted: soonest first, no date last", names(f.sortFridge(list.items)), ["bread", "spaghetti", "carrot", "eggs", "apples", "rice"]);
eq("due: past or within 3 days", names(f.fridgeDue(list, today)), ["bread", "spaghetti", "carrot"]);
eq("due text", f.fridgeDueText(list, today), "bread (past date), spaghetti (today), carrot (3 days)");
eq("due text, more than three", f.fridgeDueText(f.changeFridgeDate(list, "4", "2027-01-02"), today), "bread (past date), spaghetti (today), carrot (3 days) + 1 more");
eq("due text, nothing due", f.fridgeDueText({ items: [] }, today), "");
eq("past date is not usable", names(f.fridgeUsable(list, today)), ["spaghetti", "carrot", "eggs", "apples", "rice"]);
eq("date can be cleared", f.changeFridgeDate(list, "2", null).items[1].date, null);
eq("remove", names(f.removeFromFridge(list, "1").items), ["carrot", "bread", "eggs", "spaghetti", "apples"]);
eq("clean drops bad entries and bad dates", f.cleanFridge({ items: [null, { id: "a" }, { id: "b", name: " " }, { id: "c", name: " two  eggs ", date: "2026-02-31" }, { id: "c", name: "again" }] }),
  { items: [{ id: "c", name: "two eggs", date: null, addedAt: null }] });
eq("clean nothing", f.cleanFridge(null), { items: [] });
const merge = f.mergeFridge({ items: [{ id: "1", name: "rice", date: null, addedAt: null }] }, list);
eq("import adds what's missing, phone wins", [merge.added, merge.fridge.items.length, merge.fridge.items[0].addedAt], [5, 6, null]);
// Soup is missing an ingredient, Toast is complete, but Soup uses the carrot that is due.
r = f.rankByFridge(all, ["bread", "butter", "carrot"], [], [list.items[1]]);
eq("food due soon comes first", [titles(r)[0], names(r[0].uses), r[1].uses], ["Soup", ["carrot"], []]);
eq("without due food the order is as before", titles(f.rankByFridge(all, ["bread", "butter", "carrot"], []))[0], "Toast");

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
