/*
    settings.jsx  -  the fit settings behind Connect.

    BUILD-BRIEF.md: "Settings are per variable, with per-layer exceptions."

      Text     scale down to fit the box (paragraph text only)
      Footage  Fill, Fit, Width, Height, None; Keep, Trim, Loop;
               per layer, a focus point on Fill and one of nine
               positions on the rest
      Pre-comp the same fits, and no length: a pre-comp keeps the place
               in time its layer has

    Nothing is applied to the comps here. These are the rules Localise and
    Content follow when they place real content, and that Check measures
    against - below 70% for text, above 120% for footage. The arithmetic
    itself lives in host/fit.jsx, already tested on its own and against
    After Effects by Spikes 4 and 5.

    A layer is identified the same way connect.jsx identifies it: the comp
    it sits in and its index, so an exception survives as long as the
    layer does.

    ES3 only.
*/

(function () {

    var DEFAULTS = {
        Text: { autoScale: true },
        Footage: { fit: "Fill", length: "Trim" },
        "Pre-comp": { fit: "Fit" }
    };

    var ALLOWED = {
        "Footage.fit": ["Fill", "Fit", "Width", "Height", "None"],
        "Footage.length": ["Keep", "Trim", "Loop"],
        "Pre-comp.fit": ["Fill", "Fit", "Width", "Height", "None"],
        "Pre-comp.length": []
    };

    var POSITIONS = ["top left", "top centre", "top right",
                     "middle left", "middle centre", "middle right",
                     "bottom left", "bottom centre", "bottom right"];

    function allowed(key, value) {
        var list = ALLOWED[key];
        var i;
        if (!list) {
            return true;
        }
        for (i = 0; i < list.length; i++) {
            if (list[i] === value) {
                return true;
            }
        }
        return false;
    }

    function defaultsFor(type) {
        var d = DEFAULTS[type] || {};
        var out = {};
        var k;
        for (k in d) {
            if (d.hasOwnProperty(k)) {
                out[k] = d[k];
            }
        }
        return out;
    }

    /* "BlackFriday_16x9" -> "16x9". The format is what the user thinks in,
       and it is shorter than the comp name in a narrow panel. */
    function formatOf(compName) {
        var at = String(compName).lastIndexOf("_");
        var tail = at === -1 ? String(compName) : String(compName).substring(at + 1);
        return /^[0-9][0-9.]*x[0-9][0-9.]*$/.test(tail) ? tail : String(compName);
    }

    PGHost.register("variableSettings", function (args) {
        var name = args ? String(args.variable) : "";
        var data = PGStore.read();
        var variable = null;
        var i;

        for (i = 0; i < data.variables.length; i++) {
            if (data.variables[i].name === name) {
                variable = data.variables[i];
            }
        }
        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }

        var stored = (data.settings && data.settings[name]) ? data.settings[name] : {};
        var forAll = merge(defaultsFor(variable.type), stored.forAll || {});
        var perLayer = stored.perLayer || {};

        /* Ask connect.jsx where this variable actually is. */
        var stateJson = PGHost.call("connectState", "{}");
        var state = JSON.parse(stateJson);
        if (!state.ok) {
            return PGHost.fail(state.error);
        }

        var mine = null;
        for (i = 0; i < state.data.variables.length; i++) {
            if (state.data.variables[i].name === name) {
                mine = state.data.variables[i];
            }
        }

        var layers = [];
        var j, o, l;
        for (i = 0; i < mine.outputs.length; i++) {
            o = mine.outputs[i];
            for (j = 0; j < o.layers.length; j++) {
                l = o.layers[j];
                layers.push({
                    ref: l.ref,
                    output: o.comp,
                    format: formatOf(o.comp),
                    layer: l.layer,
                    path: l.path,
                    inPrecomp: l.inPrecomp,
                    kind: kindOf(l, variable.type),
                    shows: variable.type === "Text" ? null : pictureOf(l),
                    exception: perLayer[l.ref] || null
                });
            }
        }

        return PGHost.ok({
            variable: name,
            type: variable.type,
            connected: mine.connected,
            total: mine.total,
            layerCount: layers.length,
            forAll: forAll,
            /* false until a person picks one, and until then a file
               with a transparent background is fitted, not filled */
            fitChosen: !!(stored.forAll && stored.forAll.fit),
            layers: layers,
            choices: {
                fit: ALLOWED["Footage.fit"],
                length: ALLOWED["Footage.length"],
                positions: POSITIONS
            }
        });

        /* What the layer shows in the master, for the panel to draw: a
           focus point is set by looking at the picture. */
        function pictureOf(layerInfo) {
            var comp = compNamed(layerInfo.comp);
            var source;
            if (!comp || layerInfo.index < 1 || layerInfo.index > comp.numLayers) {
                return null;
            }
            source = comp.layer(layerInfo.index).source;
            if (!source || !source.width || !source.height) {
                return null;
            }
            if (source instanceof CompItem) {
                return { path: "comp:" + source.id, width: source.width, height: source.height };
            }
            if (!source.file) {
                return null;
            }
            return { path: source.file.fsName, width: source.width, height: source.height };
        }

        /* For Text, whether the layer can be scaled at all: only paragraph
           text has a box with a size to fit (Spike 4). */
        function kindOf(layerInfo, type) {
            if (type !== "Text") {
                return "";
            }
            var comp = compNamed(layerInfo.comp);
            if (!comp || layerInfo.index < 1 || layerInfo.index > comp.numLayers) {
                return "missing";
            }
            var layer = comp.layer(layerInfo.index);
            if (!(layer instanceof TextLayer)) {
                return "not text";
            }
            try {
                return layer.property("Source Text").value.boxText ? "paragraph" : "point";
            } catch (e) {
                return "unreadable";
            }
        }
    });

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

    PGHost.register("setVariableSettings", function (args) {
        var name = args ? String(args.variable) : "";
        var changes = (args && args.forAll) ? args.forAll : {};
        var data = PGStore.read();
        var variable = null;
        var i, k;

        for (i = 0; i < data.variables.length; i++) {
            if (data.variables[i].name === name) {
                variable = data.variables[i];
            }
        }
        if (!variable) {
            return PGHost.fail("There is no variable called '" + name + "'.");
        }

        for (k in changes) {
            if (changes.hasOwnProperty(k) && !allowed(variable.type + "." + k, changes[k])) {
                return PGHost.fail("'" + changes[k] + "' is not a " + k + " setting for a " + variable.type + " variable.");
            }
        }

        return PGHost.undoGroup("Polyglot: settings for '" + name + "'", function () {
            var after = PGStore.update(function (d) {
                if (!d.settings) {
                    d.settings = {};
                }
                if (!d.settings[name]) {
                    d.settings[name] = { forAll: {}, perLayer: {} };
                }
                /* only what was chosen: a default written down reads as
                   a decision nobody made */
                d.settings[name].forAll = merge(d.settings[name].forAll || {}, changes);
            });
            return PGHost.ok({ forAll: merge(defaultsFor(variable.type), after.settings[name].forAll) });
        });
    });

    /* A per-layer exception: a focus point, or one of the nine
       positions. Passing null puts the layer back to the shared setting. */
    PGHost.register("setLayerException", function (args) {
        var name = args ? String(args.variable) : "";
        var ref = args ? String(args.ref) : "";
        var exception = (args && args.exception) ? args.exception : null;

        if (!ref) {
            return PGHost.fail("Polyglot was not told which layer this setting is for.");
        }
        if (exception && exception.position && !isPosition(exception.position)) {
            return PGHost.fail("'" + exception.position + "' is not one of the nine positions.");
        }
        if (exception && exception.focus) {
            if (!within01(exception.focus.x) || !within01(exception.focus.y)) {
                return PGHost.fail("A focus point is two fractions between 0 and 1.");
            }
        }

        return PGHost.undoGroup("Polyglot: layer setting for '" + name + "'", function () {
            var after = PGStore.update(function (d) {
                if (!d.settings) {
                    d.settings = {};
                }
                if (!d.settings[name]) {
                    d.settings[name] = { forAll: {}, perLayer: {} };
                }
                if (!d.settings[name].perLayer) {
                    d.settings[name].perLayer = {};
                }
                if (exception) {
                    d.settings[name].perLayer[ref] = exception;
                } else {
                    delete d.settings[name].perLayer[ref];
                }
            });
            return PGHost.ok({ perLayer: after.settings[name].perLayer });
        });
    });

    function isPosition(p) {
        var i;
        for (i = 0; i < POSITIONS.length; i++) {
            if (POSITIONS[i] === p) {
                return true;
            }
        }
        return false;
    }

    function within01(n) {
        return typeof n === "number" && n >= 0 && n <= 1;
    }

    function merge(base, over) {
        var out = {};
        var k;
        for (k in base) {
            if (base.hasOwnProperty(k)) {
                out[k] = base[k];
            }
        }
        for (k in over) {
            if (over.hasOwnProperty(k) && over[k] !== undefined && over[k] !== null) {
                out[k] = over[k];
            }
        }
        return out;
    }
}());
