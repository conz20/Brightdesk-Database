// Works out what is in each column of a file, and turns its words into numbers, dates and ticks.
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BrightdeskTableImport = api;
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";

  const YES = new Set(["yes", "true", "y"]);
  const NO = new Set(["no", "false", "n"]);
  const MONEY =
    /^\(?-?\s*(?:[A-Z]{0,3}\s?[$€£¥₹]|[A-Z]{3}\s)\s*-?[\d,]*\.?\d+\)?$/;
  const wordsOf = (value) => String(value ?? "").trim();

  function number(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const text = wordsOf(value);
    if (
      !/^-?(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d+)?$/.test(text) ||
      !/\d/.test(text)
    )
      return null;
    return Number(text.replaceAll(",", ""));
  }
  function money(value) {
    const plain = number(value);
    if (plain !== null) return plain;
    const text = wordsOf(value);
    if (!MONEY.test(text)) return null;
    const amount = number(text.replace(/[^\d.,]/g, ""));
    if (amount === null) return null;
    return /[-(]/.test(text) ? -amount : amount;
  }
  function day(year, month, date) {
    const words = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
    const real = new Date(`${words}T00:00:00.000Z`);
    return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(words)
      ? words
      : null;
  }
  function date(value, order = "dmy") {
    const text = wordsOf(value);
    const iso =
      /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$/.exec(
        text,
      );
    if (iso) return day(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const short = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
    if (!short) return null;
    const [first, second] = [Number(short[1]), Number(short[2])];
    return order === "mdy"
      ? day(Number(short[3]), first, second)
      : day(Number(short[3]), second, first);
  }
  function tick(value) {
    if (typeof value === "boolean") return value;
    const text = wordsOf(value).toLowerCase();
    if (YES.has(text)) return true;
    return NO.has(text) ? false : null;
  }
  const email = (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wordsOf(value)) ? wordsOf(value) : null;
  function address(value) {
    try {
      return ["http:", "https:"].includes(new URL(wordsOf(value)).protocol)
        ? wordsOf(value)
        : null;
    } catch {
      return null;
    }
  }
  const READ = {
    number,
    currency: money,
    date,
    checkbox: tick,
    email,
    url: address,
  };

  // Gives null for an empty value, and also for one that does not suit the kind of column.
  function convert(value, { type, order } = {}) {
    if (wordsOf(value) === "") return null;
    if (READ[type]) return READ[type](value, order);
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return String(value).trim();
  }

  function guess(values, order = "dmy") {
    const filled = values.filter((value) => wordsOf(value) !== "");
    if (!filled.length) return { type: "text" };
    const all = (type, way) =>
      filled.every((value) => convert(value, { type, order: way }) !== null);
    if (all("checkbox")) return { type: "checkbox" };
    const isCode = filled.some((value) => /^0\d/.test(wordsOf(value)));
    if (!isCode && all("number")) return { type: "number" };
    if (!isCode && all("currency")) return { type: "currency" };
    for (const way of [order, order === "dmy" ? "mdy" : "dmy"])
      if (all("date", way)) return { type: "date", order: way };
    if (all("email")) return { type: "email" };
    if (all("url")) return { type: "url" };
    return {
      type: filled.some(
        (value) => wordsOf(value).length > 255 || wordsOf(value).includes("\n"),
      )
        ? "memo"
        : "text",
    };
  }

  // Gives each column a name of its own and a kind.
  function plan(rows, { names = true, order = "dmy" } = {}) {
    const records = names ? rows.slice(1) : rows;
    const taken = new Set();
    const columns = (rows[0] || []).map((heading, at) => {
      const wanted =
        (names && wordsOf(heading).replace(/\s+/g, " ").slice(0, 60)) ||
        `Column ${at + 1}`;
      let name = wanted;
      for (let copy = 2; taken.has(name.toLowerCase()); copy += 1)
        name = `${wanted} ${copy}`;
      taken.add(name.toLowerCase());
      const values = records.map((row) => row[at]);
      return { name, ...guess(values, order) };
    });
    return { columns, records };
  }

  // The first line can only hold names when it is all words and no two are the same.
  function hasNames(rows) {
    const isName = (value) =>
      wordsOf(value) !== "" &&
      typeof value !== "boolean" &&
      number(value) === null &&
      date(value) === null;
    return (
      rows.length > 1 &&
      rows[0].every(isName) &&
      new Set(rows[0].map((value) => wordsOf(value).toLowerCase())).size ===
        rows[0].length
    );
  }

  return Object.freeze({ convert, guess, plan, hasNames });
});
