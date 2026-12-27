"use strict";

// The window side of imported templates in Database: an Excel template opens in the "Table from a file" screen.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("an imported template is drawn in a frame that runs nothing and fetches nothing", () => {
  const gallery = read("frame/template-gallery.js");
  assert.match(gallery, /frame\.setAttribute\(['"]sandbox['"], ['"]['"]\)/);
  assert.match(
    gallery,
    /default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:/,
  );
  assert.doesNotMatch(gallery, /allow-scripts|allow-same-origin/);
});

test("the File page passes the imported templates to the gallery and closes before opening one", () => {
  assert.match(
    read("frame/file-area.js"),
    /own: product\.templates\.own && \{ \.\.\.product\.templates\.own, open: id => then\(\(\) => product\.templates\.own\.open\(id\)\)\(\) \}/,
  );
});

test("an Excel template opens in the same screen as a chosen file, so its fields can be checked first", () => {
  const win = read("database-window.js");
  assert.match(
    win,
    /open: id => importFile\(\(\) => window\.brightdesk\.templates\.open\(id\)\)/,
  );
  assert.match(win, /return manyRecords\.importFile\(load\);/);
  assert.match(win, /\.\.\.whole\.ready,/, "the ready-made templates stay");
  const screen = read("database-import-screen.js");
  assert.match(
    screen,
    /async function importFile\(load = \(\) => window\.brightdesk\.readTableFile\(\)\)/,
  );
  assert.match(screen, /file = await load\(\);/);
  const main = read("main.js");
  assert.match(main, /families: \[['"]sheet['"]\]/);
  assert.match(
    main,
    /withoutTitleLines\(table\)/,
    "title lines above the field names are left out",
  );
  assert.match(
    main,
    /sheetPreview\(\{ cells: table\.sheets\[0\]\?\.rows \|\| \[\] \}\)/,
  );
});

test("the window reaches imported templates only by id, never by a file path", () => {
  const preload = read("preload.js");
  const start = preload.indexOf("templates: Object.freeze({");
  assert.ok(start > 0);
  assert.doesNotMatch(
    preload.slice(start, preload.indexOf("}),", start)),
    /path|file/i,
  );
});

test("the kept copy of an Excel template is read by the same table reader as any chosen file", async () => {
  const { readTableFile } = require("../src/table-file");
  const ExcelJS = require("exceljs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "database-template-"));
  const file = path.join(dir, "template.xlsx");
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Contacts").addRows([
    ["Name", "Phone"],
    ["Ada", "0400 000 000"],
  ]);
  await book.xlsx.writeFile(file);
  try {
    const table = await readTableFile(file);
    assert.equal(table.sheets[0].name, "Contacts");
    assert.deepEqual(table.sheets[0].rows[0].slice(0, 2).map(String), [
      "Name",
      "Phone",
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
