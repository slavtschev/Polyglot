/*
    Spike 2  -  Can we queue into Media Encoder next to existing Render
                Queue items, sending only ours?

    Pass if: our items go to Media Encoder, and the items that were already
    in the queue are left exactly as they were.

    Two things the first attempt got wrong, both worth writing down:

    1. queueInAME sends every item whose render flag is on, so Polyglot has
       to clear that flag on items it does not own - and PUT IT BACK
       afterwards. Clearing and walking away is itself the damage. The
       restore is part of the technique, so it is part of the test.

    2. An item with a render settings and output module template applied is
       still not sendable: without an output file it sits at NEEDS_OUTPUT,
       and queueInAME returns without error and without doing anything.
       Media Encoder does not even launch. So the output file must be set.

    Opens Adobe Media Encoder, which cannot be undone, so it only runs when
    "may open Media Encoder" is ticked in the runner.
*/

PG.add(2, "Queue into Media Encoder next to existing Render Queue items", function (ctx) {

    if (!ctx.scratch.allowAME) {
        return { skip: "Needs permission to open Media Encoder. Tick it in the runner to test this." };
    }

    var rq = app.project.renderQueue;
    var comps = PG.allOfKind(CompItem);
    if (comps.length < 2) {
        return { skip: "Needs at least two comps in the project." };
    }

    var outFolder = new Folder(PG.outFolder().fsName + "/ame");
    if (!outFolder.exists) {
        outFolder.create();
    }

    /* --- something to coexist with --- */
    var addedStandIn = false;
    var standInComp = comps[comps.length - 1];      /* not one of the ones we send */

    if (rq.numItems === 0) {
        rq.items.add(standInComp);
        addedStandIn = true;
        ctx.log("queue was empty, so '" + standInComp.name + "' was added to sit beside ours.");
    }

    /* Snapshot BEFORE we touch anything, including each item's render flag,
       because putting those flags back is the thing being tested. */
    var before = snapshot(rq);
    var theirIndexes = [];
    var i;
    for (i = 0; i < before.length; i++) {
        theirIndexes.push(before[i].index);
    }
    ctx.log("the queue holds " + before.length + " item(s) that are not ours.");

    var ours = [];
    var ourItems = [];
    var templates = { render: null, output: null, renderAvailable: [], outputAvailable: [] };
    var failures = [];
    var sent = false;
    var sendError = null;
    var restoreErrors = [];

    try {
        /* --- add ours, fully set up --- */
        var howMany = Math.min(5, comps.length - 1);
        var item, om, k;

        for (i = 0; i < howMany; i++) {
            try {
                item = rq.items.add(comps[i]);
                ourItems.push(item);

                if (templates.renderAvailable.length === 0) {
                    templates.renderAvailable = asArray(item.templates);
                }
                if (templates.renderAvailable.length > 0) {
                    templates.render = pickTemplate(templates.renderAvailable, ["Best Settings", "Current Settings"]);
                    item.applyTemplate(templates.render);
                }

                om = item.outputModule(1);
                if (templates.outputAvailable.length === 0) {
                    templates.outputAvailable = asArray(om.templates);
                }
                if (templates.outputAvailable.length > 0) {
                    templates.output = pickTemplate(templates.outputAvailable,
                        ["H.264 - Match Render Settings - 15 Mbps", "Lossless"]);
                    om.applyTemplate(templates.output);
                }

                /* Without this the item is NEEDS_OUTPUT and the send is a
                   silent no-op. Export's "save-to folder" is not a nicety. */
                om.file = new File(outFolder.fsName + "/" + safeName(comps[i].name));

                item.render = true;
                ours.push({
                    index: item.index,
                    comp: comps[i].name,
                    status: String(item.status),
                    outputTo: String(om.file.fsName)
                });
            } catch (e) {
                failures.push("comp '" + comps[i].name + "': " + String(e.message || e));
            }
        }

        /* --- everything that is not ours must not render --- */
        for (i = 0; i < theirIndexes.length; i++) {
            try {
                rq.item(theirIndexes[i]).render = false;
            } catch (e2) {
                failures.push("could not clear render on item " + theirIndexes[i] + ": " + String(e2.message || e2));
            }
        }

        var readyCount = 0;
        for (i = 0; i < ourItems.length; i++) {
            if (ourItems[i].status === RQItemStatus.QUEUED) {
                readyCount++;
            }
        }
        ctx.log("queued " + ours.length + " item(s) of ours, " + readyCount +
            " of them actually sendable (status QUEUED), templates '" +
            templates.render + "' / '" + templates.output + "'.");

        /* --- send --- */
        try {
            if (typeof rq.queueInAME !== "function") {
                sendError = "queueInAME does not exist in After Effects " + app.version;
            } else {
                rq.queueInAME(false);         /* queue it; do not start rendering */
                sent = true;
            }
        } catch (e3) {
            sendError = String(e3.message || e3);
        }
        ctx.log(sent
            ? "queueInAME(false) returned without error."
            : "queueInAME failed: " + sendError);

    } finally {
        /* --- put their render flags back, always --- */
        for (i = 0; i < before.length; i++) {
            try {
                rq.item(before[i].index).render = before[i].render;
            } catch (e4) {
                restoreErrors.push("item " + before[i].index + ": " + String(e4.message || e4));
            }
        }
        /* --- and take our items out again --- */
        for (i = ourItems.length - 1; i >= 0; i--) {
            try {
                ourItems[i].remove();
            } catch (e5) {
                failures.push("could not remove our queue item: " + String(e5.message || e5));
            }
        }
        if (addedStandIn && rq.numItems > 0) {
            try {
                rq.item(1).remove();
            } catch (e6) {
                /* leave it; it is only a stand-in */
            }
        }
    }

    /* --- were the items that were already there left as they were? --- */
    var after = snapshot(rq);
    var disturbed = addedStandIn ? [] : compare(before, after);

    ctx.log(restoreErrors.length === 0
        ? "their render flags were put back."
        : "FAILED to restore render flags: " + restoreErrors.join("; "));
    ctx.log(disturbed.length === 0
        ? "the items that were already in the queue are as they were."
        : "existing items still differ: " + disturbed.join("; "));

    var sendableAtLeastOne = false;
    for (i = 0; i < ours.length; i++) {
        if (ours[i].status === String(RQItemStatus.QUEUED)) {
            sendableAtLeastOne = true;
        }
    }

    var pass = sent &&
        failures.length === 0 &&
        restoreErrors.length === 0 &&
        disturbed.length === 0 &&
        ours.length > 0 &&
        sendableAtLeastOne;

    return {
        pass: pass,
        learned: pass
            ? ours.length + " items were sent to Media Encoder with a render settings template, an output " +
              "module template and an output file, and the queue was left as it was found. Two rules for Export: " +
              "queueInAME sends every item whose render flag is on, so Polyglot must clear that flag on items it " +
              "does not own and restore it afterwards; and an item with no output file sits at NEEDS_OUTPUT, where " +
              "queueInAME does nothing at all and does not even launch Media Encoder."
            : (sendError ? "Send failed: " + sendError + ". " : "") +
              (!sendableAtLeastOne ? "None of our items reached status QUEUED, so nothing could be sent - check the output file. " : "") +
              (failures.length ? failures.length + " problem(s) queueing. " : "") +
              (restoreErrors.length ? "Could not restore render flags. " : "") +
              (disturbed.length ? "Existing queue items were left changed." : ""),
        detail: {
            existingBefore: before,
            existingAfter: after,
            ours: ours,
            templates: templates,
            sent: sent,
            sendError: sendError,
            disturbed: disturbed,
            restoreErrors: restoreErrors,
            failures: failures,
            addedStandIn: addedStandIn,
            outputFolder: outFolder.fsName,
            cleanUp: "Our queue items were removed again. Clear Media Encoder's own queue by hand."
        }
    };


    function snapshot(rq) {
        var out = [];
        var i, it;
        for (i = 1; i <= rq.numItems; i++) {
            it = rq.item(i);
            out.push({
                index: i,
                comp: it.comp ? it.comp.name : "(none)",
                status: String(it.status),
                render: it.render
            });
        }
        return out;
    }

    function compare(before, after) {
        var out = [];
        var i, b, a;
        for (i = 0; i < before.length; i++) {
            b = before[i];
            a = findByIndex(after, b.index);
            if (!a) {
                out.push("item " + b.index + " (" + b.comp + ") vanished");
                continue;
            }
            if (a.comp !== b.comp) {
                out.push("item " + b.index + " now points at " + a.comp);
            }
            if (a.render !== b.render) {
                out.push("item " + b.index + " (" + b.comp + ") render " + b.render + " -> " + a.render);
            }
        }
        return out;
    }

    function findByIndex(list, index) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i].index === index) {
                return list[i];
            }
        }
        return null;
    }

    function safeName(name) {
        return String(name).replace(/[^A-Za-z0-9._-]/g, "_") + "_spike2";
    }

    function asArray(templatesValue) {
        var out = [];
        var i;
        if (!templatesValue) {
            return out;
        }
        for (i = 0; i < templatesValue.length; i++) {
            out.push(String(templatesValue[i]));
        }
        return out;
    }

    function pickTemplate(available, preferred) {
        var i, j;
        for (i = 0; i < preferred.length; i++) {
            for (j = 0; j < available.length; j++) {
                if (available[j] === preferred[i]) {
                    return available[j];
                }
            }
        }
        return available[0];
    }
});
