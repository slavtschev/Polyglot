/*
    assets.jsx  -  swapping what chosen comps use, before or without
    localising them.

    The person says which comps they are working on. Everything here is
    about the layers in those comps, and in the pre-comps inside them.
    The item a layer showed is left in the project untouched, and the
    layer is pointed at another one.

    A pre-comp that comps outside the choice use as well is copied first
    and the copy is changed, or the swap would show in comps nobody
    chose. swapPlan says which ones before anything happens.

    What a layer showed first is kept with its design, in the store's
    `placed`, so it can go back.

    ES3 only.
*/

(function () {

    var LOCALISED = "Localised";
    var MAX_DEPTH = 12;

    function round(n) {
        return Math.round(n * 100) / 100;
    }

    function isComp(item) {
        return !!item && item instanceof CompItem;
    }

    /* a solid and a placeholder have no file, so nothing to swap */
    function isAsset(item) {
        return isComp(item) || (!!item && item instanceof FootageItem && !!item.file);
    }

    function inMarket(item) {
        return PGContent.folderPathOf(item).split("/")[0] === LOCALISED;
    }

    function usersOf(item) {
        try {
            return item.usedIn || [];
        } catch (e) {
            return [];
        }
    }

    function compsOf(ids) {
        var out = [];
        var i, item;
        for (i = 0; i < ids.length; i++) {
            item = PGContent.itemById(Number(ids[i]));
            if (isComp(item)) {
                out.push(item);
            }
        }
        return out;
    }

    /* A market's version of a comp, when it has been localised. The
       markets' comps are found in one walk of the project and kept for
       the length of a call: a walk for each comp in each market is
       hundreds of them, and every step crosses into After Effects. */
    var theirs = null;

    function readMarkets() {
        var proj = app.project;
        var i, item, parts;
        theirs = {};
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (!isComp(item)) {
                continue;
            }
            parts = PGContent.folderPathOf(item).split("/");
            if (parts[0] === LOCALISED && parts.length > 1) {
                theirs[parts[1] + "/" + item.name] = item;
            }
        }
    }

    function versionOf(comp, market, data) {
        return PGGet(theirs, market + "/" + PGName.nameFor(comp.name, market, PGName.scheme(data))) || null;
    }

    /* A layer whose variable was given something in Content is that
       market's own choice, and a swap leaves it alone. */
    function isTheirs(layer, market, data) {
        var name = market ? PGMarks.parse(layer.comment) : null;
        return !!name && !!PGGet(PGGet(data.content, market) || {}, name);
    }

    /* Every layer with something swappable in it, down through the
       pre-comps, each pre-comp once: fn(layer, the comp it is in). */
    function walk(comp, fn, seen, depth) {
        var i, layer;
        if (depth > MAX_DEPTH || PGHas(seen, String(comp.id))) {
            return;
        }
        seen[String(comp.id)] = true;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (!layer.source || !isAsset(layer.source)) {
                continue;
            }
            fn(layer, comp);
            if (isComp(layer.source)) {
                walk(layer.source, fn, seen, depth + 1);
            }
        }
    }

    /* The record of a layer that was swapped, while what it had is still
       there to go back to. In a market's comp a record without a base is
       a file given in Content, not a swap. */
    function swapOf(layer, home, market, data) {
        var known = PGContent.knownOf(layer, home, market, market ? PGMarks.parse(layer.comment) : null, data);
        if (!known || (market && !known.base) || known.was.source === layer.source.id ||
                !PGContent.itemById(known.was.source)) {
            return null;
        }
        return known;
    }

    /* ---------- what the chosen comps use ---------- */

    PGHost.register("assetsIn", function (args) {
        var roots = compsOf((args && args.comps) ? args.comps : []);
        var data = PGStore.read();
        var live = PGLocalised.markets();
        var list = [];
        var known = {};
        var i, m, version;

        readMarkets();
        for (i = 0; i < roots.length; i++) {
            walk(roots[i], noting(roots[i]), {}, 0);
        }
        for (m = 0; m < live.length; m++) {
            for (i = 0; i < roots.length; i++) {
                version = versionOf(roots[i], live[m], data);
                if (version) {
                    walk(version, reaching(live[m]), {}, 0);
                }
            }
        }
        return PGHost.ok({
            project: app.project.file ? app.project.file.fsName : null,
            comps: named(roots),
            localised: live,
            assets: list
        });

        function noting(root) {
            return function (layer, home) {
                var item = layer.source;
                var id = String(item.id);
                var from = swapOf(layer, home, null, data);
                var a;
                if (!PGHas(known, id)) {
                    a = {
                        id: item.id,
                        name: item.name,
                        whole: isComp(item),
                        path: isComp(item) ? null : item.file.fsName,
                        folder: PGContent.folderPathOf(item),
                        width: item.width || 0,
                        height: item.height || 0,
                        missing: !isComp(item) && item.footageMissing === true,
                        comps: [],
                        markets: [],
                        was: [],
                        swapped: []
                    };
                    known[id] = a;
                    list.push(a);
                }
                a = known[id];
                add(a.comps, root.id);
                if (from) {
                    add(a.was, PGContent.itemById(from.was.source).name);
                    add(a.swapped, root.id);
                }
            };
        }

        function reaching(market) {
            return function (layer) {
                var id = String(layer.source.id);
                if (PGHas(known, id) && !isTheirs(layer, market, data)) {
                    add(known[id].markets, market);
                }
            };
        }
    });

    function add(list, value) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] === value) {
                return;
            }
        }
        list.push(value);
    }

    function named(comps) {
        var out = [];
        var i;
        for (i = 0; i < comps.length; i++) {
            out.push({ id: comps[i].id, name: comps[i].name, width: comps[i].width, height: comps[i].height });
        }
        return out;
    }

    /* ---------- pre-comps others use as well ---------- */

    function idsOf(comps) {
        var out = {};
        var i;
        for (i = 0; i < comps.length; i++) {
            out[String(comps[i].id)] = true;
        }
        return out;
    }

    /* Whether everything that uses this comp is being changed too. */
    function isPrivate(comp, chosen, seen) {
        var id = String(comp.id);
        var users, i;
        if (PGHas(chosen, id)) {
            return true;
        }
        if (PGHas(seen, id)) {
            return seen[id];
        }
        users = usersOf(comp);
        seen[id] = users.length > 0;
        for (i = 0; i < users.length && seen[id]; i++) {
            seen[id] = isPrivate(users[i], chosen, seen);
        }
        return seen[id];
    }

    /* The comps a swap goes into: the chosen, and the markets' versions
       of them when those are to follow. */
    function reachOf(roots, markets, data) {
        var out = [];
        var i, m, version;
        for (i = 0; i < roots.length; i++) {
            out.push({ comp: roots[i], market: null });
        }
        for (m = 0; m < markets.length; m++) {
            for (i = 0; i < roots.length; i++) {
                version = versionOf(roots[i], markets[m], data);
                if (version) {
                    out.push({ comp: version, market: markets[m] });
                }
            }
        }
        return out;
    }

    function justComps(reach) {
        var out = [];
        var i;
        for (i = 0; i < reach.length; i++) {
            out.push(reach[i].comp);
        }
        return out;
    }

    /* The markets that would follow: those showing this very item. */
    function marketsShowing(item, roots, data) {
        var live = PGLocalised.markets();
        var out = [];
        var m, i, version;
        for (m = 0; m < live.length; m++) {
            for (i = 0; i < roots.length; i++) {
                version = versionOf(roots[i], live[m], data);
                if (version) {
                    walk(version, look(live[m]), {}, 0);
                }
            }
        }
        return out;

        function look(market) {
            return function (layer) {
                if (layer.source.id === item.id && !isTheirs(layer, market, data)) {
                    add(out, market);
                }
            };
        }
    }

    /* The comps an item ends up in, chosen or not: the outputs, and
       whatever nothing else uses. A market's follow their master. */
    function endsUpIn(item, data) {
        var outputs = {};
        var seen = {};
        var out = [];
        var i;
        for (i = 0; i < data.outputs.length; i++) {
            outputs[String(data.outputs[i].id)] = true;
        }
        climb(item);
        return out;

        function climb(what) {
            var users = usersOf(what);
            var k;
            if (isComp(what) && what.id !== item.id && (!users.length || PGHas(outputs, String(what.id)))) {
                out.push({ id: what.id, name: what.name });
            }
            for (k = 0; k < users.length; k++) {
                if (!PGHas(seen, String(users[k].id)) && !inMarket(users[k])) {
                    seen[String(users[k].id)] = true;
                    climb(users[k]);
                }
            }
        }
    }

    /* {id, comps, markets} -> the pre-comps that would be copied, with
       which comps go on using the one that is there, and every comp the
       item is used in. */
    PGHost.register("swapPlan", function (args) {
        var item = PGContent.itemById(Number(args.id));
        var data = PGStore.read();
        var roots = compsOf(args.comps || []);
        var reach, chosen, copies, i;

        if (!isAsset(item)) {
            return PGHost.fail("That is not in this project any more.");
        }
        readMarkets();
        reach = reachOf(roots, args.markets ? marketsShowing(item, roots, data) : [], data);
        chosen = idsOf(justComps(reach));
        copies = [];
        for (i = 0; i < reach.length; i++) {
            walk(reach[i].comp, look, {}, 0);
        }
        return PGHost.ok({ copies: copies, usedIn: endsUpIn(item, data) });

        function look(layer) {
            var comp = layer.source;
            var users, k, others;
            if (!isComp(comp) || comp.id === item.id || !shows(comp, item)) {
                return;
            }
            if (isPrivate(comp, chosen, {})) {
                return;
            }
            for (k = 0; k < copies.length; k++) {
                if (copies[k].id === comp.id) {
                    return;
                }
            }
            users = usersOf(comp);
            others = [];
            for (k = 0; k < users.length; k++) {
                if (!isPrivate(users[k], chosen, {})) {
                    others.push(users[k].name);
                }
            }
            copies.push({ id: comp.id, name: comp.name, others: others });
        }
    });

    /* Whether an item is on a layer of this comp or anywhere inside. */
    function shows(comp, item) {
        var found = false;
        walk(comp, function (layer) {
            found = found || layer.source.id === item.id;
        }, {}, 0);
        return found;
    }

    /* ---------- the swap ---------- */

    /* {swaps: [{id, to | path | back, comps, markets}]}, all in one undo
       step. Everything is checked before anything is touched. */
    PGHost.register("swapAssets", function (args) {
        var asked = (args && args.swaps) ? args.swaps : [];
        var jobs = [];
        var i, s, item, next, roots, stop;

        if (!asked.length) {
            return PGHost.fail("There is nothing to swap.");
        }
        readMarkets();
        for (i = 0; i < asked.length; i++) {
            s = asked[i];
            item = PGContent.itemById(Number(s.id));
            next = s.to ? PGContent.itemById(Number(s.to)) : null;
            roots = compsOf(s.comps || []);
            if (!isAsset(item)) {
                return PGHost.fail("Something you chose to swap is not in this project any more. Refresh and choose again.");
            }
            if (!roots.length) {
                return PGHost.fail("Choose at least one comp to swap '" + item.name + "' in.");
            }
            if (!s.back) {
                if (s.to && (!isAsset(next) || isComp(next) !== isComp(item))) {
                    return PGHost.fail("What '" + item.name + "' should become is not in this project any more.");
                }
                if (!s.to && !s.path) {
                    return PGHost.fail("Nothing was chosen for '" + item.name + "'.");
                }
                if (s.path && isComp(item)) {
                    return PGHost.fail("'" + item.name + "' is a pre-comp, so it takes a comp and not a file.");
                }
                if (s.path && !new File(String(s.path)).exists) {
                    return PGHost.fail("There is no file at " + s.path + ".");
                }
                if (next && next.id === item.id) {
                    return PGHost.fail("'" + item.name + "' is already what is there.");
                }
                if (next && !isComp(next) && !next.width !== !item.width) {
                    return PGHost.fail("'" + item.name + "' and '" + next.name + "' cannot stand in for each other: one is sound and the other is a picture.");
                }
                if (isComp(next)) {
                    if (inMarket(next)) {
                        return PGHost.fail("'" + next.name + "' was made for one market. Choose the comp it was made from.");
                    }
                    stop = holderIn(next, item, roots);
                    if (stop) {
                        return PGHost.fail(stop.id === next.id
                            ? "'" + next.name + "' is where '" + item.name + "' is, so it cannot take its place."
                            : "'" + next.name + "' has '" + stop.name + "' inside it, which is where it would go.");
                    }
                }
            }
            jobs.push({ asked: s, item: item, next: next, roots: roots });
        }

        return PGHost.undoGroup("Polyglot: swap assets", function () {
            var settled = {};       /* layers this step has dealt with */
            var copied = [];
            var done = [];
            var k;
            for (k = 0; k < jobs.length; k++) {
                done.push(run(jobs[k], settled, copied));
            }
            return PGHost.ok({ done: done, copies: copied });
        });
    });

    /* The first comp the new one would go into that is already inside
       the new one. */
    function holderIn(next, item, roots) {
        var found = null;
        var i;
        for (i = 0; i < roots.length; i++) {
            walk(roots[i], look, {}, 0);
        }
        return found;

        function look(layer, home) {
            if (!found && layer.source.id === item.id && PGPrecomps.holds(next, home.id)) {
                found = home;
            }
        }
    }

    PGContent.blockedFor = function (next, itemId, compIds) {
        var item = PGContent.itemById(Number(itemId));
        return !!item && !!holderIn(next, item, compsOf(compIds));
    };

    function run(job, settled, copied) {
        var data = PGStore.read();
        var back = !!job.asked.back;
        var item = job.item;
        var next = back ? null : (job.next || bringIn(String(job.asked.path), item));
        /* a market swapped along with the master goes back with it */
        var markets = (back || job.asked.markets) ? marketsShowing(item, job.roots, data) : [];
        var reach = reachOf(job.roots, markets, data);
        var chosen = idsOf(justComps(reach));
        var copies = {};
        var visited = {};
        var names = [];
        var said = { placed: {}, words: 0, touched: 0, enlarged: [], animated: [], fitted: 0, scaled: [], copied: [] };
        var out = {
            id: item.id, name: item.name, whole: isComp(item), back: back,
            to: next ? { id: next.id, name: next.name } : null,
            layers: 0, comps: [], markets: back ? [] : markets,
            resized: null, shortBy: 0, enlarged: [], animated: [], fitted: 0,
            originals: [],
            lost: (next && isComp(next)) ? marksOnlyIn(item, next, data) : []
        };
        var fills = [];
        var i;

        /* Markets first when going back: one made after the swap is known
           by its master's layer, while that still shows the same. */
        if (back) {
            reach.reverse();
        }
        for (i = 0; i < reach.length; i++) {
            into(reach[i].comp, reach[i].market, 0);
            if (!reach[i].market) {
                out.comps.push(reach[i].comp.name);
            }
        }
        PGStore.update(function (d) {
            PGContent.notePlaced(d, said.placed);
        });
        for (i = 0; i < fills.length; i++) {
            PGPrecomps.fill(fills[i].market, fills[i].comp, fills[i].made, said, 0);
        }
        for (i = 0; i < names.length; i++) {
            copied.push(names[i]);
        }
        return out;

        function into(comp, market, depth) {
            var k, layer, inner;
            if (depth > MAX_DEPTH || PGHas(visited, String(comp.id))) {
                return;
            }
            visited[String(comp.id)] = true;
            for (k = 1; k <= comp.numLayers; k++) {
                layer = comp.layer(k);
                if (!layer.source) {
                    continue;
                }
                if (layer.source.id === item.id) {
                    if (!PGHas(settled, PGContent.keyOf(layer, comp)) && !isTheirs(layer, market, data)) {
                        change(layer, comp, market);
                    }
                    continue;
                }
                inner = layer.source;
                if (!isComp(inner) || !(back ? hasSwap(inner, market) : shows(inner, item))) {
                    continue;
                }
                if (PGHas(copies, String(inner.id))) {
                    layer.replaceSource(copies[String(inner.id)], false);
                } else if (!isPrivate(inner, chosen, {})) {
                    layer.replaceSource(copyOf(inner), false);
                }
                into(layer.source, market, depth + 1);
            }
        }

        /* Something in here to put back. The same item can also be there
           by design, and that is no reason to copy a pre-comp. */
        function hasSwap(comp, market) {
            var found = false;
            walk(comp, function (layer, home) {
                found = found || (layer.source.id === item.id && !!swapOf(layer, home, market, data));
            }, {}, 0);
            return found;
        }

        /* Its own version of a pre-comp others use. What is known about
           each layer goes with it. */
        function copyOf(comp) {
            var copy = comp.duplicate();
            copy.name = swapName(comp.name, null);
            copy.parentFolder = comp.parentFolder;
            copies[String(comp.id)] = copy;
            chosen[String(copy.id)] = true;
            names.push({ name: comp.name, copy: copy.name });
            PGStore.update(function (d) {
                var k, was, now, v, own;
                PGContent.notePlaced(d, said.placed);
                for (k = 1; k <= comp.numLayers; k++) {
                    was = PGContent.keyOf(comp.layer(k), comp);
                    now = PGContent.keyOf(copy.layer(k), copy);
                    if (PGHas(settled, was)) {
                        settled[now] = true;
                    }
                    if (PGHas(d.placed, was)) {
                        d.placed[now] = d.placed[was];
                    }
                    for (v in d.settings) {
                        own = PGHas(d.settings, v) ? d.settings[v].perLayer : null;
                        if (own && PGHas(own, comp.id + ":" + k)) {
                            own[copy.id + ":" + k] = own[comp.id + ":" + k];
                        }
                    }
                }
            });
            data = PGStore.read();
            return copy;
        }

        function change(layer, home, market) {
            var key = PGContent.keyOf(layer, home);
            var known = PGGet(data.placed, key);
            var use, outcome, variable, settings, mark;

            if (back) {
                known = swapOf(layer, home, market, data);
                if (!known) {
                    return;
                }
                PGContent.toDesign(layer, home, known, said);
                add(out.originals, layer.source.name);
                if (market) {
                    add(out.markets, market);
                }
                out.to = { id: layer.source.id, name: layer.source.name };
                settled[key] = true;
                out.layers++;
                return;
            }

            settled[key] = true;
            out.layers++;
            if (known && known.was.source === next.id && (!market || known.base)) {
                /* the one it had first: size, place and timing too */
                PGContent.toDesign(layer, home, known, said);
                return;
            }

            use = (market && isComp(next)) ? PGLocalised.copyFor(market, next) : { comp: next, own: false };
            if (use.own) {
                fills.push({ market: market, comp: use.comp, made: use.made });
            }
            mark = PGMarks.parse(layer.comment);
            variable = { name: mark || "", type: isComp(next) ? "Pre-comp" : "Footage" };
            settings = (mark && PGGet(data.settings, mark)) || {};
            outcome = PGContent.placeOn(layer, use.comp, variable, {
                /* the designer's own cut, unless they have said */
                forAll: { fit: (settings.forAll || {}).fit, length: (settings.forAll || {}).length || "Keep" },
                perLayer: settings.perLayer
            }, home, market, data, said);
            if (market && said.placed[key]) {
                said.placed[key].base = PGContent.stanceOf(layer);
            }
            if (!outcome) {
                return;
            }
            if (outcome.animated) {
                out.animated.push({ comp: home.name, layer: layer.name });
            }
            if (outcome.shortBy > 0.04) {
                out.shortBy = Math.max(out.shortBy, round(outcome.shortBy));
            }
            if (outcome.resized) {
                out.resized = { from: outcome.from, to: { w: next.width, h: next.height } };
                if (outcome.fitted) {
                    out.fitted++;
                }
                if (!outcome.animated && PGFit.footageNeedsAPerson(outcome.placed, 120)) {
                    out.enlarged.push({ comp: home.name, percent: round(outcome.placed.scalePercent) });
                }
            }
        }
    }

    /* ---------- what a replacement is called ---------- */

    var SUFFIX = "_swap";
    var EXTENSION = /\.[a-z0-9]{2,4}$/i;

    /* A name without its extension or an earlier suffix: a swap of a
       swap is still named after the original. */
    function stemOf(name) {
        return name.replace(EXTENSION, "").replace(/_swap\d*$/, "");
    }

    function isSwapName(name) {
        return /_swap\d*$/.test(name.replace(EXTENSION, ""));
    }

    /* The original's name with the suffix, counted on until it is free:
       logo.png -> logo_swap.jpg, logo_swap2.jpg. `file` is the new file,
       whose own extension is kept; a comp has none. */
    function swapName(name, file) {
        var proj = app.project;
        var stem = file ? stemOf(name) : name.replace(/_swap\d*$/, "");
        var end = (file && EXTENSION.test(name)) ? (EXTENSION.exec(file.name) || [""])[0] : "";
        var taken = {};
        var n = 1;
        var i, next;
        for (i = 1; i <= proj.numItems; i++) {
            /* whatever the extension: two called logo_swap look the same */
            taken[proj.item(i).name.replace(EXTENSION, "")] = true;
        }
        do {
            next = stem + SUFFIX + (n > 1 ? n : "");
            n++;
        } while (PGHas(taken, next));
        return next + end;
    }

    /* A new file is a new item beside the one it stands in for, and
       named after it. One the project has already, outside the markets,
       is used again, unless it is named as the swap of something else. */
    function bringIn(path, beside) {
        var proj = app.project;
        var i, item, file, name;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof FootageItem && item.file && item.file.fsName === path &&
                    item.id !== beside.id && item.footageMissing !== true && !inMarket(item) &&
                    (!isSwapName(item.name) || stemOf(item.name) === stemOf(beside.name))) {
                return item;
            }
        }
        file = new File(path);
        name = swapName(beside.name, file);
        item = proj.importFile(new ImportOptions(file));
        item.name = name;
        item.parentFolder = beside.parentFolder;
        return item;
    }

    /* Variables with a layer in the first and none in the second. */
    function marksOnlyIn(comp, other, data) {
        var a = marksIn(comp);
        var b = marksIn(other);
        var out = [];
        var i;
        for (i = 0; i < data.variables.length; i++) {
            if (PGHas(a, data.variables[i].name) && !PGHas(b, data.variables[i].name)) {
                out.push(data.variables[i].name);
            }
        }
        return out;
    }

    function marksIn(comp) {
        var out = {};
        look(comp, 0, {});
        return out;

        function look(c, depth, seen) {
            var i, layer, name;
            if (depth > MAX_DEPTH || PGHas(seen, String(c.id))) {
                return;
            }
            seen[String(c.id)] = true;
            for (i = 1; i <= c.numLayers; i++) {
                layer = c.layer(i);
                name = PGMarks.parse(layer.comment);
                if (name) {
                    out[name] = true;
                }
                if (layer.source && isComp(layer.source)) {
                    look(layer.source, depth + 1, seen);
                }
            }
        }
    }
}());
