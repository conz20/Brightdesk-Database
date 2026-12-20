// Charts on forms and reports. The shapes are worked out first, and then drawn for the window or for paper.
((root, factory) => {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseChart = api;
})(typeof window === 'undefined' ? globalThis : window, root => {
  'use strict';

  const KINDS = [
    ['columns', 'Columns'],
    ['bars', 'Bars'],
    ['line', 'Line'],
    ['pie', 'Pie']
  ];
  // Colours that people with any kind of colour sight can tell apart, for light and dark.
  const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
  const MOST = 60;
  const tidy = value => Math.round(value * 100) / 100;

  // Round steps that start at zero or below it, and reach the largest value.
  function steps(values) {
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values);
    if (low === high) return [0, 1];
    const rough = (high - low) / 5;
    const ten = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map(times => times * ten).find(size => size >= rough * 0.75);
    const found = [];
    for (let at = Math.floor(low / step + 1e-9); at * step < high + step * (1 - 1e-9); at += 1) found.push(Number((at * step).toPrecision(12)));
    return found;
  }
  function columns(rows, { width = 620, height = 260, left = 58, low = 34, top = 20 } = {}) {
    const lines = steps(rows.map(row => row.total));
    const [from, to] = [lines[0], lines.at(-1)];
    const y = value => tidy(height - low - ((value - from) / (to - from)) * (height - low - top));
    const step = (width - left) / rows.length;
    const wide = Math.min(54, step * 0.68);
    const zero = y(0);
    return {
      width,
      height,
      left,
      zero,
      letters: Math.max(3, Math.floor(step / 7)),
      lines: lines.map(value => ({ value, y: y(value) })),
      marks: rows.map((row, index) => ({
        ...row,
        middle: tidy(left + step * (index + 0.5)),
        x: tidy(left + step * (index + 0.5) - wide / 2),
        width: tidy(wide),
        end: y(row.total),
        y: Math.min(zero, y(row.total)),
        height: tidy(Math.abs(zero - y(row.total)))
      }))
    };
  }
  function bars(rows, { width = 620, left = 160, right = 76, line = 30 } = {}) {
    const totals = rows.map(row => row.total);
    const [from, to] = [Math.min(0, ...totals), Math.max(0, ...totals)];
    const x = value => tidy(left + ((value - from) / (to - from || 1)) * (width - left - right));
    const zero = x(0);
    return {
      width,
      height: rows.length * line + 8,
      zero,
      marks: rows.map((row, index) => ({
        ...row,
        x: Math.min(zero, x(row.total)),
        width: tidy(Math.abs(x(row.total) - zero)),
        y: index * line + 8,
        height: line - 11
      }))
    };
  }
  // More groups than colours go together in one last piece, so no colour is used twice.
  function pie(rows, { size = 220 } = {}) {
    if (rows.some(row => row.total < 0)) throw new Error('A pie cannot show amounts below zero. Choose another kind of chart.');
    const filled = rows.filter(row => row.total > 0);
    const sorted = [...filled].sort((one, two) => two.total - one.total);
    const kept = filled.length <= LIGHT.length ? filled : sorted.slice(0, LIGHT.length - 1);
    const rest = filled.length <= LIGHT.length ? [] : sorted.slice(LIGHT.length - 1);
    const pieces = rest.length
      ? [
          ...kept,
          {
            name: 'Others',
            total: tidy(rest.reduce((sum, row) => sum + row.total, 0))
          }
        ]
      : kept;
    const whole = pieces.reduce((sum, row) => sum + row.total, 0);
    const middle = size / 2;
    const far = middle - 2;
    const spot = turn => `${tidy(middle + far * Math.sin(turn))} ${tidy(middle - far * Math.cos(turn))}`;
    let from = 0;
    return pieces.map(piece => {
      const to = from + (piece.total / whole) * Math.PI * 2;
      // A whole circle has no beginning and end, so it is drawn in two halves.
      const d = `M${spot(from)}A${far} ${far} 0 0 1 ${spot((from + to) / 2)}A${far} ${far} 0 0 1 ${spot(to)}L${middle} ${middle}Z`;
      from = to;
      return { ...piece, part: Math.round((piece.total / whole) * 100), d };
    });
  }

  /* ---------- drawing ---------- */
  const SCREEN = {
    ink: 'var(--bd-ink2)',
    quiet: 'var(--bd-quiet)',
    line: 'var(--bd-rule)',
    back: 'var(--bd-field)',
    main: 'var(--bd-accent2)'
  };
  const PAPER = {
    ink: '#1f1f24',
    quiet: '#5b5b66',
    line: '#dcdce2',
    back: '#ffffff',
    main: '#7433a8'
  };
  const short = (text, letters) => (text.length > letters ? `${text.slice(0, Math.max(1, letters - 1)).trimEnd()}…` : text);
  const amount = value =>
    value.toLocaleString(undefined, {
      notation: Math.abs(value) >= 10000 ? 'compact' : 'standard',
      maximumFractionDigits: 2
    });

  function draw(rows, { kind = 'columns', title = '', isPaper = false, isDark = false, caption = '' } = {}) {
    const paint = isPaper ? PAPER : SCREEN;
    const slots = isDark && !isPaper ? DARK : LIGHT;
    const shape = (tag, values = {}, children = []) => {
      const part = root.document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(values)) part.setAttribute(name, value);
      part.append(...children);
      return part;
    };
    const words = (text, x, y, more = {}) => shape('text', { x, y, fill: paint.ink, 'font-size': 12.5, ...more }, [text]);
    const hint = row => shape('title', {}, [`${row.name}: ${row.text ?? amount(row.total)}`]);
    const parts = [];
    let [width, height] = [620, 60];
    if (!rows.length) parts.push(words('There is nothing to show yet.', 0, 24, { fill: paint.quiet }));
    else if (kind === 'pie') {
      const pieces = pie(rows);
      height = Math.max(220, pieces.length * 25 + 10);
      pieces.forEach((piece, index) => {
        parts.push(
          shape(
            'path',
            {
              d: piece.d,
              fill: slots[index],
              stroke: paint.back,
              'stroke-width': 2
            },
            [hint(piece)]
          )
        );
        const y = index * 25 + 22;
        parts.push(
          shape('rect', {
            x: 256,
            y: y - 11,
            width: 12,
            height: 12,
            rx: 3,
            fill: slots[index]
          }),
          words(short(piece.name, 26), 276, y),
          words(`${piece.text ?? amount(piece.total)}  (${piece.part}%)`, 612, y, { 'text-anchor': 'end' })
        );
      });
    } else if (kind === 'bars') {
      const made = bars(rows);
      height = made.height;
      for (const mark of made.marks)
        parts.push(
          shape('g', {}, [
            hint(mark),
            words(short(mark.name, 21), 0, mark.y + 14),
            shape('rect', {
              x: mark.x,
              y: mark.y,
              width: mark.width,
              height: mark.height,
              rx: Math.min(4, mark.width / 2),
              fill: paint.main
            }),
            words(mark.text ?? amount(mark.total), (mark.total < 0 ? made.zero : mark.x + mark.width) + 7, mark.y + 14)
          ])
        );
    } else {
      const made = columns(rows);
      height = made.height;
      for (const line of made.lines)
        parts.push(
          shape('line', {
            x1: made.left,
            x2: made.width,
            y1: line.y,
            y2: line.y,
            stroke: line.value === 0 ? paint.quiet : paint.line,
            'stroke-width': 1
          }),
          words(amount(line.value), made.left - 8, line.y + 4, {
            'text-anchor': 'end',
            fill: paint.quiet,
            'font-size': 11.5
          })
        );
      if (kind === 'line') {
        parts.push(
          shape('polyline', {
            points: made.marks.map(mark => `${mark.middle},${mark.end}`).join(' '),
            fill: 'none',
            stroke: paint.main,
            'stroke-width': 2,
            'stroke-linejoin': 'round'
          })
        );
        for (const mark of made.marks)
          parts.push(
            shape(
              'circle',
              {
                cx: mark.middle,
                cy: mark.end,
                r: 4.5,
                fill: paint.main,
                stroke: paint.back,
                'stroke-width': 2
              },
              [hint(mark)]
            )
          );
      } else
        for (const mark of made.marks)
          parts.push(
            shape(
              'rect',
              {
                x: mark.x,
                y: mark.y,
                width: mark.width,
                height: mark.height,
                rx: Math.min(4, mark.height / 2),
                fill: paint.main
              },
              [hint(mark)]
            )
          );
      // Names that would run into each other are written for some of the groups only.
      const every = Math.max(1, Math.ceil((4 * rows.length) / Math.max(1, Math.floor((made.width - made.left) / 8))));
      made.marks.forEach((mark, index) => {
        if (index % every) return;
        parts.push(
          words(short(mark.name, made.letters * every), mark.middle, made.height - 12, { 'text-anchor': 'middle', fill: paint.quiet, 'font-size': 11.5 })
        );
        if (rows.length <= 12 && kind === 'columns')
          parts.push(
            words(amount(mark.total), mark.middle, mark.total < 0 ? mark.y + mark.height + 14 : mark.y - 5, { 'text-anchor': 'middle', 'font-size': 11.5 })
          );
      });
    }
    const drawing = shape(
      'svg',
      {
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        class: 'database-chart-drawing'
      },
      parts
    );
    const said = rows
      .slice(0, 20)
      .map(row => `${row.name} ${row.text ?? amount(row.total)}`)
      .join(', ');
    drawing.setAttribute('aria-label', `${title || caption}: ${said || 'nothing to show'}`);
    return drawing;
  }

  return Object.freeze({ KINDS, MOST, steps, columns, bars, pie, draw });
});
