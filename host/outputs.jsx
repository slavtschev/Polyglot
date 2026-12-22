/*
    outputs.jsx  -  Setup step 2.

    BUILD-BRIEF.md: "Folder tree of the project. Ticking a folder selects
    everything inside. Comps selected in the Project panel are ticked
    automatically."

    So the host's job is to hand over the project's shape - folders and the
    comps in them - plus what the user has selected in After Effects' own
    Project panel. Which of those become outputs is the panel's business,
    and it is kept in the store.

    Only comps can be an output, so footage is left out of the tree. A
    folder with no comps anywhere inside it is left out too: it is not
    something to tick.

    Item ids are persistent in the project file, so they are what the store
    keeps. Names are carried as well, so a stored output can still be named
    in a message if its comp has since gone.

    ES3 only.
*/

(function () {

    PGHost.register("projectTree", function () {
        var proj = app.project;
        if (!proj) {
            return PGHost.fail("No project is open in After Effects.");
        }

        var chosen = selectedInProjectPanel();

        var root = {
            id: 0,
            name: proj.rootFolder.name,
            kind: "folder",
            children: childrenOf(proj.rootFolder, chosen, 0)
        };

        return PGHost.ok({
            tree: root.children,
            comps: countComps(root.children),
            selectedInProject: countTicked(root.children)
        });


        function childrenOf(folder, chosen, depth) {
            if (depth > 12) {
                return [];
            }
            var out = [];
            var i, it, kids;

            for (i = 1; i <= folder.numItems; i++) {
                it = folder.item(i);

                if (it instanceof FolderItem) {
                    kids = childrenOf(it, chosen, depth + 1);
                    /* a folder with no comps inside is nothing to tick */
                    if (countComps(kids) > 0) {
                        out.push({
                            id: it.id,
                            name: it.name,
                            kind: "folder",
                            children: kids
                        });
                    }
                } else if (it instanceof CompItem) {
                    out.push({
                        id: it.id,
                        name: it.name,
                        kind: "comp",
                        width: it.width,
                        height: it.height,
                        duration: Math.round(it.duration * 100) / 100,
                        selectedInProject: !!chosen[it.id],
                        children: []
                    });
                }
            }
            out.sort(byFolderThenName);
            return out;
        }

        function byFolderThenName(a, b) {
            if (a.kind !== b.kind) {
                return a.kind === "folder" ? -1 : 1;
            }
            if (a.name === b.name) {
                return 0;
            }
            return a.name < b.name ? -1 : 1;
        }

        function countComps(nodes) {
            var n = 0;
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (nodes[i].kind === "comp") {
                    n++;
                } else {
                    n += countComps(nodes[i].children);
                }
            }
            return n;
        }

        function countTicked(nodes) {
            var n = 0;
            var i;
            for (i = 0; i < nodes.length; i++) {
                if (nodes[i].kind === "comp") {
                    if (nodes[i].selectedInProject) {
                        n++;
                    }
                } else {
                    n += countTicked(nodes[i].children);
                }
            }
            return n;
        }
    });


    /* What is selected in After Effects' own Project panel, as an id set. */
    function selectedInProjectPanel() {
        var chosen = {};
        var sel, i;
        try {
            sel = app.project.selection;
        } catch (e) {
            return chosen;
        }
        for (i = 0; i < sel.length; i++) {
            if (sel[i] instanceof CompItem) {
                chosen[sel[i].id] = true;
            }
        }
        return chosen;
    }


    /* The chosen outputs are stored by item id, and an id whose comp has
       been deleted is simply not found again: the comp used to drop out
       of every count with nothing said. Say it instead. */
    PGHost.register("getOutputs", function () {
        var data = PGStore.read();
        var live = [];
        var missing = [];
        var i, item;

        for (i = 0; i < data.outputs.length; i++) {
            item = itemById(data.outputs[i].id);
            if (item && item instanceof CompItem) {
                live.push({ id: item.id, name: item.name });
            } else {
                missing.push(data.outputs[i].name);
            }
        }

        return PGHost.ok({ outputs: live, missing: missing });
    });

    /* Forgets output comps that are no longer in the project. Nothing in
       the project changes, so it is not an undo step. */
    PGHost.register("forgetMissingOutputs", function () {
        var dropped = [];

        PGStore.update(function (d) {
            var kept = [];
            var i, item;
            for (i = 0; i < d.outputs.length; i++) {
                item = itemById(d.outputs[i].id);
                if (item && item instanceof CompItem) {
                    kept.push(d.outputs[i]);
                } else {
                    dropped.push(d.outputs[i].name);
                }
            }
            d.outputs = kept;
        });

        return PGHost.ok({ dropped: dropped });
    });

    /* The panel sends the whole set, not a change, so the store always
       matches what the user can see. */
    PGHost.register("setOutputs", function (args) {
        var wanted = (args && args.outputs) ? args.outputs : [];
        var i, item;
        var kept = [];

        for (i = 0; i < wanted.length; i++) {
            item = itemById(wanted[i].id);
            if (item && item instanceof CompItem) {
                kept.push({ id: item.id, name: item.name });
            }
        }

        return PGHost.undoGroup("Polyglot: choose the output comps", function () {
            PGStore.update(function (d) {
                d.outputs = kept;
            });
            return PGHost.ok({ outputs: kept, dropped: wanted.length - kept.length });
        });
    });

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
}());
