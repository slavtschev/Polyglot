/*
    marks.jsx  -  the mark a layer carries.

    CLAUDE.md: "Marks live on layers as a comment '◆ name'. No second file
    to keep in sync unless Spike 0 says otherwise." Spike 9 confirmed they
    survive save, close and reopen with the ◆ intact, and that the name
    parses back out.

    So a layer's connection to a variable IS its comment. That means
    renaming a variable has to rewrite every mark that names it, and
    deleting one has to clear them - otherwise the project keeps marks
    pointing at a variable that no longer exists.

    ES3 only.
*/

var PGMarks = (function () {

    var MARK = "◆";

    function compose(name) {
        return MARK + " " + name;
    }

    /* "◆ title" -> "title"; anything else -> null */
    function parse(comment) {
        var s = String(comment || "");
        if (s.charAt(0) !== MARK) {
            return null;
        }
        var rest = s.substring(1).replace(/^\s+/, "").replace(/\s+$/, "");
        return rest.length ? rest : null;
    }

    function eachLayer(fn) {
        var proj = app.project;
        var i, j, item;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (!(item instanceof CompItem)) {
                continue;
            }
            for (j = 1; j <= item.numLayers; j++) {
                fn(item.layer(j), item);
            }
        }
    }

    /* Every layer marked with this variable, across the whole project. */
    function find(name) {
        var out = [];
        eachLayer(function (layer, comp) {
            if (parse(layer.comment) === name) {
                out.push({ comp: comp.name, layer: layer.name, index: layer.index });
            }
        });
        return out;
    }

    function countAll() {
        var counts = {};
        eachLayer(function (layer) {
            var name = parse(layer.comment);
            if (name) {
                counts[name] = (counts[name] || 0) + 1;
            }
        });
        return counts;
    }

    /* Caller owns the undo group. */
    function rename(from, to) {
        var changed = 0;
        eachLayer(function (layer) {
            if (parse(layer.comment) === from) {
                layer.comment = compose(to);
                changed++;
            }
        });
        return changed;
    }

    function clear(name) {
        var cleared = 0;
        eachLayer(function (layer) {
            if (parse(layer.comment) === name) {
                layer.comment = "";
                cleared++;
            }
        });
        return cleared;
    }

    return {
        character: MARK,
        compose: compose,
        parse: parse,
        find: find,
        countAll: countAll,
        rename: rename,
        clear: clear
    };
}());
