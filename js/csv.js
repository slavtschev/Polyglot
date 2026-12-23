/*
    csv.js  -  the words as a sheet, out and back in.

    Translations usually come from someone who works in a spreadsheet, so
    the sheet is laid out the way they read one: a line per variable, the
    master's words first, then a column per market.

        Variable,Master,SE,DK
        title,Black Friday Deals,Black Friday-deals,Black Friday-tilbud

    Reading is more forgiving than writing. Excel in most of Europe
    separates with a semicolon, a copied range with tabs, and some people
    turn the sheet on its side; all of those are taken. An empty cell is
    "not translated yet" and never wipes words that are there.

    Nothing here touches After Effects, and tools/test-csv.mjs covers it.
*/

const Csv = (() => {

  /* ---------- text to rows and back ---------- */

  /* Quotes hold separators, line breaks and doubled quotes. */
  function parse(text) {
    const src = String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const by = separatorOf(src);
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) {
        if (c !== "\"") cell += c;
        else if (src[i + 1] === "\"") { cell += c; i++; }
        else quoted = false;
      } else if (c === "\"" && cell === "") quoted = true;
      else if (c === by) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
  }

  /* Whichever the first line has most of, outside its quotes. */
  function separatorOf(src) {
    let quoted = false;
    const n = { ",": 0, ";": 0, "\t": 0 };
    for (const c of src) {
      if (c === "\"") quoted = !quoted;
      else if (c === "\n" && !quoted) break;
      else if (!quoted && c in n) n[c]++;
    }
    return Object.keys(n).reduce((a, b) => (n[b] > n[a] ? b : a));
  }

  function write(rows) {
    const cell = (c) => (/[",;\t\n\r]|^\s|\s$/.test(c) ? `"${c.replace(/"/g, "\"\"")}"` : c);
    /* the mark at the front is what makes Excel read å and ö */
    return `\uFEFF${rows.map((r) => r.map((c) => cell(String(c === null || c === undefined ? "" : c))).join(",")).join("\r\n")}\r\n`;
  }

  /* The bytes of a file as text. Excel still saves plain "CSV" in the
     computer's own alphabet, and that is worth saying, since a guess
     can be wrong about å. */
  function decode(bytes) {
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return { text: new TextDecoder("utf-16le").decode(bytes), sure: true };
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return { text: new TextDecoder("utf-16be").decode(bytes), sure: true };
    try {
      return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), sure: true };
    } catch (e) {
      return { text: new TextDecoder("windows-1252").decode(bytes), sure: false };
    }
  }

  /* ---------- the table to rows ---------- */

  const words = (table) => table.variables.filter((v) => v.type === "Text").map((v) => v.name);
  const cellIn = (row, name) => row.cells.find((c) => c.variable === name) || {};

  function fromTable(table) {
    return [["Variable", "Master", ...table.rows.map((r) => r.market)],
      ...words(table).map((name) => [name, cellIn(table.master, name).text || "",
        ...table.rows.map((r) => cellIn(r, name).text || "")])];
  }

  /* ---------- rows to what would change ----------

     changes   what is different from what is there, to be applied
     same      how many cells hold what is there already
     empty     how many have nothing in them
     markets, variables   names in the sheet this project does not have */
  function compare(rows, table, nameOf = (m) => m) {
    const key = (s) => String(s || "").trim().toLowerCase();
    const vars = new Map(words(table).map((v) => [key(v), v]));
    const markets = new Map();
    for (const r of table.rows) markets.set(key(nameOf(r.market)), r.market);
    for (const r of table.rows) markets.set(key(r.market), r.market);

    const out = { changes: [], same: 0, empty: 0, markets: [], variables: [] };
    if (!rows.length) return { ...out, error: "There is nothing in this file." };

    let grid = rows;
    const hits = (cells, map) => cells.slice(1).filter((c) => map.has(key(c))).length;
    /* on its side: the variables along the top, a line per market */
    if (hits(grid[0], vars) > hits(grid[0], markets)) {
      const wide = Math.max(...grid.map((r) => r.length));
      grid = Array.from({ length: wide }, (_, i) => grid.map((r) => r[i] || ""));
    }
    if (!hits(grid[0], markets)) {
      return { ...out, error: "No market in this project was found in the first line. It should read: Variable, Master, then a market code over each column." };
    }

    const heads = grid[0].map((h, i) => {
      if (!i || !key(h) || key(h) === "master") return null;
      const market = markets.get(key(h));
      if (!market) out.markets.push(String(h).trim());
      return market || null;
    });
    const found = new Map();
    for (const line of grid.slice(1)) {
      const name = vars.get(key(line[0]));
      if (!name) { if (key(line[0])) out.variables.push(String(line[0]).trim()); continue; }
      heads.forEach((market, i) => {
        if (!market) return;
        const text = String(line[i] || "").replace(/\s+$/, "");
        if (!text.trim()) { out.empty++; return; }
        found.set(`${market}\u0000${name}`, { market, variable: name, text });
      });
    }
    /* a name that is there twice: the last one is what is meant */
    for (const f of found.values()) {
      const now = cellIn(table.rows.find((r) => r.market === f.market), f.variable).text || "";
      /* After Effects breaks a line with a return, a sheet with a line
         feed: the same words either way */
      if (now.replace(/\r\n?/g, "\n").replace(/\s+$/, "") === f.text) out.same++; else out.changes.push(f);
    }
    if (!found.size && !out.empty) out.error = "None of this project's text variables are in the first column.";
    return out;
  }

  return { parse, write, decode, fromTable, compare };
})();
