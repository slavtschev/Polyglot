/*
    Spike 3  -  Is Rebuild, or Remove, one undo step?

    Pass if: one Edit > Undo restores the project fully, folders included.

    CLAUDE.md requires one user action = one undo group. This builds a
    realistic Localise - a folder, market subfolders, comps and layers -
    inside a single undo group, then undoes once and counts everything
    back.
*/

PG.add(3, "Is Rebuild and Remove one undo step?", function (ctx) {

    var MARKETS = ["SE", "DK", "DE"];
    var proj = app.project;

    var before = census();
    ctx.log("before: " + before.items + " items, " + before.comps + " comps, " + before.folders + " folders.");

    var built = { comps: 0, folders: 0 };

    /* One user action, one undo group, closed in a finally path. */
    app.beginUndoGroup("Polyglot spike 3: localise 3 markets");
    try {
        var root = proj.items.addFolder("Localised");
        built.folders++;

        var i, j, marketFolder, comp, solid;
        for (i = 0; i < MARKETS.length; i++) {
            marketFolder = proj.items.addFolder(MARKETS[i]);
            marketFolder.parentFolder = root;
            built.folders++;

            for (j = 0; j < 2; j++) {
                comp = proj.items.addComp(
                    "SpikeThree_" + (j === 0 ? "16x9" : "9x16") + "_" + MARKETS[i],
                    j === 0 ? 1920 : 1080,
                    j === 0 ? 1080 : 1920,
                    1, 5, 25
                );
                comp.parentFolder = marketFolder;
                built.comps++;

                /* a layer, so the undo has something inside the comps too */
                solid = comp.layers.addSolid([0.2, 0.2, 0.2], "bg", comp.width, comp.height, 1);
                solid.comment = "◆ background";
            }
        }
    } finally {
        app.endUndoGroup();
    }

    var after = census();
    ctx.log("built " + built.comps + " comps and " + built.folders + " folders in one undo group.");
    ctx.log("after:  " + after.items + " items, " + after.comps + " comps, " + after.folders + " folders.");

    /* --- one undo --- */
    var undone = undoOnce();
    var restored = census();
    ctx.log(undone
        ? "after one undo: " + restored.items + " items, " + restored.comps + " comps, " + restored.folders + " folders."
        : "could not run Edit > Undo from script.");

    var exact = restored.items === before.items &&
        restored.comps === before.comps &&
        restored.folders === before.folders &&
        restored.names === before.names;

    if (!exact && undone) {
        ctx.log("one undo did not fully restore the project. A second undo would be needed, which breaks the one-action-one-undo rule.");
    }

    var pass = undone && exact;

    return {
        pass: pass,
        learned: pass
            ? "One undo group covered " + (built.comps + built.folders) +
              " new items across " + MARKETS.length + " markets, and a single Edit > Undo restored the project exactly."
            : (!undone
                ? "Edit > Undo could not be run from script, so this needs checking by hand."
                : "One undo left the project different from how it started: " +
                  before.items + " items before, " + restored.items + " after the undo."),
        detail: {
            before: before,
            afterBuild: after,
            afterUndo: restored,
            built: built,
            exactlyRestored: exact
        }
    };


    function census() {
        var comps = 0;
        var folders = 0;
        var names = [];
        var i, it;
        for (i = 1; i <= proj.numItems; i++) {
            it = proj.item(i);
            if (it instanceof CompItem) {
                comps++;
            } else if (it instanceof FolderItem) {
                folders++;
            }
            names.push(it.name);
        }
        names.sort();
        return {
            items: proj.numItems,
            comps: comps,
            folders: folders,
            names: names.join("|")
        };
    }

    function undoOnce() {
        var id = 0;
        try {
            id = app.findMenuCommandId("Undo");
        } catch (e) {
            id = 0;
        }
        if (!id) {
            id = 16;
        }
        try {
            app.executeCommand(id);
            return true;
        } catch (e2) {
            return false;
        }
    }
});
