/*
    footage.jsx  -  the project's own footage, changed where it stands.

    Content puts a file into one variable in one market. This is the
    other thing people do with footage, and it needs none of the setup:
    a file in the project is swapped for another, and every layer that
    shows it shows the new one. It is After Effects' own Replace Footage.

    That reach is the point and the risk, so projectFiles says for every
    file which comps show it and which markets those belong to, and the
    panel says it before anything is chosen.

    ES3 only.
*/

/* What a comp being swapped needs to know as well. */
var PGFootage = {};

(function () {

    var STILLS = /\.(png|jpe?g|tiff?|tga|exr|dpx|psd|bmp|gif|cin|hdr|sgi|iff)$/i;

    PGHost.register("projectFiles", function () {
        var proj = app.project;
        var out = [];
        var i, item, use;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            /* a solid and a placeholder have no file to swap */
            if (item instanceof FootageItem && item.file) {
                use = usesOf(item);
                out.push({
                    id: item.id,
                    name: item.name,
                    path: item.file.fsName,
                    folder: folderPath(item),
                    width: item.width || 0,
                    height: item.height || 0,
                    missing: item.footageMissing === true,
                    comps: use.comps,
                    markets: use.markets
                });
            }
        }
        out.sort(function (a, b) {
            return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
        });
        return PGHost.ok({ files: out });
    });

    /* Swap one file for another, everywhere it is used, in one undo
       step. What it was and what it is now are both returned: layers
       keep their scale, so a file of another size or length is the
       thing a person has to be told. */
    PGHost.register("replaceFootage", function (args) {
        var item = args ? itemById(Number(args.id)) : null;
        var from = (args && args.from) ? itemById(Number(args.from)) : null;
        var path = (args && args.path) ? String(args.path) : null;

        if (!item || !(item instanceof FootageItem) || !item.file) {
            return PGHost.fail("That footage is not in this project any more.");
        }
        if (args.from) {
            if (!from || !(from instanceof FootageItem) || !from.file) {
                return PGHost.fail("The file to use is not in this project any more.");
            }
            path = from.file.fsName;
        }
        if (!path) {
            return PGHost.fail("No file was chosen.");
        }
        var file = new File(path);
        if (!file.exists) {
            return PGHost.fail("There is no file at " + path + ".");
        }
        var old = item.file.fsName;
        if (old === path && item.footageMissing !== true) {
            return PGHost.fail("'" + item.name + "' is already that file.");
        }

        var before = shapeOf(item);
        var name = item.name;
        var use = usesOf(item);
        /* read before the swap: afterwards the old path is gone */
        var held = heldBy(item, old);

        return PGHost.undoGroup("Polyglot: replace footage", function () {
            if (from && isSequence(from)) {
                item.replaceWithSequence(file, false);
            } else {
                item.replace(file);
            }

            /* a market given this file in Content now shows the new one,
               and the store has to say what the comps do */
            if (held.length) {
                PGStore.update(function (d) {
                    var i, cell, list, j, known;
                    for (i = 0; i < held.length; i++) {
                        cell = PGGet(d.content[held[i].market], held[i].variable);
                        cell.file = path;
                        if (!d.options) {
                            d.options = {};
                        }
                        list = PGGet(d.options, held[i].variable) || [];
                        known = false;
                        for (j = 0; j < list.length; j++) {
                            known = known || list[j].path === path;
                        }
                        if (!known) {
                            list.push({ name: String(file.displayName || path.split("/").pop()).replace(/\.[^.]+$/, ""), path: path });
                            d.options[held[i].variable] = list;
                        }
                    }
                });
            }

            return PGHost.ok({
                id: item.id,
                was: name,
                path: path,
                comps: use.comps,
                markets: use.markets,
                before: before,
                after: shapeOf(item)
            });
        });
    });

    function shapeOf(item) {
        return {
            width: item.width || 0,
            height: item.height || 0,
            seconds: Math.round((item.duration || 0) * 100) / 100
        };
    }

    /* Frames on disk that play as a clip: a still's file, but moving. */
    function isSequence(item) {
        try {
            return item.mainSource.isStill === false && STILLS.test(item.file.name) &&
                !/\.gif$/i.test(item.file.name);
        } catch (e) {
            return false;
        }
    }

    /* The comps with a layer showing it, and the markets it reaches.
       A comp counts for a market when it is in that market's folder or
       is used by one that is, however deep: Localise only copies the
       precomps that hold something connected, so the rest are shared
       and changing one changes every market. */
    function usesOf(item) {
        var comps = [];
        var markets = [];
        var seen = {};
        var direct = usedIn(item);
        var i;
        for (i = 0; i < direct.length; i++) {
            comps.push(direct[i].name);
            climb(direct[i], 0);
        }
        markets.sort();
        return { comps: comps, markets: markets };

        function climb(comp, depth) {
            if (depth > 12 || PGHas(seen, String(comp.id))) {
                return;
            }
            seen[String(comp.id)] = true;
            var market = marketOf(comp);
            var known = false;
            var j;
            for (j = 0; j < markets.length; j++) {
                known = known || markets[j] === market;
            }
            if (market && !known) {
                markets.push(market);
            }
            var above = usedIn(comp);
            for (j = 0; j < above.length; j++) {
                climb(above[j], depth + 1);
            }
        }
    }

    function usedIn(item) {
        try {
            return item.usedIn || [];
        } catch (e) {
            return [];
        }
    }

    function marketOf(item) {
        var parts = folderPath(item).split("/");
        return (parts.length > 1 && parts[0] === "Localised") ? parts[1] : null;
    }

    /* The market cells whose layers show exactly this item. By item and
       not by path, because each market imports its own copy. */
    function heldBy(item, path) {
        var data = PGStore.read();
        var out = [];
        var market, name, cells, comps, i;
        for (market in data.content) {
            if (!PGHas(data.content, market)) {
                continue;
            }
            cells = data.content[market];
            for (name in cells) {
                if (!PGHas(cells, name) || !cells[name] || cells[name].file !== path) {
                    continue;
                }
                comps = PGLocalised.compsOf(market);
                for (i = 0; i < comps.length; i++) {
                    if (shows(compNamed(comps[i]), name, item, 0, {})) {
                        out.push({ market: market, variable: name });
                        break;
                    }
                }
            }
        }
        return out;
    }

    function shows(comp, name, item, depth, seen) {
        var i, layer;
        if (!comp || depth > 12) {
            return false;
        }
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (PGMarks.parse(layer.comment) === name && layer.source && layer.source.id === item.id) {
                return true;
            }
            if (layer.source && layer.source instanceof CompItem && !PGHas(seen, String(layer.source.id))) {
                seen[String(layer.source.id)] = true;
                if (shows(layer.source, name, item, depth + 1, seen)) {
                    return true;
                }
            }
        }
        return false;
    }

    function compNamed(name) {
        var proj = app.project;
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof CompItem && proj.item(i).name === name) {
                return proj.item(i);
            }
        }
        return null;
    }

    function itemById(id) {
        var proj = app.project;
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i).id === id) {
                return proj.item(i);
            }
        }
        return null;
    }

    function folderPath(item) {
        var parts = [];
        var folder = item.parentFolder;
        while (folder && folder !== app.project.rootFolder) {
            parts.unshift(folder.name);
            folder = folder.parentFolder;
        }
        return parts.join("/");
    }

    PGFootage.usesOf = usesOf;
    PGFootage.marketOf = marketOf;
    PGFootage.shapeOf = shapeOf;
})();
