/*
    precomps.jsx  -  swapping whole pre-comps.

    A Pre-comp variable is footage whose file is a comp: each market is
    given one, and a market given none keeps the master's.

    What differs from a file is what is inside it. A comp with nothing
    connected is the same in every market and is shared. One with
    connected layers holds words, and those are the market's, so the
    market gets its own copy and it is filled as it goes in.

    What is stored is the comp that was chosen, by id and with its name.
    What the market's layer shows may be its copy of that.

    ES3 only.
*/

var PGPrecomps = {};

(function () {

    var LOCALISED = "Localised";
    var MAX_DEPTH = 12;

    function isComp(item) {
        return !!item && item instanceof CompItem;
    }

    function round(n) {
        return Math.round((n || 0) * 100) / 100;
    }

    function inMarket(item) {
        return PGContent.folderPathOf(item).split("/")[0] === LOCALISED;
    }

    /* ---------- what is in what ---------- */

    /* Whether this comp is the other, or has it anywhere inside. */
    PGPrecomps.holds = function (comp, otherId) {
        return finds(comp, 0, {}, function (c) {
            return c.id === otherId;
        }, null);
    };

    /* Whether a layer connected to this variable is in it: choosing it
       would put the layer inside itself. */
    function holdsMark(comp, name) {
        return finds(comp, 0, {}, null, function (layer) {
            return PGMarks.parse(layer.comment) === name;
        });
    }

    function finds(comp, depth, seen, isIt, hasIt) {
        var i, layer;
        if (depth > MAX_DEPTH || PGHas(seen, String(comp.id))) {
            return false;
        }
        seen[String(comp.id)] = true;
        if (isIt && isIt(comp)) {
            return true;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (hasIt && hasIt(layer)) {
                return true;
            }
            if (layer.source && isComp(layer.source) && finds(layer.source, depth + 1, seen, isIt, hasIt)) {
                return true;
            }
        }
        return false;
    }

    /* ---------- for the table ---------- */

    PGPrecomps.master = function (name) {
        var item = PGContent.masterSource(name);
        return isComp(item) ? { id: item.id, name: item.name, shows: item.id } : null;
    };

    /* What was chosen for a market, and which comp its layer shows. */
    PGPrecomps.cell = function (content, market, name) {
        var cell = PGHas(content, market) ? PGGet(content[market], name) : null;
        var chosen = (cell && cell.comp) ? PGContent.itemById(cell.comp) : null;
        var comps = PGContent.marketComps(market);
        var shows = null;
        var i, layers;
        for (i = 0; i < comps.length && !shows; i++) {
            layers = PGContent.markedLayers(comps[i], name, 0, {}, []);
            if (layers.length && layers[0].source && isComp(layers[0].source)) {
                shows = layers[0].source.id;
            }
        }
        return {
            id: isComp(chosen) ? chosen.id : null,
            name: isComp(chosen) ? chosen.name : ((cell && cell.name) || null),
            shows: shows,
            /* a market with its own copy goes on showing it after the
               comp it was made from is deleted */
            gone: !!(cell && cell.comp) && !isComp(chosen) && !shows
        };
    };

    /* ---------- the comps there are to choose from ---------- */

    /* Every comp but the markets' own, which are copies of these. */
    PGHost.register("projectComps", function (args) {
        var name = (args && args.variable) ? String(args.variable) : null;
        /* the comps that show the one being replaced */
        var users = (args && args.instead) ? usersOf(PGContent.itemById(Number(args.instead))) : [];
        var proj = app.project;
        var out = [];
        var i, item;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (!isComp(item) || inMarket(item)) {
                continue;
            }
            out.push({
                id: item.id,
                name: item.name,
                folder: PGContent.folderPathOf(item),
                width: item.width,
                height: item.height,
                seconds: round(item.duration),
                blocked: (!!name && holdsMark(item, name)) || !!holdsAny(item, users)
            });
        }
        out.sort(function (a, b) {
            return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
        });
        return PGHost.ok({ comps: out });
    });

    function usersOf(item) {
        try {
            return (item && item.usedIn) || [];
        } catch (e) {
            return [];
        }
    }

    /* The first of these comps that is this one, or inside it. */
    function holdsAny(comp, others) {
        var i;
        for (i = 0; i < others.length; i++) {
            if (PGPrecomps.holds(comp, others[i].id)) {
                return others[i];
            }
        }
        return null;
    }

    /* ---------- everywhere at once, with nothing localised ----------

       As replacing a file in the project is, and with the same reach.
       Every layer keeps its scale. A market that shows the old one
       itself is given the new one; a market with a copy of its own is
       left alone, because its words are in there. */

    PGHost.register("projectPrecomps", function () {
        var proj = app.project;
        var data = PGStore.read();
        var live = PGLocalised.markets();
        var out = [];
        var i, j, item, use, own;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (!isComp(item) || inMarket(item) || !usersOf(item).length) {
                continue;
            }
            use = PGFootage.usesOf(item);
            own = [];
            for (j = 0; j < live.length; j++) {
                if (PGLocalised.copyOf(live[j], item, data)) {
                    own.push(live[j]);
                }
            }
            out.push({
                id: item.id,
                name: item.name,
                folder: PGContent.folderPathOf(item),
                comps: use.comps,
                markets: use.markets,
                own: own
            });
        }
        return PGHost.ok({ comps: out });
    });

    PGHost.register("replaceComp", function (args) {
        var old = args ? PGContent.itemById(Number(args.id)) : null;
        var next = args ? PGContent.itemById(Number(args.from)) : null;
        var users, inside, use, lost;

        if (!isComp(old) || !isComp(next)) {
            return PGHost.fail("That comp is not in this project any more.");
        }
        if (old.id === next.id) {
            return PGHost.fail("'" + old.name + "' is already that comp.");
        }
        if (inMarket(old) || inMarket(next)) {
            return PGHost.fail("A comp made for one market is swapped in the grid, not here.");
        }
        users = usersOf(old);
        if (!users.length) {
            return PGHost.fail("No comp uses '" + old.name + "'.");
        }
        inside = holdsAny(next, users);
        if (inside) {
            return PGHost.fail(inside.id === next.id
                ? "'" + next.name + "' has '" + old.name + "' inside it, so it cannot take its place."
                : "'" + next.name + "' has '" + inside.name + "' inside it, which is where it would go.");
        }
        use = PGFootage.usesOf(old);
        lost = marksOnlyIn(old, next);

        return PGHost.undoGroup("Polyglot: replace a pre-comp", function () {
            var said = { touched: 0, enlarged: [], animated: [], fitted: 0, placed: {}, words: 0, scaled: [], copied: [] };
            var data = PGStore.read();
            var follows = {};
            var home = {};
            var i, j, layer, market, key, cell, own;

            /* the markets that show the old one itself, not a copy */
            for (market in data.content) {
                if (PGHas(data.content, market)) {
                    follows[market] = !PGLocalised.copyOf(market, old, data);
                }
            }

            for (i = 0; i < users.length; i++) {
                for (j = 1; j <= users[i].numLayers; j++) {
                    layer = users[i].layer(j);
                    if (layer.source && layer.source.id === old.id) {
                        layer.replaceSource(next, false);
                    }
                }
            }

            /* Words now sit in something these markets share. Each gets
               its own of whatever holds them, or one market's words
               would show in all. */
            if (PGLocalised.holdsConnected(next)) {
                for (i = 0; i < use.markets.length; i++) {
                    own = PGLocalised.separate(use.markets[i]);
                    for (j = 0; j < own.length; j++) {
                        PGPrecomps.fill(use.markets[i], own[j].comp, own[j].made, said, 0);
                    }
                }
            }

            /* what a layer goes back to follows, or it would go back to
               the comp that was just replaced */
            data = PGStore.read();
            for (key in data.placed) {
                if (PGHas(data.placed, key) && data.placed[key].was.source === old.id) {
                    cell = PGContent.itemById(Number(key.split(":")[0]));
                    market = cell ? PGFootage.marketOf(cell) : null;
                    home[key] = (market ? PGLocalised.copyFor(market, next).comp : next).id;
                }
            }
            PGStore.update(function (d) {
                var k, m, v;
                for (k in home) {
                    if (PGHas(home, k)) {
                        d.placed[k].was.source = home[k];
                    }
                }
                /* a market given the old one in Content shows the new */
                for (m in d.content) {
                    if (!PGHas(d.content, m) || !follows[m]) {
                        continue;
                    }
                    for (v in d.content[m]) {
                        if (PGHas(d.content[m], v) && d.content[m][v] && d.content[m][v].comp === old.id) {
                            d.content[m][v].comp = next.id;
                            d.content[m][v].name = next.name;
                        }
                    }
                }
            });

            return PGHost.ok({
                id: next.id,
                was: old.name,
                name: next.name,
                comps: use.comps,
                markets: use.markets,
                lost: lost,
                before: PGFootage.shapeOf(old),
                after: PGFootage.shapeOf(next)
            });
        });
    });

    /* Variables with a layer in the first and none in the second. */
    function marksOnlyIn(comp, other) {
        var data = PGStore.read();
        var out = [];
        var i;
        for (i = 0; i < data.variables.length; i++) {
            if (holdsMark(comp, data.variables[i].name) && !holdsMark(other, data.variables[i].name)) {
                out.push(data.variables[i].name);
            }
        }
        return out;
    }

    /* ---------- one market or several ---------- */

    /* {variable, markets, id}, with no id meaning back to the master's. */
    PGHost.register("setPrecomp", function (args) {
        var markets = (args && args.markets) ? args.markets : [];
        var name = (args && args.variable) ? String(args.variable) : "";
        var chosen = (args && args.id) ? PGContent.itemById(Number(args.id)) : null;
        var data = PGStore.read();
        var variable = PGContent.variableNamed(data, name);
        var m, comps;

        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }
        if (variable.type !== "Pre-comp") {
            return PGHost.fail("'" + name + "' does not take a pre-comp.");
        }
        if (!markets.length) {
            return PGHost.fail("Polyglot was not told which market this pre-comp is for.");
        }
        if (args.id && !isComp(chosen)) {
            return PGHost.fail("That comp is not in this project any more.");
        }
        if (chosen && inMarket(chosen)) {
            return PGHost.fail("'" + chosen.name + "' was made for one market. Choose the comp it was made from.");
        }
        if (chosen && holdsMark(chosen, name)) {
            return PGHost.fail("'" + chosen.name + "' has the '" + name + "' layer inside it, so it cannot go in its place.");
        }

        /* every market checked before any is touched */
        for (m = 0; m < markets.length; m++) {
            comps = PGContent.marketComps(String(markets[m]));
            if (!comps.length) {
                return PGHost.fail("'" + markets[m] + "' has not been localised yet.");
            }
            if (chosen && wouldLoop(chosen, comps, name)) {
                return PGHost.fail("'" + chosen.name + "' already holds the comp it would go into.");
            }
        }

        return PGHost.undoGroup("Polyglot: swap a pre-comp", function () {
            var said = { touched: 0, enlarged: [], animated: [], fitted: 0, placed: {}, words: 0, scaled: [], copied: [] };
            var k;
            for (k = 0; k < markets.length; k++) {
                give(String(markets[k]), variable, chosen, said, 0, null);
            }
            return PGHost.ok({
                markets: markets,
                variable: name,
                name: chosen ? chosen.name : null,
                cleared: !chosen,
                layers: said.touched,
                enlarged: said.enlarged,
                animated: said.animated,
                resized: said.resized || null,
                shortBy: said.shortBy || 0,
                copied: said.copied,
                scaled: said.scaled
            });
        });
    });

    function wouldLoop(chosen, comps, name) {
        var i, j, layers;
        for (i = 0; i < comps.length; i++) {
            layers = PGContent.markedLayers(comps[i], name, 0, {}, []);
            for (j = 0; j < layers.length; j++) {
                if (layers[j].containingComp && PGPrecomps.holds(chosen, layers[j].containingComp.id)) {
                    return true;
                }
            }
        }
        return false;
    }

    /* One market's layers, given the comp or its copy of it. `within`
       is a comp to stay inside, when filling one that has just gone in;
       otherwise all the market's comps, and the choice is stored. */
    function give(market, variable, chosen, said, depth, within) {
        var comps = within ? [within] : PGContent.marketComps(market);
        var use = chosen ? PGLocalised.copyFor(market, chosen) : null;
        var data = PGStore.read();
        var settings = PGGet(data.settings, variable.name) || {};
        var scale;

        if (use && within && wouldLoop(use.comp, comps, variable.name)) {
            return;
        }
        said.placed = {};
        scale = PGContent.placeInto(comps, use ? use.comp : null, variable, settings, market, data, said);

        PGStore.update(function (d) {
            PGContent.notePlaced(d, said.placed);
            if (within) {
                return;
            }
            if (!PGHas(d.content, market)) {
                d.content[market] = {};
            }
            if (chosen) {
                d.content[market][variable.name] = { comp: chosen.id, name: chosen.name, scale: scale };
            } else {
                delete d.content[market][variable.name];
            }
        });

        if (use && use.own) {
            if (use.made) {
                said.copied.push(use.comp.name);
            }
            PGPrecomps.fill(market, use.comp, use.made, said, depth);
        }
        if (!use) {
            refill(market, comps, variable.name, said, depth);
        }
    }

    /* The market's own copy, back in. Words typed while another comp
       was in its place never reached it. */
    function refill(market, comps, name, said, depth) {
        var seen = {};
        var i, j, layers, source;
        for (i = 0; i < comps.length; i++) {
            layers = PGContent.markedLayers(comps[i], name, 0, {}, []);
            for (j = 0; j < layers.length; j++) {
                source = layers[j].source;
                if (isComp(source) && inMarket(source) && !PGHas(seen, String(source.id))) {
                    seen[String(source.id)] = true;
                    PGPrecomps.fill(market, source, false, said, depth);
                }
            }
        }
    }

    /* The market's own words, files and pre-comps, into its copy. */
    PGPrecomps.fill = function (market, comp, fresh, said, depth) {
        var data = PGStore.read();
        var i, v, cell, item;

        for (i = 0; i < data.variables.length; i++) {
            v = data.variables[i];
            cell = PGHas(data.content, market) ? PGGet(data.content[market], v.name) : null;
            if (v.type === "Text" || !cell || !PGContent.markedLayers(comp, v.name, 0, {}, []).length) {
                continue;
            }
            if (v.type === "Pre-comp") {
                item = cell.comp ? PGContent.itemById(cell.comp) : null;
                if (isComp(item) && depth < 4) {
                    give(market, v, item, said, depth + 1, comp);
                }
            } else if (cell.file) {
                PGContent.placeFileOf(market, v, String(cell.file), comp, said);
            }
        }
        PGContent.fillWords(market, comp, fresh, said);
    };

    /* ---------- a picture of a comp ----------

       Spike 7: saveFrameToPng returns at once and the file lands later,
       so asking for a picture and having it are two calls. The panel
       waits, not After Effects. */
    PGHost.register("compPicture", function (args) {
        var comp = (args && args.id) ? PGContent.itemById(Number(args.id)) : null;
        if (!isComp(comp)) {
            return PGHost.fail("That comp is not in this project any more.");
        }
        var folder = new Folder(Folder.temp.fsName + "/Polyglot pictures");
        if (!folder.exists && !folder.create()) {
            return PGHost.fail("Polyglot could not make a folder for its pictures.");
        }
        var old = folder.getFiles(comp.id + "-*.png");
        var i;
        for (i = 0; i < old.length; i++) {
            old[i].remove();
        }
        var file = new File(folder.fsName + "/" + comp.id + "-" + new Date().getTime() + ".png");
        /* the middle: the first frame of an animated comp is often empty */
        comp.saveFrameToPng(comp.duration / 2, file);
        return PGHost.ok({ path: file.fsName });
    });

    PGHost.register("pictureSize", function (args) {
        var file = new File(String(args.path));
        return PGHost.ok({ bytes: file.exists ? file.length : 0 });
    });
}());
