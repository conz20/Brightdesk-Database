// Queries, entry forms, reports and the map of links, opened from the list at the side of the window.
window.BrightdeskDatabaseObjects = (() => {
  'use strict';

  const SECTIONS = [
    ['queries', 'QUERIES', 'query', 'Query'],
    ['forms', 'FORMS', 'form', 'Form'],
    ['reports', 'REPORTS', 'report', 'Report'],
    ['macros', 'MACROS', 'play', 'Macro']
  ];

  function create({ frame, ui, renderRibbon, leaveDesign, onShow }) {
    const { make } = frame;
    const $ = id => document.getElementById(id);
    const service = window.BrightdeskDatabaseService;
    const query = window.BrightdeskDatabaseQuery;
    const wrap = $('database-grid-wrap');
    // What is open in the middle: { kind, id, design }, or null for a table.
    let open = null;

    const item = () => (open?.id ? query.find(ui().database(), open.kind, open.id) : null);
    const say = words => frame.showMessage(words);
    const change = action => ui().change((_, db) => action(db));
    // Keeps a change to the thing that is open. Everything goes through one step of Undo.
    const keepItem = patch => change(db => query.keep(db, open.kind, { ...item(), ...patch }));

    const kit = {
      frame,
      ui,
      make,
      service,
      query,
      say,
      change,
      keepItem,
      item,
      db: () => ui().database(),
      isDesign: () => open?.design === true,
      select(caption, choices, value, pick) {
        const box = make(
          'select',
          {},
          choices.map(([id, text]) => make('option', { value: id, text }))
        );
        box.value = value;
        box.setAttribute('aria-label', caption);
        box.addEventListener('change', () => pick(box.value));
        return box;
      },
      box(caption, value, pick, more = {}) {
        const field = make('input', {
          type: 'text',
          value: value ?? '',
          ...more
        });
        field.setAttribute('aria-label', caption);
        field.addEventListener('change', () => pick(field.value));
        return field;
      },
      tick(caption, checked, pick) {
        const field = make('input', { type: 'checkbox', checked });
        field.addEventListener('change', () => pick(field.checked));
        return make('label', { className: 'database-tick' }, [field, caption]);
      },
      row: (caption, control) => make('label', { className: 'database-setting' }, [make('span', { text: caption }), control]),
      button(caption, action, className = 'secondary') {
        const button = make('button', {
          type: 'button',
          className,
          text: caption
        });
        button.addEventListener('click', action);
        return button;
      },
      remove(caption, drawing, action) {
        if (!action) return kit.remove(caption, 'close', drawing);
        const button = make('button', { type: 'button', className: 'database-x', title: caption }, [window.BrightdeskFrameIcons.createIcon(drawing, 14)]);
        button.setAttribute('aria-label', caption);
        button.addEventListener('click', action);
        return button;
      },
      sheet(headings, rows) {
        const table = frame.printTable(headings, rows);
        table.className = 'database-data-grid database-result';
        return table;
      },
      redraw: () => ui().render(),
      redrawTools: () => renderRibbon(),
      run: () => show(open.kind, open.id, false),
      // Asks every question of a query. Gives back nothing when somebody stops.
      async askAll(thing, before = {}, action = 'Run') {
        const given = {};
        for (const question of query.questions(thing, kit.db())) {
          const answer = await frame.ask(question, before[question] || '', { action });
          if (answer === null) return null;
          given[question] = answer;
        }
        return given;
      },
      // Runs a query that changes records, after asking. Gives back false when it was not done.
      async runChange(thing, given) {
        const answers = given || (await kit.askAll(thing));
        if (!answers) return false;
        const done = query.change(kit.db(), thing, { answers });
        const words = `${done.count.toLocaleString()} ${done.count === 1 ? 'record' : 'records'}`;
        if (!done.count) {
          say('No records fit, so nothing was changed');
          return true;
        }
        const verb = { added: 'adds', deleted: 'deletes', changed: 'changes', made: 'makes a new table with' }[done.words];
        if (!window.confirm(`${thing.name} ${verb} ${words}. Undo takes it back. Go on?`)) return false;
        if (!ui().fits(done.database)) throw new Error('There is not enough space on this computer for this change. Nothing was changed.');
        change(() => done.database);
        say(done.words === 'made' ? `${words} put in a new table` : `${words} ${done.words}`);
        return true;
      },
      macros: () => kit.db().macros || [],
      // One form can be the first thing people see.
      startTick: () =>
        kit.tick('Open this form when the database opens', item().start === true, start =>
          change(db => ({ ...db, forms: db.forms.map(other => ({ ...other, start: start && other.id === open.id })) }))
        ),
      runMacro: id => screens.macros.run(query.find(kit.db(), 'macros', id))
    };
    const screens = {
      queries: window.BrightdeskDatabaseQueryScreen.create(kit),
      forms: window.BrightdeskDatabaseFormScreen.create(kit),
      reports: window.BrightdeskDatabaseReportScreen.create(kit),
      links: window.BrightdeskDatabaseLinks.create(kit),
      macros: window.BrightdeskDatabaseMacroScreen.create(kit, { show: openAny, onShow })
    };

    function openAny(kind, id) {
      if (kind !== 'tables') return show(kind, id);
      close();
      return ui().replace(kit.db(), id);
    }
    function show(kind, id, design = false) {
      open = { kind, id, design };
      leaveDesign();
      // Its own tools are on the Home tab.
      if (kind !== 'links') state.ribbonTab = 'home';
      screens[kind].opened?.();
      ui().render();
      renderRibbon();
    }
    function close() {
      if (!open) return;
      open = null;
      renderRibbon();
    }

    /* ---------- making a new one ---------- */
    function freeName(kind, wanted) {
      const used = new Set((kit.db()[kind] || []).map(other => other.name.toLowerCase()));
      let name = wanted;
      for (let number = 2; used.has(name.toLowerCase()); number += 1) name = `${wanted} ${number}`;
      return name;
    }
    function start(kind, more = {}) {
      const table = ui().current();
      const fields = table.fields.filter(field => !field.system);
      if (kind !== 'queries' && kind !== 'macros' && !more.item?.nav && !fields.length) return say(`Add a field to ${table.name} first`);
      const id = crypto.randomUUID();
      const from = open?.kind === 'queries' ? item() : null;
      const word = { queries: 'query', forms: 'form', reports: 'report', macros: 'macro' }[kind];
      const name = freeName(kind, kind === 'macros' ? 'Macro' : `${kind === 'reports' && from ? from.name : table.name} ${more.word || word}`);
      const first = {
        queries: () => ({
          table: table.id,
          columns: [],
          rules: [],
          match: 'all',
          totals: false,
          top: '',
          ...more.item
        }),
        macros: () => ({ steps: [] }),
        forms: () =>
          more.item || {
            table: table.id,
            title: table.name,
            hidden: [],
            across: 1,
            under: true
          },
        reports: () => ({
          source: from ? `queries:${from.id}` : `tables:${table.id}`,
          title: from ? from.name : table.name,
          group: '',
          totals: {},
          hidden: [],
          details: true,
          ...more.item
        })
      }[kind]();
      if (!change(db => query.keep(db, kind, { name, ...first }, { id }))) return undefined;
      show(kind, id, kind === 'queries' || more.design === true);
      return more.after?.();
    }
    async function rename() {
      const name = await frame.ask('Name', item().name);
      if (name !== null && keepItem({ name })) renderRibbon();
    }
    function copy() {
      const id = crypto.randomUUID();
      const { kind } = open;
      const twin = { ...item(), name: freeName(kind, `${item().name} copy`) };
      if (change(db => query.keep(db, kind, twin, { id }))) show(kind, id, open.design);
    }
    function remove() {
      const { kind, id } = open;
      const { name } = item();
      const used = kind === 'queries' && (kit.db().reports || []).find(report => report.source === `queries:${id}`);
      if (used) return say(`${used.name} uses this query. Delete that report first`);
      const holder = (kit.db().forms || []).find(
        form =>
          form.id !== id &&
          (form.parts?.some(part => part.form === id || part.source === `${kind}:${id}`) || form.nav?.tabs?.some(tab => tab.what === `${kind}:${id}`))
      );
      if (holder) return say(`${holder.name} shows this. Take it out of that form first`);
      const macro = (kit.db().macros || []).find(other => other.steps?.some(step => step.what === id));
      if (macro) return say(`${macro.name} uses this. Change that macro first`);
      if (!window.confirm(`Delete ${name}? Your records stay as they are.`)) return;
      open = null;
      change(db => query.drop(db, kind, id));
      renderRibbon();
    }

    /* ---------- the list at the side ---------- */
    const list = $('database-table-list');
    // Choosing a table goes back to its records.
    list.addEventListener(
      'click',
      event => {
        if (event.target.closest('.database-table-item:not([data-kind])')) close();
      },
      true
    );
    function drawList() {
      if (open) list.querySelectorAll('.active').forEach(other => other.classList.remove('active'));
      for (const [kind, heading, drawing] of SECTIONS) {
        const things = kit.db()[kind] || [];
        if (!things.length) continue;
        list.append(make('div', { className: 'database-sidebar-title', text: heading }));
        for (const thing of things) {
          const button = make('button', { type: 'button', className: 'database-table-item bd-side-item' }, [
            window.BrightdeskFrameIcons.createIcon(drawing, 15),
            make('span', { text: thing.name })
          ]);
          button.dataset.kind = kind;
          button.classList.toggle('active', open?.id === thing.id);
          button.addEventListener('click', () => show(kind, thing.id));
          list.append(button);
        }
      }
    }

    /* ---------- the middle of the window ---------- */
    // Drawing again must not lose the box somebody is in.
    function drawMiddle() {
      const before = document.querySelector('.database-object');
      const caption = before?.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
      const places = [...(before?.querySelectorAll('[data-scroll]') || [])].map(part => [part.scrollLeft, part.scrollTop]);
      before?.remove();
      if (!open) return;
      const panel = make('section', {
        className: `database-object database-${open.kind}-screen`
      });
      panel.classList.toggle('is-design', open.design);
      wrap.hidden = true;
      const nav = wrap.parentElement.querySelector(':scope > .database-nav');
      nav.hidden = true;
      nav.style.display = 'none';
      wrap.after(panel);
      try {
        screens[open.kind].draw(panel);
      } catch (error) {
        panel.append(make('p', { className: 'database-problem', text: error.message }));
      }
      [...panel.querySelectorAll('[data-scroll]')].forEach((part, index) => part.scrollTo(...(places[index] || [0, 0])));
      if (caption) [...panel.querySelectorAll('[aria-label]')].find(part => part.getAttribute('aria-label') === caption)?.focus();
    }
    function arrange() {
      if (open?.id && !item()) {
        open = null;
        queueMicrotask(renderRibbon);
      }
      drawList();
      drawMiddle();
      if (open) $('database-name').textContent = item()?.name || 'Relationships';
    }

    /* ---------- the ribbon while one is open ---------- */
    const { large, group, stack, tool } = frame;
    function ribbon(toolbar) {
      if (open.kind !== 'links' && open.kind !== 'macros') {
        const { design } = open;
        const back = {
          queries: ['table', 'Datasheet view'],
          forms: ['form', 'Form view'],
          reports: ['report', 'Report view']
        }[open.kind];
        large(group(toolbar, 'Views'), design ? back[0] : 'rename', design ? back[1] : 'Design view', () => show(open.kind, open.id, !design));
      }
      if (open.kind === 'links') {
        linkTools(toolbar);
        return;
      }
      screens[open.kind].tools?.(toolbar);
      const own = stack(group(toolbar, 'Organise'));
      tool(own, {
        icon: 'rename',
        caption: 'Rename',
        size: 'small',
        action: () => void rename()
      });
      tool(own, {
        icon: 'duplicate',
        caption: 'Make a copy',
        size: 'small',
        action: copy
      });
      tool(own, {
        icon: 'trash',
        caption: 'Delete',
        size: 'small',
        action: remove
      });
    }
    function createTools(toolbar) {
      for (const [kind, , drawing, caption] of SECTIONS) {
        large(group(toolbar, { queries: 'Queries', forms: 'Forms', reports: 'Reports', macros: 'Macros' }[kind]), drawing, caption, () => start(kind), {
          hint: {
            queries: 'Choose fields and rules to find the records you want',
            forms: 'A page for one record at a time',
            reports: 'Records on paper, in groups with totals',
            macros: 'Steps that are done one after the other'
          }[kind]
        });
        if (kind === 'queries')
          large(
            toolbar.lastElementChild.firstElementChild,
            'grid',
            'Crosstab',
            () => start('queries', { word: 'crosstab', after: () => screens.queries.makeCross() }),
            {
              hint: 'One field down the side, one across the top, and a number where they meet'
            }
          );
        if (kind === 'forms')
          large(
            toolbar.lastElementChild.firstElementChild,
            'board',
            'Navigation',
            () => {
              const tabs = ['forms', 'reports'].flatMap(of =>
                (kit.db()[of] || []).filter(other => !other.nav).map(other => ({ what: `${of}:${other.id}`, caption: '' }))
              );
              start('forms', { word: 'menu', design: true, item: { title: kit.db().name, nav: { side: 'top', tabs: tabs.slice(0, 8) } } });
            },
            { hint: 'Tabs that open your forms, reports and queries in one place' }
          );
        if (kind === 'reports')
          large(
            toolbar.lastElementChild.firstElementChild,
            'grid',
            'Labels',
            () =>
              start('reports', {
                word: 'labels',
                design: true,
                item: {
                  labels: {
                    sheet: 'a4-21',
                    size: 11,
                    text: window.BrightdeskDatabaseLabels.first(
                      ui()
                        .current()
                        .fields.filter(field => !field.system && field.type !== 'attachment')
                        .map(field => ({ caption: field.name }))
                    )
                  }
                }
              }),
            { hint: 'Addresses or names on sheets of sticky labels' }
          );
        if (kind === 'queries')
          large(
            toolbar.lastElementChild.firstElementChild,
            'proofing',
            'SQL',
            () => start('queries', { word: 'SQL query', item: { sql: `SELECT *\nFROM [${ui().current().name}]` } }),
            {
              hint: 'Write a query in SQL'
            }
          );
      }
    }
    function linkTools(toolbar) {
      const links = group(toolbar, 'Relationships');
      large(links, 'groupItems', 'Relationships', () => show('links', null));
      large(links, 'link', 'New link', () => screens.links.add());
    }

    return {
      // Macros that are marked to run when the database opens.
      begin() {
        const first = (kit.db().forms || []).find(form => form.start);
        if (first) show('forms', first.id);
        kit
          .macros()
          .filter(macro => macro.start && macro.steps?.length)
          .forEach(macro => void screens.macros.run(macro));
      },
      // The paper of a sheet of labels, or nothing for everything else.
      labelPaper: () => {
        const labels = open?.kind === 'reports' && item()?.labels;
        return labels ? (window.BrightdeskDatabaseLabels.SHEETS[labels.sheet]?.paper ?? 'A4') : null;
      },
      isOpen: () => open !== null,
      close,
      arrange,
      ribbon,
      createTools,
      linkTools,
      name: () => item()?.name || 'Relationships',
      view: () =>
        open.design
          ? 'Design view'
          : {
              queries: 'Query',
              forms: 'Form view',
              reports: 'Report view',
              macros: 'Macro',
              links: 'Relationships'
            }[open.kind],
      count: () => screens[open.kind].count?.() ?? '',
      // The words and numbers on show, for paper, email and spreadsheet files.
      table: () => screens[open.kind].table?.() || null,
      printed: () => screens[open.kind].printed?.() || null,
      newRecord: () => (open?.kind === 'forms' ? (screens.forms.blank(), true) : false)
    };
  }

  return Object.freeze({ create });
})();
