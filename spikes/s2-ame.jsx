/*
    Spike 2  -  Can we queue into Media Encoder next to existing Render
                Queue items, sending only ours?

    Pass if: our 5 items go to AME and the items that were already in the
    queue are untouched.

    This one launches Adobe Media Encoder, so it only runs when you tick
    "may open Media Encoder" in the runner. Otherwise it is skipped.
*/

PG.add(2, "Queue into Media Encoder next to existing Render Queue items", function (ctx) {

    if (!ctx.scratch.allowAME) {
        return { skip: "Needs permission to open Media Encoder. Tick it in the runner to test this." };
    }

    var rq = app.project.renderQueue;
    var comps = PG.allOfKind(CompItem);
    if (comps.length === 0) {
        return { skip: "No comps in this project." };
    }

    /* --- what was in the queue before we touched it --- */
    var decoys = snapshot(rq);
    ctx.log("the queue already held " + decoys.length + " item(s).");

    var addedDecoy = false;
    if (decoys.length === 0) {
        /* The spike is about coexisting, so there must be something to
           coexist with. Add one of the customer's comps as a stand-in. */
        PG.undo("Polyglot spike 2: add a stand-in queue item", function () {
            rq.items.add(comps[0]);
        });
        addedDecoy = true;
        decoys = snapshot(rq);
        ctx.log("queue was empty, so a stand-in item was added to render beside ours.");
    }

    var ours = [];
    var templates = { render: null, output: null, renderAvailable: [], outputAvailable: [] };
    var failures = [];

    PG.undo("Polyglot spike 2: queue 5 comps", function () {
        var i, item, om, howMany;

        /* Everything already there must not render. */
        for (i = 0; i < decoys.length; i++) {
            try {
                rq.item(decoys[i].index).render = false;
            } catch (e) {
                failures.push("could not clear render on existing item " + decoys[i].index + ": " + String(e.message || e));
            }
        }

        howMany = Math.min(5, comps.length);
        for (i = 0; i < howMany; i++) {
            try {
                item = rq.items.add(comps[i]);

                /* Template names differ by install and language, so read
                   what this machine actually offers rather than guessing. */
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
                    templates.output = pickTemplate(templates.outputAvailable, ["Lossless", "H.264 - Match Render Settings - 15 Mbps"]);
                    om.applyTemplate(templates.output);
                }

                item.render = true;
                ours.push({ index: item.index, comp: comps[i].name });
            } catch (e2) {
                failures.push("comp '" + comps[i].name + "': " + String(e2.message || e2));
            }
        }
    });

    ctx.log("queued " + ours.length + " item(s) of ours, render settings template '" +
        templates.render + "', output module template '" + templates.output + "'.");

    /* --- send --- */
    var sent = false;
    var sendError = null;
    try {
        if (typeof rq.queueInAME !== "function") {
            sendError = "queueInAME is not available in After Effects " + app.version;
        } else {
            rq.queueInAME(false);     /* false: queue it, do not start rendering */
            sent = true;
        }
    } catch (e3) {
        sendError = String(e3.message || e3);
    }

    ctx.log(sent
        ? "queueInAME(false) returned without error; check Media Encoder's queue."
        : "queueInAME failed: " + sendError);

    /* --- were the existing items disturbed? --- */
    var after = snapshot(rq);
    var disturbed = compare(decoys, after);
    ctx.log(disturbed.length === 0
        ? "the items that were already in the queue are unchanged."
        : "existing items changed: " + disturbed.join("; "));

    var pass = sent && failures.length === 0 && disturbed.length === 0 && ours.length > 0;

    return {
        pass: pass,
        learned: pass
            ? ours.length + " items sent to Media Encoder with templates applied; existing queue items untouched. " +
              "Note: queueInAME sends every item whose render flag is on, so Polyglot must clear that flag on items it does not own."
            : (sendError ? "Send failed: " + sendError + ". " : "") +
              (failures.length ? failures.length + " item(s) could not be queued. " : "") +
              (disturbed.length ? "Existing queue items were disturbed." : ""),
        detail: {
            existingBefore: decoys,
            ours: ours,
            templates: templates,
            sent: sent,
            sendError: sendError,
            disturbed: disturbed,
            failures: failures,
            addedStandIn: addedDecoy,
            cleanUp: "Our queue items were added inside an undo group. Undo in After Effects, and clear Media Encoder's queue by hand."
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
            if (String(a.status) !== String(b.status)) {
                out.push("item " + b.index + " (" + b.comp + ") status " + b.status + " -> " + a.status);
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
