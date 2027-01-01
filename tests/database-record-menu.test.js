"use strict";
// The right-click menu of a record in the datasheet: sort by the cell's field, add a record, delete the record.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), "utf8");
const views = read("src", "database-views.js");
const windowJs = read("src", "database-window.js");
const spelling = read("src", "spelling-menu.js");
const css = read("src", "database-window.css");
const readme = read("README.md");

test("a datasheet cell offers the sort choices of its own field", () => {
  assert.match(views, /cellChoices\(target\)\s*\{/);
  assert.match(views, /closest\?\.\('\.database-data-grid tbody td'\)/);
  assert.match(views, /ui\(\)\.current\(\)\.fields\[cell\.cellIndex\]/);
  assert.match(
    views,
    /caption: 'Remove sort', run: \(\) => ui\(\)\.sort\('', 'asc'\)/,
  );
});

test("the record menu and the column menu share one set of sort words", () => {
  const words = views.match(
    /const sortWords = field =>[\s\S]*?\|\| \['A to Z', 'Z to A'\];/,
  );
  assert.ok(words, "sortWords is defined once");
  assert.match(
    words[0],
    /number: \['Smallest to largest', 'Largest to smallest'\]/,
  );
  assert.match(words[0], /date: \['Oldest to newest', 'Newest to oldest'\]/);
  assert.equal((views.match(/sortWords\(field\)/g) || []).length, 2);
});

test("the design view gives no record menu", () => {
  assert.match(views, /const cell = design \? null :/);
});

test("Delete record uses the row's own Delete, so it asks first in the same way", () => {
  assert.match(
    views,
    /remove = cell\?\.parentElement\.querySelector\('\.database-remove'\)/,
  );
  assert.match(
    views,
    /caption: 'Delete record', run: \(\) => remove\.click\(\)/,
  );
});

test("the window adds New record and joins the menu after Cut, Copy and Paste", () => {
  assert.match(
    windowJs,
    /window\.BrightdeskDatabaseCellMenu = Object\.freeze\(/,
  );
  assert.match(windowJs, /caption: 'New record'/);
  assert.match(
    spelling,
    /BrightdeskDatabaseCellMenu\?\.items\(document\.elementFromPoint\(x, y\)\)/,
  );
  assert.ok(
    spelling.indexOf("'Paste'") <
      spelling.indexOf("BrightdeskDatabaseCellMenu"),
  );
});

test("the lines between groups are styled only in the Database window", () => {
  assert.match(css, /^html\.bd-database \.bd-menu \.bd-menu-divider \{/m);
});

test("every menu word is in every window-words file", () => {
  const phrases = [
    "A to Z",
    "Z to A",
    "Smallest to largest",
    "Largest to smallest",
    "Oldest to newest",
    "Newest to oldest",
    "Remove sort",
    "New record",
    "Delete record",
  ];
  const dir = path.join(root, "src", "window-words");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".json"));
  assert.ok(files.length >= 51, `${files.length} window-words files`);
  for (const name of files) {
    const words = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    for (const phrase of phrases)
      assert.ok(
        typeof words[phrase] === "string" && words[phrase].trim(),
        `${name}: ${phrase}`,
      );
  }
});

test("the README describes the record menu", () => {
  assert.match(readme, /Right-click a record/);
});
