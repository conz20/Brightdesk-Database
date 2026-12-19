// Makes a table from the rows of a file, and changes many records in one step.
((root, factory) => {
  const api = factory(
    typeof module === "object" && module.exports
      ? require("./table-import")
      : root.BrightdeskTableImport,
  );
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BrightdeskDatabaseImport = api;
})(typeof window === "undefined" ? globalThis : window, (reader) => {
  "use strict";

  // Short, because every record repeats the ids of its fields.
  const shortId = () => globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 12);

  function freeName(wanted, taken) {
    const used = new Set(taken.map((name) => name.toLowerCase()));
    let name = wanted;
    for (let copy = 2; used.has(name.toLowerCase()); copy += 1)
      name = `${wanted.slice(0, 55)} ${copy}`;
    return name;
  }
  // Field names may hold letters, numbers and spaces only.
  function fieldName(name, taken) {
    const words = name
      .replace(/[^\p{L}\p{N}_ ]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60)
      .trim();
    return freeName(
      /^[\p{L}_]/u.test(words) ? words : `Field ${words}`.trim().slice(0, 60),
      taken,
    );
  }

  // A column without a type is left out. `left` counts the values that did not suit their column.
  function importTable(service, database, { name, columns, records }) {
    const used = columns
      .map((column, at) => ({ ...column, at }))
      .filter((column) => column.type);
    if (!used.length)
      throw new Error("Choose at least one column to bring in.");
    const wanted =
      String(name).trim().replace(/\s+/g, " ").slice(0, 100) || "Imported";
    const tableName = freeName(
      wanted,
      database.tables.map((table) => table.name),
    );
    let next = service.addTable(database, { name: tableName });
    const tableId = next.tables.at(-1).id;
    const taken = ["id"];
    for (const column of used) {
      const field = fieldName(column.name, taken);
      taken.push(field);
      next = service.addField(next, tableId, {
        name: field,
        type: column.type
      }, { id: shortId() });
    }
    const table = next.tables.at(-1);
    const fields = table.fields.filter((field) => !field.system);
    const now = new Date().toISOString();
    let left = 0;
    const read = (value, column) => {
      const result = reader.convert(value, column);
      if (result === null && String(value ?? "").trim() !== "") left += 1;
      return result;
    };
    table.rows = records.map((record) => ({
      id: shortId(),
      values: Object.fromEntries(
        fields.map((field, index) => [
          field.id,
          read(record[used[index].at], used[index]),
        ]),
      ),
      createdAt: now,
      updatedAt: now,
    }));
    return { database: next, tableId, name: tableName, left };
  }

  // Either every record is changed or none is.
  function changeMany(
    service,
    database,
    tableId,
    ids,
    { field: fieldId, how, value, find },
  ) {
    const next = structuredClone(database);
    const table = next.tables.find((item) => item.id === tableId);
    const field = table?.fields.find((item) => item.id === fieldId);
    if (!field) throw new Error("Field not found.");
    if (field.system) throw new Error("The ID of a record cannot be changed.");
    const wanted = new Set(ids);
    const rows = table.rows.filter((row) => wanted.has(row.id));
    if (!rows.length) throw new Error("No records are chosen.");
    if (how === "replace" && !find) throw new Error("Type the words to find.");
    const pattern =
      how === "replace" &&
      new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
    const now = new Date().toISOString();
    let count = 0;
    for (const row of rows) {
      const before = row.values[fieldId] ?? null;
      let after = how === "set" ? value : null;
      if (how === "replace" && before !== null)
        after = String(before).replace(pattern, () => value ?? "");
      after = service.checkValue(next, field, after);
      if (after === before) continue;
      row.values[fieldId] = after;
      row.updatedAt = now;
      count += 1;
    }
    table.updatedAt = now;
    next.updatedAt = now;
    return { database: next, count };
  }

  return Object.freeze({ importTable, changeMany });
});
