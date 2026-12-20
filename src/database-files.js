// Files that are attached to records. They stay on this computer, next to the database.
window.BrightdeskDatabaseFiles = (() => {
  'use strict';

  const STORE = 'files';
  const MEGABYTE = 1024 * 1024;
  const MOST = 25;
  let opening = null;

  function open() {
    opening ||= new Promise((resolve, reject) => {
      const request = indexedDB.open('brightdesk-database-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        opening = null;
        reject(request.error);
      };
    });
    return opening;
  }
  async function work(mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const step = db.transaction(STORE, mode);
      const request = action(step.objectStore(STORE));
      step.oncomplete = () => resolve(request.result);
      step.onerror = step.onabort = () => reject(step.error || new Error('The file could not be kept on this device.'));
    });
  }
  // With a password the files are locked too. Files can be read either way, so nothing is lost in between.
  async function put(id, file, protection) {
    if (!protection) return work('readwrite', store => store.put(file, id));
    const sealed = await window.brightdesk.sealDatabaseFile(protection, new Uint8Array(await file.arrayBuffer()));
    return work('readwrite', store => store.put({ sealed, type: file.type }, id));
  }
  async function get(id) {
    const found = await work('readonly', store => store.get(id));
    return found?.sealed ? new Blob([await window.brightdesk.openDatabaseFileBytes(found.sealed)], { type: found.type }) : found;
  }
  // Locks or unlocks the files of a database after its password is set or taken away.
  async function convert(ids, protection) {
    for (const id of ids) {
      const file = await get(id);
      if (file) await put(id, file, protection);
    }
  }
  const asText = file =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  const MOST_IN_FILE = 100;
  // The files of a database as text, for a database file.
  async function pack(database) {
    const ids = [...new Set(window.BrightdeskDatabaseService.filesIn(database))];
    const packed = [];
    let size = 0;
    for (const id of ids) {
      const file = await get(id);
      if (!file) continue;
      size += file.size;
      if (size > MOST_IN_FILE * MEGABYTE)
        throw new Error(`The files in this database are larger than ${MOST_IN_FILE} MB together, so they do not fit in one database file.`);
      packed.push({ id, type: file.type, data: file.size ? await asText(file) : '' });
    }
    return packed;
  }
  // Puts the files of a database file on this computer. They get new numbers, so they never take the place of others.
  async function unpack(database, packed) {
    if (!packed.length) return database;
    const numbers = new Map();
    for (const { id, type, data } of packed) {
      const next = crypto.randomUUID();
      const bytes = Uint8Array.from(atob(data), sign => sign.charCodeAt(0));
      await put(next, new Blob([bytes], { type }), database.protection);
      numbers.set(id, next);
    }
    const isFiles = value => Array.isArray(value) && value.some(file => numbers.has(file?.id));
    const moved = value => value.map(file => ({ ...file, id: numbers.get(file.id) ?? file.id }));
    return {
      ...database,
      tables: database.tables.map(table => ({
        ...table,
        rows: table.rows.map(row => ({
          ...row,
          values: Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, isFiles(value) ? moved(value) : value]))
        }))
      }))
    };
  }
  async function keep(file) {
    if (file.size > MOST * MEGABYTE) throw new Error(`${file.name} is larger than ${MOST} MB.`);
    const id = crypto.randomUUID();
    await put(id, file, window.BrightdeskDatabaseUI.database().protection);
    return { id, name: file.name, size: file.size, type: file.type };
  }
  async function save({ id, name }) {
    const file = await get(id);
    if (!file) throw new Error(`${name} is no longer on this device.`);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  // Lets go of files that no record uses any more. It runs when the program opens, so Undo can still bring them back until then.
  async function tidy(used) {
    const wanted = new Set(used);
    const ids = await work('readonly', store => store.getAllKeys());
    const unused = ids.filter(id => !wanted.has(id));
    for (const id of unused) await work('readwrite', store => store.delete(id));
    return unused.length;
  }
  const sizeOf = bytes =>
    bytes < MEGABYTE ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MEGABYTE).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;

  // The box in a record: it says how many files there are, and opens them. It has a value and tells of changes, like any other box.
  function control(field, value) {
    const frame = window.BrightdeskFrame;
    const { make, icon } = frame;
    const button = make('button', {
      type: 'button',
      className: 'database-files'
    });
    let files = Array.isArray(value) ? value : [];
    Object.defineProperty(button, 'value', { get: () => files });
    const draw = () => {
      button.replaceChildren(icon('attach', 15), files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'}` : 'Add');
      button.title = files.map(file => file.name).join('\n') || 'Attach files';
    };
    button.addEventListener('click', event => {
      event.preventDefault();
      let now = files;
      const list = make('div', { className: 'database-file-list' });
      const drawList = () =>
        list.replaceChildren(
          ...(now.length
            ? now.map(file => {
                const name = make(
                  'button',
                  {
                    type: 'button',
                    className: 'database-file',
                    title: `Save ${file.name}`
                  },
                  [icon('page', 15), make('span', { text: file.name }), make('small', { text: sizeOf(file.size) })]
                );
                name.addEventListener('click', () => save(file).catch(error => frame.showMessage(error.message)));
                const out = make(
                  'button',
                  {
                    type: 'button',
                    className: 'database-x',
                    title: `Take out ${file.name}`
                  },
                  [icon('close', 14)]
                );
                out.setAttribute('aria-label', `Take out ${file.name}`);
                out.addEventListener('click', () => {
                  now = now.filter(other => other !== file);
                  drawList();
                });
                return make('div', {}, [name, out]);
              })
            : [make('p', { text: 'No files yet.' })])
        );
      const problem = make('p', { className: 'bd-problem' });
      problem.setAttribute('role', 'alert');
      const box = make('input', { type: 'file', multiple: true });
      box.setAttribute('aria-label', 'Attach files');
      box.addEventListener('change', async () => {
        problem.textContent = '';
        for (const file of [...box.files]) {
          try {
            now = [...now, await keep(file)];
          } catch (error) {
            problem.textContent = error.message;
          }
        }
        box.value = '';
        drawList();
      });
      drawList();
      frame.dialog({
        title: field.name,
        content: [
          list,
          box,
          problem,
          make('small', {
            text: `Choose a name to save that file somewhere. Up to ${MOST} MB each. Files stay on this device.`
          })
        ],
        action: 'OK',
        onAction: () => {
          if (now === files) return;
          files = now;
          draw();
          button.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    });
    draw();
    return button;
  }

  return Object.freeze({ convert, pack, unpack, keep, save, tidy, control });
})();
