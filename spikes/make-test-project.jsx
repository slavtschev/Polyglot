/*
    make-test-project.jsx  -  build a project to run the spikes against.

    The spikes must never run on real work: spike 0 writes into the project
    XMP and leaves a sidecar beside the .aep, and spikes 1, 3, 5, 6 and 9
    create and modify items. So this builds a throwaway project with the
    shape BUILD-BRIEF.md describes and saves it to
    spikes/test-project/polyglot-test.aep.

    It refuses to run if the open project has unsaved changes.

    What it makes, and why each piece is there:
      Assets/            footage stand-ins, as solids
      Precomps/          bg_loop, which holds grain - two levels deep, so
                         spike 1 has to recurse
      Output/            the five formats from the brief, each nesting
                         bg_loop so spike 1 has precomps to copy
      paragraph text     so spike 4 has a real box to measure against
      odd aspect ratios  so spike 5's Fill and Fit have work to do

    ES3 only.
*/

#target aftereffects

(function () {

    var FORMATS = [
        { name: "16x9", w: 1920, h: 1080 },
        { name: "9x16", w: 1080, h: 1920 },
        { name: "1x1", w: 1080, h: 1080 },
        { name: "4x5", w: 1080, h: 1350 },
        { name: "1.91x1", w: 1910, h: 1000 }
    ];

    var LONG_TITLE = "Up to fifty per cent off everything in store and online, today only";

    /* The guard is here to protect work that is not ours. Rebuilding over
       our own throwaway test project is the normal case, dirty or not. */
    var openPath = (app.project && app.project.file) ? app.project.file.fsName : "";
    var isOurTestProject = openPath.indexOf("polyglot-test.aep") !== -1;

    if (app.project && app.project.dirty && !isOurTestProject) {
        say("REFUSED the open project has unsaved changes: " +
            (app.project.file ? app.project.file.fsName : "(unsaved)") +
            "\nSave or close it first. This script would replace it.");
        return;
    }

    var dest = new File(destPath());
    var folder = dest.parent;
    if (!folder.exists) {
        folder.create();
    }

    app.newProject();
    var proj = app.project;

    app.beginUndoGroup("Build the Polyglot test project");
    try {
        var assets = proj.items.addFolder("Assets");
        var precomps = proj.items.addFolder("Precomps");
        var output = proj.items.addFolder("Output");

        /* --- Precomps, two deep --- */
        var grain = proj.items.addComp("grain", 1600, 1600, 1, 6, 25);
        grain.parentFolder = precomps;
        grain.layers.addSolid([0.5, 0.5, 0.5], "grain_fill", 1600, 1600, 1);

        var bgLoop = proj.items.addComp("bg_loop", 1600, 1600, 1, 6, 25);
        bgLoop.parentFolder = precomps;
        bgLoop.layers.addSolid([0.12, 0.15, 0.32], "loop_base", 1600, 1600, 1);
        bgLoop.layers.add(grain);

        /* --- Assets: footage stand-ins of awkward shapes --- */
        var wide = proj.items.addComp("asset_wide_3x1", 3000, 1000, 1, 4, 25);
        wide.parentFolder = assets;
        wide.layers.addSolid([0.42, 0.35, 0.22], "wide_fill", 3000, 1000, 1);

        var tall = proj.items.addComp("asset_tall_1x3", 1000, 3000, 1, 4, 25);
        tall.parentFolder = assets;
        tall.layers.addSolid([0.25, 0.35, 0.40], "tall_fill", 1000, 3000, 1);

        /* --- Output: the five formats --- */
        var i, comp, title, tagline, cta, logo, bg, loopLayer, td;
        for (i = 0; i < FORMATS.length; i++) {
            comp = proj.items.addComp("BlackFriday_" + FORMATS[i].name,
                FORMATS[i].w, FORMATS[i].h, 1, 5, 25);
            comp.parentFolder = output;

            /* background: an odd aspect ratio, so Fill and Fit differ */
            bg = comp.layers.addSolid([0.11, 0.15, 0.32], "background",
                3000, 1000, 1);
            bg.moveToEnd();

            /* a precomp, so spike 1 has something to copy and relink */
            loopLayer = comp.layers.add(bgLoop);
            loopLayer.moveToEnd();
            loopLayer.name = "bg_loop";

            /* paragraph text, so spike 4 has a box to measure against */
            title = comp.layers.addBoxText(
                [Math.round(FORMATS[i].w * 0.62), Math.round(FORMATS[i].h * 0.22)],
                LONG_TITLE
            );
            title.name = "title";
            title.property("Transform").property("Position").setValue(
                [FORMATS[i].w * 0.5, FORMATS[i].h * 0.38]
            );

            tagline = comp.layers.addText("Up to 50% off. Today only.");
            tagline.name = "tagline";
            tagline.property("Transform").property("Position").setValue(
                [FORMATS[i].w * 0.5, FORMATS[i].h * 0.62]
            );

            cta = comp.layers.addText("Shop now");
            cta.name = "cta";
            cta.property("Transform").property("Position").setValue(
                [FORMATS[i].w * 0.5, FORMATS[i].h * 0.74]
            );

            logo = comp.layers.addSolid([0.93, 0.92, 0.9], "logo", 400, 120, 1);
            logo.property("Transform").property("Position").setValue(
                [FORMATS[i].w * 0.5, FORMATS[i].h * 0.14]
            );

            /* A couple of marks already in place, so a verify phase has
               something that did not come from the spike that wrote it. */
            title.comment = "◆ title";
            bg.comment = "◆ background";
        }
    } finally {
        app.endUndoGroup();
    }

    proj.save(dest);

    say("OK built " + dest.fsName +
        "\nitems " + proj.numItems +
        "\noutputComps " + FORMATS.length +
        "\nnesting bg_loop, which nests grain");

    /* No alert(): this script is driven from outside After Effects, and a
       dialog would block the host waiting for a click. */
    function say(message) {
        var folder = new Folder(new File($.fileName).parent.fsName + "/out");
        if (!folder.exists) {
            folder.create();
        }
        var f = new File(folder.fsName + "/make-test-project.txt");
        f.encoding = "UTF-8";
        f.lineFeed = "Unix";
        if (f.open("w")) {
            f.write(message + "\n");
            f.close();
        }
    }

    function destPath() {
        /* this file is in spikes/, so the test project sits beside it */
        var here = new File($.fileName).parent;
        return here.fsName + "/test-project/polyglot-test.aep";
    }
}());
