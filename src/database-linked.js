// Linked tables: their records stay in a CSV, Excel, Access or Brightdesk database file, and are read again from there.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./table-import.js') : root.BrightdeskTableImport,
    isNode ? require('./database-import.js') : root.BrightdeskDatabaseImport
  );
  if (isNode) module.exports = api;
  else root.BrightdeskDatabaseLinked = api;
})(typeof window === 'undefined' ? globalThis : window, (reader, bulk) => {
  'use strict';

  const nameOf = path => String(path).split(/[\\/]/).at(-1);
  const FROM_FILE = { fromFile: true };

  // A record is known by its first column when every value there is different, and by its place when not.
  function idsFor(tableId, records, at) {
    const keys = records.map(record => String(record[at] ?? '').trim());
    const isKey = keys.every(Boolean) && new Set(keys).size === keys.length;
    return keys.map((key, index) => `${tableId}:${isKey ? `k:${key}` : `r:${index + 1}`}`);
  }
  const change = (db, tableId, action) => ({
    ...db,
    updatedAt: new Date().toISOString(),
    tables: db.tables.map(table => (table.id === tableId ? action(table) : table))
  });

  function link(service, database, { name, path, sheet, names, order, columns }) {
    const plan = reader.plan(sheet.rows, {
      names,
      order,
      kinds: names ? sheet.kinds : []
    });
    const chosen = columns || plan.columns;
    if (!chosen[0]?.type) throw new Error('Keep the first column. It is how records are known again.');
    const made = bulk.importTable(service, database, {
      name,
      ...plan,
      columns: chosen
    });
    const ids = idsFor(made.tableId, plan.records, 0);
    const next = change(made.database, made.tableId, table => {
      const fields = table.fields.filter(field => !field.system);
      const used = chosen.filter(column => column.type);
      return {
        ...table,
        rows: table.rows.map((row, index) => ({ ...row, id: ids[index] })),
        linked: {
          path,
          file: nameOf(path),
          sheet: sheet.name,
          names,
          order,
          key: chosen[0].name,
          readAt: new Date().toISOString(),
          fields: Object.fromEntries(used.map((column, index) => [column.name, fields[index].id])),
          left: chosen.filter(column => !column.type).map(column => column.name)
        }
      };
    });
    return { ...made, database: service.settle(next) };
  }

  // Reads the records again. Columns are known by their names, so they may move, and new ones come along.
  function refresh(service, database, tableId, sheets) {
    const before = database.tables.find(table => table.id === tableId);
    const { linked } = before;
    const sheet = sheets.find(other => other.name === linked.sheet) || (sheets.length === 1 ? sheets[0] : null);
    if (!sheet) throw new Error(`There is no ${linked.sheet} in ${linked.file} any more.`);
    const plan = reader.plan(sheet.rows, {
      names: linked.names,
      order: linked.order,
      kinds: linked.names ? sheet.kinds : []
    });
    let next = database;
    const fields = { ...linked.fields };
    const added = [];
    for (const column of plan.columns) {
      if (fields[column.name] || linked.left?.includes(column.name) || !column.type) continue;
      const taken = next.tables.find(table => table.id === tableId).fields.map(field => field.name.toLowerCase());
      let name = column.name
        .replace(/[^\p{L}\p{N}_ ]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 50);
      if (!/^[\p{L}_]/u.test(name)) name = `Column ${name}`.trim();
      const plain = name;
      for (let number = 2; taken.includes(name.toLowerCase()); number += 1) name = `${plain} ${number}`;
      const id = globalThis.crypto.randomUUID();
      next = service.addField(next, tableId, { name, type: column.type }, { id, ...FROM_FILE });
      fields[column.name] = id;
      added.push(name);
    }
    const table = next.tables.find(other => other.id === tableId);
    const byId = new Map(table.fields.map(field => [field.id, field]));
    const missing = Object.entries(fields)
      .filter(([name]) => !plan.columns.some(column => column.name === name))
      .map(([, id]) => byId.get(id)?.name)
      .filter(Boolean);
    const places = plan.columns.map((column, at) => ({ at, field: byId.get(fields[column.name]) })).filter(place => place.field);
    const ids = idsFor(
      tableId,
      plan.records,
      plan.columns.findIndex(column => column.name === linked.key)
    );
    const old = new Map(before.rows.map(row => [row.id, row]));
    const now = new Date().toISOString();
    const empty = Object.fromEntries(table.fields.filter(field => !field.system).map(field => [field.id, null]));
    const rows = plan.records.map((record, index) => ({
      id: ids[index],
      values: {
        ...empty,
        ...Object.fromEntries(
          places.map(({ at, field }) => [
            field.id,
            reader.convert(record[at], {
              type: field.type,
              order: linked.order
            })
          ])
        )
      },
      createdAt: old.get(ids[index])?.createdAt || now,
      updatedAt: now
    }));
    next = change(next, tableId, other => ({
      ...other,
      rows,
      linked: { ...linked, fields, readAt: now }
    }));
    return {
      database: service.settle(next),
      count: rows.length,
      added,
      missing
    };
  }

  // Keeps the records and lets go of the file.
  const unlink = (database, tableId) => change(database, tableId, ({ linked, ...table }) => table);

  return Object.freeze({ link, refresh, unlink });
});
