// Reads the rows of a CSV, Excel or Access file that a person chose. Nothing leaves this computer.
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const LARGEST_FILE = 50 * 1024 * 1024;
const MOST_CELLS = 500_000;
const TOO_LARGE = 'This file is too large. Up to 50 MB and 500,000 cells can be brought in.';

function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Older versions of Excel save CSV files this way.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function parse(text, mark) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let cells = 0;
  const endCell = () => {
    row.push(cell);
    cell = '';
    cells += 1;
    if (cells > MOST_CELLS) throw new Error(TOO_LARGE);
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let at = 0; at < text.length; at += 1) {
    const sign = text[at];
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (sign === '"' && !cell) quoted = true;
    else if (sign === mark) endCell();
    else if (sign === '\n') endRow();
    else if (sign === '\r') {
      if (text[at + 1] !== '\n') endRow();
    } else cell += sign;
  }
  if (cell || row.length) endRow();
  return rows;
}

// The separator is the sign that stands most often in the first line, outside quotes.
function separatorOf(text) {
  const [first = ''] = text.replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n/, 1);
  const count = sign => first.split(sign).length - 1;
  return [',', ';', '\t', '|'].reduce((best, sign) => (count(sign) > count(best) ? sign : best));
}

function plain(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    const words = Number.isNaN(value.getTime()) ? '' : value.toISOString();
    return words.endsWith('T00:00:00.000Z') ? words.slice(0, 10) : words.slice(0, 16).replace('T', ' ');
  }
  if (typeof value !== 'object') return value;
  if (value.error) return '';
  if ('result' in value) return plain(value.result);
  if (value.richText) return value.richText.map(part => part.text).join('');
  return 'text' in value ? plain(value.text) : '';
}

async function readWorkbook(bytes) {
  const ExcelJS = require('exceljs');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  let cells = 0;
  return book.worksheets.map(sheet => {
    const rows = [];
    sheet.eachRow({ includeEmpty: false }, row => {
      cells += row.cellCount;
      if (cells > MOST_CELLS) throw new Error(TOO_LARGE);
      rows.push(Array.from({ length: row.cellCount }, (_, at) => plain(row.getCell(at + 1).value)));
    });
    return { name: sheet.name, rows };
  });
}

const ACCESS_KINDS = {
  boolean: 'checkbox',
  byte: 'number',
  integer: 'number',
  long: 'number',
  bigint: 'number',
  float: 'number',
  double: 'number',
  numeric: 'number',
  currency: 'currency',
  datetime: 'date',
  datetimextended: 'date',
  memo: 'memo',
  text: 'text'
};
// Each table of an Access file becomes a sheet. Pictures and files inside it are left out.
async function readAccess(bytes) {
  const { default: Reader } = await import('mdb-reader');
  let book;
  try {
    book = new Reader(bytes);
  } catch (error) {
    if (/password/i.test(error.message)) throw new Error('This Access file is locked with a password. Take the password off in Access first.');
    throw error;
  }
  let cells = 0;
  return book.getTableNames().flatMap(name => {
    const table = book.getTable(name);
    const columns = table.getColumns().filter(column => Object.hasOwn(ACCESS_KINDS, column.type));
    if (!columns.length || !table.rowCount) return [];
    cells += table.rowCount * columns.length;
    if (cells > MOST_CELLS) throw new Error(TOO_LARGE);
    const kinds = columns.map(column => ACCESS_KINDS[column.type]);
    const read = (value, kind) => {
      const words = plain(typeof value === 'bigint' ? String(value) : value);
      return (kind === 'number' || kind === 'currency') && words !== '' ? Number(words) : words;
    };
    const rows = table.getData({ columns: columns.map(column => column.name) }).map(row => columns.map((column, at) => read(row[column.name], kinds[at])));
    return [{ name, named: true, kinds, rows: [columns.map(column => column.name), ...rows] }];
  });
}

const isFilled = value => String(value).trim() !== '';
// Empty lines go, and every line gets the same number of cells.
function tidy(sheet) {
  const rows = sheet.rows.filter(row => row.some(isFilled));
  const width = rows.reduce((most, row) => Math.max(most, row.findLastIndex(isFilled) + 1), 0);
  return {
    ...sheet,
    rows: rows.map(row => Array.from({ length: width }, (_, at) => row[at] ?? ''))
  };
}

async function readTableFile(filePath) {
  const kind = path.extname(filePath).toLowerCase();
  if (!['.csv', '.tsv', '.txt', '.xlsx', '.xlsm', '.accdb', '.mdb'].includes(kind)) throw new Error('Choose a CSV or Excel (.xlsx) file, or an Access file.');
  if ((await fs.stat(filePath)).size > LARGEST_FILE) throw new Error(TOO_LARGE);
  const bytes = await fs.readFile(filePath);
  const title = path.basename(filePath, path.extname(filePath));
  let sheets;
  if (kind === '.accdb' || kind === '.mdb') {
    try {
      sheets = await readAccess(bytes);
    } catch (error) {
      if (error.message === TOO_LARGE || /password/.test(error.message)) throw error;
      throw new Error('This Access file could not be read. It may be damaged.');
    }
  } else if (kind.startsWith('.xls')) {
    try {
      sheets = await readWorkbook(bytes);
    } catch (error) {
      if (error.message === TOO_LARGE) throw error;
      throw new Error('This Excel file could not be read. It may be damaged or locked with a password.');
    }
  } else {
    const text = decode(bytes).replace(/^\uFEFF/, '');
    sheets = [
      {
        name: title,
        rows: parse(text, kind === '.tsv' ? '\t' : separatorOf(text))
      }
    ];
  }
  sheets = sheets.map(tidy).filter(sheet => sheet.rows.length);
  if (!sheets.length) throw new Error('There is nothing in this file to bring in.');
  return { title, sheets };
}

module.exports = { readTableFile };
