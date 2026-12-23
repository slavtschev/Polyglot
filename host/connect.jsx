/*
    connect.jsx  -  Setup step 4.

    BUILD-BRIEF.md: "Select a layer, pick the variable, connect. Or connect
    by layer name across outputs. Show 'X of N outputs'. Layers inside
    precomps are allowed. One variable may have several layers in one
    output, and need not appear in every output."

    Two of those sentences do the work:

    "Layers inside precomps are allowed" means an output counts as
    connected when a marked layer sits anywhere in its tree, not just on
    its own timeline. So every count here walks the tree.

    "Need not appear in every output" means a partial count is a normal
    state, not an error. Check decides what is worth a person's attention;
    this step only reports.

    A connection IS the mark on the layer (Spike 9), so connecting writes a
    layer comment and nothing else has to be kept in step.

    ES3 only.
*/

(function () {

    var MAX_DEPTH = 12;

    /* Every layer in a comp's tree, including inside precomps. fn gets
       (layer, comp, depth, path) where path names the precomps above it. */
    function walk(comp, fn, depth, path, seen) {
        if (depth > MAX_DEPTH) {
            return;
        }
        var i, layer, nextPath;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            fn(layer, comp, depth, path);

            if (layer.source && layer.source instanceof CompItem) {
                /* A precomp used twice in one tree is walked once: its
                   layers are the same layers. */
                if (seen[layer.source.id]) {
                    continue;
                }
                seen[layer.source.id] = true;
                nextPath = path.length ? path + " / " + layer.source.name : layer.source.name;
                walk(layer.source, fn, depth + 1, nextPath, seen);
            }
        }
    }

    function outputComps() {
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

    /* Which outputs is each variable connected in, and through which
       layers. One output may hold several layers for one variable. */
    PGHost.register("connectState", function () {
        var data = PGStore.read();
        var outputs = outputComps();

        if (outputs.length === 0) {
            return PGHost.fail("No output comps have been chosen yet. Go back to Outputs and pick them.");
        }

        var variables = [];
        var i, j, v, perOutput, connectedCount, layers;

        for (i = 0; i < data.variables.length; i++) {
            v = data.variables[i];
            perOutput = [];
            connectedCount = 0;

            for (j = 0; j < outputs.length; j++) {
                layers = layersMarked(outputs[j], v.name);
                if (layers.length) {
                    connectedCount++;
                }
                perOutput.push({
                    comp: outputs[j].name,
                    id: outputs[j].id,
                    connected: layers.length > 0,
                    layers: layers
                });
            }

            variables.push({
                name: v.name,
                type: v.type,
                group: v.group || "",
                outputs: perOutput,
                connected: connectedCount,
                total: outputs.length
            });
        }

        return PGHost.ok({
            variables: variables,
            outputs: outputs.length,
            fullyConnected: countFully(variables)
        });

        function countFully(list) {
            var n = 0;
            var k;
            for (k = 0; k < list.length; k++) {
                if (list[k].connected === list[k].total) {
                    n++;
                }
            }
            return n;
        }
    });

    function layersMarked(comp, name) {
        var found = [];
        walk(comp, function (layer, inComp, depth, path) {
            if (PGMarks.parse(layer.comment) === name) {
                found.push({
                    layer: layer.name,
                    index: layer.index,
                    comp: inComp.name,
                    inPrecomp: depth > 0,
                    path: path,
                    /* an id the caller can compare across outputs, to see
                       that two outputs are connected through one layer */
                    ref: inComp.id + ":" + layer.index
                });
            }
        }, 0, "", {});
        return found;
    }


    /* What the user has selected in After Effects right now. The panel
       shows this so "Connect selected layer" is never a guess. */
    PGHost.register("selectedLayer", function () {
        var active = app.project.activeItem;
        if (!active || !(active instanceof CompItem)) {
            return PGHost.ok({ any: false, why: "No comp is open in After Effects." });
        }
        var selected = active.selectedLayers;
        if (!selected || selected.length === 0) {
            return PGHost.ok({ any: false, why: "No layer is selected in " + active.name + "." });
        }

        var list = [];
        var i, layer;
        for (i = 0; i < selected.length; i++) {
            layer = selected[i];
            list.push({
                name: layer.name,
                index: layer.index,
                comp: active.name,
                label: layer.label,
                isText: (layer instanceof TextLayer),
                mark: PGMarks.parse(layer.comment)
            });
        }
        return PGHost.ok({ any: true, comp: active.name, layers: list });
    });


    /* Connect whatever is selected in After Effects to a variable. */
    PGHost.register("connectSelected", function (args) {
        var name = args ? String(args.variable) : "";
        var known = variableNamed(name);
        if (!known) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }

        var active = app.project.activeItem;
        if (!active || !(active instanceof CompItem)) {
            return PGHost.fail("Open the comp in After Effects and select the layer first.");
        }
        var selected = active.selectedLayers;
        if (!selected || selected.length === 0) {
            return PGHost.fail("Select a layer in " + active.name + " first.");
        }
        if (known.type === "Pre-comp") {
            for (var n = 0; n < selected.length; n++) {
                if (!isPrecomp(selected[n])) {
                    return PGHost.fail("'" + selected[n].name + "' is not a pre-comp layer, and '" + name + "' swaps whole pre-comps.");
                }
            }
        }

        return PGHost.undoGroup("Polyglot: connect to '" + name + "'", function () {
            var connected = [];
            var replaced = [];
            var i, layer, had;

            for (i = 0; i < selected.length; i++) {
                layer = selected[i];
                had = PGMarks.parse(layer.comment);
                if (had && had !== name) {
                    replaced.push({ layer: layer.name, was: had });
                }
                layer.comment = PGMarks.compose(name);
                connected.push({ layer: layer.name, comp: active.name });
            }
            return PGHost.ok({ connected: connected, replaced: replaced });
        });
    });


    function isPrecomp(layer) {
        return !!(layer.source && layer.source instanceof CompItem);
    }

    /* Connect by layer name, across every output.

       The same layer name usually appears in all five formats, so this is
       the quick way. It looks inside precomps too, and reports per output
       so the panel can say where it found nothing. */
    PGHost.register("connectByName", function (args) {
        var name = args ? String(args.variable) : "";
        var layerName = args ? String(args.layerName) : "";
        var known = variableNamed(name);

        if (!known) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }
        if (!layerName) {
            return PGHost.fail("Polyglot was not told which layer name to look for.");
        }

        var outputs = outputComps();
        if (outputs.length === 0) {
            return PGHost.fail("No output comps have been chosen yet.");
        }

        return PGHost.undoGroup("Polyglot: connect '" + layerName + "' to '" + name + "'", function () {
            var touched = 0;
            var replaced = [];
            var perOutput = [];
            var i, found;

            for (i = 0; i < outputs.length; i++) {
                found = 0;
                /* a fresh seen-set per output: the same precomp in two
                   outputs must be marked for both */
                walk(outputs[i], function (layer) {
                    if (layer.name !== layerName || (known.type === "Pre-comp" && !isPrecomp(layer))) {
                        return;
                    }
                    var had = PGMarks.parse(layer.comment);
                    if (had === name) {
                        /* Already ours. It still counts as found here -
                           otherwise an output that shares a precomp with
                           one already marked is reported as missed, which
                           is the opposite of the truth. */
                        found++;
                        return;
                    }
                    if (had) {
                        replaced.push({ layer: layer.name, was: had });
                    }
                    layer.comment = PGMarks.compose(name);
                    found++;
                    touched++;
                }, 0, "", {});

                perOutput.push({ comp: outputs[i].name, found: found });
            }

            return PGHost.ok({
                connected: touched,
                outputs: perOutput,
                missedIn: missed(perOutput),
                replaced: replaced
            });
        });

        function missed(list) {
            var out = [];
            var i;
            for (i = 0; i < list.length; i++) {
                if (list[i].found === 0) {
                    out.push(list[i].comp);
                }
            }
            return out;
        }
    });


    /* Take a variable off every layer in one output, or everywhere. */
    PGHost.register("disconnect", function (args) {
        var name = args ? String(args.variable) : "";
        var compId = (args && args.outputId) ? args.outputId : null;

        if (!variableNamed(name)) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }

        /* Before clearing anything: which other outputs hold the same
           layers? Output comps share their precomps until Localise copies
           them, so a layer inside a shared precomp belongs to every output
           that uses it, and clearing it clears it for all of them. The
           caller is told, rather than finding out afterwards. */
        var alsoAffected = compId ? sharedWith(name, compId) : [];

        return PGHost.undoGroup("Polyglot: disconnect '" + name + "'", function () {
            var cleared = 0;
            var comps = compId ? [itemById(compId)] : outputComps();
            var i;

            for (i = 0; i < comps.length; i++) {
                if (!comps[i]) {
                    continue;
                }
                walk(comps[i], function (layer) {
                    if (PGMarks.parse(layer.comment) === name) {
                        layer.comment = "";
                        cleared++;
                    }
                }, 0, "", {});
            }
            return PGHost.ok({ cleared: cleared, alsoRemovedFrom: alsoAffected });
        });
    });


    /* Show the user where a layer is: select it and open its comp. */
    PGHost.register("revealLayer", function (args) {
        var compName = args ? String(args.comp) : "";
        var index = args ? Number(args.index) : 0;
        var proj = app.project;
        var i, item, layer;

        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof CompItem && item.name === compName) {
                if (index < 1 || index > item.numLayers) {
                    return PGHost.fail("That layer is no longer in " + compName + ".");
                }
                item.openInViewer();
                layer = item.layer(index);
                layer.selected = true;
                return PGHost.ok({ comp: compName, layer: layer.name });
            }
        }
        return PGHost.fail("Polyglot could not find the comp '" + compName + "'.");
    });


    /* Other outputs whose tree holds a layer that this output's tree also
       holds - i.e. the connection is through a shared precomp. Compared by
       the layer's own identity: same comp item, same index. */
    function sharedWith(name, compId) {
        var here = itemById(compId);
        if (!here) {
            return [];
        }
        var mine = {};
        var i, k, others, hits;

        walk(here, function (layer, inComp) {
            if (PGMarks.parse(layer.comment) === name) {
                mine[inComp.id + ":" + layer.index] = true;
            }
        }, 0, "", {});

        others = outputComps();
        hits = [];
        for (i = 0; i < others.length; i++) {
            if (others[i].id === compId) {
                continue;
            }
            k = false;
            walk(others[i], function (layer, inComp) {
                if (mine[inComp.id + ":" + layer.index]) {
                    k = true;
                }
            }, 0, "", {});
            if (k) {
                hits.push(others[i].name);
            }
        }
        return hits;
    }

    function variableNamed(name) {
        var data = PGStore.read();
        var i;
        for (i = 0; i < data.variables.length; i++) {
            if (data.variables[i].name === name) {
                return data.variables[i];
            }
        }
        return null;
    }
}());
