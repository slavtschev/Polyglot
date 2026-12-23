/*
    content.jsx  -  the Content tab.

    BUILD-BRIEF.md: "Table: markets down, variables across, Master row
    read-only on top. Enter writes to the comps immediately. '= DE' means
    a market uses another market's text."

    "Immediately" is the important word. There is no build step: setting a
    value finds every layer in that market's comps carrying the variable's
    mark and writes the text into it, applies the market's font, and - if
    the variable is set to scale - shrinks it until it fits its box, using
    the same arithmetic as host/fit.jsx and the same measurement Spike 4
    checked against After Effects.

    What is stored is the text. What is in the comps is the result. The
    store is the record so a value survives a rebuild from the master.

    Footage cells take a file: see setFile.

    ES3 only.
*/

/* What precomps.jsx needs of the placing and writing here. */
var PGContent = {};

(function () {

    var MIN_PERCENT = 10;
    var MEASURE_AT = 100;      /* the size the probe layer is measured at */
    var MARGIN = 0.04;         /* how much of the box to hold back, since the fit is computed */

    function marketComps(market) {
        var data = PGStore.read();
        var out = [];
        var i, comp;
        for (i = 0; i < data.outputs.length; i++) {
            comp = compNamed(PGName.nameFor(data.outputs[i].name, market, PGName.scheme(data)));
            if (comp) {
                out.push(comp);
            }
        }
        return out;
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

    function masterComps() {
        var data = PGStore.read();
        var out = [];
        var i, item;
        for (i = 0; i < data.outputs.length; i++) {
            item = itemById(data.outputs[i].id);
            if (item && item instanceof CompItem) {
                out.push(item);
            }
        }
        return out;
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

    /* Every layer in a comp's tree carrying this mark. */
    function markedLayers(comp, name, depth, seen, found) {
        if (depth > 12) {
            return found;
        }
        var i, layer;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (PGMarks.parse(layer.comment) === name) {
                found.push(layer);
            }
            if (layer.source && layer.source instanceof CompItem && !seen[layer.source.id]) {
                seen[layer.source.id] = true;
                markedLayers(layer.source, name, depth + 1, seen, found);
            }
        }
        return found;
    }

    /* What a variable currently says in the master, read off the comps
       rather than stored, because the master is the customer's own work. */
    function masterValue(name) {
        var comps = masterComps();
        var i, layers;
        for (i = 0; i < comps.length; i++) {
            layers = markedLayers(comps[i], name, 0, {}, []);
            if (layers.length && layers[0] instanceof TextLayer) {
                try {
                    return String(layers[0].property("Source Text").value.text);
                } catch (e) {
                    return "";
                }
            }
        }
        return "";
    }

    /* The footage the master's own marked layer uses, so clearing a
       market's file can put back what it started with rather than
       leaving a hole where the swap was. */
    function masterSource(name) {
        var comps = masterComps();
        var i, layers, j;
        for (i = 0; i < comps.length; i++) {
            layers = markedLayers(comps[i], name, 0, {}, []);
            for (j = 0; j < layers.length; j++) {
                if (!(layers[j] instanceof TextLayer) && layers[j].source) {
                    return layers[j].source;
                }
            }
        }
        return null;
    }

    /* Follow "= DE" to the text that will actually be used. */
    function resolve(content, market, name, depth) {
        if (depth > 8) {
            return { text: "", from: null, loop: true };
        }
        var cell = (content[market] && content[market][name]) ? content[market][name] : null;
        if (!cell) {
            return { text: "", from: null };
        }
        if (cell.from) {
            var next = resolve(content, cell.from, name, depth + 1);
            return { text: next.text, from: cell.from, loop: next.loop };
        }
        return { text: cell.text || "", from: null };
    }

    /* ---------- files ---------- */

    /* A file is not inherited the way text is. D-09: a market taking
       another's text still keeps its own footage, so this reads
       one market's own cell and never follows "from". */
    function fileFor(content, market, name) {
        var cell = PGHas(content, market) ? PGGet(content[market], name) : null;
        return (cell && cell.file) ? String(cell.file) : null;
    }

    /* Imported once per path and market: choosing the same file twice
       for one market reuses the item, but two markets get one each.
       They cost nothing on disk - both point at the same file - and it
       means removing a market can take its folder without reaching into
       another market's comps and leaving them with no footage. */
    function itemWithId(id) {
        var proj = app.project;
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i).id === id) {
                return proj.item(i);
            }
        }
        return null;
    }

    /* The footage already in the project, so a market can be given a
       file that is there rather than a second copy of it. Only items
       that still point at a file on disk: a solid or a placeholder has
       nothing to put in the store, and nothing for Export to find. */
    PGHost.register("projectFootage", function () {
        var proj = app.project;
        var out = [];
        var i, item;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof FootageItem && item.file) {
                out.push({
                    id: item.id,
                    name: item.name,
                    path: item.file.fsName,
                    folder: folderPathOf(item),
                    /* 0 by 0 is what After Effects gives for sound */
                    width: item.width || 0,
                    height: item.height || 0,
                    still: isStill(item),
                    missing: item.footageMissing === true
                });
            }
        }
        out.sort(byName);
        return PGHost.ok({ footage: out });
    });

    function isStill(item) {
        try {
            return item.mainSource.isStill === true;
        } catch (e) {
            return false;
        }
    }

    /* The file the master itself uses, which is what a market with no
       file of its own is showing. */
    function masterFile(name) {
        var source = masterSource(name);
        return (source && source instanceof FootageItem && source.file) ? source.file.fsName : null;
    }

    function byName(a, b) {
        return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
    }

    function folderPathOf(item) {
        var parts = [];
        var folder = item.parentFolder;
        while (folder && folder !== app.project.rootFolder) {
            parts.unshift(folder.name);
            folder = folder.parentFolder;
        }
        return parts.join("/");
    }

    function importOnce(path, market) {
        var folder = assetsFolder(market);
        var i, it;

        for (i = 1; i <= folder.numItems; i++) {
            it = folder.item(i);
            if (it instanceof FootageItem && it.file && it.file.fsName === path) {
                return it;
            }
        }
        var io = new ImportOptions(new File(path));
        var item = app.project.importFile(io);
        item.parentFolder = folder;
        return item;
    }

    /* A market's own files go under its own folder. They used to land in
       one flat Assets at the top of the project: twenty markets and five
       file variables is a hundred items in one heap, which is the thing
       Organise asks the person not to do. */
    function assetsFolder(market) {
        if (!market) {
            return folderAt("Assets");
        }
        return folderAt("Localised/" + market + "/Assets");
    }

    /* The folder at a path, made if it is not there. */
    function folderAt(path) {
        var parts = String(path).split("/");
        var parent = app.project.rootFolder;
        var i, name, found, j, item;

        for (i = 0; i < parts.length; i++) {
            name = parts[i];
            if (!name.length) {
                continue;
            }
            found = null;
            for (j = 1; j <= parent.numItems; j++) {
                item = parent.item(j);
                if (item instanceof FolderItem && item.name === name) {
                    found = item;
                    break;
                }
            }
            if (!found) {
                found = app.project.items.addFolder(name);
                found.parentFolder = parent;
            }
            parent = found;
        }
        return parent;
    }

    /* Spike 6: Keep leaves the clip alone, Trim ends it at the comp's
       end, Loop time-remaps with loopOut("cycle"). Stills have no
       duration and are left alone. */
    function applyLength(layer, mode, comp) {
        if (mode === "Keep" || !layer.source || !layer.source.duration) {
            return;
        }
        layer.startTime = 0;
        layer.inPoint = 0;

        if (mode === "Trim") {
            layer.outPoint = Math.min(layer.source.duration, comp.duration);
        } else if (mode === "Loop") {
            /* through the layer, not the property: property("Time Remap")
               .enabled throws "canSetEnabled is false" */
            layer.timeRemapEnabled = true;
            layer.property("Time Remap").expression = 'loopOut("cycle")';
            layer.outPoint = comp.duration;
        }
    }

    /* ---------- how a layer was designed ----------

       Placing a file measures the layer it goes into, and the second
       file must not measure what the first one left: on Fit, a wide logo
       and then a tall one made each the size of the last, and taking the
       file off left the master's picture at the wrong scale. So a layer
       is remembered as it was the first time, with how it was left. If
       somebody has moved it since, the design moves by as much. */

    function stanceOf(layer) {
        var t = layer.property("Transform");
        if (!layer.width) {
            /* sound has no size or place, only a time */
            return { sound: true, start: layer.startTime, begins: layer.inPoint, ends: layer.outPoint,
                source: layer.source ? layer.source.id : null };
        }
        return {
            w: layer.width,
            h: layer.height,
            anchor: numbers(t.property("Anchor Point").value),
            scale: numbers(t.property("Scale").value),
            position: numbers(t.property("Position").value),
            start: layer.startTime,
            begins: layer.inPoint,
            ends: layer.outPoint,
            remap: layer.timeRemapEnabled === true,
            source: layer.source ? layer.source.id : null
        };
    }

    function numbers(v) {
        var out = [];
        var i;
        for (i = 0; i < v.length; i++) {
            out.push(v[i]);
        }
        return out;
    }

    function sameStance(a, b) {
        var keys = ["anchor", "scale", "position"];
        var i, j;
        for (i = 0; i < keys.length; i++) {
            for (j = 0; j < a[keys[i]].length; j++) {
                if (!(Math.abs(a[keys[i]][j] - b[keys[i]][j]) < 0.05)) {
                    return false;
                }
            }
        }
        return true;
    }

    /* The design, with whatever was done by hand since it was left. */
    function designNow(known, now) {
        var was = known.was;
        var left = known.left;
        var out = {};
        var k, i;
        for (k in was) {
            if (PGHas(was, k)) {
                out[k] = was[k];
            }
        }
        if (sameStance(left, now)) {
            return out;
        }
        out.scale = [];
        out.position = [];
        for (i = 0; i < was.scale.length; i++) {
            out.scale.push(left.scale[i] ? was.scale[i] * now.scale[i] / left.scale[i] : was.scale[i]);
        }
        for (i = 0; i < was.position.length; i++) {
            out.position.push(was.position[i] + now.position[i] - left.position[i]);
        }
        return out;
    }

    function homeOf(layer, comp) {
        try {
            return layer.containingComp || comp;
        } catch (e) {
            return comp;
        }
    }

    function keyOf(layer, home) {
        return home.id + ":" + (layer.id || layer.index);
    }

    function isAnimated(layer) {
        var t = layer.property("Transform");
        return t.property("Anchor Point").numKeys > 0 || t.property("Scale").numKeys > 0 ||
            t.property("Position").numKeys > 0;
    }

    function setStance(layer, to) {
        var t = layer.property("Transform");
        t.property("Anchor Point").setValue(to.anchor);
        t.property("Scale").setValue(to.scale);
        t.property("Position").setValue(to.position);
    }

    /* Its place in time. Each on its own: After Effects refuses an out
       point past the end of a shorter clip, and the rest still holds. */
    function setTiming(layer, to) {
        try { layer.startTime = to.start; } catch (e) { /* as it is */ }
        try { layer.inPoint = to.begins; } catch (e2) { /* as it is */ }
        try { layer.outPoint = to.ends; } catch (e3) { /* as it is */ }
    }

    /* Back to what the master shows, where and when it showed it. */
    function putBack(layer, home, market, name, data, said) {
        var key = keyOf(layer, home);
        var known = PGGet(data.placed, key);
        var now = stanceOf(layer);
        /* swapped along with the master, so the master's is what it was
           swapped to and not what it showed before that */
        var to = (known && known.base) ? { was: known.base, left: known.left } : known;
        var item = to ? itemById(to.was.source) : null;

        if (!item) {
            item = masterSourceOf(layer, home, market, name, data);
        }
        if (!item) {
            return;
        }
        restore(layer, item, to, now);
        said.placed[key] = null;
        if (known && known.base) {
            now = stanceOf(layer);
            said.placed[key] = { was: known.was, base: known.base,
                left: { anchor: now.anchor, scale: now.scale, position: now.position } };
        }
    }

    function restore(layer, item, known, now) {
        unremap(layer, known);
        layer.replaceSource(item, false);
        if (known) {
            if (!known.was.sound && !isAnimated(layer)) {
                setStance(layer, designNow(known, now));
            }
            setTiming(layer, known.was);
        }
    }

    /* A layer swapped in Assets, back to what it was designed with. */
    PGContent.toDesign = function (layer, home, known, said) {
        var key = keyOf(layer, home);
        restore(layer, itemById(known.was.source), known, stanceOf(layer));
        said.placed[key] = null;
    };

    /* What is known of a layer. A market made after its master's layer
       was swapped has the swap but no record of it, so the master's
       stands in: a file given to that market is measured against the
       design too, and not against the last file. */
    function knownOf(layer, home, market, name, data) {
        var known = PGGet(data.placed, keyOf(layer, home));
        var id, comp, twin, theirs;
        if (known || !market || PGGet(PGGet(data.content, market) || {}, name)) {
            return known;
        }
        id = PGLocalised.masterOf(home, market, data);
        comp = (id && id !== home.id) ? itemById(id) : null;
        twin = (comp && comp instanceof CompItem && layer.index <= comp.numLayers) ? comp.layer(layer.index) : null;
        if (!twin || !twin.source || !layer.source || twin.source.id !== layer.source.id) {
            return known;
        }
        theirs = PGGet(data.placed, keyOf(twin, comp));
        return theirs ? { was: theirs.was, left: theirs.left, base: stanceOf(layer) } : known;
    }

    /* Looping turned time remapping on, so it is what turns it off. */
    function unremap(layer, known) {
        if (known && !known.was.remap && layer.timeRemapEnabled) {
            layer.timeRemapEnabled = false;
        }
    }

    /* What the master's own copy of this very layer shows: a background
       can be a different file in each format. */
    function masterSourceOf(layer, home, market, name, data) {
        var id = PGLocalised.masterOf(home, market, data);
        var comp = id ? itemById(id) : null;
        var twin = null;
        if (comp && comp instanceof CompItem && layer.index <= comp.numLayers) {
            twin = comp.layer(layer.index);
        }
        return (twin && twin.source && PGMarks.parse(twin.comment) === name) ? twin.source : masterSource(name);
    }

    function notePlaced(d, placed) {
        var key;
        for (key in placed) {
            if (!PGHas(placed, key)) {
                continue;
            }
            if (placed[key]) {
                d.placed[key] = placed[key];
            } else {
                delete d.placed[key];
            }
        }
    }

    /* Rotate an offset the way After Effects does, so the frame can be
       found on a layer the designer turned. Anchor, scale and rotation
       are applied in that order, so an offset in the layer's own space
       reaches comp space through this. */
    function turn(x, y, degrees) {
        if (!degrees) {
            return { x: x, y: y };
        }
        var r = degrees * Math.PI / 180;
        var cos = Math.cos(r);
        var sin = Math.sin(r);
        return { x: x * cos - y * sin, y: x * sin + y * cos };
    }

    function rotationOf(transform) {
        var names = ["Rotation", "Z Rotation"];
        var i, prop;
        for (i = 0; i < names.length; i++) {
            try {
                prop = transform.property(names[i]);
                if (prop) {
                    return prop.value;
                }
            } catch (e) {
                /* a 3D layer has Z Rotation, a 2D one has Rotation */
            }
        }
        return 0;
    }

    /* Spike 5: anchor in the middle, then scale and position. The frame
       is the layer's own rendered size as the designer left it, not the
       comp: a footage layer that fills only part of a comp should keep
       doing that. */
    function placeFile(layer, item, variable, settings, home, market, data, said) {
        var transform = layer.property("Transform");
        var key = keyOf(layer, home);
        var known = knownOf(layer, home, market, variable.name, data);
        var now = stanceOf(layer);
        var was = known ? designNow(known, now) : now;
        var rotation = rotationOf(transform);
        var whole = variable.type === "Pre-comp";
        var theirs, forAll, frame, corner, origin, animated, source, own, focus, seeThrough, fit, placed, moved, masterId;

        if (!known && PGGet(PGGet(data.content, market) || {}, variable.name)) {
            /* holding a file from before this was remembered */
            theirs = masterSourceOf(layer, home, market, variable.name, data);
            was.source = theirs ? theirs.id : null;
        }

        frame = {
            w: was.w * (was.scale[0] / 100),
            h: was.h * (was.scale[1] / 100)
        };

        /* Where that frame is, not only how big it is.

           PGFit answers with the position of the anchor measured from the
           frame's own top-left corner, so that corner has to be found in
           the space the layer's Position is written in. A point of the
           source lands at position + turn((point - anchor) * scale), so
           the corner (0, 0) is position - turn(anchor * scale).

           Without this the frame-relative answer went straight into
           Position, which placed every layer as though its frame began at
           the comp's origin: the right size in the wrong place, unless
           the layer happened to sit at the origin already. */
        corner = turn(-was.anchor[0] * (was.scale[0] / 100),
                      -was.anchor[1] * (was.scale[1] / 100), rotation);
        origin = { x: was.position[0] + corner.x, y: was.position[1] + corner.y };

        /* An animated transform is the designer's work. Replacing the
           source is still right; fighting the keyframes is not, and
           setValue on a keyframed property throws. */
        animated = isAnimated(layer);

        unremap(layer, known);
        layer.replaceSource(item, false);
        setTiming(layer, was);

        /* The exceptions are kept against the master's layer, which is
           the one Connect shows. */
        masterId = market ? PGLocalised.masterOf(home, market, data) : home.id;
        own = masterId ? PGGet(settings.perLayer || {}, masterId + ":" + layer.index) : null;
        forAll = settings.forAll || {};
        focus = (own && own.focus) ? own.focus
            : ((own && own.position) ? PGFit.gridFocus(own.position) : null);

        /* Nobody has said how it should fit, and it has a transparent
           background: a logo or a cut-out, where filling the frame
           would crop the thing itself. */
        seeThrough = !forAll.fit && !whole && hasAlpha(item);
        fit = forAll.fit || ((whole || seeThrough) ? "Fit" : "Fill");
        source = { w: item.width, h: item.height };
        placed = PGFit.footage(source, frame, fit, focus);

        if (!animated) {
            if (source.w === was.w && source.h === was.h && fit !== "None") {
                /* the same size goes exactly where the first one was,
                   flipped or stretched as that was */
                setStance(layer, was);
            } else {
                moved = turn(placed.position.x, placed.position.y, rotation);
                setStance(layer, {
                    anchor: sameShape(was.anchor, item.width / 2, item.height / 2),
                    scale: sameShape(was.scale, placed.scalePercent, placed.scalePercent),
                    position: sameShape(was.position, origin.x + moved.x, origin.y + moved.y)
                });
            }
        }

        /* A pre-comp keeps the place in time its layer has: an end card
           at 0:12 is still at 0:12. */
        if (!whole) {
            applyLength(layer, forAll.length || "Trim", home);
        }

        now = stanceOf(layer);
        said.placed[key] = {
            was: was,
            left: { anchor: now.anchor, scale: now.scale, position: now.position }
        };
        if (known && known.base) {
            said.placed[key].base = known.base;
        }

        return {
            placed: placed, animated: animated,
            resized: source.w !== was.w || source.h !== was.h,
            from: { w: was.w, h: was.h },
            /* seconds of the layer the new one is too short to fill */
            shortBy: ((whole || forAll.length === "Keep") && item.duration && !layer.timeRemapEnabled)
                ? Math.max(0, was.ends - (was.start + item.duration)) : 0,
            /* worth saying only where filling would have looked different */
            fitted: seeThrough && placed.letterboxed
        };
    }

    /* One layer, for a swap in Assets. Sound has nothing to fit. */
    PGContent.placeOn = function (layer, item, variable, settings, home, market, data, said) {
        var key = keyOf(layer, home);
        var known, was;
        if (layer.width && item.width) {
            return placeFile(layer, item, variable, settings, home, market, data, said);
        }
        if (layer.width || item.width) {
            throw new Error("'" + item.name + "' and '" + layer.source.name +
                "' cannot stand in for each other: one is sound and the other is a picture.");
        }
        known = PGGet(data.placed, key);
        was = known ? known.was : stanceOf(layer);
        layer.replaceSource(item, false);
        setTiming(layer, was);
        said.placed[key] = { was: was, left: {} };
        return null;
    };

    function hasAlpha(item) {
        try {
            return item.mainSource.hasAlpha === true;
        } catch (e) {
            return false;
        }
    }

    /* A 3D layer's Position, Anchor Point and Scale have three values,
       and After Effects refuses two. The third is left as it was. */
    function sameShape(before, x, y) {
        if (before && before.length > 2) {
            return [x, y, before[2]];
        }
        return [x, y];
    }

    /* Where a file fetched from a link should land.

       Not a temporary folder: After Effects keeps a path, not a copy,
       so a download in /tmp is a project that loses its footage the
       next time the machine tidies up. It goes beside the project, in
       a folder named for what it holds - which also means the project
       and its downloads travel together. */
    PGHost.register("downloadFolder", function () {
        var proj = app.project;
        if (!proj || !proj.file) {
            return PGHost.fail("Save the project first, so Polyglot knows where to put the file it downloads.");
        }
        var folder = new Folder(proj.file.parent.fsName + "/Polyglot downloads");
        if (!folder.exists && !folder.create()) {
            return PGHost.fail("Polyglot could not make a folder for downloads beside the project.");
        }
        return PGHost.ok({ path: folder.fsName });
    });

    /* One file for one market or for several: {variable, market |
       markets, path | id}, with neither path nor id meaning back to the
       master's. Giving five markets the same background is one decision,
       so it is one call and one undo step. */
    PGHost.register("setFile", function (args) {
        var markets = (args && args.markets) ? args.markets
            : ((args && args.market) ? [args.market] : []);
        var name = (args && args.variable) ? String(args.variable) : null;
        var path = (args && args.path) ? String(args.path) : null;
        /* A file already in the project is used where it stands rather
           than imported a second time: it is the person's own footage,
           in their own folders, and a copy of it in the market's Assets
           would be the same file twice in one project. */
        var already = (args && args.id) ? itemWithId(Number(args.id)) : null;
        var m;

        if (!markets.length || !name) {
            return PGHost.fail("Polyglot was not told which market and variable this file is for.");
        }
        if (args && args.id && !already) {
            return PGHost.fail("That footage is not in this project any more.");
        }
        if (already) {
            if (!(already instanceof FootageItem) || !already.file) {
                return PGHost.fail("'" + already.name + "' is not a file Polyglot can place.");
            }
            path = already.file.fsName;
        }

        var data = PGStore.read();
        var variable = variableNamed(data, name);
        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }
        if (variable.type !== "Footage") {
            return PGHost.fail("'" + name + (variable.type === "Text" ? "' takes words, not a file." : "' takes a pre-comp, not a file."));
        }
        if (path && !(new File(path)).exists) {
            return PGHost.fail("There is no file at " + path + ".");
        }

        /* every market checked before any is touched, so a refusal
           leaves nothing half done */
        var comps = [];
        for (m = 0; m < markets.length; m++) {
            comps.push(marketComps(String(markets[m])));
            if (comps[m].length === 0) {
                return PGHost.fail("'" + markets[m] + "' has not been localised yet.");
            }
        }

        return PGHost.undoGroup("Polyglot: set a file", function () {
            /* With no file at all this is a clear: the market's layers
               go back to the master's own footage, sized and timed as
               it was, so the comps are left as localising made them
               rather than holding the last thing somebody tried. */
            var clearing = !path;
            var settings = PGGet(data.settings || {}, name) || {};
            var said = { touched: 0, enlarged: [], animated: [], fitted: 0, placed: {} };
            var scales = [];
            var k;

            for (k = 0; k < markets.length; k++) {
                scales.push(placeInto(comps[k],
                    clearing ? null : (already || importOnce(path, String(markets[k]))),
                    variable, settings, String(markets[k]), data, said));
            }

            PGStore.update(function (d) {
                var i, market;
                notePlaced(d, said.placed);
                for (i = 0; i < markets.length; i++) {
                    market = String(markets[i]);
                    if (!PGHas(d.content, market)) {
                        d.content[market] = {};
                    }
                    if (clearing) {
                        delete d.content[market][name];
                    } else {
                        d.content[market][name] = { file: path, scale: scales[i] };
                    }
                }
                /* A file set here joins the variable's options, so the
                   next market picks it from a list instead of finding
                   it on disk again. The library builds itself out of
                   use: nobody has to set one up first. */
                if (!clearing) {
                    remember(d, name, path);
                }
            });

            return PGHost.ok({
                markets: markets,
                variable: name,
                file: path,
                cleared: clearing,
                layers: said.touched,
                enlarged: said.enlarged,
                animated: said.animated,
                fitted: said.fitted
            });
        });
    });

    /* One item into every layer carrying the mark in these comps, or
       with none, the master's back into them. Returns how far it was scaled in each; what a person should hear
       about is added to `said`. */
    function placeInto(comps, item, variable, settings, market, data, said) {
        var scale = {};
        var done = {};
        var i, j, layers, layer, home, outcome;

        for (i = 0; i < comps.length; i++) {
            layers = markedLayers(comps[i], variable.name, 0, {}, []);
            for (j = 0; j < layers.length; j++) {
                layer = layers[j];
                if (layer instanceof TextLayer) {
                    continue;
                }
                home = homeOf(layer, comps[i]);
                /* in a precomp two formats share, it is one layer */
                if (PGHas(done, keyOf(layer, home))) {
                    scale[comps[i].name] = done[keyOf(layer, home)];
                    continue;
                }
                said.touched++;
                if (!item) {
                    putBack(layer, home, market, variable.name, data, said);
                    continue;
                }
                outcome = placeFile(layer, item, variable, settings, home, market, data, said);
                if (variable.type === "Pre-comp") {
                    if (outcome.shortBy > 0.04) {
                        said.shortBy = Math.max(said.shortBy || 0, PGRound(outcome.shortBy));
                    }
                    if (!outcome.resized) {
                        /* the scale it has is the designer's own */
                        if (outcome.animated) {
                            said.animated.push({ comp: comps[i].name, layer: layer.name });
                        }
                        continue;
                    }
                    said.resized = { from: outcome.from, to: { w: item.width, h: item.height } };
                }
                done[keyOf(layer, home)] = PGRound(outcome.placed.scalePercent);
                scale[comps[i].name] = PGRound(outcome.placed.scalePercent);
                if (outcome.fitted) {
                    said.fitted++;
                }
                if (outcome.animated) {
                    said.animated.push({ comp: comps[i].name, layer: layer.name });
                }
                if (PGFit.footageNeedsAPerson(outcome.placed, 120)) {
                    said.enlarged.push({
                        comp: comps[i].name,
                        layer: layer.name,
                        percent: PGRound(outcome.placed.scalePercent)
                    });
                }
            }
        }
        return scale;
    }

    /* ---------- the options a variable can be set to ---------- */

    /* One list per variable, each entry {name, path}. The path is what
       is stored, not an imported item: every market imports into its
       own Assets folder, since removing a market takes its folder with
       it (host/localise.jsx). */
    function optionsFor(data, name) {
        var all = data.options || {};
        return PGGet(all, name) || [];
    }

    function indexOfPath(list, path) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i].path === path) {
                return i;
            }
        }
        return -1;
    }

    /* "/films/bg-forest-v2.mp4" -> "bg-forest-v2". The file's own name
       is the best first guess at what a person calls this version, and
       it can be renamed. */
    function nameFromPath(path) {
        var cut = String(path).replace(/\\/g, "/");
        var last = cut.substring(cut.lastIndexOf("/") + 1);
        var dot = last.lastIndexOf(".");
        return (dot > 0 ? last.substring(0, dot) : last) || last;
    }

    function remember(d, name, path) {
        if (!d.options) {
            d.options = {};
        }
        if (!d.options[name]) {
            d.options[name] = [];
        }
        if (indexOfPath(d.options[name], path) === -1) {
            d.options[name].push({ name: nameFromPath(path), path: path });
        }
    }

    /* Several at once, so a background that comes in ten versions is
       set up in one go rather than ten. Nothing is placed: these are
       the choices, and a market still has to be given one. */
    PGHost.register("addOptions", function (args) {
        var name = args ? String(args.variable) : "";
        var paths = (args && args.paths) ? args.paths : [];
        var data = PGStore.read();
        var variable = variableNamed(data, name);
        var missing = [];
        var i;

        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }
        if (variable.type !== "Footage") {
            return PGHost.fail("'" + name + (variable.type === "Text" ? "' takes words, not files." : "' takes a pre-comp, not files."));
        }
        for (i = 0; i < paths.length; i++) {
            if (!(new File(String(paths[i]))).exists) {
                missing.push(String(paths[i]));
            }
        }
        if (missing.length) {
            return PGHost.fail(missing.length === 1
                ? "There is no file at " + missing[0] + "."
                : missing.length + " of those files are not there any more.");
        }

        return PGHost.undoGroup("Polyglot: add options to '" + name + "'", function () {
            var was = optionsFor(data, name).length;
            var after = PGStore.update(function (d) {
                var j;
                for (j = 0; j < paths.length; j++) {
                    remember(d, name, String(paths[j]));
                }
            });
            var now = optionsFor(after, name);
            return PGHost.ok({ variable: name, options: now, added: now.length - was });
        });
    });

    PGHost.register("renameOption", function (args) {
        var name = args ? String(args.variable) : "";
        var path = args ? String(args.path) : "";
        var to = (args && args.name !== undefined && args.name !== null) ? String(args.name) : "";
        var data = PGStore.read();
        var list = optionsFor(data, name);
        var at = indexOfPath(list, path);
        var i;

        to = to.replace(/^\s+/, "").replace(/\s+$/, "");
        if (at === -1) {
            return PGHost.fail("'" + name + "' has no option for that file.");
        }
        if (!to.length) {
            return PGHost.fail("An option needs a name.");
        }
        if (to.length > 64) {
            return PGHost.fail("That name is too long. Keep it under 64 characters.");
        }
        for (i = 0; i < list.length; i++) {
            if (i !== at && list[i].name === to) {
                return PGHost.fail("'" + name + "' already has an option called '" + to + "'.");
            }
        }

        return PGHost.undoGroup("Polyglot: rename an option of '" + name + "'", function () {
            var after = PGStore.update(function (d) {
                d.options[name][at].name = to;
            });
            return PGHost.ok({ variable: name, options: optionsFor(after, name) });
        });
    });

    /* Taking an option off the list changes no comp: a market that was
       given this file keeps it, because the file is already in the
       project. It only stops being offered. */
    PGHost.register("forgetOption", function (args) {
        var name = args ? String(args.variable) : "";
        var path = args ? String(args.path) : "";
        var data = PGStore.read();
        var at = indexOfPath(optionsFor(data, name), path);

        if (at === -1) {
            return PGHost.fail("'" + name + "' has no option for that file.");
        }

        return PGHost.undoGroup("Polyglot: forget an option of '" + name + "'", function () {
            var after = PGStore.update(function (d) {
                d.options[name].splice(at, 1);
            });
            return PGHost.ok({
                variable: name,
                options: optionsFor(after, name),
                stillUsedBy: usersOf(after, name, path)
            });
        });
    });

    /* Which markets have been given this file. The caller passes the
       live markets where it already has them: working them out means
       walking the whole project, and the table asks this once per
       option. */
    function usersOf(data, name, path, markets) {
        var content = data.content || {};
        var out = [];
        var live = markets || PGLocalised.markets();
        var i, cell;
        for (i = 0; i < live.length; i++) {
            cell = PGGet(PGGet(content, live[i]) || {}, name);
            if (cell && cell.file === path) {
                out.push(live[i]);
            }
        }
        return out;
    }

    function variableNamed(data, name) {
        var i;
        for (i = 0; i < data.variables.length; i++) {
            if (data.variables[i].name === name) {
                return data.variables[i];
            }
        }
        return null;
    }

    /* Per file variable: its options, each with the markets using it. */
    function optionStates(data, variables, markets) {
        var out = {};
        var i, j, list, made;
        for (i = 0; i < variables.length; i++) {
            if (variables[i].type !== "Footage") {
                continue;
            }
            list = optionsFor(data, variables[i].name);
            made = [];
            for (j = 0; j < list.length; j++) {
                made.push({
                    name: list[j].name,
                    path: list[j].path,
                    usedBy: usersOf(data, variables[i].name, list[j].path, markets)
                });
            }
            out[variables[i].name] = made;
        }
        return out;
    }

    /* Per text variable: whether scaling is on, and what its layers are.
       "paragraph" text has a box with a size to fit; "point" text has
       none, so no amount of asking will shrink it (Spike 4). */
    function fitStates(data, variables) {
        var out = {};
        var comps = masterComps();
        var settings = data.settings || {};
        var i, j, v, layers, layer, paragraph, point, forAll;

        for (i = 0; i < variables.length; i++) {
            v = variables[i];
            if (v.type !== "Text") {
                continue;
            }
            paragraph = 0;
            point = 0;
            for (j = 0; j < comps.length; j++) {
                layers = markedLayers(comps[j], v.name, 0, {}, []);
                countKinds(layers);
            }
            forAll = (PGGet(settings, v.name) || {}).forAll || {};
            out[v.name] = {
                on: forAll.autoScale !== false,
                paragraph: paragraph,
                point: point,
                can: paragraph > 0
            };
        }
        return out;

        function countKinds(layers) {
            var k, text;
            for (k = 0; k < layers.length; k++) {
                if (!(layers[k] instanceof TextLayer)) {
                    continue;
                }
                try {
                    text = layers[k].property("Source Text").value;
                } catch (e) {
                    continue;
                }
                if (text.boxText) {
                    paragraph++;
                } else {
                    point++;
                }
            }
        }
    }

    /* One market's comps beside the master's, for the panel to show what
       has been written. Asked for when a market is opened, and not with
       the table, which is read after every word applied. */
    PGHost.register("marketFrames", function (args) {
        return PGHost.ok({ frames: PGLocalised.framesOf(args ? String(args.market) : "", PGStore.read()) });
    });

    PGHost.register("contentTable", function () {
        var data = PGStore.read();
        var content = data.content || {};
        var rows = [];
        var i, j, v, market, cells, resolved, flagged, whole, item;

        var variables = data.variables;

        /* Whether each text variable is set to scale, and whether its
           layers can be scaled at all. Worked out once over the master
           comps rather than per market: a market's comps are copies, so
           a headline that is point text in the master is point text in
           every one of them. */
        var fitting = fitStates(data, variables);

        /* Only markets the project still has comps for. A market whose
           comps were deleted by hand keeps its text, but there is
           nothing to type into until it is localised again. */
        var live = PGLocalised.markets();

        /* The files each Footage variable can be set to, and
           which markets have been given each one. Worked out once for
           the whole table rather than per cell. */
        var choices = optionStates(data, variables, live);

        /* What Check has to say about each of them, so that a cell is
           flagged here exactly when it is flagged there. */
        var items = PGCheck.items(data, live, false);
        var flags = {};
        for (i = 0; i < items.length; i++) {
            flags[items[i].key] = items[i];
        }

        var master = { market: null, label: "Master", cells: [] };
        for (j = 0; j < variables.length; j++) {
            v = variables[j];
            master.cells.push({
                variable: v.name,
                type: v.type,
                group: v.group || "",
                text: v.type === "Text" ? masterValue(v.name) : "",
                file: v.type === "Text" ? null : masterFile(v.name),
                comp: v.type === "Pre-comp" ? PGPrecomps.master(v.name) : null,
                from: null,
                set: true
            });
        }

        for (i = 0; i < live.length; i++) {
            market = live[i];
            cells = [];
            flagged = 0;

            for (j = 0; j < variables.length; j++) {
                v = variables[j];
                resolved = resolve(content, market, v.name, 0);
                whole = v.type === "Pre-comp" ? PGPrecomps.cell(content, market, v.name) : null;
                item = PGGet(flags, market + "/" + v.name);
                if (item && !item.accepted) {
                    flagged++;
                }
                cells.push({
                    variable: v.name,
                    type: v.type,
                    group: v.group || "",
                    text: resolved.text,
                    from: resolved.from,
                    loop: !!resolved.loop,
                    flag: item && !item.accepted ? item.issue : null,
                    /* Pre-comp: nothing chosen is an answer, the
                       master's, and not something missing */
                    set: v.type === "Text" ? !!resolved.text
                        : (whole ? !whole.gone : !!fileFor(content, market, v.name)),
                    comp: whole,
                    /* Footage: the file this market uses, and
                       how far it had to be scaled to fit. */
                    file: fileFor(content, market, v.name),
                    /* Footage: the versions this variable has
                       and which markets use them, so a market is picked
                       from a list rather than found on disk again. */
                    options: v.type === "Footage" ? PGGet(choices, v.name) : null,
                    enlargedTo: worstScale(content, market, v.name),
                    /* what the fit came out at, so Content can show it
                       beside the text the way the board does. The worst
                       comp, since that is the one a person would look
                       at; null when nothing was scaled. */
                    scaledTo: worstFit(content, market, v.name),
                    /* Text: whether it is set to shrink to fit, and
                       whether anything here can. The switch belongs
                       beside the words, where the person finds out that
                       they are too long. */
                    fit: v.type === "Text" ? PGGet(fitting, v.name) : null
                });
            }
            rows.push({ market: market, cells: cells, flagged: flagged, comps: marketComps(market).length });
        }

        return PGHost.ok({
            variables: variables,
            master: master,
            rows: rows,
            flagged: PGCheck.open(items)
        });

        /* setContent records the percentage per comp. The lowest of them
           is what Content shows: a variable is only as comfortable as
           its tightest format. */
        function worstFit(all, forMarket, name) {
            var perMarket = PGGet(all, forMarket);
            var entry = perMarket ? PGGet(perMarket, name) : null;
            var fits = entry ? entry.fit : null;
            if (!fits) {
                return null;
            }
            var worst = null;
            var comp;
            for (comp in fits) {
                if (!fits.hasOwnProperty(comp)) {
                    continue;
                }
                if (worst === null || fits[comp] < worst) {
                    worst = fits[comp];
                }
            }
            return (worst !== null && worst < 100) ? worst : null;
        }

        /* Footage errs the other way from text: the number that needs a
           person is the largest, not the smallest, because enlarging a
           file past its own size is what shows. */
        function worstScale(all, forMarket, name) {
            var perMarket = PGGet(all, forMarket);
            var entry = perMarket ? PGGet(perMarket, name) : null;
            var scales = entry ? entry.scale : null;
            if (!scales) {
                return null;
            }
            var most = null;
            var comp;
            for (comp in scales) {
                if (!scales.hasOwnProperty(comp)) {
                    continue;
                }
                if (most === null || scales[comp] > most) {
                    most = scales[comp];
                }
            }
            return (most !== null && most > 100) ? most : null;
        }
    });

    /* Write a value, and put it into the comps straight away. */
    PGHost.register("setContent", function (args) {
        var market = args ? String(args.market) : "";
        var name = args ? String(args.variable) : "";
        var text = (args && typeof args.text === "string") ? args.text : null;
        var from = (args && args.from) ? String(args.from) : null;

        var data = PGStore.read();
        var variable = variableNamed(data, name);

        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }
        if (!contains(PGLocalised.markets(), market)) {
            return PGHost.fail("'" + market + "' has no comps in this project. Localise it again first.");
        }
        if (from && from === market) {
            return PGHost.fail("A market cannot take its text from itself.");
        }
        if (from && !contains(PGLocalised.markets(), from)) {
            return PGHost.fail("'" + from + "' has no comps in this project.");
        }
        if (variable.type !== "Text") {
            return PGHost.fail("Only text is typed here. " + variable.type + " is chosen, not typed.");
        }

        return PGHost.undoGroup("Polyglot: " + name + " for " + market, function () {
            var after = PGStore.update(function (d) {
                if (!d.content) {
                    d.content = {};
                }
                if (!d.content[market]) {
                    d.content[market] = {};
                }
                if (from) {
                    d.content[market][name] = { from: from };
                } else if (text === null || text === "") {
                    delete d.content[market][name];
                } else {
                    d.content[market][name] = { text: text };
                }
            });

            /* and into the comps, now */
            var resolved = resolve(after.content, market, name, 0);
            if (resolved.loop) {
                return PGHost.fail("That would make two markets take their text from each other.");
            }
            var applied = writeInto(market, name, resolved.text, after);

            return PGHost.ok({
                market: market,
                variable: name,
                text: resolved.text,
                from: resolved.from,
                layers: applied.layers,
                scaled: applied.scaled
            });
        });
    });

    /* The text into the comps, and what came of it into the store. Two
       callers: typing it, and turning scale-to-fit on or off, which has
       to write the words again for the switch to mean anything. */
    function writeInto(market, name, text, data) {
        var applied = applyText(market, name, text, data);

        /* Keep what the fit came out at, per comp. Check needs it to
           flag anything below 70%, and recomputing there would mean
           measuring the whole project again for a number that was
           just worked out. */
        PGStore.update(function (d) {
            if (!d.content) {
                d.content = {};
            }
            if (!d.content[market]) {
                d.content[market] = {};
            }
            if (!d.content[market][name]) {
                d.content[market][name] = {};
            }
            d.content[market][name].fit = applied.fit;

            if (!d.designed) {
                d.designed = {};
            }
            var k;
            for (k in applied.learned) {
                if (applied.learned.hasOwnProperty(k)) {
                    d.designed[k] = applied.learned[k];
                }
            }
        });

        return applied;
    }

    /* Scale-to-fit, from where the words are typed rather than from the
       variable's settings in Connect. The setting is the variable's, so
       it holds in every market, and every market that has text for it is
       written again - a switch that only took effect where you happened
       to be standing would be a worse lie than no switch at all. */
    PGHost.register("setTextFit", function (args) {
        var name = args ? String(args.variable) : "";
        var on = !(args && args.on === false);
        var data = PGStore.read();
        var variable = variableNamed(data, name);

        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }
        if (variable.type !== "Text") {
            return PGHost.fail("Only text is scaled to fit.");
        }

        return PGHost.undoGroup("Polyglot: scale " + name + (on ? " to fit" : " no longer"), function () {
            var after = PGStore.update(function (d) {
                if (!d.settings) {
                    d.settings = {};
                }
                if (!d.settings[name]) {
                    d.settings[name] = { forAll: {}, perLayer: {} };
                }
                if (!d.settings[name].forAll) {
                    d.settings[name].forAll = {};
                }
                d.settings[name].forAll.autoScale = on;
            });

            var markets = PGLocalised.markets();
            var written = [];
            var scaled = [];
            var i, resolved, applied;

            for (i = 0; i < markets.length; i++) {
                resolved = resolve(after.content || {}, markets[i], name, 0);
                if (resolved.loop || !resolved.text) {
                    continue;           /* nothing of this market's to write */
                }
                applied = writeInto(markets[i], name, resolved.text, after);
                written.push(markets[i]);
                scaled = scaled.concat(applied.scaled || []);
                /* the designed sizes just learned matter to the next
                   market, so the store is read again */
                after = PGStore.read();
            }

            return PGHost.ok({
                variable: name,
                on: on,
                markets: written,
                scaled: scaled
            });
        });
    });

    /* Put the text on every marked layer in this market's comps: the
       text itself, the market's font, and the scale that makes it fit. */
    function applyText(market, name, text, data) {
        PGHost.trace("applyText " + market + "/" + name);
        var comps = marketComps(market);
        PGHost.trace("  comps: " + comps.length);
        /* The family the market is set to, and the PostScript name the
           chooser resolved for it. The family is what lets a layer keep
           the weight it was designed in: the stored PostScript name is
           one face, usually Regular, and writing it everywhere turned a
           Light headline into a Regular one. */
        var family = (data.marketFonts && PGGet(data.marketFonts, market)) || data.defaultFont || null;
        var fallbackFont = (data.marketFontsPS && PGGet(data.marketFontsPS, market)) || data.defaultFontPS || null;
        if (!fallbackFont) {
            fallbackFont = resolvePostScript(family);
        }
        var faces = {};
        var settings = (data.settings && data.settings[name] && data.settings[name].forAll) || {};
        var autoScale = settings.autoScale !== false;

        var touched = 0;
        var scaled = [];
        var fit = {};
        var i, j, layers, layer;

        /* What each marked layer was designed at, remembered the first
           time Polyglot touches it so that every later write fits from
           the design rather than from the last shrink. */
        var designed = data.designed || {};
        var learned = {};

        var measured = null;
        var measuredFor = null;

        for (i = 0; i < comps.length; i++) {
            layers = markedLayers(comps[i], name, 0, {}, []);
            for (j = 0; j < layers.length; j++) {
                layer = layers[j];
                if (!(layer instanceof TextLayer)) {
                    continue;
                }
                touched++;
                /* By the comp it is in, not the output it was reached
                   through: two precomps can each have a "Title". What
                   was learned before that was so is still good. */
                var key = homeOf(layer, comps[i]).name + "\u0000" + layer.name;
                var before = comps[i].name + "\u0000" + layer.name;
                var base = PGGet(designed, key);
                if (!base && PGHas(designed, before)) {
                    base = designed[before];
                    learned[key] = base;
                }
                if (!base) {
                    var asDesigned = layer.property("Source Text").value;
                    base = {
                        size: asDesigned.fontSize,
                        leading: asDesigned.leading,
                        autoLeading: asDesigned.autoLeading,
                        style: styleOf(asDesigned)
                    };
                    designed[key] = base;
                    learned[key] = base;
                } else if (!base.style) {
                    /* learned before the style was kept: take it now,
                       from the layer as it stands */
                    base.style = styleOf(layer.property("Source Text").value);
                    designed[key] = base;
                    learned[key] = base;
                }

                /* This layer's own face: the market's family in the
                   weight the layer was designed in, where that family
                   has one. */
                var font = faceFor(family, base.style, fallbackFont, faces);

                /* One measurement per string and face. The width of a
                   string at a given size depends on the font and the
                   characters, not on which comp the layer sits in, so
                   measuring per layer would make five throwaway layers
                   where one will do - but two layers in two weights are
                   two different measurements. */
                if (autoScale && text && measuredFor !== text + "\u0000" + font) {
                    PGHost.trace("  measuring");
                    measured = measurePointText(layer, text, font);
                    measuredFor = text + "\u0000" + font;
                    PGHost.trace("  measured: " + (measured ? measured.widthPerPoint + " per point" : "failed"));
                }

                PGHost.trace("  writeOne " + comps[i].name + " / " + layer.name);
                var result = writeOne(layer, text, font, autoScale, measured, base);
                PGHost.trace("  wrote: " + (result ? result.percent : "nothing"));
                if (result) {
                    fit[comps[i].name] = PGRound(result.percent);
                    if (result.percent < 100) {
                        scaled.push({
                            comp: comps[i].name,
                            layer: layer.name,
                            percent: PGRound(result.percent)
                        });
                    }
                }
            }
        }
        return { layers: touched, scaled: scaled, fit: fit, learned: learned };
    }

    /* A layer with its own leading, rather than After Effects' automatic
       1.2x which already follows the font size. */
    function hasOwnLeading(base) {
        return !!base && base.autoLeading === false &&
            isFinite(base.leading) && base.leading > 0;
    }

    function resolvePostScript(family) {
        return styledPostScript(family, "Regular");
    }

    /* One family, one weight, one PostScript name - or nothing, if this
       family has no such weight or this host cannot look fonts up. */
    function styledPostScript(family, style) {
        if (!family || !style || !app.fonts ||
                typeof app.fonts.getFontsByFamilyNameAndStyleName !== "function") {
            return null;
        }
        var found = app.fonts.getFontsByFamilyNameAndStyleName(String(family), String(style));
        if (found && found.length && found[0].isSubstitute !== true) {
            return String(found[0].postScriptName);
        }
        return null;
    }

    /* The weight a layer was designed in, kept across the change of
       family: Light headlines stay light in every market whose font has
       a Light. Where it does not, the market's own face is used, which
       is what the chooser resolved - so the text is never left in a font
       the market cannot read. */
    function faceFor(family, style, fallback, cache) {
        if (!family || !style) {
            return fallback;
        }
        var key = family + "\u0000" + style;
        if (PGHas(cache, key)) {
            return cache[key];
        }
        var face = styledPostScript(family, style) || fallback;
        cache[key] = face;
        return face;
    }

    function styleOf(doc) {
        try {
            return doc.fontStyle ? String(doc.fontStyle) : null;
        } catch (e) {
            return null;
        }
    }

    function writeOne(layer, text, font, autoScale, measured, base) {
        var prop = layer.property("Source Text");
        var doc = prop.value;
        /* The size this layer was designed at, not the size it happens to
           be now: fitting shrinks the type, and fitting again from the
           shrunken size would ratchet the text down a little further on
           every write and never let a shorter string come back up. */
        var startSize = (base && isFinite(base.size) && base.size > 0)
            ? base.size
            : doc.fontSize;

        doc.text = text;
        prop.setValue(doc);

        /* The font is set separately, and a refusal does not lose the
           text: the words matter more than the face, and Check is where a
           font problem belongs. */
        if (font) {
            try {
                var withFont = prop.value;
                withFont.font = font;
                prop.setValue(withFont);
            } catch (e) {
                /* left as it was */
            }
        }

        /* Spike 4a: paragraph text cannot be measured, so the fit is
           computed from one measurement of the same string as point
           text, which is never hidden. */
        var box = prop.value.boxText ? prop.value.boxTextSize : null;
        if (!autoScale || !box || !text) {
            return { percent: 100 };
        }

        if (!measured) {
            return { percent: 100, couldNotMeasure: true };
        }

        var doc3 = prop.value;

        /* The leading belongs to the layer, while one measurement is
           shared by every layer this write touches, so it is put back
           here rather than in the probe. */
        var usable = measured;
        if (hasOwnLeading(base) && startSize > 0) {
            usable = {
                widthPerPoint: measured.widthPerPoint,
                lineHeightPerPoint: measured.lineHeightPerPoint,
                leadingPerPoint: base.leading / startSize,
                characters: measured.characters
            };
        }

        PGHost.trace("    fitting " + startSize + "pt into " + box[0] + "x" + box[1]);
        var result = PGFit.textToFitComputed(startSize, { w: box[0], h: box[1] }, usable, {
            text: text,
            minPercent: MIN_PERCENT,
            margin: MARGIN
        });

        PGHost.trace("    fitted to " + result.fontSize);

        /* Written even when nothing was scaled: the layer may be carrying
           a shrink from an earlier, longer string, and a string that fits
           at full size has to put the design back. */
        var ratio = result.fontSize / startSize;
        doc3.fontSize = result.fontSize;

        /* Leading is absolute pixels in After Effects, not a ratio.
           Setting a smaller fontSize leaves the lines exactly as far
           apart as they were, so a block designed at 255pt keeps 255px
           between its lines however small the type gets: in a 238px box
           every line but the first is clipped away, and sourceRectAtTime
           reports only the visible line, so the overflow does not even
           show up in a measurement. The fit model assumes the leading
           shrinks with the type, so make that true. */
        if (hasOwnLeading(base)) {
            doc3.leading = base.leading * ratio;
            PGHost.trace("    leading " + doc3.leading);
        }
        prop.setValue(doc3);
        PGHost.trace("    applied");
        return result;
    }

    /* One measurement, on a throwaway point-text layer with the same font
       and string. Point text is never hidden, and its width is exactly
       linear in font size, so this gives the width of one unwrapped line
       at any size. The layer is removed again; the caller's undo group
       covers it either way. */
    function measurePointText(layer, text, font) {
        var comp = layer.containingComp;
        var probe = null;
        try {
            probe = comp.layers.addText(text);
            var prop = probe.property("Source Text");
            var doc = prop.value;
            doc.fontSize = MEASURE_AT;
            if (font) {
                try {
                    doc.font = font;
                } catch (e) {
                    /* the face is not the point of the measurement */
                }
            }
            prop.setValue(doc);

            var rect = probe.sourceRectAtTime(0, false);
            var source = layer.property("Source Text").value;
            var leading = source.autoLeading === false && source.leading
                ? source.leading / Math.max(1, source.fontSize)
                : 1.2;

            probe.remove();
            probe = null;

            if (!rect || rect.width <= 0) {
                return null;
            }
            return {
                widthPerPoint: rect.width / MEASURE_AT,
                lineHeightPerPoint: rect.height / MEASURE_AT,
                leadingPerPoint: leading,
                characters: Math.max(1, String(text).length)
            };
        } catch (e2) {
            if (probe) {
                try { probe.remove(); } catch (e3) { /* nothing more to do */ }
            }
            return null;
        }
    }



    function PGRound(n) {
        return Math.round(n * 10) / 10;
    }

    function variableNamed(data, name) {
        var i;
        for (i = 0; i < data.variables.length; i++) {
            if (data.variables[i].name === name) {
                return data.variables[i];
            }
        }
        return null;
    }

    function contains(list, v) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] === v) {
                return true;
            }
        }
        return false;
    }

    /* the file where the person put it, before a second copy */
    function withPath(path) {
        var proj = app.project;
        var i, it;
        for (i = 1; i <= proj.numItems; i++) {
            it = proj.item(i);
            if (it instanceof FootageItem && it.file && it.file.fsName === path) {
                return it;
            }
        }
        return null;
    }

    /* A market's own file into one comp of its own. */
    PGContent.placeFileOf = function (market, variable, path, comp, said) {
        var data = PGStore.read();
        if (!(new File(path)).exists) {
            return;
        }
        said.placed = {};
        placeInto([comp], withPath(path) || importOnce(path, market), variable, PGGet(data.settings, variable.name) || {}, market, data, said);
        PGStore.update(function (d) {
            notePlaced(d, said.placed);
        });
    };

    /* The item for a path: the one that is there, or the file brought
       in, or null when there is neither. */
    PGContent.itemForFile = function (path, market) {
        return withPath(path) || ((new File(path)).exists ? importOnce(path, market) : null);
    };

    PGContent.resolve = resolve;
    PGContent.writeInto = writeInto;
    PGContent.marketComps = marketComps;
    PGContent.markedLayers = markedLayers;
    PGContent.masterSource = masterSource;
    PGContent.placeInto = placeInto;
    PGContent.notePlaced = notePlaced;
    PGContent.keyOf = keyOf;
    PGContent.knownOf = knownOf;
    PGContent.stanceOf = stanceOf;
    PGContent.itemById = itemById;
    PGContent.folderPathOf = folderPathOf;
    PGContent.variableNamed = variableNamed;

    /* A comp just copied for a market holds the master's words. What
       each of its text layers was designed at is learned from it first:
       another comp may have a layer of the same name at another size. */
    PGContent.fillWords = function (market, comp, fresh, said) {
        var data = PGStore.read();
        var seeds = {};
        var i, j, v, layers, doc, resolved, applied;
        for (i = 0; i < data.variables.length; i++) {
            v = data.variables[i];
            if (v.type !== "Text") {
                continue;
            }
            layers = markedLayers(comp, v.name, 0, {}, []);
            if (!layers.length) {
                continue;
            }
            for (j = 0; fresh && j < layers.length; j++) {
                if (layers[j] instanceof TextLayer) {
                    doc = layers[j].property("Source Text").value;
                    seeds[homeOf(layers[j], comp).name + "\u0000" + layers[j].name] = {
                        size: doc.fontSize, leading: doc.leading, autoLeading: doc.autoLeading, style: styleOf(doc)
                    };
                }
            }
            data = PGStore.update(function (d) {
                var k;
                for (k in seeds) {
                    if (PGHas(seeds, k)) {
                        d.designed[k] = seeds[k];
                    }
                }
            });
            resolved = resolve(data.content, market, v.name, 0);
            if (resolved.loop || !resolved.text) {
                continue;
            }
            applied = writeInto(market, v.name, resolved.text, data);
            said.words++;
            said.scaled = said.scaled.concat(applied.scaled || []);
            data = PGStore.read();
        }
    };
}());
