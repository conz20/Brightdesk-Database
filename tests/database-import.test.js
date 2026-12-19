"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ExcelJS = require("exceljs");
const { readTableFile } = require("../src/table-file");
const reader = require("../src/table-import");
const service = require("../src/database-service");
const bulk = require("../src/database-import");

const inFolder = async (action) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "table-file-"));
  try {
    return await action(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
};

test("a CSV file is read with its commas, quotes and separators", () =>
  inFolder(async (folder) => {
    const file = path.join(folder, "people.csv");
    fs.writeFileSync(
      file,
      '\uFEFFName,Note\r\n"Eze, Chidi","said ""hi"""\r\nAmara,\r\n',
    );
    assert.deepEqual(await readTableFile(file), {
      title: "people",
      sheets: [
        {
          name: "people",
          rows: [
            ["Name", "Note"],
            ["Eze, Chidi", 'said "hi"'],
            ["Amara", ""],
          ],
        },
      ],
    });
    const semicolons = path.join(folder, "other.csv");
    fs.writeFileSync(semicolons, "Name;Cost\nGate;12,50\n");
    assert.deepEqual((await readTableFile(semicolons)).sheets[0].rows, [
      ["Name", "Cost"],
      ["Gate", "12,50"],
    ]);
  }));

test("an Excel workbook gives answers, dates and every sheet that holds something", () =>
  inFolder(async (folder) => {
    const file = path.join(folder, "garden.xlsx");
    const book = new ExcelJS.Workbook();
    const jobs = book.addWorksheet("Jobs");
    jobs.addRow(["Job", "Start", "Cost", "Done", "Site"]);
    jobs.addRow([
      "Dig",
      new Date(Date.UTC(2026, 11, 21)),
      { formula: "2*6", result: 12 },
      true,
      { text: "Shop", hyperlink: "https://example.com/" },
    ]);
    book.addWorksheet("Empty");
    book
      .addWorksheet("People")
      .addRow([{ richText: [{ text: "Am" }, { text: "ara" }] }]);
    await book.xlsx.writeFile(file);
    const { sheets } = await readTableFile(file);
    assert.deepEqual(
      sheets.map((sheet) => sheet.name),
      ["Jobs", "People"],
    );
    assert.deepEqual(sheets[0].rows[1], [
      "Dig",
      "2026-12-21",
      12,
      true,
      "Shop",
    ]);
    assert.deepEqual(sheets[1].rows, [["Amara"]]);
  }));

test("other files and empty files are refused in plain words", () =>
  inFolder(async (folder) => {
    const file = path.join(folder, "a.csv");
    fs.writeFileSync(file, "\n\n");
    await assert.rejects(readTableFile(file), /nothing in this file/i);
    const word = path.join(folder, "a.docx");
    fs.writeFileSync(word, "x");
    await assert.rejects(readTableFile(word), /CSV or Excel/);
  }));

test("the kind of each column is worked out from what is in it", () => {
  const kind = (...values) => reader.guess(values).type;
  assert.equal(kind("12", "-3.5", "1,200", ""), "number");
  assert.equal(kind("$12.50", "$1,000"), "currency");
  assert.equal(kind("2026-12-21", "2027-01-03"), "date");
  assert.equal(kind("yes", "No", ""), "checkbox");
  assert.equal(kind("a@example.com"), "email");
  assert.equal(kind("https://example.com/a"), "url");
  assert.equal(
    kind("007", "012"),
    "text",
    "a code with zeros in front is not a number",
  );
  assert.equal(kind("12", "twelve"), "text");
  assert.equal(kind("x".repeat(300)), "memo");
  assert.equal(kind("", ""), "text");
});

test("a day and month that could be either way round follow the rest of the column", () => {
  const day = reader.guess(["03/04/2026", "21/04/2026"]);
  assert.deepEqual(day, { type: "date", order: "dmy" });
  assert.equal(reader.convert("03/04/2026", day), "2026-04-03");
  const month = reader.guess(["03/04/2026", "04/21/2026"]);
  assert.equal(reader.convert("03/04/2026", month), "2026-03-04");
  assert.equal(reader.guess(["03/04/2026"], "mdy").order, "mdy");
  assert.equal(reader.convert("31/02/2026", day), null);
  assert.equal(reader.guess(["21/04/2026", "04/21/2026"]).type, "text");
});

const rows = [
  ["Name", "Cost (AUD)", "Name", ""],
  ["Gate", "$12.50", "front", "x"],
  ["Seeds", "free", "back", ""],
];

test("a file becomes a new table and unreadable values are counted, not lost quietly", () => {
  const plan = reader.plan(rows, { names: true });
  assert.deepEqual(
    plan.columns.map((column) => column.name),
    ["Name", "Cost (AUD)", "Name 2", "Column 4"],
  );
  assert.equal(plan.columns[1].type, "text");
  plan.columns[1].type = "currency";
  plan.columns[3].type = "";
  const result = bulk.importTable(
    service,
    service.createDatabase({ name: "Home" }),
    { name: "Jobs", ...plan },
  );
  const table = result.database.tables.find(
    (item) => item.id === result.tableId,
  );
  assert.deepEqual(
    table.fields.slice(1).map((field) => [field.name, field.type]),
    [
      ["Name", "text"],
      ["Cost AUD", "currency"],
      ["Name 2", "text"],
    ],
  );
  assert.deepEqual(
    table.rows.map((row) =>
      table.fields.slice(1).map((field) => row.values[field.id]),
    ),
    [
      ["Gate", 12.5, "front"],
      ["Seeds", null, "back"],
    ],
  );
  assert.equal(new Set(table.rows.map((row) => row.id)).size, 2);
  assert.equal(result.left, 1);
  assert.equal(
    bulk.importTable(service, result.database, {
      name: "Jobs",
      ...reader.plan(rows, { names: true }),
    }).name,
    "Jobs 2",
  );
});

test("ten thousand records come in quickly", () => {
  const many = [
    ["A", "B"],
    ...Array.from({ length: 10_000 }, (_, at) => [`Item ${at}`, at]),
  ];
  const started = Date.now();
  const { database, tableId } = bulk.importTable(
    service,
    service.createDatabase({ name: "Home" }),
    { name: "Many", ...reader.plan(many, { names: true }) },
  );
  assert.equal(
    database.tables.find((table) => table.id === tableId).rows.length,
    10_000,
  );
  assert.ok(Date.now() - started < 3000);
});

test("many records are changed at once, or none when one would break a rule", () => {
  const made = bulk.importTable(
    service,
    service.createDatabase({ name: "Home" }),
    { name: "Jobs", ...reader.plan(rows, { names: true }) },
  );
  const table = made.database.tables.find((item) => item.id === made.tableId);
  const field = (name) => table.fields.find((item) => item.name === name).id;
  const ids = table.rows.map((row) => row.id);
  const valuesOf = (db, name) =>
    db.tables
      .find((item) => item.id === made.tableId)
      .rows.map((row) => row.values[field(name)]);
  const set = bulk.changeMany(service, made.database, made.tableId, ids, {
    field: field("Name 2"),
    how: "set",
    value: "side",
  });
  assert.deepEqual(valuesOf(set.database, "Name 2"), ["side", "side"]);
  assert.equal(set.count, 2);
  assert.deepEqual(
    valuesOf(made.database, "Name 2"),
    ["front", "back"],
    "the database given in is left alone",
  );
  const swap = bulk.changeMany(service, made.database, made.tableId, ids, {
    field: field("Name"),
    how: "replace",
    find: "GATE",
    value: "Door",
  });
  assert.deepEqual(valuesOf(swap.database, "Name"), ["Door", "Seeds"]);
  assert.equal(swap.count, 1);
  const clear = bulk.changeMany(
    service,
    made.database,
    made.tableId,
    [ids[0]],
    { field: field("Name"), how: "clear" },
  );
  assert.deepEqual(valuesOf(clear.database, "Name"), [null, "Seeds"]);
  const needed = service.updateField(
    made.database,
    made.tableId,
    field("Name"),
    { required: true },
  );
  assert.throws(
    () =>
      bulk.changeMany(service, needed, made.tableId, ids, {
        field: field("Name"),
        how: "clear",
      }),
    /required/,
  );
  assert.throws(
    () =>
      bulk.changeMany(service, made.database, made.tableId, [], {
        field: field("Name"),
        how: "clear",
      }),
    /No records/,
  );
  assert.throws(
    () =>
      bulk.changeMany(service, made.database, made.tableId, ids, {
        field: "id",
        how: "clear",
      }),
    /ID/,
  );
});
