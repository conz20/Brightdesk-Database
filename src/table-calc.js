// Calculated fields: reads a calculation such as [Price]*[Amount] and works it out for one record.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskTableCalc = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const DAY = 86400000;
  // A date is kept as its number of days, so days can be added and taken away.
  class Day {
    constructor(day) {
      if (!Number.isFinite(day) || Math.abs(day) > 2900000) throw new Error('That date is too far away.');
      this.day = Math.floor(day);
    }
    get parts() {
      return new Date(this.day * DAY);
    }
    toString() {
      return this.parts.toISOString().slice(0, 10);
    }
  }
  // An empty date. Whatever is worked out with it is empty too.
  const NO_DAY = Object.freeze({ toString: () => '' });
  const dayOf = words => new Day(Date.parse(`${words}T00:00:00Z`) / DAY);
  const fail = words => {
    throw new Error(words);
  };
  const tidy = number => (Number.isFinite(number) ? Number(number.toPrecision(15)) : fail('The answer is not a number.'));

  /* ---------- turning one kind of value into another ---------- */
  function number(value) {
    if (value === null || value === '') return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value instanceof Day || value === NO_DAY) return fail('A date is used where a number is needed.');
    const found = Number(value);
    return value.trim() && Number.isFinite(found) ? found : fail(`“${value}” is not a number.`);
  }
  const words = value => (value === null ? '' : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value));
  const truth = value => (typeof value === 'string' ? (value ? fail(`“${value}” is not a Yes or No.`) : false) : value !== NO_DAY && Boolean(value));
  const day = value => (value instanceof Day || value === NO_DAY ? value : fail('A date is needed here.'));
  const isEmpty = value => value === null || value === '' || value === NO_DAY;

  function compare(sign, left, right) {
    if (left === NO_DAY || right === NO_DAY) {
      const same = isEmpty(left) && isEmpty(right);
      return sign === '=' ? same : sign === '<>' ? !same : false;
    }
    let [a, b] = [left, right];
    if (a instanceof Day && b instanceof Day) [a, b] = [a.day, b.day];
    else if (a instanceof Day || b instanceof Day) fail('A date can only be compared with a date.');
    else if (typeof a === 'string' || typeof b === 'string') [a, b] = [words(a).toLocaleLowerCase(), words(b).toLocaleLowerCase()];
    else [a, b] = [number(a), number(b)];
    return {
      '=': a === b,
      '<>': a !== b,
      '<': a < b,
      '>': a > b,
      '<=': a <= b,
      '>=': a >= b
    }[sign];
  }
  function work(sign, left, right) {
    if (sign === '&') return words(left) + words(right);
    if (left === NO_DAY || right === NO_DAY) return NO_DAY;
    if (sign === '+' && left instanceof Day) return new Day(left.day + number(right));
    if (sign === '+' && right instanceof Day) return new Day(right.day + number(left));
    if (sign === '-' && left instanceof Day) return right instanceof Day ? left.day - right.day : new Day(left.day - number(right));
    const [a, b] = [number(left), number(right)];
    if (sign === '/' && b === 0) fail('It would divide by zero.');
    return tidy(
      {
        '+': () => a + b,
        '-': () => a - b,
        '*': () => a * b,
        '/': () => a / b,
        '^': () => a ** b
      }[sign]()
    );
  }

  /* ---------- functions ---------- */
  function round(value, places, way) {
    const scale = 10 ** Math.trunc(number(places));
    const size = tidy(Math.abs(number(value)) * scale);
    return tidy((Math.sign(number(value)) * way(size)) / scale);
  }
  function between(from, to, unit) {
    const [start, end] = [day(from), day(to)];
    if (start === NO_DAY || end === NO_DAY) return NO_DAY;
    if (end.day < start.day) fail('The first date is after the second.');
    const [a, b] = [start.parts, end.parts];
    const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
    return { d: end.day - start.day, m: months, y: Math.trunc(months / 12) }[words(unit).toLowerCase()] ?? fail('DATEDIF needs "d", "m" or "y" at the end.');
  }
  const part = read => value => (day(value) === NO_DAY ? NO_DAY : read(value.parts));
  const numbers = values => values.filter(value => !isEmpty(value)).map(number);
  const whole = value => Math.max(0, Math.trunc(number(value)));
  // Each one: the fewest and most values it takes, and what it does. IF and IFERROR are worked out apart, as they skip a part.
  const FUNCTIONS = new Map(
    Object.entries({
      IF: [2, 3],
      IFERROR: [2, 2],
      AND: [1, 30, (...all) => all.every(truth)],
      OR: [1, 30, (...all) => all.some(truth)],
      NOT: [1, 1, value => !truth(value)],
      ISBLANK: [1, 1, isEmpty],
      SUM: [1, 30, (...all) => tidy(numbers(all).reduce((sum, value) => sum + value, 0))],
      AVERAGE: [
        1,
        30,
        (...all) => {
          const found = numbers(all);
          return found.length ? tidy(found.reduce((sum, value) => sum + value, 0) / found.length) : fail('There is nothing to average.');
        }
      ],
      MIN: [1, 30, (...all) => Math.min(...(numbers(all).length ? numbers(all) : [0]))],
      MAX: [1, 30, (...all) => Math.max(...(numbers(all).length ? numbers(all) : [0]))],
      ABS: [1, 1, value => Math.abs(number(value))],
      INT: [1, 1, value => Math.floor(number(value))],
      MOD: [2, 2, (a, b) => (number(b) === 0 ? fail('It would divide by zero.') : tidy(number(a) - number(b) * Math.floor(number(a) / number(b))))],
      SQRT: [1, 1, value => (number(value) < 0 ? fail('SQRT needs a number that is not below zero.') : tidy(Math.sqrt(number(value))))],
      ROUND: [1, 2, (value, places = 0) => round(value, places, size => Math.floor(size + 0.5))],
      ROUNDUP: [1, 2, (value, places = 0) => round(value, places, Math.ceil)],
      ROUNDDOWN: [1, 2, (value, places = 0) => round(value, places, Math.floor)],
      CONCATENATE: [1, 30, (...all) => all.map(words).join('')],
      LEN: [1, 1, value => [...words(value)].length],
      UPPER: [1, 1, value => words(value).toLocaleUpperCase()],
      LOWER: [1, 1, value => words(value).toLocaleLowerCase()],
      TRIM: [1, 1, value => words(value).trim().replace(/\s+/g, ' ')],
      LEFT: [1, 2, (value, count = 1) => [...words(value)].slice(0, whole(count)).join('')],
      RIGHT: [1, 2, (value, count = 1) => (whole(count) ? [...words(value)].slice(-whole(count)).join('') : '')],
      MID: [3, 3, (value, from, count) => [...words(value)].slice(Math.max(0, whole(from) - 1), Math.max(0, whole(from) - 1) + whole(count)).join('')],
      TODAY: [0, 0],
      DATE: [3, 3, (year, month, date) => new Day(Date.UTC(number(year), number(month) - 1, number(date)) / DAY)],
      YEAR: [1, 1, part(date => date.getUTCFullYear())],
      MONTH: [1, 1, part(date => date.getUTCMonth() + 1)],
      DAY: [1, 1, part(date => date.getUTCDate())],
      WEEKDAY: [1, 1, part(date => date.getUTCDay() + 1)],
      DATEDIF: [3, 3, between]
    })
  );

  /* ---------- reading ---------- */
  const PIECES = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|"((?:[^"]|"")*)"|\[([^\]]+)\]|([A-Za-z]+)|(<=|>=|<>|[-+*/^&%=<>(),]))/y;
  function split(formula) {
    const text = String(formula ?? '')
      .trim()
      .replace(/^=/, '')
      .trim();
    if (!text) fail('Write a calculation first, such as [Price]*[Amount].');
    if (text.length > 2000) fail('This calculation is too long.');
    const pieces = [];
    PIECES.lastIndex = 0;
    while (PIECES.lastIndex < text.length) {
      const at = PIECES.lastIndex;
      const found = PIECES.exec(text);
      if (!found) fail(`“${text.slice(at).trim().slice(0, 20)}” could not be read.`);
      const [, amount, quoted, column, name, sign] = found;
      if (amount !== undefined) pieces.push({ kind: 'value', value: Number(amount) });
      else if (quoted !== undefined) pieces.push({ kind: 'value', value: quoted.replaceAll('""', '"') });
      else if (column !== undefined) pieces.push({ kind: 'column', name: column.trim() });
      else if (name !== undefined) pieces.push({ kind: 'name', name: name.toUpperCase() });
      else pieces.push({ kind: 'sign', sign });
    }
    return pieces;
  }

  const ORDER = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']];
  function parse(formula) {
    const pieces = split(formula);
    let at = 0;
    let depth = 0;
    const isSign = (...signs) => pieces[at]?.kind === 'sign' && signs.includes(pieces[at].sign);
    const close = () => (isSign(')') ? (at += 1) : fail('A closing bracket is missing.'));

    function level(place) {
      if (place === ORDER.length) return single();
      let left = level(place + 1);
      while (isSign(...ORDER[place])) {
        const { sign } = pieces[at++];
        left = {
          kind: place ? 'work' : 'compare',
          sign,
          left,
          right: level(place + 1)
        };
      }
      return left;
    }
    function single() {
      if (isSign('-', '+')) {
        const { sign } = pieces[at++];
        const inside = single();
        return sign === '+' ? inside : { kind: 'minus', inside };
      }
      let found = atom();
      while (isSign('%')) {
        at += 1;
        found = {
          kind: 'work',
          sign: '/',
          left: found,
          right: { kind: 'value', value: 100 }
        };
      }
      return found;
    }
    function atom() {
      const piece = pieces[at++];
      if (!piece) return fail('This calculation is not finished.');
      if (piece.kind === 'value' || piece.kind === 'column') return piece;
      if (piece.kind === 'name') return named(piece.name);
      if (piece.sign !== '(') return fail(`Something is missing before “${piece.sign}”.`);
      if ((depth += 1) > 60) fail('There are too many brackets inside each other.');
      const inside = level(0);
      close();
      depth -= 1;
      return inside;
    }
    function named(name) {
      if (!isSign('(')) {
        if (name === 'TRUE' || name === 'FALSE') return { kind: 'value', value: name === 'TRUE' };
        return fail(`“${name}” is not known. Put the names of fields in square brackets, such as [${name}], and words in quotation marks.`);
      }
      const known = FUNCTIONS.get(name) ?? fail(`There is no function called ${name}.`);
      if ((depth += 1) > 60) fail('There are too many brackets inside each other.');
      at += 1;
      const values = [];
      if (!isSign(')')) {
        do values.push(level(0));
        while (isSign(',') && (at += 1));
      }
      close();
      depth -= 1;
      if (values.length < known[0] || values.length > known[1])
        fail(`${name} needs ${known[0] === known[1] ? known[0] : `${known[0]} to ${known[1]}`} values.`);
      return { kind: 'function', name, values };
    }

    const tree = level(0);
    if (at < pieces.length) fail('A sign is missing between two parts of this calculation.');
    return tree;
  }
  const namesIn = formula => split(formula).flatMap(piece => (piece.kind === 'column' ? [piece.name.toLocaleLowerCase()] : []));

  /* ---------- working out ---------- */
  const kindOf = column => (column.type === 'calculated' ? column.result : column.type);
  function read(column, value) {
    const kind = kindOf(column);
    if (kind === 'date') return value ? dayOf(value) : NO_DAY;
    if (kind === 'yesno') return value === true;
    return value === undefined || value === '' ? null : value;
  }
  function solve(tree, valueOf, today) {
    const run = part => solve(part, valueOf, today);
    switch (tree.kind) {
      case 'value':
        return tree.value;
      case 'column':
        return valueOf(tree.name);
      case 'minus':
        return work('-', 0, run(tree.inside));
      case 'work':
        return work(tree.sign, run(tree.left), run(tree.right));
      case 'compare':
        return compare(tree.sign, run(tree.left), run(tree.right));
      default:
    }
    const { name, values } = tree;
    if (name === 'TODAY') return dayOf(today);
    if (name === 'IF') return truth(run(values[0])) ? run(values[1]) : values[2] ? run(values[2]) : null;
    if (name === 'IFERROR') {
      try {
        return run(values[0]);
      } catch {
        return run(values[1]);
      }
    }
    return FUNCTIONS.get(name)[2](...values.map(run));
  }
  // The answer, kept the way a column of that kind keeps it.
  function finish(value, result) {
    if (result === 'yesno') return truth(value);
    if (isEmpty(value)) return '';
    if (result === 'date') return String(value instanceof Day ? value : fail('The answer is not a date.'));
    if (result === 'text') return words(value);
    return value instanceof Day ? fail('The answer is a date, not a number.') : tidy(number(value));
  }

  function columnCalled(name, columns) {
    const wanted = name.toLocaleLowerCase();
    const column = columns.find(item => item.name.trim().toLocaleLowerCase() === wanted) ?? fail(`There is no field called ${name}.`);
    return column.type === 'picture' ? fail(`${column.name} holds pictures, so it cannot be used here.`) : column;
  }
  // Makes one calculation ready for many items. The columns are looked up once.
  function prepare({ formula, result }, columns) {
    const tree = parse(formula);
    const used = new Map(split(formula).flatMap(({ kind, name }) => (kind === 'column' ? [[name.toLocaleLowerCase(), columnCalled(name, columns)]] : [])));
    return {
      used: [...new Set(used.values())],
      run: (values, today) =>
        finish(
          solve(
            tree,
            name => {
              const column = used.get(name.toLocaleLowerCase());
              return read(column, values[column.id]);
            },
            today
          ),
          result
        )
    };
  }
  const run = (column, values, columns, today) => prepare(column, columns).run(values, today);
  const check = (formula, columns) => void prepare({ formula }, columns);

  // Tries the calculation with made-up values to see what kind of answer comes out.
  function guess(formula, columns) {
    const { used } = prepare({ formula }, columns);
    const SAMPLES = {
      number: 2,
      currency: 2,
      date: dayOf('2026-01-02'),
      yesno: true
    };
    let found;
    try {
      found = solve(parse(formula), name => SAMPLES[kindOf(columnCalled(name, columns))] ?? 'a', '2026-01-01');
    } catch {
      return 'text';
    }
    if (found instanceof Day || found === NO_DAY) return 'date';
    if (typeof found === 'boolean') return 'yesno';
    if (typeof found !== 'number') return 'text';
    return used.some(column => kindOf(column) === 'currency') ? 'currency' : 'number';
  }

  // Gives a column its new name inside a calculation. Words in quotation marks stay as they are.
  const rename = (formula, from, to) =>
    formula.replace(/"(?:[^"]|"")*"|\[([^\]]+)\]/g, (whole, name) =>
      name !== undefined && name.trim().toLocaleLowerCase() === from.trim().toLocaleLowerCase() ? `[${to}]` : whole
    );

  // Calculations that use each other are put in the order in which they have to be worked out.
  function inOrder(columns) {
    const done = [];
    const busy = new Set();
    const visit = column => {
      if (done.some(item => item.column === column)) return;
      if (busy.has(column)) fail('These calculations go round in a circle: each one needs the other.');
      busy.add(column);
      const ready = prepare(column, columns);
      ready.used.filter(other => other.type === 'calculated').forEach(visit);
      done.push({ column, run: ready.run });
    };
    columns.filter(column => column.type === 'calculated').forEach(visit);
    return done;
  }

  const functions = Object.freeze([...FUNCTIONS.keys()]);
  return Object.freeze({
    check,
    guess,
    run,
    rename,
    namesIn,
    inOrder,
    functions
  });
});
