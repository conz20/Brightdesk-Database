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
      ];
    }

    function drawSettings() {
      const { tables, queries = [] } = kit.db();
      const sources = [
        ...tables.map(table => [`tables:${table.id}`, table.name]),
        ...queries.filter(other => !query.isChange(other)).map(other => [`queries:${other.id}`, `${other.name} (query)`])
      ];
      const settings = make('aside', { className: 'database-settings' }, [
        make('h3', { text: 'Report design' }),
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
      count: () => (last ? `Records: ${last.count}` : ''),
      table: () =>
        last && {
          headings: [...(last.groupCaption ? [last.groupCaption] : []), ...last.columns.map(column => column.caption)],
          rows: last.groups.flatMap(group => group.rows.map(row => [...(last.groupCaption ? [group.caption] : []), ...row]))
        },
      printed: () => (last ? drawPaper(last) : [make('h1', { text: item().name })])
    };
  }

  return Object.freeze({ create });
})();
