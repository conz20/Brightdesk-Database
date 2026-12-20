// Queries and reports of Brightdesk Database: which records to show, what to work out and how to add it up.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = isNode
    ? factory(require('./database-service.js'), require('./database-sql.js'), require('./database-rules.js'))
    : factory(root.BrightdeskDatabaseService, root.BrightdeskDatabaseSql, root.BrightdeskDatabaseRules);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseQuery = api;
})(typeof window === 'undefined' ? globalThis : window, (service, sql, rules) => {
  'use strict';

  const { isNumber, isBlank, rulesFor, needsValue, asked, passes, readyRule } = rules;

  const KINDS = { queries: 'query', forms: 'entry form', reports: 'report', macros: 'macro' };
  const TOTAL_WORDS = {
    sum: 'Sum of',
    average: 'Average',
    count: 'Count of',
    minimum: 'Smallest',
    maximum: 'Largest'
  };
  const COUNT = { type: 'number' };

  /* ---------- things kept with the database ---------- */
  const listOf = (db, kind) => {
    if (!KINDS[kind]) throw new Error('That cannot be kept in a database.');
    return db[kind] || [];
  };
  const find = (db, kind, id) => listOf(db, kind).find(item => item.id === id) || null;
  function keep(db, kind, item, { id = item.id || globalThis.crypto.randomUUID() } = {}) {
    const name = String(item.name ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 120);
    if (!name) throw new Error('Give it a name first.');
    const list = listOf(db, kind);
    if (list.some(other => other.id !== id && other.name.toLowerCase() === name.toLowerCase()))
      throw new Error(`There is already a ${KINDS[kind]} called ${name}.`);
    const next = { ...item, id, name };
    const known = list.some(other => other.id === id);
    return {
      ...db,
      [kind]: known ? list.map(other => (other.id === id ? next : other)) : [...list, next],
      updatedAt: new Date().toISOString()
    };
  }
  const drop = (db, kind, id) => ({
    ...db,
    [kind]: listOf(db, kind).filter(item => item.id !== id),
    updatedAt: new Date().toISOString()
  });

  /* ---------- fields, here and in linked tables ---------- */
  const tableOf = (db, id) => {
    const table = db.tables.find(item => item.id === id);
    if (!table) throw new Error('The table this uses is no longer in the database.');
    return table;
  };
  // Every field that can be used from a table, with the fields of the tables it is linked to.
  function fieldsFor(db, tableId) {
    const own = tableOf(db, tableId).fields.filter(field => !field.system);
    return own.flatMap(field => {
      const here = { path: field.id, caption: field.name, field };
      if (field.type !== 'lookup') return [here];
      const linked = db.tables.find(table => table.id === field.link.table);
      const there = (linked?.fields || []).filter(item => !item.system);
      return [
        here,
        ...there.map(item => ({
          path: `${field.id}.${item.id}`,
          caption: `${field.name}: ${item.name}`,
          field: item
        }))
      ];
    });
  }
  function readPath(db, table, row, path) {
    const [first, second] = path.split('.');
    const value = row.values[first] ?? null;
    if (!second) return value;
    const { link } = table.fields.find(field => field.id === first);
    const linked = tableOf(db, link.table).rows.find(item => item.id === value);
    return linked?.values[second] ?? null;
  }
  function textOf(db, field, value) {
    if (isBlank(value)) return '';
    if (field.type === 'currency')
      return Number(value).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    if (typeof value === 'number') return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
    return service.display(db, field, value);
  }

  /* ---------- sums in a column ---------- */
  function cutSum(text, fields, answers = {}) {
    const pieces = [];
    const pattern = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|\[([^\]]+)\]|"([^"]*)"|([-+*/()&]))/y;
    const source = String(text ?? '').trim();
    if (!source) throw new Error('Write a sum first, such as [Price] * [Amount].');
    while (pattern.lastIndex < source.length) {
      const at = pattern.lastIndex;
      const found = pattern.exec(source);
      if (!found) throw new Error(`Database does not understand "${source.slice(at, at + 12).trim()}" in this sum.`);
      const [, number, name, words, sign] = found;
      if (number !== undefined) pieces.push({ value: Number(number) });
      else if (words !== undefined) pieces.push({ value: words });
      else if (sign !== undefined) pieces.push({ sign });
      else {
        const field = fields.find(item => item.caption.toLowerCase() === name.trim().toLowerCase());
        if (field) pieces.push({ field });
        else if (Object.hasOwn(answers, name.trim())) {
          const answer = answers[name.trim()];
          pieces.push({ value: isBlank(answer) ? null : Number.isFinite(Number(answer)) ? Number(answer) : answer });
        } else throw new Error(`There is no field called ${name.trim()}.`);
      }
    }
    return pieces;
  }
  // A small reader for sums such as [Price] * [Amount]. It only ever does arithmetic and joins words.
  function readSum(text, fields, answers) {
    const pieces = cutSum(text, fields, answers);
    let place = 0;
    const next = () => pieces[place]?.sign;
    const number = value => (isBlank(value) || !Number.isFinite(Number(value)) ? null : Number(value));
    const both = (left, right, work) => get => {
      const a = number(left(get));
      const b = number(right(get));
      const answer = a === null || b === null ? null : work(a, b);
      return Number.isFinite(answer) ? answer : null;
    };
    function one() {
      const piece = pieces[place++];
      if (!piece) throw new Error('Finish the sum. Something is missing at the end.');
      if (piece.sign === '-')
        return both(
          () => 0,
          one(),
          (a, b) => a - b
        );
      if (piece.sign === '(') {
        const inner = joined();
        if (next() !== ')') throw new Error('Finish the sum. A bracket is still open.');
        place += 1;
        return inner;
      }
      if (piece.sign) throw new Error(`Database does not understand "${piece.sign}" there in this sum.`);
      return piece.field ? (get, words) => get(piece.field, words) : () => piece.value;
    }
    function times() {
      let left = one();
      while (next() === '*' || next() === '/') {
        const divide = pieces[place++].sign === '/';
        left = both(left, one(), divide ? (a, b) => a / b : (a, b) => a * b);
      }
      return left;
    }
    function plus() {
      let left = times();
      while (next() === '+' || next() === '-') {
        const take = pieces[place++].sign === '-';
        left = both(left, times(), take ? (a, b) => a - b : (a, b) => a + b);
      }
      return left;
    }
    function joined() {
      let left = plus();
      while (next() === '&') {
        place += 1;
        const before = left;
        const after = plus();
        left = get => `${before(get, true) ?? ''}${after(get, true) ?? ''}`;
      }
      return left;
    }
    const answer = joined();
    if (place < pieces.length) throw new Error('Database does not understand the end of this sum.');
    return answer;
  }

  /* ---------- questions ---------- */
  // A value such as [Which town?] is asked for each time, unless a field has that name.
  function questions(item, db, seen = []) {
    if (item.sql !== undefined) return db ? sql.questions(db, item.sql) : [];
    if (item.union)
      return [
        ...new Set(
          item.union.sources.flatMap(source => {
            const part = db && !seen.includes(source) ? partOf(db, source) : null;
            return part ? questions(part, db, [...seen, source]) : [];
          })
        )
      ];
    const given = (item.rules || []).filter(rule => needsValue(rule.is)).flatMap(rule => (rule.is === 'between' ? [rule.value, rule.to] : [rule.value]));
    if (!db) return [...new Set(given.map(asked))].filter(Boolean);
    // A sum can ask as well: every name in it that is not a field.
    const names = new Set(captionsOf(db, item.table));
    const sums = [...(item.columns || []).map(column => column.calc), ...(item.action?.kind === 'update' ? item.action.sets || [] : []).map(set => set.value)];
    const inside = sums
      .flatMap(sum => [...String(sum ?? '').matchAll(/\[([^[\]]+)\]/g)].map(found => found[1].trim()))
      .filter(name => !names.has(name.toLowerCase()));
    return [...new Set([...given.map(asked), ...inside])].filter(Boolean);
  }
  const captionsOf = (db, tableId) => fieldsFor(db, tableId).map(entry => entry.caption.toLowerCase());
  const partOf = (db, source) => {
    const [kind, id] = String(source || '').split(':');
    return kind === 'queries' ? find(db, 'queries', id) : null;
  };

  /* ---------- running a query ---------- */
  function compare(db, field, a, b) {
    if (isBlank(a) || isBlank(b)) return isBlank(a) - isBlank(b);
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return service.display(db, field, a).localeCompare(service.display(db, field, b), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  }
  function total(values, kind) {
    const filled = values.filter(value => !isBlank(value) && value !== false);
    if (kind === 'count') return filled.length;
    const numbers = filled.map(Number).filter(Number.isFinite);
    if (!numbers.length) return null;
    if (kind === 'minimum') return numbers.reduce((a, b) => Math.min(a, b));
    if (kind === 'maximum') return numbers.reduce((a, b) => Math.max(a, b));
    const sum = Number(numbers.reduce((a, b) => a + b, 0).toPrecision(15));
    return kind === 'average' ? sum / numbers.length : sum;
  }

  // Money stays money when it is worked out, and joined words are words.
  function sumType(calc, fields, answers) {
    const pieces = cutSum(calc, fields, answers);
    if (pieces.some(piece => piece.sign === '&')) return 'text';
    return pieces.some(piece => piece.field?.field.type === 'currency') ? 'currency' : 'number';
  }
  function readColumn(db, table, fields, entryOf, column, index, totals, answers) {
    const isSum = column.calc !== undefined;
    const entry = isSum ? { caption: column.caption || `Sum ${index + 1}`, field: { type: sumType(column.calc, fields, answers) } } : entryOf(column.path);
    const kind = totals ? column.total || '' : '';
    const work = isSum ? readSum(column.calc, fields, answers) : null;
    const getFrom = row => (other, words) => {
      const value = readPath(db, table, row, other.path);
      return words ? textOf(db, other.field, value) : value;
    };
    return {
      key: `${column.path || entry.caption}${kind ? `:${kind}` : ''}`,
      caption: kind ? `${TOTAL_WORDS[kind]} ${entry.caption}` : entry.caption,
      field: kind === 'count' ? COUNT : entry.field,
      sort: column.sort || '',
      total: kind,
      read: row => (work ? work(getFrom(row)) : readPath(db, table, row, column.path))
    };
  }
  function addUp(rows, columns) {
    const groups = new Map();
    for (const row of rows) {
      const key = JSON.stringify(row.cells.filter((_, index) => !columns[index].total));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return [...groups.values()].map((group, index) => ({
      id: `group-${index}`,
      cells: columns.map((column, place) => {
        if (!column.total) return group[0].cells[place];
        return total(
          group.map(row => row.cells[place]),
          column.total
        );
      })
    }));
  }
  function putInOrder(db, rows, columns) {
    const order = columns.map((column, index) => ({ ...column, index })).filter(column => column.sort);
    if (!order.length) return rows;
    return rows.sort((a, b) => {
      for (const { index, sort, field } of order) {
        const x = a.cells[index];
        const y = b.cells[index];
        const answer = compare(db, field, x, y);
        // Empty boxes stay at the end whichever way the rest goes.
        if (answer) return sort === 'desc' && !isBlank(x) && !isBlank(y) ? -answer : answer;
      }
      return 0;
    });
  }
  /* ---------- crosstabs ---------- */
  const MOST_COLUMNS = 60;
  const EMPTY = '(Empty)';
  function partOfDate(date, by) {
    if (by === 'year') return date.slice(0, 4);
    if (by === 'quarter') return `${date.slice(0, 4)} Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
    return by === 'month' ? date.slice(0, 7) : date;
  }
  // One or two fields down the side, one across the top, and a number where they meet.
  function crosstab(db, table, entryOf, records, { rows: side, columns: top, value, total: kind, by, sums }) {
    const sidePaths = (side || []).filter(Boolean);
    if (!sidePaths.length) throw new Error('Choose a field to go down the side.');
    if (!top) throw new Error('Choose a field to go across the top.');
    if (!value) throw new Error('Choose the field to work out.');
    if (sidePaths.includes(top)) throw new Error('The same field cannot go down the side and across the top.');
    const sides = sidePaths.map(entryOf);
    const topEntry = entryOf(top);
    const valueEntry = entryOf(value);
    if (kind !== 'count' && !isNumber(valueEntry.field)) throw new Error(`${valueEntry.caption} is not a number. Choose Count, or another field.`);

    const heads = new Map();
    const groups = new Map();
    for (const record of records) {
      let across = readPath(db, table, record, top);
      if (topEntry.field.type === 'date' && !isBlank(across)) across = partOfDate(across, by);
      const head = isBlank(across) ? '' : String(across);
      if (!heads.has(head)) heads.set(head, isBlank(across) ? null : across);
      if (heads.size > MOST_COLUMNS) continue;
      const cells = sidePaths.map(path => readPath(db, table, record, path));
      const key = JSON.stringify(cells);
      if (!groups.has(key)) groups.set(key, { cells, found: new Map(), all: [] });
      const group = groups.get(key);
      const here = readPath(db, table, record, value);
      group.all.push(here);
      group.found.set(head, [...(group.found.get(head) || []), here]);
    }
    if (heads.size > MOST_COLUMNS)
      throw new Error(`That would make ${heads.size} columns, and ${MOST_COLUMNS} is the most. Put a field with fewer different values across the top.`);

    const field = kind === 'count' ? COUNT : valueEntry.field;
    const inOrder = [...heads].sort((a, b) => compare(db, topEntry.field, a[1], b[1]));
    const textOfHead = head => (isBlank(head) ? EMPTY : textOf(db, topEntry.field, head));
    const columns = [
      ...sides.map((entry, index) => ({ key: sidePaths[index], caption: entry.caption, field: entry.field })),
      ...(sums ? [{ key: 'all', caption: 'Total', field }] : []),
      ...inOrder.map(([head, real]) => ({ key: `top:${head}`, caption: textOfHead(real), field }))
    ];
    const lines = [...groups.values()]
      .sort((a, b) => sides.reduce((answer, entry, index) => answer || compare(db, entry.field, a.cells[index], b.cells[index]), 0))
      .map((group, index) => ({
        id: `group-${index}`,
        cells: [
          ...group.cells,
          ...(sums ? [total(group.all, kind)] : []),
          ...inOrder.map(([head]) => (group.found.has(head) ? total(group.found.get(head), kind) : null))
        ]
      }));
    return { columns, rows: lines };
  }

  // The table a query reads, its fields, and the records that fit its rules.
  function select(db, item, { today = new Date().toLocaleDateString('en-CA'), answers = {} } = {}) {
    const table = tableOf(db, item.table);
    const fields = fieldsFor(db, item.table);
    const entryOf = path => {
      const entry = fields.find(field => field.path === path);
      if (!entry) throw new Error('A field this query uses is no longer in the table. Open its design and choose another.');
      return entry;
    };
    const tests = (item.rules || []).map(rule => {
      const entry = entryOf(rule.path);
      return { entry, rule: readyRule(rule, entry, answers) };
    });
    const fits = row => {
      const passed = ({ entry, rule }) => {
        const value = readPath(db, table, row, entry.path);
        return passes(entry.field, value, textOf(db, entry.field, value), rule, today);
      };
      return !tests.length || (item.match === 'any' ? tests.some(passed) : tests.every(passed));
    };
    return { table, fields, entryOf, answers, rows: table.rows.filter(fits) };
  }

  function run(db, item, options = {}) {
    const { today = new Date().toLocaleDateString('en-CA'), answers = {} } = options;
    if (item.action) throw new Error('This query changes records, so it only runs when you choose Run it.');
    if (item.union) return unite(db, item.union, options);
    if (item.sql !== undefined) {
      const found = sql.run(db, item.sql, { today, answers });
      return {
        columns: found.columns,
        rows: found.rows.map(row => ({ ...row, text: row.cells.map((value, index) => textOf(db, found.columns[index].field, value)) }))
      };
    }
    const { table, fields, entryOf, rows: found } = select(db, item, options);
    const columns = item.cross ? [] : (item.columns || []).map((column, index) => readColumn(db, table, fields, entryOf, column, index, item.totals, answers));
    if (!columns.length && !item.cross) throw new Error('Choose at least one field to show.');
    const finish = (heads, lines) => ({
      columns: heads.map(({ key, caption, field }) => ({ key, caption, field })),
      rows: (Number(item.top) > 0 ? lines.slice(0, Number(item.top)) : lines).map(row => ({
        ...row,
        text: row.cells.map((value, index) => textOf(db, heads[index].field, value))
      }))
    });
    if (item.cross) {
      const crossed = crosstab(db, table, entryOf, found, item.cross);
      return finish(crossed.columns, crossed.rows);
    }
    let rows = found.map(row => ({
      id: row.id,
      cells: columns.map(column => column.read(row))
    }));
    if (item.totals) rows = addUp(rows, columns);
    return finish(columns, putInOrder(db, rows, columns));
  }

  /* ---------- one answer under another ---------- */
  function unite(db, { sources = [], all, sort, down }, options) {
    const parts = sources.filter(Boolean);
    if (parts.length < 2) throw new Error('Choose at least two tables or queries to put together.');
    const answers = parts.map(source => {
      if (options.inside?.includes(source)) throw new Error('This query is part of itself. Take it out of the list.');
      return run(db, sourceOf(db, source), { ...options, inside: [...(options.inside || []), source] });
    });
    // Columns belong together when they have the same heading.
    const heads = new Map();
    for (const { columns } of answers)
      for (const { caption, field } of columns) {
        const name = caption.toLowerCase();
        const before = heads.get(name);
        if (!before) heads.set(name, { key: caption, caption, field });
        else if (before.field.type !== field.type || before.field.link?.table !== field.link?.table) before.field = { type: 'text' };
      }
    const columns = [...heads.values()];
    const seen = new Set();
    const rows = [];
    for (const answer of answers) {
      const places = columns.map(column => answer.columns.findIndex(other => other.caption.toLowerCase() === column.caption.toLowerCase()));
      for (const row of answer.rows) {
        const text = places.map(place => (place < 0 ? '' : row.text[place]));
        const key = JSON.stringify(text).toLowerCase();
        if (!all && seen.has(key)) continue;
        seen.add(key);
        const cells = places.map((place, index) => (place < 0 ? null : columns[index].field.type === 'text' ? row.text[place] : row.cells[place]));
        rows.push({ id: `line-${rows.length}`, cells, text });
      }
    }
    const order = columns.map(column => ({ ...column, sort: column.caption === sort ? (down ? 'desc' : 'asc') : '' }));
    return { columns, rows: putInOrder(db, rows, order) };
  }

  /* ---------- queries that change records ---------- */
  const isChange = item => Boolean(item.action) || (item.sql !== undefined && sql.isChange(item.sql));
  // Makes a value suit the field it goes into. Linked records can be given by their name.
  function suit(db, field, value, from) {
    if (isBlank(value)) return null;
    if (field.type === 'attachment') throw new Error(`${field.name} holds files, so a query cannot fill it in.`);
    const isLink = from?.type === 'lookup';
    if (field.type === 'lookup') {
      if (isLink && from.link.table === field.link.table) return value;
      const name = isLink ? service.display(db, from, value) : String(value);
      const found = service.choicesOf(db, field).filter(([, label]) => label.toLowerCase() === name.toLowerCase());
      if (found.length !== 1) throw new Error(`${field.name}: ${found.length ? 'more than one' : 'no'} record is called ${name}.`);
      return found[0][0];
    }
    if (from && (isLink || from.type === 'attachment')) return service.display(db, from, value);
    if (field.type === 'checkbox' && typeof value === 'string') {
      const word = value.trim().toLowerCase();
      if (['yes', 'true', '1', 'ticked'].includes(word)) return true;
      if (['no', 'false', '0', 'not ticked'].includes(word)) return false;
    }
    return value;
  }
  const open = field => !field.system && !field.formula;
  function updateAll(db, item, { table, fields, entryOf, rows, answers }) {
    const sets = (item.action.sets || []).filter(set => set.path);
    if (!sets.length) throw new Error('Choose at least one field to change.');
    const ready = sets.map(({ path, value }) => {
      const field = table.fields.find(other => other.id === path && open(other));
      if (!field) throw new Error('A field this query changes is no longer in the table. Open its design and choose another.');
      const question = asked(value);
      const isField = fields.some(entry => entry.caption.toLowerCase() === question.toLowerCase());
      if (question && !isField) return { field, read: () => suit(db, field, answers[question]) };
      if (!/\[[^\]]+\]/.test(String(value ?? ''))) return { field, read: () => suit(db, field, value) };
      if (isField) {
        const entry = fields.find(other => other.caption.toLowerCase() === question.toLowerCase());
        return { field, read: row => suit(db, field, readPath(db, table, row, entry.path), entry.field) };
      }
      const work = readSum(value, fields, answers);
      const getFrom = row => (other, words) => {
        const found = readPath(db, table, row, other.path);
        return words ? textOf(db, other.field, found) : found;
      };
      return { field, read: row => suit(db, field, work(getFrom(row))) };
    });
    const patches = new Map(rows.map(row => [row.id, Object.fromEntries(ready.map(({ field, read }) => [field.id, read(row)]))]));
    const database = rows.length ? service.updateRecords(db, table.id, patches) : db;
    const after = new Map(tableOf(database, table.id).rows.map(row => [row.id, row]));
    const first = table.fields.find(field => !field.system);
    const shows = !ready.some(({ field }) => field === first);
    const show = (from, field, row) => textOf(from, field, row.values[field.id]);
    return {
      database,
      count: rows.length,
      table: table.id,
      words: 'changed',
      preview: {
        headings: [...(shows ? [first.name] : []), ...ready.flatMap(({ field }) => [`${field.name} now`, `${field.name} after`])],
        rows: rows
          .slice(0, MOST_SHOWN)
          .map(row => [
            ...(shows ? [show(db, first, row)] : []),
            ...ready.flatMap(({ field }) => [show(db, field, row), show(database, field, after.get(row.id))])
          ])
      }
    };
  }
  const MOST_SHOWN = 100;
  const ACTIONS = { update: 'Update records', append: 'Add to a table', delete: 'Delete records', make: 'Make a table' };
  function change(db, item, options = {}) {
    if (item.sql !== undefined) return sql.change(db, item.sql, options);
    const { kind, into, name } = item.action;
    if (kind === 'update' || kind === 'delete') {
      const parts = select(db, item, options);
      if (kind === 'update') return updateAll(db, item, parts);
      const { table, rows } = parts;
      const shown = table.fields.filter(field => !field.system);
      return {
        database: rows.length
          ? service.deleteRecords(
              db,
              table.id,
              rows.map(row => row.id)
            )
          : db,
        count: rows.length,
        table: table.id,
        words: 'deleted',
        preview: {
          headings: shown.map(field => field.name),
          rows: rows.slice(0, MOST_SHOWN).map(row => shown.map(field => textOf(db, field, row.values[field.id])))
        }
      };
    }
    const found = run(db, { ...item, action: null }, options);
    const preview = { headings: found.columns.map(column => column.caption), rows: found.rows.slice(0, MOST_SHOWN).map(row => row.text) };
    let next = db;
    let target = into;
    let places;
    if (kind === 'make') {
      target = globalThis.crypto.randomUUID();
      next = service.addTable(db, { name }, { id: target });
      places = found.columns.map(({ caption, field }, index) => {
        const id = globalThis.crypto.randomUUID();
        const type = field.type === 'attachment' ? 'text' : field.type;
        const named = caption
          .replace(/[^\p{L}\p{N}_ ]+/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        next = service.addField(
          next,
          target,
          { name: /^[\p{L}_]/u.test(named) ? named.slice(0, 60) : `Field ${index + 1}`, type, link: field.link, options: field.options },
          { id }
        );
        return { index, id };
      });
    } else {
      if (!into) throw new Error('Choose the table to add the records to.');
      tableOf(db, into);
      places = (item.columns || []).map((column, index) => ({ index, id: column.to })).filter(place => place.id);
      if (!places.length) throw new Error('Choose where at least one column goes.');
    }
    const fields = places.map(({ id }) => {
      const field = tableOf(next, target).fields.find(other => other.id === id && open(other));
      if (!field) throw new Error('A field this query fills in is no longer in the table. Open its design and choose another.');
      return field;
    });
    const records = found.rows.map(row =>
      Object.fromEntries(places.map(({ index }, at) => [fields[at].id, suit(next, fields[at], row.cells[index], found.columns[index].field)]))
    );
    return {
      database: records.length ? service.addRecords(next, target, records) : next,
      count: records.length,
      table: target,
      words: kind === 'make' ? 'made' : 'added',
      preview
    };
  }

  /* ---------- colours ---------- */
  // The colours of each line of an answer. Lines that add up several records have none.
  function colours(db, item, found, places = found.columns.map((_, index) => index)) {
    const table = !item.totals && !item.cross && !item.union && item.table && db.tables.find(other => other.id === item.table);
    const known = table?.colours?.length ? new Map(table.rows.map(row => [row.id, row])) : new Map();
    return found.rows.map(row => {
      const marks = known.has(row.id) ? service.coloursOf(db, table.id, known.get(row.id)) : { line: '', fields: {} };
      return { line: marks.line, cells: places.map(place => marks.fields[found.columns[place].key] || '') };
    });
  }

  /* ---------- reports ---------- */
  function sourceOf(db, source) {
    const [kind, id] = String(source || '').split(':');
    if (kind === 'queries') {
      const item = find(db, 'queries', id);
      if (!item) throw new Error('The query this report uses is no longer in the database.');
      return item;
    }
    const table = tableOf(db, id);
    return {
      table: table.id,
      columns: table.fields.filter(field => !field.system).map(field => ({ path: field.id }))
    };
  }
  function report(db, item, options = {}) {
    const source = sourceOf(db, item.source);
    const result = run(db, source, options);
    const by = result.columns.findIndex(column => column.key === item.group);
    const hidden = item.hidden || [];
    const shown = result.columns.map((column, index) => ({ ...column, index })).filter(({ index, key }) => index !== by && !hidden.includes(key));
    if (!shown.length) throw new Error('Choose at least one field for this report.');
    const totalsOf = rows =>
      shown.map(column => {
        const kind = item.totals?.[column.key];
        if (!kind) return '';
        const answer = total(
          rows.map(row => row.cells[column.index]),
          kind
        );
        return textOf(db, kind === 'count' ? COUNT : column.field, answer);
      });
    const marks = new Map(
      colours(
        db,
        source,
        result,
        shown.map(column => column.index)
      ).map((mark, index) => [result.rows[index], mark])
    );
    const groups = new Map();
    if (by < 0) groups.set('', { caption: '', rows: result.rows });
    else {
      const inOrder = [...result.rows].sort((a, b) => compare(db, result.columns[by].field, a.cells[by], b.cells[by]));
      for (const row of inOrder) {
        const key = JSON.stringify(row.cells[by]);
        if (!groups.has(key)) groups.set(key, { caption: row.text[by] || '(empty)', rows: [] });
        groups.get(key).rows.push(row);
      }
    }
    return {
      title: item.title || item.name,
      groupCaption: by < 0 ? '' : result.columns[by].caption,
      columns: shown.map(({ key, caption, field }) => ({
        key,
        caption,
        field,
        total: item.totals?.[key] || ''
      })),
      groups: [...groups.values()].map(group => ({
        caption: group.caption,
        rows: group.rows.map(row => shown.map(column => row.text[column.index])),
        colours: group.rows.map(row => marks.get(row)),
        totals: totalsOf(group.rows)
      })),
      totals: totalsOf(result.rows),
      count: result.rows.length
    };
  }

  /* ---------- charts ---------- */
  const MOST_GROUPS = 60;
  // One number for each group of records, in order. With a link it only counts what belongs to one record.
  function chart(db, { source, group, value, total: kind = 'count', by = '', link = '' }, { record = '', ...options } = {}) {
    if (!group) throw new Error('Choose what the chart is grouped by.');
    const item = sourceOf(db, source);
    const found = run(db, item, options);
    const from = found.columns.findIndex(column => column.key === group);
    const of = kind === 'count' && !value ? from : found.columns.findIndex(column => column.key === value);
    if (from < 0 || of < 0) throw new Error('Choose the fields of this chart again. One of them is not there.');
    const field = found.columns[of].field;
    if (kind !== 'count' && !isNumber(field)) throw new Error(`${found.columns[of].caption} is not a number. Choose Count, or another field.`);
    const table = link && record && item.table ? tableOf(db, item.table) : null;
    const own = table && new Set(table.rows.filter(row => row.values[link] === record).map(row => row.id));
    const groupField = found.columns[from].field;
    const groups = new Map();
    for (const row of found.rows) {
      if (own && !own.has(row.id)) continue;
      const here = row.cells[from];
      const isDay = groupField.type === 'date' && !isBlank(here);
      const name = isBlank(here) ? EMPTY : isDay ? partOfDate(here, by) : row.text[from];
      if (!groups.has(name)) groups.set(name, { name, first: isDay ? name : here, values: [] });
      groups.get(name).values.push(row.cells[of]);
    }
    if (groups.size > MOST_GROUPS)
      throw new Error(`That would make ${groups.size} groups, and ${MOST_GROUPS} is the most. Group by something with fewer different values.`);
    const rows = [...groups.values()]
      .sort((a, b) => compare(db, groupField, a.first, b.first))
      .map(({ name, values }) => {
        const answer = total(values, kind) ?? 0;
        return { name, total: answer, text: textOf(db, kind === 'count' ? COUNT : field, answer) };
      });
    const what = kind === 'count' ? 'Count' : `${TOTAL_WORDS[kind]} ${found.columns[of].caption}`;
    return { rows, caption: `${what} by ${found.columns[from].caption}` };
  }

  /* ---------- forms inside forms ---------- */
  // Whether a form shows another one, itself or further down.
  function holds(db, outer, inner, seen = new Set()) {
    if (outer === inner) return true;
    if (seen.has(outer)) return false;
    seen.add(outer);
    const form = find(db, 'forms', outer);
    const inside = [
      ...(form?.parts || []).filter(part => part.kind === 'form').map(part => part.form),
      ...(form?.nav?.tabs || []).filter(tab => tab.what?.startsWith('forms:')).map(tab => tab.what.slice(6))
    ];
    return inside.some(id => holds(db, id, inner, seen));
  }

  /* ---------- records under a record ---------- */
  function under(db, tableId, recordId) {
    return service.linksTo(db, tableId).map(({ table, field }) => ({
      table,
      field,
      rows: table.rows.filter(row => row.values[field.id] === recordId)
    }));
  }

  return Object.freeze({
    KINDS,
    TOTAL_WORDS,
    keep,
    drop,
    find,
    fieldsFor,
    textOf,
    rulesFor,
    needsValue,
    questions,
    run,
    isChange,
    change,
    colours,
    ACTIONS,
    sourceOf,
    report,
    chart,
    holds,
    under,
    isNumber
  });
});
