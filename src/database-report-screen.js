// Reports: records on paper, in groups, with totals for each group and for everything.
window.BrightdeskDatabaseReportScreen = (() => {
  'use strict';

  const TOTALS = [
    ['', 'No total'],
    ['sum', 'Sum'],
    ['average', 'Average'],
    ['count', 'Count'],
    ['minimum', 'Smallest'],
    ['maximum', 'Largest']
  ];

  function create(kit) {
    const { make, query, item, keepItem, frame } = kit;
    let answers = {};
    let last = null;

    const questions = () => query.questions(query.sourceOf(kit.db(), item().source), kit.db());
    async function askAll() {
      const given = {};
      for (const question of questions()) {
        const answer = await frame.ask(question, answers[question] || '', {
          action: 'Show report'
        });
        if (answer === null) return;
        given[question] = answer;
      }
      answers = given;
      kit.redraw();
    }

    function drawPaper(report) {
      const isNumber = report.columns.map(column => query.isNumber(column.field) || column.total === 'count');
      const line = (cells, tag = 'td', className = '') =>
        make(
          'tr',
          { className },
          cells.map((text, index) => make(tag, { text, className: isNumber[index] ? 'is-number' : '' }))
        );
      const hasTotals = report.columns.some(column => column.total);
      const words = {
        sum: 'Total',
        average: 'Average',
        count: 'Count',
        minimum: 'Smallest',
        maximum: 'Largest'
      };
      const named = totals =>
        totals.map((text, index) => (text && report.columns[index].total !== 'sum' ? `${words[report.columns[index].total]} ${text}` : text));
      const bodies = report.groups.flatMap(group => {
        const rows = [];
        if (report.groupCaption) {
          const cell = make('th', {
            colSpan: report.columns.length,
            text: `${report.groupCaption}: ${group.caption}`
          });
          rows.push(make('tr', { className: 'report-group' }, [cell]));
        }
        if (item().details !== false)
          rows.push(
            ...group.rows.map((cells, index) => {
              const marks = group.colours[index];
              const row = line(cells, 'td', marks.line ? `is-colour-${marks.line}` : '');
              marks.cells.forEach((colour, place) => colour && row.cells[place].classList.add(`is-colour-${colour}`));
              return row;
            })
          );
        if (report.groupCaption && hasTotals) rows.push(line(named(group.totals), 'td', 'report-subtotal'));
        return make('tbody', {}, rows);
      });
      const foot = hasTotals ? [make('tfoot', {}, [line(named(report.totals), 'td', 'report-total')])] : [];
      return [
        make('h1', { text: report.title }),
        make('p', {
          className: 'report-line',
          text: `${new Date().toLocaleDateString(undefined, { dateStyle: 'long' })} · ${report.count} ${report.count === 1 ? 'record' : 'records'}`
        }),
        ...drawCharts(),
        ...(item().list === false && spots().length
          ? []
          : [
              make('table', { className: 'report-table' }, [
                make('thead', {}, [
                  line(
                    report.columns.map(column => column.caption),
                    'th'
                  )
                ]),
                ...bodies,
                ...foot
              ])
            ])
      ];
    }

    /* ---------- labels ---------- */
    const { lay, SHEETS, PAPERS, captionOf } = window.BrightdeskDatabaseLabels;
    function drawLabels(found) {
      const { sheet, pages } = found;
      const { align = 'left', size = 11, outline } = item().labels;
      const [width, height] = PAPERS[sheet.paper];
      if (!pages.length) return [make('p', { className: 'database-problem', text: 'There is nothing to put on a label yet. Write the words in Design view.' })];
      return pages.map(page => {
        const paper = make(
          'section',
          { className: `label-page${outline ? ' has-lines' : ''}` },
          page.map(lines =>
            make(
              'div',
              {},
              (lines || []).map(text => make('span', { text }))
            )
          )
        );
        Object.assign(paper.style, {
          width: `${width}mm`,
          height: `${height - 0.3}mm`,
          padding: `${sheet.top}mm 0 0 ${sheet.left}mm`,
          gridTemplateColumns: `repeat(${sheet.across}, ${sheet.width}mm)`,
          gridTemplateRows: `repeat(${sheet.down}, ${sheet.height}mm)`,
          columnGap: `${sheet.gap}mm`,
          fontSize: `${size}pt`,
          textAlign: align
        });
        return paper;
      });
    }
    function labelSettings(columns) {
      const { labels } = item();
      const set = patch => keepItem({ labels: { ...labels, ...patch } });
      const text = make('textarea', { rows: 5, value: labels.text || '', spellcheck: false });
      text.setAttribute('aria-label', 'Words on every label');
      text.addEventListener('change', () => set({ text: text.value }));
      const add = kit.select('Put in a field', [['', 'Put in a field…'], ...columns.map(column => [column.caption, column.caption])], '', caption => {
        if (!caption) return;
        text.setRangeText(`[${caption}]`, text.selectionStart, text.selectionEnd, 'end');
        set({ text: text.value });
      });
      const whole = (caption, name, most) =>
        kit.row(
          caption,
          kit.box(caption, labels[name] || '', value => set({ [name]: Math.max(0, Math.min(most, Math.floor(Number(value) || 0))) }), {
            inputMode: 'numeric',
            placeholder: name === 'copies' ? '1' : '0'
          })
        );
      return [
        kit.row(
          'Sheet of labels',
          kit.select(
            'Sheet of labels',
            Object.keys(SHEETS).map(id => [id, captionOf(id)]),
            labels.sheet,
            sheet => set({ sheet })
          )
        ),
        kit.row('Words on every label', text),
        add,
        make('p', { text: 'Lines that stay empty are left out.' }),
        kit.row(
          'Size of the words',
          kit.select(
            'Size of the words',
            [7, 8, 9, 10, 11, 12, 14, 16, 18, 22].map(size => [String(size), `${size} points`]),
            String(labels.size || 11),
            size => set({ size: Number(size) })
          )
        ),
        kit.row(
          'Place',
          kit.select(
            'Place of the words',
            [
              ['left', 'Left'],
              ['center', 'Centre']
            ],
            labels.align || 'left',
            align => set({ align })
          )
        ),
        whole('Labels already used on the first sheet', 'skip', SHEETS[labels.sheet].across * SHEETS[labels.sheet].down - 1),
        whole('Labels for each record', 'copies', 100),
        kit.tick('Print a thin line around every label', labels.outline === true, outline => set({ outline })),
        make('p', { text: 'Print on plain paper first and hold it behind a sheet of labels. Choose actual size in your printer’s own window.' })
      ];
    }

    /* ---------- charts ---------- */
    const parts = window.BrightdeskDatabaseFormParts;
    const spots = () => item().charts || [];
    const drawCharts = () => spots().map(spec => parts.drawChart(kit, spec, { isPaper: true, answers }));
    function chartsSettings() {
      const set = (index, patch) => keepItem({ charts: spots().map((spec, at) => (at === index ? { ...spec, ...patch } : spec)) });
      return [
        make('h3', { text: 'Charts on this report' }),
        ...spots().map((spec, index) =>
          make('div', { className: 'database-part' }, [
            make('div', { className: 'database-part-head' }, [
              make('b', { text: `Chart ${index + 1}` }),
              kit.remove(`Remove chart ${index + 1}`, () => keepItem({ charts: spots().filter(other => other !== spec) }))
            ]),
            ...parts.chartSettings(kit, spec, patch => set(index, patch), `chart ${index + 1}`)
          ])
        ),
        kit.button('Add a chart', () => keepItem({ charts: [...spots(), parts.firstChart(kit, item().source)] })),
        ...(spots().length ? [kit.tick('Show the records as well', item().list !== false, list => keepItem({ list }))] : [])
      ];
    }

    function drawSettings() {
      const { tables, queries = [] } = kit.db();
      const sources = [
        ...tables.map(table => [`tables:${table.id}`, table.name]),
        ...queries.filter(other => !query.isChange(other)).map(other => [`queries:${other.id}`, `${other.name} (query)`])
      ];
      const settings = make('aside', { className: 'database-settings' }, [
        make('h3', { text: item().labels ? 'Label design' : 'Report design' }),
        kit.row(
          'Title',
          kit.box('Title of the report', item().title, title => keepItem({ title }))
        ),
        kit.row(
          'Records from',
          kit.select('Records from', sources, item().source, source => {
            answers = {};
            keepItem({ source, group: '', totals: {}, hidden: [] });
          })
        )
      ]);
      let columns = [];
      try {
        columns = query.run(kit.db(), {
          ...query.sourceOf(kit.db(), item().source),
          rules: []
        }).columns;
      } catch (error) {
        settings.append(make('p', { text: error.message }));
        return settings;
      }
      if (item().labels) {
        settings.append(...labelSettings(columns));
        return settings;
      }
      const hidden = item().hidden || [];
      settings.append(
        kit.row(
          'Group by',
          kit.select('Group by', [['', 'No groups'], ...columns.map(column => [column.key, column.caption])], item().group || '', group => keepItem({ group }))
        ),
        kit.tick('Show every record', item().details !== false, details => keepItem({ details })),
        make('h3', { text: 'Fields and totals' })
      );
      for (const column of columns.filter(({ key }) => key !== item().group)) {
        const kinds = query.isNumber(column.field) ? TOTALS : TOTALS.filter(([id]) => id === '' || id === 'count');
        settings.append(
          make('div', { className: 'database-report-field' }, [
            kit.tick(column.caption, !hidden.includes(column.key), on =>
              keepItem({
                hidden: on ? hidden.filter(key => key !== column.key) : [...hidden, column.key]
              })
            ),
            kit.select(`Total of ${column.caption}`, kinds, item().totals?.[column.key] || '', kind =>
              keepItem({ totals: { ...item().totals, [column.key]: kind } })
            )
          ])
        );
      }
      settings.append(...chartsSettings());
      return settings;
    }

    function draw(panel) {
      last = null;
      const area = make('div', { className: 'database-report-area' });
      area.dataset.scroll = 'report';
      panel.append(area);
      if (kit.isDesign()) panel.append(drawSettings());
      if (questions().some(question => !answers[question])) {
        area.append(
          make('div', { className: 'database-problem' }, [
            make('p', {
              text: 'This report asks a question before it is shown.'
            }),
            kit.button('Answer and show', () => void askAll(), 'primary')
          ])
        );
        return;
      }
      if (item().labels) {
        try {
          const source = query.sourceOf(kit.db(), item().source);
          const found = lay(query.run(kit.db(), source, { answers }), item().labels);
          last = { labels: found, count: found.pages.flat().filter(Boolean).length };
          area.append(make('div', { className: 'database-label-sheets' }, drawLabels(found)));
        } catch (error) {
          area.append(make('p', { className: 'database-problem', text: error.message }));
        }
        return;
      }
      try {
        last = query.report(kit.db(), item(), { answers });
      } catch (error) {
        area.append(make('p', { className: 'database-problem', text: error.message }));
        return;
      }
      area.append(make('article', { className: 'database-paper' }, drawPaper(last)));
    }

    return {
      opened() {
        answers = {};
        if (questions().length) queueMicrotask(() => void askAll());
      },
      draw,
      tools(toolbar) {
        const out = frame.group(toolbar, 'Output');
        frame.large(out, 'export', 'Save as PDF', () => void frame.savePdf());
      },
      count: () =>
        !last
          ? ''
          : last.labels
            ? `Labels: ${last.count} on ${last.labels.pages.length} ${last.labels.pages.length === 1 ? 'sheet' : 'sheets'}`
            : `Records: ${last.count}`,
      table: () =>
        last?.labels
          ? {
              headings: ['Label'],
              rows: last.labels.pages
                .flat()
                .filter(Boolean)
                .map(lines => [lines.join(', ')])
            }
          : last && {
              headings: [...(last.groupCaption ? [last.groupCaption] : []), ...last.columns.map(column => column.caption)],
              rows: last.groups.flatMap(group => group.rows.map(row => [...(last.groupCaption ? [group.caption] : []), ...row]))
            },
      printed: () => (last?.labels ? drawLabels(last.labels) : last ? drawPaper(last) : [make('h1', { text: item().name })])
    };
  }

  return Object.freeze({ create });
})();
