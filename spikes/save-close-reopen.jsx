/*
    save-close-reopen.jsx  -  the round trip spikes 0 and 9 need.

    They ask whether data survives a save and reopen, which cannot be
    answered inside one run. Between the write phase and the verify phase
    the project has to genuinely go to disk and come back, so this saves
    it, closes it, and opens it again from the file.

    Refuses anything but the test project.
*/

#target aftereffects

(function () {
    var out = [];
    var p = app.project;
    var path = (p && p.file) ? p.file.fsName : "";

    if (path.indexOf("polyglot-test.aep") === -1) {
        say("REFUSED not the test project: " + (path || "(unsaved)"));
        return;
    }

    out.push("before save: " + p.numItems + " items, dirty " + p.dirty);
    p.save();
    out.push("saved to " + path);

    /* Close it properly: a new project, then open the file from disk, so
       nothing can be served from memory. */
    app.newProject();
    out.push("closed; now " + (app.project ? app.project.numItems : 0) + " items in a fresh project");

    app.open(new File(path));
    out.push("reopened: " + app.project.numItems + " items from " + app.project.file.fsName);
    say("OK\n" + out.join("\n"));

    function say(message) {
        var folder = new Folder(new File($.fileName).parent.fsName + "/out");
        if (!folder.exists) {
            folder.create();
        }
        var f = new File(folder.fsName + "/reopen.txt");
        f.encoding = "UTF-8";
        f.lineFeed = "Unix";
        if (f.open("w")) {
            f.write(message + "\n");
            f.close();
        }
    }
}());
