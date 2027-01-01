"use strict";

// Brightdesk Database holds only Database. The hidden screens of the other products and the code behind them are gone,
// but work that an earlier version saved for them is never touched.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const src = path.join(__dirname, "..", "src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");
const app = read("app.js");
const part = (name) => {
  const at = app.search(new RegExp(`^(?:async )?function ${name}\\(`, "m"));
  assert.ok(at >= 0, `there is no ${name}`);
  const line = app.slice(at, app.indexOf("\n", at));
  return line.endsWith("}") ? line : app.slice(at, app.indexOf("\n}\n", at) + 2);
};

test("the page has the screen of Database and of no other product", () => {
  const page = read("index.html");
  assert.ok(page.includes('id="database-wrap"'));
  for (const id of ["editor", "sheet-wrap", "slide-wrap", "notes-wrap", "todo-wrap", "lists-wrap", "forms-wrap", "planner-wrap", "workspace-app-wrap"])
    assert.ok(!page.includes(`id="${id}"`), `the page still has ${id}`);
  for (const [, file] of page.matchAll(/<script[^>]* src="([^"]+)"/g))
    assert.ok(fs.existsSync(path.join(src, file)), `${file} is missing`);
});

test("work that was saved for another product is kept as it was", () => {
  const saved = {"database": {"title": "My database"}, "pages": {"title": "A letter", "html": "<p>Dear Sam</p>"}, "slides": {"title": "Our year", "slides": [{"title": "Hello", "body": ""}], "current": 0}};
  const written = {};
  const context = vm.createContext({
    console,
    state: { docs: {}, installedApps: [], app: "database" },
    defaults: { database: { title: "My database" } },
    launchAppId: "database",
    installableCatalog: [],
    clone: (value) => JSON.parse(JSON.stringify(value)),
    setStatus() {},
    localStorage: { getItem: () => null },
    commonJsonStorage: {
      readJsonValue: (_store, key) => (key === "brightdesk-docs-v3" ? saved : null),
      writeJsonValue: (_store, key, value) => (written[key] = JSON.parse(JSON.stringify(value))),
    },
  });
  vm.runInContext(
    `let firstLanguageChoice; ${part("installedApp")} ${part("loadLocal")} ${part("storeDocuments")} loadLocal(); storeDocuments();`,
    context,
  );
  assert.deepEqual(written["brightdesk-docs-v3"], saved);
});

test("Check spelling reads the words this person wrote", () => {
  const mine = {"name": "Stock", "tables": [{"id": "t1", "name": "Shelvs", "records": [{"id": "r1", "values": {"f1": "Blue paint"}}]}]};
  const words = vm.runInNewContext(`${part("wordsInDatabase")} ${part("currentDocumentText")} currentDocumentText();`, {
    window: { BrightdeskDatabaseUI: { database: () => mine } },
  });
  for (const wanted of ["Stock", "Shelvs", "Blue paint"])
    assert.ok(words.split("\n").includes(wanted), `${wanted} is not checked`);
});
