// Whole databases in the window: new ones and templates, database files, the password, compact and repair, and linked tables.
window.BrightdeskDatabaseFilesWindow = (() => {
  'use strict';

  const STORE = 'brightdesk-database-documents';
  const plain = error => error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');

  function create({ frame, ui, opened, showTable }) {
    const { make, dialog, showMessage } = frame;
    const care = window.BrightdeskDatabaseCare;
    const files = window.BrightdeskDatabaseFiles;
    const service = window.BrightdeskDatabaseService;
    const query = window.BrightdeskDatabaseQuery;
    const templates = window.BrightdeskDatabaseTemplates;
    const linked = window.BrightdeskDatabaseLinked;
    const shelf = window.BrightdeskDocumentShelf.createShelf({
      store: window.BrightdeskDocumentShelf.openStore(STORE)
    });
    const desktop = window.brightdesk;
    const many = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

    const tell = (title, words) =>
      dialog({
        title,
        content: [].concat(words).map(text => make('p', { text }))
      });
    const said = async action => {
      try {
        return await action();
      } catch (error) {
        console.error('This could not be done.', error);
        tell('That did not work', [plain(error), 'Your database is unchanged.']);
        return undefined;
      }
    };
    const isBlank = database =>
      !database.protection &&
      database.tables.every(table => !table.rows.length && table.fields.every(field => field.system)) &&
      !['queries', 'forms', 'reports', 'macros'].some(kind => database[kind]?.length);

    /* ---------- the password ---------- */
    function passwordBoxes(captions) {
      return captions.map(caption => {
        const box = make('input', { type: 'password', autocomplete: 'off' });
        box.setAttribute('aria-label', caption);
        return { box, label: make('label', {}, [caption, box]) };
      });
    }
    // Asks for the password of a locked database. Answers its text, or null when somebody stops.
    function askToOpen(locked, { title = 'This database has a password', canStop = true, other = null } = {}) {
      return new Promise(resolve => {
        const [{ box, label }] = passwordBoxes(['Password']);
        const problem = make('p', { className: 'bd-problem' });
        problem.setAttribute('role', 'alert');
        let answer = null;
        let busy = false;
        const open = async () => {
          if (busy) return;
          busy = true;
          problem.textContent = 'Opening…';
          try {
            answer = await desktop.unlockDatabase(locked, box.value);
            window_.close();
          } catch (error) {
            problem.textContent = plain(error);
            box.select();
            box.focus();
          }
          busy = false;
        };
        const window_ = dialog({
          title,
          content: [label, problem],
          action: 'Open',
          onAction: () => {
            void open();
            return '';
          }
        });
        window_.classList.add('database-password');
        if (!canStop) {
          window_.addEventListener('cancel', event => event.preventDefault());
          window_.querySelector('.bd-dialog-buttons button:not(.is-main)').remove();
        }
        if (other) {
          const button = make('button', {
            type: 'button',
            text: other.caption
          });
          button.addEventListener('click', () => {
            answer = other.answer;
            window_.close();
          });
          window_.querySelector('.bd-dialog-buttons').prepend(button);
        }
        window_.addEventListener('close', () => resolve(answer));
        box.focus();
      });
    }
    const textNow = () => ui().stored();
    async function saveChange(next) {
      ui().restore(JSON.stringify(next));
      frame.changed();
      if (!frame.save()) throw new Error('The database could not be saved.');
      frame.forget();
    }
    function setPassword() {
      const database = ui().database();
      const has = Boolean(database.protection);
      const [one, two] = passwordBoxes([has ? 'New password' : 'Password', 'The same password again']);
      const problem = make('p', { className: 'bd-problem' });
      problem.setAttribute('role', 'alert');
      let busy = false;
      const keep = async () => {
        if (busy) return;
        busy = true;
        problem.textContent = 'One moment…';
        try {
          const protection = has ? await desktop.changeDatabasePassword(database.protection, one.box.value) : await desktop.protectDatabase(one.box.value);
          const { body, ...rest } = protection;
          // The database is locked first. Its files follow, and can be read either way.
          await saveChange({ ...ui().database(), protection: rest });
          // An older damaged copy would still be readable.
          localStorage.removeItem('brightdesk-database-v1-damaged');
          if (!has) await files.convert(service.filesIn(ui().database()), rest);
          box.close();
          showMessage(has ? 'The password is changed' : 'This database now has a password');
        } catch (error) {
          problem.textContent = plain(error);
        }
        busy = false;
      };
      const box = dialog({
        title: has ? 'Change the password' : 'Set a password for this database',
        content: [
          one.label,
          two.label,
          make('p', {
            className: 'database-rules-help',
            text: 'The records and their files are locked with this password on this computer and in database files you save. Nobody can open them without it, and it cannot be looked up, so keep it somewhere safe.'
          }),
          problem
        ],
        action: has ? 'Change the password' : 'Set the password',
        onAction: () => {
          if (one.box.value.length < 4) return 'Use at least 4 signs. A few words together are easy to remember and hard to guess.';
          if (one.box.value !== two.box.value) return 'The two passwords are not the same.';
          void keep();
          return '';
        }
      });
      one.box.focus();
    }
    async function removePassword() {
      const { protection } = ui().database();
      if (!window.confirm('Take the password away? Anybody who uses this computer can then open this database.')) return;
      await said(async () => {
        await files.convert(service.filesIn(ui().database()), null);
        const { protection: gone, ...rest } = ui().database();
        await saveChange(rest);
        await desktop.lockDatabase(protection);
        showMessage('The password is taken away');
      });
    }
    // Shows the password window over an empty database until the right one is given.
    async function unlockWaiting() {
      const { locked } = ui().waiting();
      const answer = await askToOpen(locked, {
        canStop: false,
        other: { caption: 'Start another database', answer: 'other' }
      });
      if (answer === 'other') {
        await shelf.add('Locked database', textNow());
        ui().arrived(service.createDatabase({ name: 'My database' }));
        frame.changed();
      } else ui().arrived(JSON.parse(answer));
      frame.forget();
      frame.markStored();
    }
    async function lockNow() {
      if (!frame.save()) return;
      const { protection } = ui().database();
      ui().hide();
      frame.forget();
      await desktop.lockDatabase(protection);
      await unlockWaiting();
      opened();
    }

    /* ---------- another database in place of this one ---------- */
    async function putAside() {
      const now = ui().database();
      if (!isBlank(now)) await shelf.add(now.name, textNow());
    }
    async function show(database) {
      ui().arrived(database);
      frame.changed();
      frame.forget();
      opened();
    }
    const change = make_ =>
      said(async () => {
        if (!(await frame.finishWork())) return;
        const next = await make_();
        if (!next) return;
        if (!ui().fits(next)) throw new Error('This database does not fit in the space Brightdesk Database has on this computer.');
        await putAside();
        await show(next);
      });
    const blank = () => change(() => service.createDatabase({ name: 'My database' }));
    // Text from the shelf or a file. A locked one asks for its password first.
    async function read(text) {
      const content = care.unpack(text);
      if (!content.locked) return content;
      const answer = await askToOpen(content.locked);
      if (answer === null) return null;
      const inside = JSON.parse(answer);
      return care.isDatabase(inside) ? { database: inside, files: [] } : { files: [], ...inside };
    }
    function chooseTemplate() {
      let chosen = null;
      const tick = make('input', { type: 'checkbox', checked: true });
      const box = dialog({
        title: 'Start with a ready-made database',
        content: [
          make(
            'div',
            { className: 'database-templates' },
            templates.TEMPLATES.map(({ id, name, about }) => {
              const tile = make('button', { type: 'button' }, [
                window.BrightdeskTemplateGallery.small(id),
                make('b', { text: name }),
                make('span', { text: about })
              ]);
              tile.addEventListener('click', () => {
                chosen = id;
                box.close();
              });
              return tile;
            })
          ),
          make('p', {
            className: 'database-rules-help',
            text: 'Tables, forms, queries and reports are ready. The database you have open now stays under Recent.'
          }),
          make('label', { className: 'database-templates-tick' }, [tick, 'With a few example records'])
        ]
      });
      box.classList.add('database-wide');
      box.addEventListener('close', () => chosen && void change(() => templates.build(chosen, { service, query, withExamples: tick.checked })));
    }

    /* ---------- database files ---------- */
    async function saveFile() {
      await said(async () => {
        const database = ui().database();
        const { protection, ...rest } = database;
        const inside = { database: rest, files: await files.pack(database) };
        let text;
        if (protection) {
          const sealed = desktop.sealDatabase(protection, JSON.stringify({ ...inside, database }));
          if (sealed.problem) throw new Error(sealed.problem);
          text = care.pack({ locked: sealed.locked });
        } else text = care.pack(inside);
        const answer = await desktop.saveDatabaseFile(text, database.name);
        if (!answer.canceled) showMessage(`Saved as ${answer.name}`);
      });
    }
    // choose() gives the file, when it was chosen somewhere else than in the Open window.
    const openFile = choose =>
      change(async () => {
        const file = await (typeof choose === 'function' ? choose : desktop.openDatabaseFile)();
        if (!file) return null;
        const content = await read(file.text);
        if (!content) return null;
        const { database, found } = care.repair(content.database);
        const next = await files.unpack(database, content.files);
        if (found.length) queueMicrotask(() => tell('This database was mended while it was opened', found.slice(0, 12)));
        return next;
      });

    /* ---------- compact and repair ---------- */
    function compact() {
      const before = ui().database();
      const size = database => JSON.stringify(database).length;
      const { database, found } = care.repair(before);
      const [was, is] = [size(before), size(database)];
      const kb = count => `${Math.max(1, Math.round(count / 1024)).toLocaleString()} KB`;
      dialog({
        title: 'Compact and repair',
        content: [
          make('p', {
            text: found.length ? 'This is what was found:' : 'Nothing is broken in this database.'
          }),
          ...(found.length
            ? [
                make(
                  'ul',
                  { className: 'database-found' },
                  found.slice(0, 40).map(text => make('li', { text }))
                )
              ]
            : []),
          make('p', {
            text: kb(was) !== kb(is) ? `The records use ${kb(was)}, and ${kb(is)} afterwards.` : `The records use ${kb(was)}.`
          }),
          make('p', {
            className: 'database-rules-help',
            text: 'Files that no record uses any more are taken out as well. Undo brings the records back as they were.'
          })
        ],
        action: found.length ? 'Repair' : 'Compact',
        onAction: () => {
          ui().change(() => database);
          void said(async () => {
            const gone = await tidy();
            showMessage(`${found.length ? 'The database is mended' : 'The database is in order'}${gone ? `, and ${many(gone, 'unused file')} taken out` : ''}`);
          });
        }
      });
    }
    // Files are only let go when no database on this computer uses them.
    async function tidy() {
      const used = new Set(service.filesIn(ui().database()));
      for (const { id } of await shelf.list()) for (const file of care.usedFiles(await shelf.read(id))) used.add(file);
      return files.tidy([...used]);
    }
    // Says what happened when the saved database was found damaged.
    function tellDamage() {
      const damage = ui().damage();
      if (!damage) return;
      const box = dialog({
        title: 'The saved database was damaged',
        content: [
          make('p', {
            text: damage.records
              ? `${many(damage.records, 'record')} could be saved. Please look through your tables, queries, forms and reports, because the last ones may be missing.`
              : 'No records could be read from it, so an empty database was opened.'
          }),
          ...damage.found.slice(0, 10).map(text => make('p', { text })),
          make('p', {
            className: 'database-rules-help',
            text: 'The damaged copy is kept on this computer until the next time this happens.'
          })
        ],
        action: 'Save the damaged copy as a file',
        onAction: () => void said(() => desktop.saveDatabaseFile(damage.text, 'Damaged database'))
      });
      box.querySelector('.bd-dialog-buttons button').textContent = 'Close';
    }

    /* ---------- linked tables ---------- */
    async function linkFile() {
      const file = await said(() => desktop.chooseLinkedFile());
      if (!file) return;
      const reader = window.BrightdeskTableImport;
      const dayFirst = new Intl.DateTimeFormat().formatToParts(new Date()).find(part => part.type === 'month' || part.type === 'day').type === 'day';
      const sheet = make(
        'select',
        { className: 'bd-select' },
        file.sheets.map((item, at) =>
          make('option', {
            value: String(at),
            text: `${item.name} (${many(Math.max(0, item.rows.length - 1), 'record')})`
          })
        )
      );
      sheet.setAttribute('aria-label', 'Table or sheet');
      const name = make('input', { type: 'text', maxLength: 100 });
      name.setAttribute('aria-label', 'Name of the table');
      const names = make('input', { type: 'checkbox' });
      const start = () => {
        const item = file.sheets[Number(sheet.value)];
        name.value = item.named || file.sheets.length > 1 ? item.name : file.title;
        names.checked = item.named || reader.hasNames(item.rows);
        names.disabled = item.named === true;
      };
      sheet.addEventListener('change', start);
      start();
      dialog({
        title: 'Link to a file',
        content: [
          make('p', {
            text: `The records stay in ${file.path.split(/[\\/]/).at(-1)}. Database reads them each time it opens, and when you choose Refresh. Change them in the file itself.`
          }),
          ...(file.sheets.length > 1 ? [make('label', {}, ['Table or sheet', sheet])] : []),
          make('label', {}, ['Name of the table', name]),
          make('label', { className: 'database-bulk-tick' }, [names, 'The first line holds the names of the columns'])
        ],
        action: 'Link',
        onAction: () => {
          try {
            const made = linked.link(service, ui().database(), {
              name: name.value,
              path: file.path,
              sheet: file.sheets[Number(sheet.value)],
              names: names.checked,
              order: dayFirst ? 'dmy' : 'mdy'
            });
            if (!ui().fits(made.database)) return 'These records do not fit in the space Brightdesk Database has on this computer.';
            showTable(() => ui().replace(made.database, made.tableId));
            showMessage(`Linked to ${made.name}`);
            return undefined;
          } catch (error) {
            return error.message;
          }
        }
      });
    }
    const linkedTables = () =>
      ui()
        .database()
        .tables.filter(table => table.linked);
    async function refresh(tables = linkedTables(), { quiet = false } = {}) {
      const problems = [];
      const news = [];
      for (const { id, name, linked: from } of tables)
        try {
          const file = await desktop.readLinkedFile(from.path);
          const done = linked.refresh(service, ui().database(), id, file.sheets);
          if (!ui().fits(done.database)) throw new Error('There is not enough space on this computer for the new records.');
          ui().change(() => done.database);
          if (done.added.length) news.push(`${name} has ${done.added.length === 1 ? 'a new field' : 'new fields'}: ${done.added.join(', ')}.`);
          if (done.missing.length) news.push(`${name}: ${done.missing.join(', ')} ${done.missing.length === 1 ? 'is' : 'are'} no longer in the file.`);
        } catch (error) {
          problems.push(`${name}: ${plain(error)} The records from last time are shown.`);
        }
      if (problems.length && quiet) showMessage(problems.length === 1 ? problems[0] : `${problems.length} linked tables could not be read again`);
      else if (problems.length || news.length)
        tell(problems.length ? 'Some tables could not be read again' : 'The linked tables are up to date', [...problems, ...news]);
      else if (!quiet) showMessage(`${many(tables.length, 'linked table')} read again`);
    }
    async function relink(table) {
      const file = await said(() => desktop.chooseLinkedFile());
      if (!file) return;
      ui().change((_, db) => ({
        ...db,
        tables: db.tables.map(other =>
          other.id === table.id
            ? {
                ...other,
                linked: {
                  ...other.linked,
                  path: file.path,
                  file: file.path.split(/[\\/]/).at(-1)
                }
              }
            : other
        )
      }));
      await refresh([
        ui()
          .database()
          .tables.find(other => other.id === table.id)
      ]);
    }
    function manageLinks() {
      const tables = linkedTables();
      if (!tables.length) return void showMessage('No table is linked to a file yet');
      const box = dialog({
        title: 'Linked tables',
        content: tables.map(table => {
          const again = make('button', {
            type: 'button',
            text: 'Choose the file again'
          });
          const free = make('button', {
            type: 'button',
            text: 'Keep the records here'
          });
          free.title = 'Lets go of the file, so the records can be changed here';
          again.addEventListener('click', () => {
            box.close();
            void relink(table);
          });
          free.addEventListener('click', () => {
            box.close();
            ui().change((_, db) => linked.unlink(db, table.id));
            showMessage(`${table.name} is an ordinary table now`);
          });
          return make('div', { className: 'database-link-line' }, [
            make('div', {}, [
              make('b', { text: table.name }),
              make('small', {
                text: `${table.linked.path} · read ${new Date(table.linked.readAt).toLocaleString()}`
              })
            ]),
            make('span', {}, [again, free])
          ]);
        })
      });
      box.classList.add('database-wide');
    }

    async function rename() {
      const name = await frame.ask('Name of this database', ui().database().name);
      if (name?.trim()) ui().change((_, db) => ({ ...db, name: name.trim().slice(0, 120) }));
    }

    return {
      shelf,
      blank,
      chooseTemplate,
      saveFile,
      openFile,
      setPassword,
      removePassword,
      lockNow,
      unlockWaiting,
      compact,
      tidy,
      tellDamage,
      linkFile,
      refresh,
      manageLinks,
      rename,
      hasLinks: () => linkedTables().length > 0,
      // The ready-made databases on the New page.
      ready: {
        items: templates.items,
        build: (id, { examples }) => templates.build(id, { service, query, withExamples: examples }),
        examples: 'With a few example records',
        note: 'The picture shows what opens. You can change everything, and delete the examples when you no longer need them.',
        shape: '3 / 2',
        width: 250,
        first: 4
      },
      // What the File area needs to keep several databases.
      documents: {
        store: STORE,
        caption: 'Blank database',
        name: () => ui().database().name,
        read: textNow,
        isBlank: () => isBlank(ui().database()),
        blank: async () => show(service.createDatabase({ name: 'My database' })),
        restore: async text => {
          const content = await read(text);
          if (!content) throw new Error('No password was given.');
          await show(care.repair(content.database).database);
        },
        open: openFile
      },
      facts: () => {
        const database = ui().database();
        const records = database.tables.reduce((sum, table) => sum + table.rows.length, 0);
        return [
          ['Database', database.name],
          ['Holds', `${many(database.tables.length, 'table')}, ${many(records, 'record')}`],
          ['Size', `${Math.max(1, Math.round(JSON.stringify(database).length / 1024)).toLocaleString()} KB of about 4,700 KB`],
          ['Password', database.protection ? 'Yes' : 'No']
        ];
      }
    };
  }

  return Object.freeze({ create });
})();
