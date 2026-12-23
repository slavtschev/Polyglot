/*
    export.jsx  -  the Export tab.

    BUILD-BRIEF.md: "Tree with Master and Localised folders. A preset per
    folder, with a per-comp override. Save-to folder; 'match the
    project's folders'. 'N items not reviewed' is a warning, not a block.
    Send adds each comp to the Render Queue with its preset, then to
    Media Encoder."

    Spike 2 found the two things that make a send work, and both are
    easy to get wrong because neither fails loudly:

      queueInAME sends every item whose render flag is on, not the ones
      you just added. So anything already in the queue has its flag
      cleared first - and put back afterwards, because clearing it and
      walking away is itself the damage.

      An item with templates applied but no output file sits at
      NEEDS_OUTPUT, and queueInAME then does nothing at all, silently,
      without even launching Media Encoder. So every item gets a file.

    ES3 only.
*/

(function () {

    /* ---------- the tree of what can be exported ---------- */

    PGHost.register("exportTree", function () {
        var data = PGStore.read();
        var master = [];
        var localised = [];
        var i, comp, item;

        for (i = 0; i < data.outputs.length; i++) {
            item = itemById(data.outputs[i].id);
            if (item && item instanceof CompItem) {
                master.push({
                    comp: item.name,
                    id: item.id,
                    folder: folderPath(item),
                    market: null
                });
            }
        }

        /* Only markets whose comps are in the project. Offering to
           render a market that has none is how a render queue ends up
           with items pointing at nothing. */
        var live = PGLocalised.markets();

        for (i = 0; i < live.length; i++) {
            localised = localised.concat(compsForMarket(data, live[i]));
        }

        return PGHost.ok({
            master: master,
            localised: localised,
            markets: live,
            folders: foldersIn(master),
            presets: data.presets || [],
            folderPresets: data.folderPresets || {},
            compPresets: data.compPresets || {},
            saveTo: data.saveTo || "",
            matchFolders: data.matchFolders !== false,
            notReviewed: notReviewed(data)
        });
    });

    function compsForMarket(data, market) {
        var out = [];
        var i, comp, source;
        for (i = 0; i < data.outputs.length; i++) {
            comp = compNamed(PGName.nameFor(data.outputs[i].name, market, PGName.scheme(data)));
            if (!comp) {
                continue;
            }
            source = itemById(data.outputs[i].id);
            out.push({
                comp: comp.name,
                id: comp.id,
                /* the folder it came from in Output, so the export mirrors
                   the project rather than the Localised tree */
                folder: source ? folderPath(source) : "",
                market: market
            });
        }
        return out;
    }

    /* Where an output sits under Output, as a path. The Output folder
       itself is not repeated. */
    function folderPath(item) {
        var parts = [];
        var folder = item.parentFolder;
        while (folder && folder !== app.project.rootFolder) {
            parts.unshift(folder.name);
            folder = folder.parentFolder;
        }
        if (parts.length && parts[0] === "Output") {
            parts.shift();
        }
        return parts.join("/");
    }

    function foldersIn(list) {
        var seen = {};
        var out = [];
        var i;
        for (i = 0; i < list.length; i++) {
            if (!PGHas(seen, list[i].folder)) {
                seen[list[i].folder] = true;
                out.push(list[i].folder);
            }
        }
        return out;
    }

    function notReviewed(data) {
        /* Check's own count, so the two tabs agree. A warning, never a
           block: the brief is explicit about that. */
        var answer = JSON.parse(PGHost.call("checkItems", "{}"));
        if (!answer.ok) {
            return 0;
        }
        var n = 0;
        var i;
        for (i = 0; i < answer.data.items.length; i++) {
            if (!answer.data.items[i].accepted) {
                n++;
            }
        }
        return n;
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

    /* ---------- presets ---------- */

    PGHost.register("renderTemplates", function () {
        var rq = app.project.renderQueue;
        var temp = null;
        var render = [];
        var output = [];

        /* The template lists live on a queue item, so one is borrowed and
           removed again. */
        var comps = compsInProject();
        if (comps.length === 0) {
            return PGHost.fail("There are no comps to read render templates from.");
        }

        return PGHost.undoGroup("Polyglot: read the render templates", function () {
            try {
                temp = rq.items.add(comps[0]);
                render = asArray(temp.templates);
                output = asArray(temp.outputModule(1).templates);
            } finally {
                if (temp) {
                    try {
                        temp.remove();
                    } catch (e) {
                        /* nothing more to do */
                    }
                }
            }
            return PGHost.ok({ render: render, output: output });
        });
    });

    function compsInProject() {
        var proj = app.project;
        var out = [];
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof CompItem) {
                out.push(proj.item(i));
            }
        }
        return out;
    }

    function asArray(value) {
        var out = [];
        var i;
        if (!value) {
            return out;
        }
        for (i = 0; i < value.length; i++) {
            out.push(String(value[i]));
        }
        return out;
    }

    PGHost.register("savePreset", function (args) {
        var name = (args && args.name) ? String(args.name).replace(/^\s+|\s+$/g, "") : "";
        var render = (args && args.render) ? String(args.render) : "";
        var output = (args && args.output) ? String(args.output) : "";
        var was = (args && args.was) ? String(args.was) : null;

        if (!name) {
            return PGHost.fail("A preset needs a name.");
        }
        if (!render || !output) {
            return PGHost.fail("A preset needs a render settings template and an output module template.");
        }

        var data = PGStore.read();
        var i;
        for (i = 0; i < (data.presets || []).length; i++) {
            if (data.presets[i].name === name && name !== was) {
                return PGHost.fail("There is already a preset called '" + name + "'.");
            }
        }

        return PGHost.undoGroup("Polyglot: save the preset '" + name + "'", function () {
            var after = PGStore.update(function (d) {
                if (!d.presets) {
                    d.presets = [];
                }
                var at = -1;
                var k;
                for (k = 0; k < d.presets.length; k++) {
                    if (d.presets[k].name === was) {
                        at = k;
                    }
                }
                if (at === -1) {
                    d.presets.push({ name: name, render: render, output: output });
                } else {
                    d.presets[at] = { name: name, render: render, output: output };
                }
            });
            return PGHost.ok({ presets: after.presets });
        });
    });

    PGHost.register("deletePreset", function (args) {
        var name = args ? String(args.name) : "";
        return PGHost.undoGroup("Polyglot: delete the preset '" + name + "'", function () {
            var after = PGStore.update(function (d) {
                var kept = [];
                var k;
                for (k = 0; k < (d.presets || []).length; k++) {
                    if (d.presets[k].name !== name) {
                        kept.push(d.presets[k]);
                    }
                }
                d.presets = kept;
                for (k in d.folderPresets) {
                    if (d.folderPresets.hasOwnProperty(k) && d.folderPresets[k] === name) {
                        delete d.folderPresets[k];
                    }
                }
                for (k in d.compPresets) {
                    if (d.compPresets.hasOwnProperty(k) && d.compPresets[k] === name) {
                        delete d.compPresets[k];
                    }
                }
            });
            return PGHost.ok({ presets: after.presets });
        });
    });

    /* Which preset a folder uses, which one a single comp uses instead,
       where to save, and whether to mirror the project's folders. */
    PGHost.register("setExportChoice", function (args) {
        var what = args ? String(args.what) : "";
        var key = (args && args.key !== undefined) ? String(args.key) : "";
        var value = (args && args.value !== undefined && args.value !== null) ? String(args.value) : null;

        return PGHost.undoGroup("Polyglot: export settings", function () {
            var after = PGStore.update(function (d) {
                if (what === "folder") {
                    if (!d.folderPresets) { d.folderPresets = {}; }
                    if (value) { d.folderPresets[key] = value; } else { delete d.folderPresets[key]; }
                } else if (what === "comp") {
                    if (!d.compPresets) { d.compPresets = {}; }
                    if (value) { d.compPresets[key] = value; } else { delete d.compPresets[key]; }
                } else if (what === "saveTo") {
                    d.saveTo = value || "";
                } else if (what === "matchFolders") {
                    d.matchFolders = value === "true";
                }
            });
            return PGHost.ok({
                folderPresets: after.folderPresets,
                compPresets: after.compPresets,
                saveTo: after.saveTo,
                matchFolders: after.matchFolders
            });
        });
    });

    /* ---------- the send ----------

       Two ways out, because they fail differently.

       The Render Queue is After Effects' own: the items land in it with
       their templates and their output files, and the person presses
       Render. Nothing leaves After Effects, nothing depends on Dynamic
       Link, and what Polyglot set is what renders.

       Media Encoder is the other, and it is the one with the traps
       Spike 2 found. It renders in the background, which is the reason
       to want it. */

    /* What every send needs before it can start: something ticked, a
       folder that is still there. Returns the folder, or an error. */
    function sendable(wanted, data) {
        if (wanted.length === 0) {
            return { error: "Nothing is ticked to export." };
        }
        if (!data.saveTo) {
            return { error: "Choose a folder to save the exports into first." };
        }
        var root = new Folder(data.saveTo);
        if (!root.exists) {
            return { error: "The folder '" + data.saveTo + "' is not there any more." };
        }
        return { root: root };
    }

    PGHost.register("addToRenderQueue", function (args) {
        var wanted = (args && args.comps) ? args.comps : [];
        var data = PGStore.read();
        var ready = sendable(wanted, data);

        if (ready.error) {
            return PGHost.fail(ready.error);
        }

        var rq = app.project.renderQueue;
        var before = rq.numItems;

        return PGHost.undoGroup("Polyglot: add to the Render Queue", function () {
            var taken = {};
            var ours = [];
            var problems = [];
            var queued = 0;
            var j;

            for (j = 0; j < wanted.length; j++) {
                try {
                    ours.push(queueOne(wanted[j], data, ready.root, rq, taken));
                } catch (e) {
                    problems.push(wanted[j].comp + ": " + String(e.message || e));
                }
            }

            for (j = 0; j < ours.length; j++) {
                if (ours[j].status === String(RQItemStatus.QUEUED)) {
                    queued++;
                }
            }

            if (queued === 0) {
                return PGHost.fail("None of the comps could be queued. " +
                    (problems.length ? problems[0] : "Check the preset's templates."));
            }

            return PGHost.ok({
                queued: ours.length,
                ready: queued,
                comps: ours,
                presets: presetsUsed(ours),
                saveTo: data.saveTo,
                matchFolders: data.matchFolders !== false,
                problems: problems,
                existingLeftAlone: before
            });
        });
    });

    /* Bring the Render Queue panel to the front, so "press Render" has
       something to point at. */
    PGHost.register("showRenderQueue", function () {
        try {
            app.executeCommand(app.findMenuCommandId("Render Queue"));
            return PGHost.ok({ opened: true });
        } catch (e) {
            return PGHost.ok({ opened: false, why: "Open Window > Render Queue yourself." });
        }
    });

    PGHost.register("sendToMediaEncoder", function (args) {
        var wanted = (args && args.comps) ? args.comps : [];
        var data = PGStore.read();
        var ready = sendable(wanted, data);

        if (ready.error) {
            return PGHost.fail(ready.error);
        }
        var root = ready.root;

        var rq = app.project.renderQueue;

        /* Who was in the queue before, and what their render flags were:
           queueInAME sends everything flagged, so theirs come off - and
           go back on afterwards, whatever happens. */
        var theirs = [];
        var i, j, item;
        for (i = 1; i <= rq.numItems; i++) {
            theirs.push({ index: i, render: rq.item(i).render });
        }

        var ours = [];
        var taken = {};
        var problems = [];
        var sent = false;
        var sendError = null;

        try {
            for (i = 0; i < theirs.length; i++) {
                try {
                    rq.item(theirs[i].index).render = false;
                } catch (e) {
                    problems.push("Could not take item " + theirs[i].index + " out of the render: " + String(e.message || e));
                }
            }

            for (j = 0; j < wanted.length; j++) {
                try {
                    ours.push(queueOne(wanted[j], data, root, rq, taken));
                } catch (e2) {
                    problems.push(wanted[j].comp + ": " + String(e2.message || e2));
                }
            }

            var ready = 0;
            for (j = 0; j < ours.length; j++) {
                if (ours[j].status === String(RQItemStatus.QUEUED)) {
                    ready++;
                }
            }

            if (ready === 0) {
                return PGHost.fail("None of the comps could be queued, so nothing was sent. " +
                    (problems.length ? problems[0] : "Check the preset's templates."));
            }

            try {
                if (typeof rq.queueInAME !== "function") {
                    sendError = "This version of After Effects cannot send to Media Encoder.";
                } else {
                    rq.queueInAME(false);
                    sent = true;
                }
            } catch (e3) {
                sendError = String(e3.message || e3);
            }
        } finally {
            /* their flags go back, always */
            for (i = 0; i < theirs.length; i++) {
                try {
                    rq.item(theirs[i].index).render = theirs[i].render;
                } catch (e4) {
                    problems.push("Could not restore item " + theirs[i].index + ": " + String(e4.message || e4));
                }
            }
        }

        if (!sent) {
            return PGHost.fail(sendError || "Media Encoder did not take the queue.");
        }

        return PGHost.ok({
            queued: ours.length,
            comps: ours,
            presets: presetsUsed(ours),
            saveTo: data.saveTo,
            matchFolders: data.matchFolders !== false,
            problems: problems,
            existingLeftAlone: theirs.length
        });
    });

    /* By id, because any comp in the project can be sent and two of
       them can have one name. The name is for a list read before the
       project was reopened. */
    function compWanted(wanted) {
        var item = wanted.id ? itemById(Number(wanted.id)) : null;
        if (item && item instanceof CompItem && item.name === wanted.comp) {
            return item;
        }
        return compNamed(wanted.comp);
    }

    /* One comp: its preset, its output file, its render flag. */
    function queueOne(wanted, data, root, rq, taken) {
        var comp = compWanted(wanted);
        if (!comp) {
            throw new Error("the comp is no longer in the project");
        }

        var presetName = presetFor(wanted, data);
        var preset = presetNamed(data, presetName);
        if (!preset) {
            throw new Error("no preset is set for it");
        }

        var item = rq.items.add(comp);
        item.applyTemplate(preset.render);

        var om = item.outputModule(1);
        om.applyTemplate(preset.output);

        /* Without a file the item sits at NEEDS_OUTPUT and the send does
           nothing at all, silently. Spike 2. */
        om.file = new File(outputPath(wanted, data, root, om, taken));
        item.render = true;

        return {
            comp: comp.name,
            preset: presetName,
            file: om.file.fsName,
            status: String(item.status)
        };
    }

    /* Which preset: the comp's own if it has one, else its folder's,
       else whatever is set for everything else. */
    function presetFor(wanted, data) {
        var compPresets = data.compPresets || {};
        var folderPresets = data.folderPresets || {};
        var chosen = PGGet(compPresets, wanted.comp);
        if (chosen) {
            return chosen;
        }
        chosen = PGGet(folderPresets, wanted.folder);
        if (chosen) {
            return chosen;
        }
        /* "*" is the everything-else key, and it is also the name of
           ExtendScript's multiply method on Object.prototype: read with
           brackets it is a function on every object, so this branch was
           taken every time and every export failed with "no preset is
           set for it". */
        chosen = PGGet(folderPresets, "*");
        if (chosen) {
            return chosen;
        }
        return (data.presets && data.presets.length) ? data.presets[0].name : null;
    }

    function presetNamed(data, name) {
        var i;
        for (i = 0; i < (data.presets || []).length; i++) {
            if (data.presets[i].name === name) {
                return data.presets[i];
            }
        }
        return null;
    }

    /* "Match the project's folders": Master beside each market, and the
       Output folder's own shape inside both. Otherwise everything lands
       in one folder. */
    function outputPath(wanted, data, root, om, taken) {
        var ext = extensionOf(om);
        if (data.matchFolders === false) {
            return free(root.fsName + "/" + wanted.comp, ext, taken);
        }
        /* a comp picked out of the whole project is neither a master
           nor a market's: only its own folder is said */
        var parts = wanted.any ? [] : [wanted.market ? wanted.market : "Master"];
        if (wanted.folder) {
            parts.push(wanted.folder);
        }
        var folder = parts.length ? ensureFolder(root.fsName + "/" + parts.join("/")) : root;
        return free(folder.fsName + "/" + wanted.comp, ext, taken);
    }

    /* Two comps of one name in one send would render over each other. */
    function free(path, ext, taken) {
        var at = path + ext;
        var n = 2;
        while (PGHas(taken, at)) {
            at = path + " " + n + ext;
            n++;
        }
        taken[at] = true;
        return at;
    }

    /* After Effects adds its own extension, but a path without one makes
       the queue item look wrong in the UI, so the template's is used. */
    function extensionOf(om) {
        try {
            var current = om.file ? String(om.file.name) : "";
            var dot = current.lastIndexOf(".");
            if (dot > 0) {
                return current.substring(dot);
            }
        } catch (e) {
            /* fall through */
        }
        return "";
    }

    function ensureFolder(path) {
        var folder = new Folder(path);
        if (!folder.exists) {
            folder.create();
        }
        return folder;
    }

    function presetsUsed(list) {
        var seen = {};
        var out = [];
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i].preset && !PGHas(seen, list[i].preset)) {
                seen[list[i].preset] = true;
                out.push(list[i].preset);
            }
        }
        return out;
    }

    PGHost.register("openMediaEncoder", function () {
        try {
            app.executeCommand(app.findMenuCommandId("Add to Adobe Media Encoder Queue"));
            return PGHost.ok({ opened: true });
        } catch (e) {
            return PGHost.ok({ opened: false, why: "Open Media Encoder yourself; the queue is already there." });
        }
    });

    /* A folder to save into, chosen the way After Effects chooses one. */
    PGHost.register("chooseSaveFolder", function () {
        var folder = Folder.selectDialog("Where should the exports go?");
        if (!folder) {
            return PGHost.ok({ cancelled: true });
        }
        return PGHost.undoGroup("Polyglot: choose the export folder", function () {
            var after = PGStore.update(function (d) {
                d.saveTo = folder.fsName;
            });
            return PGHost.ok({ saveTo: after.saveTo });
        });
    });
}());
