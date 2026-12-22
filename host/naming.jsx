/*
    naming.jsx  -  what a localised comp is called.

    The brief says <comp>_<MARKET>. In use the market code is wanted at
    the front, where a project panel sorted by name groups a market
    together, so the scheme is a setting: prefix or suffix. It is stored
    per project, because it is a fact about the comps in that project,
    not a preference of the person.

    This was six hand-built strings in four files - localise made the
    names, content, export and check looked them up, and each spelled the
    rule out again. One of them was already parsing a name with
    lastIndexOf("_"). So: one module, and nobody else builds a name.

    A master comp often carries a prefix of its own ("MASTER_BlackFriday",
    "MSTR_"), which the market prefix should replace rather than join, so
    the scheme carries what to strip.

    ES3 only.
*/

var PGName = (function () {

    var SEP = "_";

    /* The scheme for this project. Unset means a project that has never
       been asked: one with markets already localised was localised by a
       build that only ever wrote suffixes, so that is what its comps are
       called; one with no markets yet gets the current default. Nothing
       is written to the store to say so - the answer is read from what
       the project holds, so it stays right if the markets go. */
    function scheme(data) {
        if (data && data.naming && data.naming.place) {
            return {
                place: data.naming.place,
                strip: data.naming.strip || "",
                set: true
            };
        }
        var localised = data && data.markets && data.markets.length;
        return { place: localised ? "suffix" : "prefix", strip: "", set: false };
    }

    /* "BlackFriday_16x9" + SE -> "SE_BlackFriday_16x9", or
       "MASTER_BlackFriday_16x9" + SE -> "SE_BlackFriday_16x9" where the
       scheme strips "MASTER_". */
    function nameFor(base, market, how) {
        var stem = strip(base, how);
        return how.place === "suffix" ? stem + SEP + market : market + SEP + stem;
    }

    /* The master's own prefix, taken off before the market's goes on.
       Matched without case, and only at the start: a comp called
       "MASTERPIECE" is not a prefixed "PIECE". */
    function strip(base, how) {
        var text = String(base);
        var what = String(how && how.strip ? how.strip : "");
        if (!what.length) {
            return text;
        }
        if (text.length <= what.length) {
            return text;
        }
        if (text.substring(0, what.length).toLowerCase() !== what.toLowerCase()) {
            return text;
        }
        return text.substring(what.length);
    }

    /* Whether a name is this market's copy of this base comp, under
       either scheme. Used when the scheme changes, to find the comps
       that were made under the old one. */
    function isFor(name, base, market, how) {
        return String(name) === nameFor(base, market, how);
    }

    /* Every market code that could be at the end or the front of a name,
       for pruning stored keys. Deliberately dumb: it asks about one
       market at a time rather than trying to read a code out of a name,
       because a comp called "Summer_SE_16x9" would make a parser guess. */
    function carries(name, market, how) {
        var text = String(name);
        var tail = SEP + market;
        var head = market + SEP;
        if (how.place === "suffix") {
            return text.length > tail.length &&
                text.substring(text.length - tail.length) === tail;
        }
        return text.length > head.length && text.substring(0, head.length) === head;
    }

    /* What the scheme would call three of the project's comps, so a
       person can see the answer before choosing it. */
    function preview(names, market, how) {
        var out = [];
        var i;
        for (i = 0; i < names.length && i < 3; i++) {
            out.push({ from: names[i], to: nameFor(names[i], market, how) });
        }
        return out;
    }

    /* Words that mark a comp as the one the others are made from. The
       shared prefix alone is not enough to go on: output comps of one
       campaign nearly always share its name, and offering to strip
       "BlackFriday_" off BlackFriday_16x9 would leave SE_16x9. So a
       prefix is only suggested when it says master rather than when it
       merely repeats. */
    var MASTERISH = ["master", "mstr", "mst", "source", "src", "original",
                     "orig", "template", "tmpl", "main", "base", "en", "eng"];

    function looksMasterish(word) {
        var w = String(word).toLowerCase();
        var i;
        for (i = 0; i < MASTERISH.length; i++) {
            if (MASTERISH[i] === w) {
                return true;
            }
        }
        return false;
    }

    /* The longest prefix, up to and including a separator, that every one
       of these names starts with, when it is one of those words:
       "MASTER_" from MASTER_A and MASTER_B. Offered to the person rather
       than asked of them, because a project that has one usually has it
       on everything. */
    function commonPrefix(names) {
        if (!names || names.length < 2) {
            return "";
        }
        var shared = String(names[0]);
        var i, j, a, b, n;

        for (i = 1; i < names.length; i++) {
            a = shared;
            b = String(names[i]);
            n = 0;
            while (n < a.length && n < b.length && a.charAt(n) === b.charAt(n)) {
                n++;
            }
            shared = a.substring(0, n);
            if (!shared.length) {
                return "";
            }
        }

        /* only up to the last separator: "BlackFriday_16x9" and
           "BlackFriday_9x16" share "BlackFriday_" and not "BlackFriday_1" */
        var at = shared.lastIndexOf(SEP);
        if (at < 1) {
            return "";
        }
        shared = shared.substring(0, at + 1);
        /* and never the whole name */
        if (shared.length >= String(names[0]).length) {
            return "";
        }

        /* Only the words at the front that say master, not the whole
           shared run: MASTER_BlackFriday_16x9 and MASTER_BlackFriday_9x16
           share "MASTER_BlackFriday_", and taking all of it off would
           leave SE_16x9 with the campaign gone. */
        var words = shared.substring(0, shared.length - 1).split(SEP);
        var keep = 0;
        while (keep < words.length && looksMasterish(words[keep])) {
            keep++;
        }
        return keep === 0 ? "" : words.slice(0, keep).join(SEP) + SEP;
    }

    return {
        separator: SEP,
        scheme: scheme,
        nameFor: nameFor,
        strip: strip,
        isFor: isFor,
        carries: carries,
        preview: preview,
        commonPrefix: commonPrefix
    };
})();
