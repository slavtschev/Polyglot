/*
    markets.js  -  the list of markets, in one place.

    Two sources, one list. config/markets.json is static config shipped
    with the extension, read straight from the extension folder (the
    manifest allows a panel to read its own files). Markets a project
    adds for itself live in the project's store, because the config file
    belongs to the extension: reinstalling Polyglot would take a custom
    market with it, where the store travels inside the .aep.

    It is a module because the name of a market was being answered in two
    places - Localise read the catalogue, Content had a hard-coded table
    of twenty - and the two had already drifted. A custom market would
    have made that three.
*/

const Markets = (() => {

  let catalogue = null;        /* {markets, groups} from the config file */
  let custom = [];             /* [{code, name}] from the project */
  let loading = null;

  /* Called once by the shell, before the first paint. */
  function ready() {
    if (!loading) loading = Promise.all([readConfig(), readCustom()]);
    return loading;
  }

  async function readConfig() {
    if (catalogue) return catalogue;
    try {
      const response = await fetch("config/markets.json");
      if (!response.ok) return null;
      catalogue = await response.json();
      return catalogue;
    } catch (e) {
      return null;
    }
  }

  async function readCustom() {
    const answer = await Bridge.call("getCustomMarkets");
    custom = (answer.ok && answer.data.markets) ? answer.data.markets : [];
    return custom;
  }

  /* Whether the config file could be read at all. Without it the panel
     has no markets to offer and says so rather than showing an empty
     list that looks like a project with no markets. */
  function loaded() {
    return !!catalogue;
  }

  /* The catalogue first, then the project's own, each marked. */
  function all() {
    const base = catalogue ? catalogue.markets : [];
    return base.concat(custom.map((c) => ({ code: c.code, name: c.name, english: c.name, own: true })));
  }

  function groups() {
    return catalogue ? catalogue.groups : {};
  }

  function find(code) {
    return all().find((m) => m.code === code) || null;
  }

  function nameOf(code) {
    const m = find(code);
    return m ? m.name : code;
  }

  /* Code, endonym and English name all match, so "Swedish", "Svenska"
     and "SE" each find Sweden. */
  function matches(m, query) {
    const q = String(query || "").toLowerCase();
    if (!q) return true;
    return m.code.toLowerCase().includes(q) ||
      String(m.name).toLowerCase().includes(q) ||
      String(m.english || "").toLowerCase().includes(q);
  }

  /* Why a code cannot be used, or null. The host checks the shape too -
     it is the one that has to put the code in a comp name - but saying
     it here means saying it as the person types. */
  function whyNot(code, name) {
    const c = String(code || "").trim();
    if (!c) return "A market needs a code.";
    if (!/^[A-Za-z0-9_-]{1,12}$/.test(c)) {
      return "A code becomes part of a comp name, so it can only hold letters, numbers, - and _, up to 12.";
    }
    if (!String(name || "").trim()) return "A market needs a name.";
    const clash = all().find((m) => m.code.toLowerCase() === c.toLowerCase());
    if (clash) return `${clash.code} is already here — ${clash.name}.`;
    return null;
  }

  async function add(code, name) {
    const answer = await Bridge.call("addCustomMarket", {
      code: String(code).trim(),
      name: String(name).trim()
    });
    if (answer.ok) custom = answer.data.markets;
    return answer;
  }

  async function forget(code) {
    const answer = await Bridge.call("forgetCustomMarket", { code });
    if (answer.ok) custom = answer.data.markets;
    return answer;
  }

  function isOwn(code) {
    return custom.some((m) => m.code === code);
  }

  return { ready, loaded, all, groups, find, nameOf, matches, whyNot, add, forget, isOwn };
})();
