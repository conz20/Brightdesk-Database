"use strict";

// Templates often start with a title line, such as "Monthly Household Budget", above the column names.
// Those title lines are left out, so the column names become the list's columns instead of an item.

const MOST_TITLE_LINES = 3;
const filled = (row) =>
  Array.isArray(row)
    ? row.filter((cell) => String(cell ?? "").trim()).length
    : 0;

function withoutTitleLines(table) {
  const sheets = (table?.sheets || []).map((sheet) => {
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    let start = 0;
    // Empty lines at the top go first.
    while (start < rows.length - 1 && filled(rows[start]) === 0) start += 1;
    for (
      let line = 0;
      line < MOST_TITLE_LINES && filled(rows[start]) <= 1;
      line += 1
    ) {
      // Empty lines between the title and the column names go too.
      let next = start + 1;
      while (next < rows.length && filled(rows[next]) === 0) next += 1;
      if (next >= rows.length || filled(rows[next]) < 2) break;
      start = next;
    }
    return start ? { ...sheet, rows: rows.slice(start) } : sheet;
  });
  return { ...table, sheets };
}

module.exports = { withoutTitleLines };
