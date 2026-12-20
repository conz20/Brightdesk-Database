// Rules of Brightdesk Database: what a record has to fit, how a box is filled in, and which colour it gets.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseRules = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const isNumber = field => field.type === 'number' || field.type === 'currency';
  const isBlank = value => value === null || value === undefined || value === '';

  /* ---------- rules ---------- */
  const BLANK_RULES = { empty: 'is empty', filled: 'is not empty' };
  const RULES = {
    words: {
      contains: 'contains',
      is: 'is',
      isNot: 'is not',
      starts: 'starts with',
      ends: 'ends with',
      ...BLANK_RULES
    },
    tick: { yes: 'is ticked', no: 'is not ticked' },
    number: {
      is: 'is',
      isNot: 'is not',
      more: 'is more than',
      least: 'is at least',
      less: 'is less than',
      most: 'is at most',
      between: 'is between',
      ...BLANK_RULES
    },
    date: {
      is: 'is',
      before: 'is before',
      after: 'is after',
      between: 'is between',
      today: 'is today',
      lastDays: 'is in the last (days)',
      nextDays: 'is in the next (days)',
      thisMonth: 'is this month',
      thisYear: 'is this year',
      ...BLANK_RULES
    }
  };
  function rulesFor(field) {
    if (field.type === 'checkbox') return RULES.tick;
    if (isNumber(field)) return RULES.number;
    return field.type === 'date' ? RULES.date : RULES.words;
  }
  const NO_VALUE = new Set(['empty', 'filled', 'yes', 'no', 'today', 'thisMonth', 'thisYear']);
  const needsValue = is => !NO_VALUE.has(is);
  const asked = value => /^\[([^[\]]+)\]$/.exec(String(value ?? '').trim())?.[1].trim() || '';

  function dayFrom(today, days) {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }
  const CHECKS = {
    is: (here, want) => here === want,
    isNot: (here, want) => here !== want,
    contains: (here, want) => here.includes(want),
    starts: (here, want) => here.startsWith(want),
    ends: (here, want) => here.endsWith(want),
    more: (here, want) => here > want,
    after: (here, want) => here > want,
    least: (here, want) => here >= want,
    less: (here, want) => here < want,
    before: (here, want) => here < want,
    most: (here, want) => here <= want,
    between: (here, want, to) => here >= want && here <= to,
    today: (here, want, to, today) => here === today,
    lastDays: (here, want, to, today) => here <= today && here > dayFrom(today, -Number(want)),
    nextDays: (here, want, to, today) => here >= today && here < dayFrom(today, Number(want)),
    thisMonth: (here, want, to, today) => here.slice(0, 7) === today.slice(0, 7),
    thisYear: (here, want, to, today) => here.slice(0, 4) === today.slice(0, 4)
  };
  function passes(field, value, words, rule, today) {
    if (rule.is === 'yes' || rule.is === 'no') return (value === true) === (rule.is === 'yes');
    if (rule.is === 'empty') return isBlank(value);
    if (rule.is === 'filled') return !isBlank(value);
    if (isBlank(value)) return rule.is === 'isNot';
    const turn = given => (isNumber(field) ? Number(given) : String(given ?? '').toLowerCase());
    const here = isNumber(field) || field.type === 'date' ? value : words.toLowerCase();
    return CHECKS[rule.is](here, turn(rule.value), turn(rule.to), today);
  }
  // Puts the answers in a rule and says what is wrong with it.
  function readyRule(rule, { field, caption }, answers = {}) {
    if (!Object.hasOwn(rulesFor(field), rule.is)) throw new Error(`Choose another rule for ${caption}.`);
    if (!needsValue(rule.is)) return rule;
    const answer = given => (asked(given) ? answers[asked(given)] : given);
    const ready = {
      ...rule,
      value: answer(rule.value),
      to: rule.is === 'between' ? answer(rule.to) : ''
    };
    const given = rule.is === 'between' ? [ready.value, ready.to] : [ready.value];
    if (given.some(isBlank)) throw new Error(`Say what ${caption} should be compared with.`);
    const days = rule.is === 'lastDays' || rule.is === 'nextDays';
    if ((isNumber(field) || days) && given.some(value => !Number.isFinite(Number(value)))) throw new Error(`${caption} has to be compared with a number.`);
    if (field.type === 'date' && !days && given.some(value => !/^\d{4}-\d{2}-\d{2}$/.test(value)))
      throw new Error(`${caption} has to be compared with a date, such as 2026-12-31.`);
    return ready;
  }
  function describe(field, rule) {
    const words = rulesFor(field)[rule.is];
    if (!needsValue(rule.is)) return words;
    if (rule.is === 'lastDays' || rule.is === 'nextDays') return words.replace('(days)', `${rule.value} days`);
    return `${words} ${rule.value}${rule.is === 'between' ? ` and ${rule.to}` : ''}`;
  }

  /* ---------- input masks ---------- */
  // The signs are the ones people know from other database programs.
  const SIGNS = {
    0: [/\d/, true],
    9: [/\d/, false],
    L: [/\p{L}/u, true],
    '?': [/\p{L}/u, false],
    A: [/[\p{L}\d]/u, true],
    a: [/[\p{L}\d]/u, false],
    '&': [/./u, true],
    C: [/./u, false]
  };
  const MASKS = [
    ['Phone number (Australia)', '(00) 0000 0000'],
    ['Mobile number (Australia)', '0000 000 000'],
    ['Postcode (Australia, New Zealand)', '0000'],
    ['Business number (ABN)', '00 000 000 000'],
    ['Phone number (United States)', '(000) 000-0000'],
    ['ZIP code (United States)', '00000'],
    ['Postcode (United Kingdom)', '>L?0A 0LL'],
    ['Time', '00:00'],
    ['Stock code, such as AB-1234', '>LL-0000']
  ];
  const known = new Map();
  function piecesOf(mask) {
    if (known.has(mask)) return known.get(mask);
    const pieces = [];
    let turn = '';
    const letters = [...mask];
    for (let at = 0; at < letters.length; at += 1) {
      const letter = letters[at];
      if (letter === '>' || letter === '<') turn = letter;
      else if (letter === '\\' && letters[at + 1] !== undefined) pieces.push({ letter: letters[(at += 1)] });
      else if (Object.hasOwn(SIGNS, letter))
        pieces.push({
          test: SIGNS[letter][0],
          isNeeded: SIGNS[letter][1],
          turn
        });
      else pieces.push({ letter });
    }
    if (known.size > 200) known.clear();
    known.set(mask, pieces);
    return pieces;
  }
  const turned = (letter, turn) => (turn === '>' ? letter.toLocaleUpperCase() : turn === '<' ? letter.toLocaleLowerCase() : letter);
  function checkMask(given) {
    const mask = String(given ?? '').trim();
    if (mask.length > 60) throw new Error('That input mask is too long.');
    if (mask && !piecesOf(mask).some(piece => piece.test))
      throw new Error('An input mask needs at least one place to type in, such as 0 for a number or L for a letter.');
    return mask;
  }
  // Gives back the finished words, or null when they do not fit.
  function finish(mask, text) {
    const pieces = piecesOf(mask);
    const letters = [...String(text).trim()];
    const dead = new Set();
    function go(piece, at) {
      if (piece === pieces.length) return at === letters.length ? '' : null;
      const key = `${piece} ${at}`;
      if (dead.has(key)) return null;
      const { letter, test, isNeeded, turn } = pieces[piece];
      const here = letters[at];
      let rest = null;
      if (letter !== undefined) {
        if (here === letter) rest = go(piece + 1, at + 1);
        rest ??= go(piece + 1, at);
        if (rest !== null) return letter + rest;
      } else {
        if (here !== undefined && test.test(here)) rest = go(piece + 1, at + 1);
        if (rest !== null) return turned(here, turn) + rest;
        if (!isNeeded) rest = go(piece + 1, at);
        if (rest !== null) return rest;
      }
      dead.add(key);
      return null;
    }
    return go(0, 0);
  }
  // What stands in the box while somebody is still typing.
  function typing(mask, text) {
    const letters = [...text];
    let made = '';
    let waiting = '';
    for (const { letter, test, isNeeded, turn } of piecesOf(mask)) {
      if (letter !== undefined) {
        waiting += letter;
        if (letters[0] === letter) letters.shift();
        continue;
      }
      while (isNeeded && letters.length && !test.test(letters[0])) letters.shift();
      if (!letters.length) break;
      if (!test.test(letters[0])) continue;
      made += waiting + turned(letters.shift(), turn);
      waiting = '';
    }
    return made;
  }

  /* ---------- colours ---------- */
  const COLOURS = {
    red: 'Red',
    amber: 'Amber',
    green: 'Green',
    blue: 'Blue',
    purple: 'Purple',
    grey: 'Grey'
  };

  return Object.freeze({
    isNumber,
    isBlank,
    rulesFor,
    needsValue,
    asked,
    passes,
    readyRule,
    describe,
    MASKS,
    checkMask,
    finish,
    typing,
    COLOURS
  });
});
