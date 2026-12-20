'use strict';

// The desktop side of Brightdesk Database: database files, the password, and the files of linked tables.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const LARGEST = 200 * 1024 * 1024;
const KIND = 'bddb';
const FILES = [{ name: 'Brightdesk database', extensions: [KIND] }];
const TABLES = [
  {
    name: 'CSV, Excel, Access and Brightdesk database files',
    extensions: ['csv', 'tsv', 'txt', 'xlsx', 'xlsm', 'accdb', 'mdb', KIND]
  }
];

// The file is complete before it takes the place of an older one.
async function writeWhole(file, text) {
  const part = `${file}.${randomUUID()}.part`;
  try {
    await fs.writeFile(part, text, 'utf8');
    await fs.rename(part, file);
  } catch (error) {
    await fs.rm(part, { force: true });
    throw error;
  }
}

function connectDatabaseDesktop({ electron, isMain, getWindow, vault, readTable = file => require('./table-file').readTableFile(file) }) {
  const { app, dialog, ipcMain } = electron;
  const handle = (name, action) =>
    ipcMain.handle(name, async (event, ...values) => {
      if (!isMain(event)) throw new Error('Invalid sender.');
      return action(...values);
    });

  /* ---------- database files ---------- */
  handle('database:file:save', async (text, name) => {
    if (typeof text !== 'string' || text.length > LARGEST) throw new Error('This database is too large for one file. Up to 200 MB can be saved.');
    const clean = String(name || 'Database')
      .replace(/[<>:"/\\|?*\p{Cc}]+/gu, ' ')
      .trim()
      .slice(0, 120);
    const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
      defaultPath: `${clean || 'Database'}.${KIND}`,
      filters: FILES
    });
    if (canceled || !filePath) return { canceled: true };
    const file = filePath.toLowerCase().endsWith(`.${KIND}`) ? filePath : `${filePath}.${KIND}`;
    await writeWhole(file, text);
    return { canceled: false, name: path.basename(file) };
  });
  handle('database:file:open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
      properties: ['openFile'],
      filters: FILES
    });
    if (canceled || !filePaths[0]) return null;
    if ((await fs.stat(filePaths[0])).size > LARGEST) throw new Error('This file is too large. Up to 200 MB can be opened.');
    return {
      name: path.basename(filePaths[0], path.extname(filePaths[0])),
      text: await fs.readFile(filePaths[0], 'utf8')
    };
  });

  /* ---------- the password ---------- */
  handle('database:vault:protect', password => vault.protect(password));
  handle('database:vault:unlock', (locked, password) => vault.unlock(locked, password));
  handle('database:vault:change', (protection, password) => vault.changePassword(protection, password));
  handle('database:vault:lock', protection => vault.lock(protection));
  handle('database:vault:seal-file', (protection, bytes) => vault.sealBytes(protection, Buffer.from(bytes)));
  handle('database:vault:open-file', bytes => vault.openBytes(Buffer.from(bytes)));
  // Saving happens at once, so this one answers at once too.
  ipcMain.on('database:vault:seal', (event, protection, text) => {
    try {
      if (!isMain(event)) throw new Error('Invalid sender.');
      event.returnValue = { locked: vault.seal(protection, text) };
    } catch (error) {
      event.returnValue = { problem: error.message };
    }
  });
  app.on('will-quit', () => vault.lockAll());

  /* ---------- linked tables ---------- */
  // Only files that somebody chose in the window of this computer can be read again.
  const list = () => path.join(app.getPath('userData'), 'linked-files.json');
  async function chosen() {
    try {
      const { files } = JSON.parse(await fs.readFile(list(), 'utf8'));
      return Array.isArray(files) ? files.filter(file => typeof file === 'string') : [];
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('The list of linked files could not be read. Files have to be chosen again.', error);
      return [];
    }
  }
  handle('database:link:choose', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
      properties: ['openFile'],
      filters: TABLES
    });
    if (canceled || !filePaths[0]) return null;
    const file = path.resolve(filePaths[0]);
    const found = await readTable(file);
    const before = (await chosen()).filter(other => other !== file);
    await writeWhole(list(), JSON.stringify({ files: [...before, file].slice(-200) }));
    return { path: file, ...found };
  });
  handle('database:link:read', async file => {
    if (!(await chosen()).includes(file)) throw new Error('Choose the file of this table again on this computer.');
    try {
      await fs.access(file);
    } catch {
      throw new Error(`${path.basename(file)} is not where it was. Put it back, or choose the file again.`);
    }
    return readTable(file);
  });
}

module.exports = { connectDatabaseDesktop };
