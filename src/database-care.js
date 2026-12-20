// Looks after a database: what a database file holds, mending what is broken, and saving what is left of a damaged one.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(
    isNode ? require('./database-service.js') : root.BrightdeskDatabaseService,
    isNode ? require('./table-calc.js') : root.BrightdeskTableCalc
  );
  if (isNode) module.exports = api;
  else root.BrightdeskDatabaseCare = api;
})(typeof window === 'undefined' ? globalThis : window, (service, calc) => {
  'use strict';

  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isDatabase = value => isObject(value) && Array.isArray(value.tables) && value.tables.length > 0 && value.tables.every(isObject);
  const newId = () => globalThis.crypto.randomUUID();

  /* ---------- database files ---------- */
  const WRONG = 'This is not a Brightdesk database, or it is damaged.';
  const pack = content => JSON.stringify({ brightdesk: 'database', version: 1, ...content });
  function unpack(text) {
    let content;
    try {
      content = JSON.parse(text);
    } catch {
      content = salvage(text);
    }
    if (isDatabase(content)) return { database: content, files: [] };
    if (content?.brightdesk !== 'database' || !(isObject(content.locked) || isDatabase(content.database))) throw new Error(WRONG);
    return {
      ...content,
      files: Array.isArray(content.files) ? content.files : []
    };
  }
  // The files a saved database uses. A locked one tells them without being opened.
  function usedFiles(text) {
    const { database, uses } = unpack(text);
    return database ? service.filesIn(database) : uses || [];
  }

  /* ---------- saving what is left ---------- */
  const MOST_TRIES = 400;
  // Text that stops in the middle is closed again after the last piece that is whole.
  function salvage(text) {
    try {
      return JSON.parse(text);
    } catch {
      // Below it is tried again with less.
    }
    const source = String(text ?? '');
    const stack = [];
    const ends = [];
    let quoted = false;
    for (let at = 0; at < source.length; at += 1) {
      const sign = source[at];
      if (quoted) {
        if (sign === '\\') at += 1;
        else if (sign === '"') quoted = false;
      } else if (sign === '"') quoted = true;
      else if (sign === '{' || sign === '[') stack.push(sign === '{' ? '}' : ']');
      else if (sign === '}' || sign === ']') {
        if (stack.pop() !== sign) break;
        ends.push([at + 1, stack.toReversed().join('')]);
        if (ends.length > MOST_TRIES) ends.shift();
      }
    }
    for (const [end, rest] of ends.toReversed())
      try {
        return JSON.parse(source.slice(0, end) + rest);
      } catch {
        // One piece less.
      }
    return null;
  }

  /* ---------- repair ---------- */
  const many = (count, one, more) => `${count.toLocaleString()} ${count === 1 ? one : more}`;
  function repair(given) {
    if (!isDatabase(given)) throw new Error(WRONG);
    const found = [];
    const note = (count, one, more, where, rest, they = rest) => count && found.push(`${where}: ${many(count, one, more)} ${count === 1 ? rest : they}`);
    const now = new Date().toISOString();
    const known = new Set();
    const tables = given.tables.map((table, index) => {
      let { id } = table;
      if (typeof id !== 'string' || known.has(id)) {
        id = newId();
        found.push(`A table had no number of its own, so it got a new one.`);
      }
      known.add(id);
      return { ...table, id, name: String(table.name || `Table ${index + 1}`) };
    });
    const tableIds = new Set(tables.map(table => table.id));

    for (const table of tables) {
      const ids = new Set();
      const before = Array.isArray(table.fields) ? table.fields.filter(isObject) : [];
      let mended = 0;
      table.fields = before.flatMap(field => {
        if (typeof field.id !== 'string' || ids.has(field.id) || !field.name) {
          mended += 1;
          return [];
        }
        ids.add(field.id);
        if (field.type === 'lookup' && !tableIds.has(field.link?.table)) {
          mended += 1;
          const { link, ...rest } = field;
          return [{ ...rest, type: 'text' }];
        }
        return [field];
      });
      if (!table.fields.some(field => field.system))
        table.fields.unshift({
          id: 'id',
          name: 'id',
          type: 'text',
          required: true,
          system: true,
          options: []
        });
      note(mended, 'field', 'fields', table.name, 'could not be used and was mended or taken out.', 'could not be used and were mended or taken out.');
    }

    const rowsOf = new Map();
    for (const table of tables) {
      const ids = new Set();
      let twice = 0;
      table.rows = (Array.isArray(table.rows) ? table.rows : []).filter(isObject).map(row => {
        let { id } = row;
        if (typeof id !== 'string' || !id || ids.has(id)) {
          id = newId();
          twice += 1;
        }
        ids.add(id);
        return id === row.id ? row : { ...row, id };
      });
      rowsOf.set(table.id, ids);
      note(
        twice,
        'record',
        'records',
        table.name,
        'had the same number as another one, or none, and got a new one.',
        'had the same number as another one, or none, and got new ones.'
      );
    }

    for (const table of tables) {
      const fields = table.fields.filter(field => !field.system);
      const names = new Set(table.fields.map(field => field.id));
      const lost = { links: 0, over: 0, odd: 0 };
      table.rows = table.rows.map(row => {
        const values = {};
        const old = isObject(row.values) ? row.values : {};
        for (const key of Object.keys(old))
          if (names.has(key)) values[key] = old[key];
          else lost.over += 1;
        let changed = old !== row.values || Object.keys(values).length !== Object.keys(old).length;
        const put = (id, value) => {
          values[id] = value;
          changed = true;
        };
        for (const field of fields) {
          const value = values[field.id];
          if (value === undefined) put(field.id, null);
          else if (value !== null && !field.formula) {
            if (field.type === 'lookup') {
              if (!rowsOf.get(field.link.table).has(value)) {
                lost.links += 1;
                put(field.id, null);
              }
              continue;
            }
            try {
              const right = service.checkValue(given, { ...field, required: false }, value);
              if (JSON.stringify(right) !== JSON.stringify(value)) put(field.id, right);
            } catch {
              lost.odd += 1;
              put(field.id, null);
            }
          }
        }
        return changed ? { ...row, values } : row;
      });
      note(
        lost.links,
        'link',
        'links',
        table.name,
        'went to a record that is not there, and was emptied.',
        'went to records that are not there, and were emptied.'
      );
      note(
        lost.over,
        'value',
        'values',
        table.name,
        'was left over from deleted fields, and was cleared away.',
        'were left over from deleted fields, and were cleared away.'
      );
      note(
        lost.odd,
        'value',
        'values',
        table.name,
        'does not suit the kind of its field, and was emptied.',
        'do not suit the kind of their field, and were emptied.'
      );
      if (table.colours) {
        const kept = table.colours.filter(rule => names.has(rule.field));
        note(table.colours.length - kept.length, 'colour rule', 'colour rules', table.name, 'used a field that is not there.');
        if (kept.length !== table.colours.length) table.colours = kept;
      }
      const called = new Set(table.fields.map(field => field.name.toLocaleLowerCase()));
      const isGone = formula => {
        try {
          return calc.namesIn(formula).some(name => !called.has(name));
        } catch {
          return true;
        }
      };
      if (table.rule && isGone(table.rule.formula)) {
        delete table.rule;
        found.push(`${table.name}: the record rule used a field that is not there, and was taken out.`);
      }
      const broken = fields.filter(field => field.formula && isGone(field.formula));
      for (const field of broken) {
        table.fields = table.fields.map(other => (other === field ? (({ formula, ...rest }) => rest)(other) : other));
        found.push(`${table.name}: ${field.name} used a field that is not there. It keeps its last answers.`);
      }
    }

    const database = {
      ...given,
      id: given.id || newId(),
      name: String(given.name || 'My database'),
      createdAt: given.createdAt || now,
      updatedAt: given.updatedAt || now,
      tables: tables.map(table => ({
        description: '',
        createdAt: now,
        updatedAt: now,
        ...table
      }))
    };
    for (const kind of ['queries', 'forms', 'reports', 'macros']) {
      if (given[kind] !== undefined && !Array.isArray(given[kind])) database[kind] = [];
      for (const item of database[kind] || []) {
        const source = item.source?.startsWith('tables:') ? item.source.slice(7) : item.table;
        if (source && !tableIds.has(source)) found.push(`${item.name} uses a table that is not there. Open its design and choose another, or delete it.`);
      }
    }
    service.settle(database);
    return { database, found };
  }

  return Object.freeze({
    isDatabase,
    pack,
    unpack,
    usedFiles,
    salvage,
    repair
  });
});
