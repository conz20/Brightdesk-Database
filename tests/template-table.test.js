"use strict";

// Title lines above a template's column names are left out, so the names become columns.
const test = require("node:test");
const assert = require("node:assert/strict");
const { withoutTitleLines } = require("../src/template-table");

const sheetOf = (rows) => ({
  title: "Budget",
  sheets: [{ name: "Sheet 1", rows }],
});

test("a title line and an empty line above the column names are left out", () => {
  const rows = [
    ["Monthly Household Budget"],
    [],
    ["Item", "Planned", "Actual"],
    ["Rent", 1800, 1800],
  ];
  assert.deepEqual(
    withoutTitleLines(sheetOf(rows)).sheets[0].rows,
    rows.slice(2),
  );
});

test("a table that starts with its column names is kept whole", () => {
  const rows = [
    ["Item", "Cost"],
    ["Rent", 1200],
  ];
  assert.deepEqual(withoutTitleLines(sheetOf(rows)).sheets[0].rows, rows);
});

test("a list of single words is kept whole, because it has no column names to find", () => {
  const rows = [["Milk"], ["Eggs"], ["Bread"]];
  assert.deepEqual(withoutTitleLines(sheetOf(rows)).sheets[0].rows, rows);
});

test("only a title right above the column names is left out, and the other fields of the file stay", () => {
  const rows = [["A"], ["B"], ["Item", "Cost"], ["Rent", 1200]];
  const table = withoutTitleLines(sheetOf(rows));
  assert.deepEqual(
    table.sheets[0].rows,
    rows,
    "two single words in a row look like items, not a title",
  );
  assert.equal(table.title, "Budget");
  assert.deepEqual(
    withoutTitleLines(sheetOf([[], ["Budget"], ["Item", "Cost"]])).sheets[0]
      .rows,
    [["Item", "Cost"]],
  );
});
