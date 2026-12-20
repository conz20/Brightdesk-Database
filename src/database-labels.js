// Mailing labels: the real sizes of the sheets, and which words go on which label.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseLabels = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Millimetres. Across, down, width and height of one label, then the edge at the top and left, and the gap between two labels.
  const sheet = (paper, across, down, width, height, top, left, gap = 0) => Object.freeze({ paper, across, down, width, height, top, left, gap });
  const PAPERS = Object.freeze({ A4: [210, 297], Letter: [215.9, 279.4] });
  const SHEETS = Object.freeze({
    'a4-21': sheet('A4', 3, 7, 63.5, 38.1, 15.15, 7.2, 2.55),
    'a4-24': sheet('A4', 3, 8, 70, 37, 0.5, 0),
    'a4-14': sheet('A4', 2, 7, 99.1, 38.1, 15.15, 4.65, 2.5),
    'a4-8': sheet('A4', 2, 4, 99.1, 67.7, 13.1, 4.65, 2.5),
    'a4-65': sheet('A4', 5, 13, 38.1, 21.2, 10.7, 4.75, 2.5),
    'letter-30': sheet('Letter', 3, 10, 66.68, 25.4, 12.7, 4.76, 3.18),
    'letter-10': sheet('Letter', 2, 5, 101.6, 50.8, 12.7, 3.97, 4.76)
  });
  const captionOf = id => {
    const { paper, across, down, width, height } = SHEETS[id];
    return `${across * down} on a page (${paper === 'A4' ? 'A4' : 'US Letter'}, ${width} × ${height} mm)`;
  };
  const MOST = 10000;
  const within = (value, most) => Math.max(0, Math.min(most, Math.floor(Number(value) || 0)));

  // The first few fields, one under the other.
  const first = columns =>
    columns
      .slice(0, 4)
      .map(column => `[${column.caption}]`)
      .join('\n');

  function lay(found, { sheet: id, text, skip, copies } = {}) {
    const size = SHEETS[id] || SHEETS['a4-21'];
    const perPage = size.across * size.down;
    const places = new Map(found.columns.map((column, index) => [column.caption.toLowerCase(), index]));
    const lines = String(text ?? '').split('\n');
    const written = row =>
      lines
        .map(line =>
          line
            .replace(/\[([^[\]]+)\]/g, (_, name) => row.text[places.get(name.trim().toLowerCase())] ?? '')
            .replace(/\s+/g, ' ')
            .replace(/^[\s,]+|[\s,]+$/g, '')
        )
        .filter(Boolean);
    const each = Math.max(1, within(copies, 100));
    const all = [];
    let count = 0;
    for (const row of found.rows) {
      const words = written(row);
      if (!words.length) continue;
      count += 1;
      for (let copy = 0; copy < each; copy += 1) all.push(words);
      if (all.length >= MOST) break;
    }
    if (!all.length) return { sheet: size, pages: [], count: 0 };
    all.unshift(...Array.from({ length: within(skip, perPage - 1) }, () => null));
    const pages = [];
    for (let at = 0; at < all.length; at += perPage) pages.push(Array.from({ length: perPage }, (_, index) => all[at + index] || null));
    return { sheet: size, pages, count };
  }

  return Object.freeze({ PAPERS, SHEETS, captionOf, first, lay });
});
