// Things on a form besides its own boxes: other forms, charts, and the tabs of a navigation form.
window.BrightdeskDatabaseFormParts = (() => {
  'use strict';

  const charts = window.BrightdeskDatabaseChart;
  const HOW = [
    ['sum', 'Sum'],
    ['average', 'Average'],
    ['count', 'Count'],
    ['minimum', 'Smallest'],
    ['maximum', 'Largest']
  ];
  const DATES = [
    ['', 'Every day'],
    ['month', 'Month'],
    ['quarter', 'Quarter'],
    ['year', 'Year']
  ];
  const DEEPEST = 4;

  /* ---------- charts, for forms and reports ---------- */
  function drawChart(kit, spec, { record = '', isPaper = false, answers = {} } = {}) {
    const { make, query } = kit;
    const figure = make('figure', { className: 'database-chart' }, spec.title ? [make('figcaption', { text: spec.title })] : []);
    try {
      const found = query.chart(kit.db(), spec, { record, answers });
      if (!spec.title) figure.append(make('figcaption', { text: found.caption }));
      figure.append(
        charts.draw(found.rows, {
          kind: spec.look,
          title: spec.title,
          caption: found.caption,
          isPaper,
          isDark: document.documentElement.classList.contains('bd-dark')
        })
      );
    } catch (error) {
      figure.append(make('p', { className: 'database-problem', text: error.message }));
    }
    return figure;
  }
  function firstChart(kit, source) {
    const { query } = kit;
    let columns = [];
    try {
      columns = query.run(kit.db(), {
        ...query.sourceOf(kit.db(), source),
        rules: []
      }).columns;
    } catch {
      // The settings say what is wrong.
    }
    const number = columns.find(column => query.isNumber(column.field));
    const group = columns.find(column => column !== number && column.field.type !== 'attachment');
    return {
      id: crypto.randomUUID(),
      kind: 'chart',
      look: 'columns',
      source,
      group: group?.key || '',
      value: number?.key || '',
      total: number ? 'sum' : 'count',
      by: 'month',
      link: ''
    };
  }
  const sourcesOf = kit => {
    const { tables, queries = [] } = kit.db();
    return [
      ...tables.map(table => [`tables:${table.id}`, table.name]),
      ...queries.filter(other => !kit.query.isChange(other)).map(other => [`queries:${other.id}`, `${other.name} (query)`])
    ];
  };
  // `owner` is the table of the form, so a chart can show what belongs to one record only.
  function chartSettings(kit, spec, set, name, owner = null) {
    const { query } = kit;
    const of = words => `${words} of ${name}`;
    let columns = [];
    let problem = '';
    try {
      columns = query.run(kit.db(), {
        ...query.sourceOf(kit.db(), spec.source),
        rules: []
      }).columns;
    } catch (error) {
      problem = error.message;
    }
    const heads = columns.filter(column => column.field.type !== 'attachment').map(column => [column.key, column.caption]);
    const group = columns.find(column => column.key === spec.group);
    const numbers = columns.filter(column => query.isNumber(column.field)).map(column => [column.key, column.caption]);
    const table = owner && spec.source.startsWith('tables:') ? kit.db().tables.find(other => `tables:${other.id}` === spec.source) : null;
    const links = (table?.fields || [])
      .filter(field => field.type === 'lookup' && field.link.table === owner)
      .map(field => [field.id, `Only this record (${field.name})`]);
    const pick = (caption, choices, value, change) => kit.row(caption, kit.select(of(caption), choices, value || '', change));
    return [
      kit.row(
        'Title',
        kit.box(of('Title'), spec.title, title => set({ title }))
      ),
      pick('Kind', charts.KINDS, spec.look, look => set({ look })),
      pick('Records from', sourcesOf(kit), spec.source, source => {
        const next = firstChart(kit, source);
        set({
          source,
          group: next.group,
          value: next.value,
          total: next.total,
          link: ''
        });
      }),
      ...(problem ? [kit.make('p', { text: problem })] : []),
      pick('One mark for each', [['', 'Choose…'], ...heads], spec.group, path => set({ group: path })),
      ...(group?.field.type === 'date' ? [pick('Put dates together by', DATES, spec.by, by => set({ by }))] : []),
      pick('How', numbers.length ? HOW : HOW.filter(([id]) => id === 'count'), spec.total, total =>
        set({
          total,
          ...(total !== 'count' && !spec.value ? { value: numbers[0][0] } : {})
        })
      ),
      ...(spec.total === 'count' ? [] : [pick('Of', numbers, spec.value, value => set({ value }))]),
      ...(links.length ? [pick('Show', [['', 'Every record'], ...links], spec.link, link => set({ link }))] : [])
    ];
  }

  /* ---------- forms on a form ---------- */
  function create(kit) {
    const { make, item, keepItem, query } = kit;
    const chain = kit.chain || [];
    // The forms inside stay where they are while the record above is the same.
    const screens = new Map();

    const parts = () => item().parts || [];
    const formOf = part => query.find(kit.db(), 'forms', part.form);
    const linkOf = part => {
      const inner = formOf(part);
      const table = kit.db().tables.find(other => other.id === inner?.table);
      return table?.fields.find(field => field.id === part.link && field.type === 'lookup') ? part.link : '';
    };
    function screenOf(part, recordId) {
      const link = linkOf(part);
      const known = screens.get(part.id);
      const key = `${part.form}:${link}:${link ? recordId : ''}`;
      if (known?.key === key) return known.screen;
      const screen = window.BrightdeskDatabaseFormScreen.create({
        ...kit,
        item: () => formOf(part),
        keepItem: () => false,
        isDesign: () => false,
        chain: [...chain, part.form],
        only: link ? row => row.values[link] === recordId : null,
        fixed: link ? { [link]: recordId } : {}
      });
      screens.set(part.id, { key, screen });
      return screen;
    }
    function draw(recordId) {
      return parts().map(part => {
        if (part.kind === 'chart') return drawChart(kit, part, { record: recordId });
        const inner = formOf(part);
        const box = make('section', { className: 'database-inner' }, [
          make('h3', {
            text: inner ? inner.title || inner.name : 'A form that is no longer here'
          })
        ]);
        if (!inner) return box;
        box.setAttribute('aria-label', inner.name);
        if (chain.length >= DEEPEST || chain.includes(part.form)) {
          box.append(
            make('p', {
              className: 'database-problem',
              text: 'This form is already open further up.'
            })
          );
          return box;
        }
        if (!recordId && linkOf(part)) {
          box.append(
            make('p', {
              className: 'database-problem',
              text: 'Add this record first. Then records can be added here.'
            })
          );
          return box;
        }
        try {
          screenOf(part, recordId).draw(box);
        } catch (error) {
          box.append(make('p', { className: 'database-problem', text: error.message }));
        }
        return box;
      });
    }
    // Tables that a form inside already shows are not listed a second time.
    const shown = () =>
      new Set(
        parts()
          .filter(part => part.kind === 'form')
          .map(part => `${formOf(part)?.table}:${linkOf(part)}`)
      );

    function linksFor(formId) {
      const inner = query.find(kit.db(), 'forms', formId);
      const table = kit.db().tables.find(other => other.id === inner?.table);
      return (table?.fields || [])
        .filter(field => field.type === 'lookup' && field.link.table === item().table)
        .map(field => [field.id, `Only this record (${field.name})`]);
    }
    function settings() {
      const set = (index, patch) =>
        keepItem({
          parts: parts().map((part, place) => (place === index ? { ...part, ...patch } : part))
        });
      const free = (kit.db().forms || []).filter(other => !other.nav && !query.holds(kit.db(), other.id, item().id));
      const boxes = parts().map((part, index) => {
        const name = `${part.kind === 'chart' ? 'chart' : 'form'} ${index + 1}`;
        const remove = kit.remove(`Remove ${name}`, () => keepItem({ parts: parts().filter(other => other !== part) }));
        const head = make('div', { className: 'database-part-head' }, [make('b', { text: part.kind === 'chart' ? 'Chart' : 'Form' }), remove]);
        if (part.kind === 'chart')
          return make('div', { className: 'database-part' }, [head, ...chartSettings(kit, part, patch => set(index, patch), name, item().table)]);
        const choices = free.map(other => [other.id, other.name]);
        const known = choices.some(([id]) => id === part.form);
        return make('div', { className: 'database-part' }, [
          head,
          kit.row(
            'Form',
            kit.select(`Which ${name}`, known ? choices : [[part.form, '(no longer here)'], ...choices], part.form, form =>
              set(index, { form, link: linksFor(form)[0]?.[0] || '' })
            )
          ),
          kit.row(
            'Show',
            kit.select(`Records of ${name}`, [['', 'Every record'], ...linksFor(part.form)], linkOf(part), link => set(index, { link }))
          )
        ]);
      });
      const add = make('div', { className: 'database-part-add' }, [
        kit.button('Add a form', () => {
          // A form whose records belong to this one is the most likely choice.
          const best = free.find(other => linksFor(other.id).length) || free[0];
          if (!best) return kit.say('Make another form first');
          return keepItem({
            parts: [
              ...parts(),
              {
                id: crypto.randomUUID(),
                kind: 'form',
                form: best.id,
                link: linksFor(best.id)[0]?.[0] || ''
              }
            ]
          });
        }),
        kit.button('Add a chart', () => {
          const below = kit.service.linksTo(kit.db(), item().table)[0];
          const spec = firstChart(kit, `tables:${below ? below.table.id : item().table}`);
          keepItem({
            parts: [
              ...parts(),
              {
                ...spec,
                ...(below
                  ? {
                      link: below.field.id,
                      group: spec.group === below.field.id ? nextGroup(below) : spec.group
                    }
                  : {})
              }
            ]
          });
        })
      ]);
      return [make('h3', { text: 'Forms and charts on this form' }), ...boxes, add];
    }
    // When every record belongs to the same one, grouping by that link would make a single mark.
    const nextGroup = ({ table, field }) =>
      table.fields.find(other => !other.system && other.id !== field.id && !['attachment', 'number', 'currency'].includes(other.type))?.id || field.id;

    return {
      draw,
      settings,
      shown,
      printed: recordId =>
        parts()
          .filter(part => part.kind === 'chart')
          .map(part => drawChart(kit, part, { record: recordId, isPaper: true }))
    };
  }

  /* ---------- navigation forms ---------- */
  function navigation(kit) {
    const { make, item, keepItem, query } = kit;
    const SCREENS = {
      forms: 'BrightdeskDatabaseFormScreen',
      reports: 'BrightdeskDatabaseReportScreen',
      queries: 'BrightdeskDatabaseQueryScreen'
    };
    const screens = new Map();
    let place = 0;

    const tabs = () => item().nav.tabs || [];
    const setNav = patch => keepItem({ nav: { ...item().nav, ...patch } });
    const thingOf = what => {
      const [kind, id] = String(what || '').split(':');
      return SCREENS[kind] ? query.find(kit.db(), kind, id) : null;
    };
    function screenOf({ what }) {
      if (screens.has(what)) return screens.get(what);
      const [kind, id] = what.split(':');
      const screen = window[SCREENS[kind]].create({
        ...kit,
        item: () => query.find(kit.db(), kind, id),
        keepItem: () => false,
        isDesign: () => false,
        chain: [...(kit.chain || []), ...(kind === 'forms' ? [id] : [])]
      });
      screens.set(what, screen);
      screen.opened?.();
      return screen;
    }
    const current = () => {
      const tab = tabs()[Math.min(place, tabs().length - 1)];
      return tab && thingOf(tab.what) ? screenOf(tab) : null;
    };
    const choices = () => {
      const db = kit.db();
      const named = (kind, word) =>
        (db[kind] || [])
          .filter(other => (kind === 'forms' ? !query.holds(db, other.id, item().id) : kind !== 'queries' || !query.isChange(other)))
          .map(other => [`${kind}:${other.id}`, `${other.name} (${word})`]);
      return [...named('forms', 'form'), ...named('reports', 'report'), ...named('queries', 'query')];
    };

    function drawSettings() {
      const all = choices();
      const set = (index, patch) =>
        setNav({
          tabs: tabs().map((tab, at) => (at === index ? { ...tab, ...patch } : tab))
        });
      const move = (index, by) => {
        const next = [...tabs()];
        next.splice(index + by, 0, ...next.splice(index, 1));
        setNav({ tabs: next });
      };
      const lines = tabs().map((tab, index) => {
        const name = `tab ${index + 1}`;
        const arrow = (by, caption, drawing) => {
          const button = make(
            'button',
            {
              type: 'button',
              className: 'database-x',
              title: caption,
              disabled: !tabs()[index + by]
            },
            [window.BrightdeskFrameIcons.createIcon(drawing, 14)]
          );
          button.setAttribute('aria-label', `${caption} ${name}`);
          button.addEventListener('click', () => move(index, by));
          return button;
        };
        const known = all.some(([id]) => id === tab.what);
        return make('div', { className: 'database-part' }, [
          make('div', { className: 'database-part-head' }, [
            make('b', { text: `Tab ${index + 1}` }),
            make('span', {}, [
              arrow(-1, 'Move up', 'up'),
              arrow(1, 'Move down', 'down'),
              kit.remove(`Remove ${name}`, () => setNav({ tabs: tabs().filter(other => other !== tab) }))
            ])
          ]),
          kit.row(
            'Opens',
            kit.select(`What ${name} opens`, known ? all : [[tab.what, '(no longer here)'], ...all], tab.what, what => set(index, { what }))
          ),
          kit.row(
            'Caption',
            kit.box(`Caption of ${name}`, tab.caption, caption => set(index, { caption }), { placeholder: thingOf(tab.what)?.name || '' })
          )
        ]);
      });
      return make('aside', { className: 'database-settings' }, [
        make('h3', { text: 'Navigation form' }),
        kit.row(
          'Title',
          kit.box('Title of the form', item().title, title => keepItem({ title }))
        ),
        kit.row(
          'Tabs',
          kit.select(
            'Where the tabs are',
            [
              ['top', 'Across the top'],
              ['left', 'Down the left']
            ],
            item().nav.side || 'top',
            side => setNav({ side })
          )
        ),
        kit.startTick(),
        ...lines,
        kit.button('Add a tab', () => {
          const used = new Set(tabs().map(tab => tab.what));
          const next = all.find(([id]) => !used.has(id)) || all[0];
          if (!next) return kit.say('Make a form, report or query first');
          return setNav({ tabs: [...tabs(), { what: next[0], caption: '' }] });
        })
      ]);
    }
    function draw(panel) {
      place = Math.min(place, Math.max(0, tabs().length - 1));
      const bar = make('div', { className: 'database-nav-tabs' });
      bar.setAttribute('role', 'tablist');
      bar.setAttribute('aria-label', item().title || item().name);
      const show = index => {
        place = index;
        kit.redraw();
        kit.redrawTools();
        document.querySelectorAll('.database-nav-tabs [role="tab"]')[index]?.focus();
      };
      tabs().forEach((tab, index) => {
        const button = kit.button(tab.caption || thingOf(tab.what)?.name || '(no longer here)', () => show(index), '');
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-selected', String(index === place));
        button.tabIndex = index === place ? 0 : -1;
        button.addEventListener('keydown', event => {
          const by = {
            ArrowRight: 1,
            ArrowDown: 1,
            ArrowLeft: -1,
            ArrowUp: -1
          }[event.key];
          if (!by) return;
          event.preventDefault();
          show((index + by + tabs().length) % tabs().length);
        });
        bar.append(button);
      });
      const inside = make('div', { className: 'database-nav-inside' });
      const screen = current();
      if (screen)
        try {
          screen.draw(inside);
        } catch (error) {
          inside.append(make('p', { className: 'database-problem', text: error.message }));
        }
      else
        inside.append(
          make('p', {
            className: 'database-problem',
            text: tabs().length ? 'What this tab opens is no longer here. Choose something else in Design view.' : 'Choose Design view to add tabs.'
          })
        );
      const frame = make(
        'div',
        {
          className: `database-nav-form${item().nav.side === 'left' ? ' is-left' : ''}`
        },
        [...(item().title ? [make('h2', { text: item().title })] : []), bar, inside]
      );
      panel.append(frame);
      if (kit.isDesign()) panel.append(drawSettings());
    }
    return {
      opened() {
        place = 0;
        screens.clear();
      },
      draw,
      blank: () => current()?.blank?.(),
      tools: toolbar => (kit.isDesign() ? undefined : current()?.tools?.(toolbar)),
      count: () => current()?.count?.() ?? '',
      table: () => current()?.table?.() || null,
      printed: () => current()?.printed?.() || null
    };
  }

  return Object.freeze({
    create,
    navigation,
    drawChart,
    chartSettings,
    firstChart
  });
})();
