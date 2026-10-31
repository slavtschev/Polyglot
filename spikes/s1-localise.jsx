/*
    Spike 1  -  Can we copy a comp, and any precomp holding a connected
                layer, per market, and relink so each market comp uses
                its own copies?

    Pass if: 10 markets x the output comp are created, no two markets
    share a precomp, and the master is untouched.

    Destructive, so it runs inside one undo group and undoes itself
    afterwards. Nothing is left in the project.
*/

PG.add(1, "Copy a comp and its precomps per market, and relink", function (ctx) {

    var MARKETS = ["SE", "DK", "NO", "FI", "DE", "AT", "NL", "ES", "FR", "IT"];

    var master = PG.firstCompWithNestedComp();
    if (!master) {
        return {
            skip: "No comp in this project contains a precomp. Open a test project whose output comp nests at least one precomp."
        };
    }

    var before = {
        numItems: app.project.numItems,
        masterName: master.name,
        masterTree: treeOf(master),
        masterSources: sourcesOf(master)
    };

    ctx.log("master: '" + master.name + "' with " + before.masterTree.precomps.length +
        " precomp(s) in its tree, " + before.masterTree.depth + " level(s) deep.");

    var made = { comps: [], perMarket: {} };
    var failures = [];

    PG.undo("Polyglot spike 1: localise " + MARKETS.length + " markets", function () {
        var i, marketComp;
        for (i = 0; i < MARKETS.length; i++) {
            try {
                marketComp = localise(master, MARKETS[i], made);
                made.perMarket[MARKETS[i]] = {
                    comp: marketComp.name,
                    precomps: treeOf(marketComp).precomps
                };
            } catch (e) {
                failures.push(MARKETS[i] + ": " + String(e.message || e));
            }
        }
    });

    var afterItems = app.project.numItems;

    /* --- did anybody share a precomp? --- */
    var shared = findSharing(made.perMarket);
    var masterStillClean = sameSources(before.masterSources, sourcesOf(master)) &&
        master.name === before.masterName;

    var expectedComps = MARKETS.length * (1 + before.masterTree.precomps.length);
    var gotComps = made.comps.length;

    ctx.log("created " + gotComps + " comp(s); expected " + expectedComps +
        " (" + MARKETS.length + " markets x 1 output + " + before.masterTree.precomps.length + " precomps).");
    ctx.log("items in the project went from " + before.numItems + " to " + afterItems + ".");
    ctx.log(shared.length === 0
        ? "no precomp is shared between two markets."
        : "SHARED precomps found: " + shared.join("; "));
    ctx.log(masterStillClean
        ? "master is untouched: same name, same layer sources."
        : "MASTER CHANGED - this would corrupt the template.");

    /* --- put the project back ---
       Checked, not assumed: an undo that silently does nothing would
       leave 30 comps behind and poison every spike that runs after. */
    var undo = PG.undoOnce();
    var restored = undo.ok && app.project.numItems === before.numItems;
    ctx.log(restored
        ? "undone; the project is back to " + app.project.numItems + " items."
        : "UNDO DID NOT RESTORE: " + before.numItems + " items before, " +
          app.project.numItems + " after." + (undo.error ? " " + undo.error : ""));

    var pass = failures.length === 0 &&
        shared.length === 0 &&
        masterStillClean &&
        gotComps === expectedComps &&
        restored;

    return {
        pass: pass,
        learned: pass
            ? gotComps + " comps for " + MARKETS.length + " markets, no shared precomps, master untouched."
            : "Problems: " + (failures.length ? failures.length + " market(s) threw. " : "") +
              (shared.length ? "precomps shared between markets. " : "") +
              (!masterStillClean ? "master was modified. " : "") +
              (gotComps !== expectedComps ? "made " + gotComps + " comps, expected " + expectedComps + ". " : "") +
              (!restored ? "the undo did not put the project back." : ""),
        detail: {
            master: before.masterName,
            markets: MARKETS,
            expectedComps: expectedComps,
            gotComps: gotComps,
            shared: shared,
            masterUntouched: masterStillClean,
            failures: failures,
            itemsBefore: before.numItems,
            itemsAfter: afterItems,
            itemsAfterUndo: app.project.numItems,
            undoRestored: restored
        }
    };


    /* ---------------- the thing being tested ---------------- */

    /* One market: copy the output comp, then copy every precomp in its
       tree and point the copied layers at the copies. Depth-first, so a
       precomp inside a precomp is handled too. */
    function localise(sourceComp, market, made) {
        var copy = sourceComp.duplicate();
        copy.name = sourceComp.name + "_" + market;
        made.comps.push(copy.name);
        relink(copy, market, made, 0);
        return copy;
    }

    function relink(comp, market, made, depth) {
        if (depth > 8) {
            throw new Error("precomps nested more than 8 deep");
        }
        var i, lay, nested, nestedCopy;
        for (i = 1; i <= comp.numLayers; i++) {
            lay = comp.layer(i);
            if (!lay.source || !(lay.source instanceof CompItem)) {
                continue;
            }
            nested = lay.source;
            nestedCopy = nested.duplicate();
            nestedCopy.name = nested.name + "_" + market;
            made.comps.push(nestedCopy.name);
            lay.replaceSource(nestedCopy, false);
            relink(nestedCopy, market, made, depth + 1);
        }
    }


    /* ---------------- inspection ---------------- */

    function treeOf(comp) {
        var seen = {};
        var precomps = [];
        var maxDepth = 0;

        function walk(c, depth) {
            if (depth > maxDepth) {
                maxDepth = depth;
            }
            var i, lay;
            for (i = 1; i <= c.numLayers; i++) {
                lay = c.layer(i);
                if (lay.source && lay.source instanceof CompItem) {
                    if (!seen[lay.source.id]) {
                        seen[lay.source.id] = true;
                        precomps.push(lay.source.name + "#" + lay.source.id);
                    }
                    walk(lay.source, depth + 1);
                }
            }
        }
        walk(comp, 0);
        return { precomps: precomps, depth: maxDepth };
    }

    /* Layer name -> source id, so we can prove the master's layers still
       point where they did. */
    function sourcesOf(comp) {
        var map = [];
        var i, lay;
        for (i = 1; i <= comp.numLayers; i++) {
            lay = comp.layer(i);
            map.push(lay.name + "=" + (lay.source ? lay.source.id : "none"));
        }
        return map.join(",");
    }

    function sameSources(a, b) {
        return a === b;
    }

    /* Two markets sharing a precomp is the failure this spike exists to
       catch: one market's edit would show up in another's comp. */
    function findSharing(perMarket) {
        var owner = {};
        var clashes = [];
        var m, i, list, key;
        for (m in perMarket) {
            if (!perMarket.hasOwnProperty(m)) {
                continue;
            }
            list = perMarket[m].precomps;
            for (i = 0; i < list.length; i++) {
                key = list[i];
                if (owner[key] && owner[key] !== m) {
                    clashes.push(key + " used by both " + owner[key] + " and " + m);
                } else {
                    owner[key] = m;
                }
            }
        }
        return clashes;
    }

});
