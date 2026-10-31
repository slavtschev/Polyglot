/*
    Spike 9  -  Marks.

    Pass if: "◆ name" written into a layer comment survives save and
    reopen, and a label colour can be set.

    CLAUDE.md: marks live on layers as a comment "◆ name", with no second
    file to keep in sync. Two phases, because a reopen cannot be tested in
    one run:
      phase "write"   marks layers, then you save, close and reopen
      phase "verify"  reads the marks back and checks the label colours
*/

PG.add(9, "Marks: a layer comment and a label colour that survive a reopen", function (ctx) {

    var MARK = "◆";
    var NAMES = ["title", "tagline", "cta", "background", "logo"];
    var LABELS = [1, 2, 4, 9, 11];        /* After Effects label indices */
    var COMP_NAME = "SpikeNine_marks";

    if (ctx.phase === "write") {
        return writePhase(ctx);
    }
    return verifyPhase(ctx);


    function writePhase(ctx) {
        var marked = [];

        app.beginUndoGroup("Polyglot spike 9: write marks");
        try {
            /* Its own comp, so the spike never touches the customer's work
               and the verify phase knows exactly where to look. */
            var comp = PG.byName(COMP_NAME, CompItem);
            if (!comp) {
                comp = app.project.items.addComp(COMP_NAME, 1280, 720, 1, 2, 25);
            }
            while (comp.numLayers > 0) {
                comp.layer(1).remove();
            }

            var i, layer, wantComment;
            for (i = 0; i < NAMES.length; i++) {
                layer = comp.layers.addSolid([0.3, 0.3, 0.3], NAMES[i], 200, 100, 1);
                wantComment = MARK + " " + NAMES[i];
                layer.comment = wantComment;

                var labelSet = true;
                var labelError = "";
                try {
                    layer.label = LABELS[i];
                } catch (e) {
                    labelSet = false;
                    labelError = String(e.message || e);
                }

                marked.push({
                    layer: layer.name,
                    wantComment: wantComment,
                    readBackNow: layer.comment,
                    wantLabel: LABELS[i],
                    readBackLabel: labelSet ? layer.label : null,
                    labelError: labelError
                });
            }
        } finally {
            app.endUndoGroup();
        }

        var i2, immediate = 0, labelsOk = 0;
        for (i2 = 0; i2 < marked.length; i2++) {
            if (marked[i2].readBackNow === marked[i2].wantComment) {
                immediate++;
            }
            if (marked[i2].readBackLabel === marked[i2].wantLabel) {
                labelsOk++;
            }
            ctx.log(marked[i2].layer + ": comment '" + marked[i2].readBackNow +
                "', label " + marked[i2].readBackLabel +
                (marked[i2].labelError ? " (" + marked[i2].labelError + ")" : ""));
        }

        ctx.log("");
        ctx.log(immediate + " of " + marked.length + " comments read back straight away, " +
            labelsOk + " of " + marked.length + " label colours took.");
        ctx.log("NOW: save the project, close it, reopen it, and run the verify phase.");

        return {
            pass: immediate === marked.length && labelsOk === marked.length,
            learned: immediate === marked.length
                ? "Marks written to " + marked.length + " layers in '" + COMP_NAME +
                  "' with label colours. Save, reopen, then run the verify phase."
                : "Only " + immediate + " of " + marked.length + " comments read back immediately.",
            detail: { comp: COMP_NAME, marked: marked, markCharacter: MARK }
        };
    }


    function verifyPhase(ctx) {
        var comp = PG.byName(COMP_NAME, CompItem);
        if (!comp) {
            return {
                pass: false,
                learned: "The comp '" + COMP_NAME + "' is not in this project. Either the write phase was not run, " +
                    "or the project was not saved before reopening, or the undo group was undone.",
                detail: { comp: COMP_NAME, found: false }
            };
        }

        var found = [];
        var commentsOk = 0;
        var labelsOk = 0;
        var encodingOk = 0;

        var i, layer, want, wantLabel, idx;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            idx = indexOfName(NAMES, layer.name);
            if (idx === -1) {
                continue;
            }
            want = MARK + " " + NAMES[idx];
            wantLabel = LABELS[idx];

            var gotComment = String(layer.comment);
            var sameComment = gotComment === want;
            var sameLabel = layer.label === wantLabel;
            /* The mark is a non-ASCII character: prove it did not get
               mangled on the way through the file. */
            var markIntact = gotComment.charCodeAt(0) === MARK.charCodeAt(0);

            if (sameComment) {
                commentsOk++;
            }
            if (sameLabel) {
                labelsOk++;
            }
            if (markIntact) {
                encodingOk++;
            }

            found.push({
                layer: layer.name,
                want: want,
                got: gotComment,
                commentSurvived: sameComment,
                markCharacterIntact: markIntact,
                firstCharCode: gotComment.length ? gotComment.charCodeAt(0) : null,
                wantLabel: wantLabel,
                gotLabel: layer.label,
                labelSurvived: sameLabel
            });

            ctx.log(layer.name + ": comment " + (sameComment ? "survived" : "CHANGED to '" + gotComment + "'") +
                ", mark character " + (markIntact ? "intact" : "MANGLED (code " + found[found.length - 1].firstCharCode + ")") +
                ", label " + (sameLabel ? "survived" : "CHANGED to " + layer.label));
        }

        /* Can a mark be read back out of a comment reliably? That is how
           Connect will find what is already connected. */
        var parsed = [];
        for (i = 0; i < found.length; i++) {
            parsed.push(parseMark(found[i].got));
        }
        var parsedOk = 0;
        for (i = 0; i < parsed.length; i++) {
            if (parsed[i] !== null && indexOfName(NAMES, parsed[i]) !== -1) {
                parsedOk++;
            }
        }
        ctx.log("");
        ctx.log("parsed a variable name back out of " + parsedOk + " of " + found.length + " comments.");

        var all = found.length === NAMES.length;
        var pass = all && commentsOk === NAMES.length && labelsOk === NAMES.length &&
            encodingOk === NAMES.length && parsedOk === NAMES.length;

        return {
            pass: pass,
            learned: pass
                ? "All " + NAMES.length + " marks survived save and reopen, the ◆ character came through intact, " +
                  "label colours held, and the variable name parses back out of every comment. Marks need no second file."
                : "Of " + NAMES.length + " marks: " + commentsOk + " comments survived, " + encodingOk +
                  " kept the ◆ character, " + labelsOk + " kept their label colour, " + parsedOk + " parsed back. " +
                  (found.length !== NAMES.length ? "Only " + found.length + " marked layers were found at all." : ""),
            detail: {
                comp: COMP_NAME,
                found: found,
                parsedNames: parsed,
                counts: {
                    layers: found.length,
                    commentsSurvived: commentsOk,
                    markCharacterIntact: encodingOk,
                    labelsSurvived: labelsOk,
                    parsedBack: parsedOk
                }
            }
        };
    }

    /* "◆ title" -> "title"; anything else -> null */
    function parseMark(comment) {
        var s = String(comment || "");
        if (s.charAt(0) !== MARK) {
            return null;
        }
        var rest = s.substring(1);
        /* trim, ES3 style */
        rest = rest.replace(/^\s+/, "").replace(/\s+$/, "");
        return rest.length ? rest : null;
    }

    function indexOfName(list, name) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] === name) {
                return i;
            }
        }
        return -1;
    }

}, ["write", "verify"]);
