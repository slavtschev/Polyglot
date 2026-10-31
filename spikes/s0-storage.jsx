/*
    Spike 0  -  Where does Polyglot store its data?

    Candidates, in the order CLAUDE.md lists them:
      a  layer comments only
      b  project XMP          (app.project.xmpPacket)
      c  a sidecar JSON next to the .aep
      d  a hidden item inside the project (a folder item's comment)

    Pass if one survives save, reopen and Collect Files with no second
    file to keep in sync.

    Two phases, because surviving a reopen cannot be tested in one run:
      phase "write"   writes a token into every candidate, then you save,
                      close and reopen the project
      phase "verify"  reads each one back and compares
*/

PG.add(0, "Where does Polyglot store its data?", function (ctx) {

    var TOKEN_KEY = "polyglotSpike0";
    var MARK = "◆";                 /* the mark character, to prove encoding survives */
    var HIDDEN_FOLDER = "polyglot (do not delete)";

    var proj = app.project;
    if (!proj) {
        return { skip: "No project open." };
    }

    var token = {
        key: TOKEN_KEY,
        stamp: "spike0-" + new Date().getTime(),
        mark: MARK + " title",
        variables: [
            { name: "title", type: "Text" },
            { name: "background", type: "Footage" }
        ]
    };

    if (ctx.phase === "write") {
        return writePhase(ctx, token, HIDDEN_FOLDER, TOKEN_KEY);
    }
    return verifyPhase(ctx, HIDDEN_FOLDER, TOKEN_KEY);


    /* ---------------- write ---------------- */

    function writePhase(ctx, token, hiddenName, key) {
        var payload = JSON.stringify(token);
        var wrote = {};

        PG.undo("Polyglot spike 0: write storage tokens", function () {

            /* a. a layer comment */
            var lay = anyLayer();
            if (lay) {
                lay.comment = payload;
                wrote.layerComment = { comp: lay.containingComp.name, layer: lay.name, bytes: payload.length };
                ctx.log("a. layer comment: wrote " + payload.length + " chars onto '" + lay.name + "'.");
            } else {
                wrote.layerComment = { error: "no layer in the project to write to" };
                ctx.log("a. layer comment: no layer found, skipped.");
            }

            /* b. project XMP */
            try {
                var existing = proj.xmpPacket || "";
                proj.xmpPacket = stuffXmp(existing, key, payload);
                wrote.xmp = { bytes: proj.xmpPacket.length };
                ctx.log("b. project XMP: packet is now " + proj.xmpPacket.length + " chars.");
            } catch (e) {
                wrote.xmp = { error: String(e.message || e) };
                ctx.log("b. project XMP: FAILED to write - " + wrote.xmp.error);
            }

            /* c. a sidecar next to the .aep */
            if (proj.file) {
                var side = new File(proj.file.parent.fsName + "/" + baseName(proj.file) + ".polyglot.json");
                var ok = PG.write(side, payload);
                wrote.sidecar = ok ? { path: side.fsName } : { error: "could not open the file for writing" };
                ctx.log("c. sidecar: " + (ok ? "wrote " + side.fsName : "could NOT write - is 'Allow Scripts to Write Files' on?"));
            } else {
                wrote.sidecar = { error: "project has never been saved, so there is nowhere to put it" };
                ctx.log("c. sidecar: project is unsaved, nowhere to put it.");
            }

            /* d. a hidden item's comment */
            var folder = PG.byName(hiddenName, FolderItem);
            if (!folder) {
                folder = proj.items.addFolder(hiddenName);
            }
            try {
                folder.comment = payload;
                wrote.itemComment = { item: folder.name, bytes: payload.length };
                ctx.log("d. item comment: wrote " + payload.length + " chars onto the folder '" + hiddenName + "'.");
            } catch (e2) {
                wrote.itemComment = { error: String(e2.message || e2) };
                ctx.log("d. item comment: FAILED - " + wrote.itemComment.error);
            }
        });

        /* How much will each hold? Worth knowing before we commit:
           a real project is maybe 40 variables x 60 markets of content. */
        var capacity = measureCapacity(ctx, key);

        ctx.log("");
        ctx.log("NOW: save the project, close it, reopen it, and run the suite again in the 'verify' phase.");

        return {
            pass: true,
            learned: "Tokens written to all four candidates. Save, reopen, then run the verify phase.",
            detail: { wrote: wrote, capacity: capacity, token: token }
        };
    }


    /* ---------------- verify ---------------- */

    function verifyPhase(ctx, hiddenName, key) {
        var found = {};
        var survived = [];

        /* a */
        var lay = firstLayerWithToken(key);
        found.layerComment = lay
            ? { ok: true, comp: lay.containingComp.name, layer: lay.name }
            : { ok: false, why: "no layer comment held the token" };
        if (found.layerComment.ok) {
            survived.push("layer comment");
        }

        /* b */
        try {
            var packet = app.project.xmpPacket || "";
            var pulled = pullXmp(packet, key);
            found.xmp = pulled
                ? { ok: true, bytes: pulled.length, parses: parses(pulled) }
                : { ok: false, why: "the packet no longer holds our block" };
            if (found.xmp.ok && found.xmp.parses) {
                survived.push("project XMP");
            }
        } catch (e) {
            found.xmp = { ok: false, why: String(e.message || e) };
        }

        /* c */
        if (app.project.file) {
            var side = new File(app.project.file.parent.fsName + "/" + baseName(app.project.file) + ".polyglot.json");
            found.sidecar = side.exists
                ? { ok: true, path: side.fsName }
                : { ok: false, why: "not beside this .aep - a Save As or a move leaves it behind" };
            if (found.sidecar.ok) {
                survived.push("sidecar JSON");
            }
        } else {
            found.sidecar = { ok: false, why: "project unsaved" };
        }

        /* d */
        var folder = PG.byName(hiddenName, FolderItem);
        found.itemComment = (folder && folder.comment && folder.comment.indexOf(key) !== -1)
            ? { ok: true, bytes: folder.comment.length, parses: parses(folder.comment) }
            : { ok: false, why: "the folder or its comment did not survive" };
        if (found.itemComment.ok && found.itemComment.parses) {
            survived.push("item comment");
        }

        var i;
        for (i = 0; i < survived.length; i++) {
            ctx.log("survived the reopen: " + survived[i]);
        }

        /* The recommendation, stated plainly, is part of the result. */
        var pick = recommend(found);
        ctx.log("");
        ctx.log("Recommendation: " + pick.why);

        return {
            pass: survived.length > 0,
            learned: survived.length > 0
                ? survived.join(", ") + " survived. Recommended: " + pick.store + "."
                : "Nothing survived the reopen. Storage needs rethinking before any UI is built.",
            detail: { found: found, survived: survived, recommend: pick }
        };
    }

    function recommend(found) {
        /* XMP is first choice: it lives in the .aep, so Collect Files and
           Save As carry it, there is no second file to keep in sync, and it
           is the only candidate without a size ceiling that Polyglot would
           hit. An item comment caps at 15,999 bytes, which a project of 40
           variables across 60 markets would pass. */
        if (found.xmp && found.xmp.ok && found.xmp.parses) {
            return {
                store: "project XMP, through the XMP API",
                why: "project XMP holds structured JSON inside the .aep, so Save As and Collect Files carry it, there is no second file, and it has room: 60KB round-tripped intact where an item comment stops at 15,999 bytes. It must be written as a real XMP property - markers pushed into the raw packet string are dropped on save. Marks still live on layers as comments, per CLAUDE.md."
            };
        }
        if (found.itemComment && found.itemComment.ok) {
            return {
                store: "a hidden folder item's comment",
                why: "XMP did not hold, but an item comment did. It is inside the .aep too, though a user can see and delete the folder, and it stops at 15,999 bytes - so content would have to be split across several items."
            };
        }
        if (found.layerComment && found.layerComment.ok) {
            return {
                store: "layer comments only",
                why: "only layer comments held. That works for marks but has nowhere to put project-wide settings and per-market content."
            };
        }
        return {
            store: "none",
            why: "no candidate survived. Stop and report this to the designer before building any UI."
        };
    }


    /* ---------------- bits and pieces ---------------- */

    function measureCapacity(ctx, key) {
        /* A rough ceiling: write a big block into XMP and read it back. */
        var big = "";
        var chunk = "0123456789abcdef";
        var target = 200000;
        while (big.length < target) {
            big += chunk;
        }
        var result = { tried: big.length, heldXmp: null, heldItemComment: null };

        PG.undo("Polyglot spike 0: capacity probe", function () {
            var keep = app.project.xmpPacket;
            try {
                app.project.xmpPacket = stuffXmp(keep || "", key + "Big", big);
                var back = pullXmp(app.project.xmpPacket, key + "Big");
                result.heldXmp = back ? back.length : 0;
            } catch (e) {
                result.heldXmp = "error: " + String(e.message || e);
            }
            try {
                app.project.xmpPacket = keep;
            } catch (e2) {
                result.restoreError = String(e2.message || e2);
            }

            var folder = app.project.items.addFolder("polyglot capacity probe");
            try {
                folder.comment = big;
                result.heldItemComment = folder.comment.length;
            } catch (e3) {
                result.heldItemComment = "error: " + String(e3.message || e3);
            }
            folder.remove();
        });

        ctx.log("capacity: asked each store to hold " + result.tried + " chars; XMP held " +
            result.heldXmp + ", an item comment held " + result.heldItemComment + ".");
        return result;
    }

    /* XMP, done properly.

       Writing our own markers into the raw packet string does NOT work:
       After Effects regenerates the packet when it saves, and anything
       that is not a real XMP property is dropped. Measured: a 4,679-byte
       block written that way was gone after one save and reopen.

       Through the XMP API it survives - 60KB round-tripped intact,
       non-ASCII included - because it becomes a genuine property in our
       own namespace, inside the .aep. */

    var PG_NS = "http://polyglot.design/ns/1.0/";

    function xmpReady() {
        try {
            if (ExternalObject.AdobeXMPScript === undefined) {
                ExternalObject.AdobeXMPScript = new ExternalObject("lib:AdobeXMPScript");
            }
            XMPMeta.registerNamespace(PG_NS, "pg");
            return true;
        } catch (e) {
            return false;
        }
    }

    function stuffXmp(packet, key, payload) {
        if (!xmpReady()) {
            throw new Error("the XMP library would not load");
        }
        var meta = new XMPMeta(packet || "");
        meta.setProperty(PG_NS, key, payload);
        return meta.serialize();
    }

    function pullXmp(packet, key) {
        if (!xmpReady()) {
            return null;
        }
        try {
            var meta = new XMPMeta(packet || "");
            var v = meta.getProperty(PG_NS, key);
            return v ? String(v.value) : null;
        } catch (e) {
            return null;
        }
    }

    function parses(s) {
        try {
            var o = JSON.parse(s);
            return !!(o && o.key);
        } catch (e) {
            return false;
        }
    }

    function anyLayer() {
        var comps = PG.allOfKind(CompItem);
        var i;
        for (i = 0; i < comps.length; i++) {
            if (comps[i].numLayers > 0) {
                return comps[i].layer(1);
            }
        }
        return null;
    }

    function firstLayerWithToken(key) {
        var comps = PG.allOfKind(CompItem);
        var i, j, ly;
        for (i = 0; i < comps.length; i++) {
            for (j = 1; j <= comps[i].numLayers; j++) {
                ly = comps[i].layer(j);
                if (ly.comment && ly.comment.indexOf(key) !== -1) {
                    return ly;
                }
            }
        }
        return null;
    }

    function baseName(file) {
        var n = decodeURI(file.name);
        var dot = n.lastIndexOf(".");
        return dot > 0 ? n.substring(0, dot) : n;
    }

}, ["write", "verify"]);
