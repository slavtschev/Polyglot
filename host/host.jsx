/*
    host.jsx  -  the After Effects side of the bridge.

    CLAUDE.md's contract, and the reason this file is thin:
      - every function returns JSON: {ok: true, data} or {ok: false, error}
      - error is a plain sentence a person can read
      - nothing ever throws across the bridge
      - one user action = one undo group, closed in a finally path

    The panel never calls these directly; it calls pgCall("name", argsJson)
    and gets a JSON string back, always.

    ES3 only: no let/const, no arrow functions, no JSON object of its own,
    no trailing commas.
*/

#include "json2.jsx"

/* ExtendScript implements operator overloading by putting methods named
   after the operators on Object.prototype, so map["-"], map["+"],
   map["*"] and map["/"] are truthy native functions on ANY object, a
   plain literal included. Never probe a map with truthiness; ask this.
   See SPIKES.md - it cost a day the first time, via JSON.stringify. */
function PGHas(map, key) {
    return !!map && Object.prototype.hasOwnProperty.call(map, key);
}

/* The value, or null when the map does not have that key of its own.
   Reading through this rather than with brackets keeps the inherited
   operator methods out of the answer. */
function PGGet(map, key) {
    return PGHas(map, key) ? map[key] : null;
}

#include "fit.jsx"
#include "store.jsx"
#include "marks.jsx"
#include "naming.jsx"

var PGHost = (function () {

    var handlers = {};

    /* ---------- the contract ---------- */

    function ok(data) {
        return { ok: true, data: data === undefined ? null : data };
    }

    function fail(sentence) {
        return { ok: false, error: String(sentence) };
    }

    /* A thrown error becomes a plain sentence. ExtendScript messages are
       often usable as they are; the ones that are not get rewritten where
       we recognise them. */
    function sentenceFor(e) {
        var raw = (e && e.message) ? String(e.message) : String(e);
        if (raw.indexOf("is not defined") !== -1) {
            return "Polyglot hit a problem inside After Effects: " + raw;
        }
        if (raw.indexOf("Unable to execute script") !== -1) {
            return "After Effects would not run that just now. Try again once it has finished what it is doing.";
        }
        return raw;
    }

    function register(name, fn) {
        handlers[name] = fn;
    }

    /* The single entry point. Returns a JSON string, never throws. */
    function call(name, argsJson) {
        var args, result;
        try {
            args = argsJson ? JSON.parse(argsJson) : {};
        } catch (e) {
            return stringify(fail("Polyglot could not read the arguments it was given."));
        }

        if (!handlers.hasOwnProperty(name)) {
            return stringify(fail("Polyglot has no function called '" + name + "'."));
        }

        try {
            result = handlers[name](args);
            /* A handler may return a bare value; wrap it. */
            if (!result || typeof result.ok !== "boolean") {
                result = ok(result);
            }
        } catch (e2) {
            result = fail(sentenceFor(e2));
        }

        return stringify(result);
    }

    function stringify(o) {
        try {
            return JSON.stringify(o);
        } catch (e) {
            return '{"ok":false,"error":"Polyglot could not package its answer."}';
        }
    }

    /* A breadcrumb trail for when the host stops answering.

       A hung script takes the whole script engine with it, so nothing can
       be read back afterwards - not the error, not how far it got. This
       writes a line at a time, flushed, when $.global.PG_TRACE names a
       file. Off unless something sets it, and costs nothing when off. */
    function trace(message) {
        if (!$.global.PG_TRACE) {
            return;
        }
        try {
            var f = new File($.global.PG_TRACE);
            f.encoding = "UTF-8";
            f.lineFeed = "Unix";
            if (f.open("a")) {
                f.write(new Date().getTime() + "  " + message + "\n");
                f.close();
            }
        } catch (e) {
            /* tracing must never be the thing that breaks a run */
        }
    }

    /* One user action, one undo group, closed in a finally path. */
    function undoGroup(name, fn) {
        app.beginUndoGroup(name);
        try {
            return fn();
        } finally {
            app.endUndoGroup();
        }
    }


    /* ---------- the one function the scaffold needs ---------- */

    /* Enough for the panel to prove the bridge works and to show the
       project in the header, as the design does. */
    register("projectInfo", function () {
        var proj = app.project;
        if (!proj) {
            return fail("No project is open in After Effects.");
        }

        var comps = 0;
        var folders = 0;
        var footage = 0;
        var i, it;
        for (i = 1; i <= proj.numItems; i++) {
            it = proj.item(i);
            if (it instanceof CompItem) {
                comps++;
            } else if (it instanceof FolderItem) {
                folders++;
            } else {
                footage++;
            }
        }

        return ok({
            aeVersion: app.version,
            file: proj.file ? decodeURI(proj.file.name) : null,
            path: proj.file ? proj.file.fsName : null,
            saved: !!proj.file,
            items: proj.numItems,
            comps: comps,
            folders: folders,
            footage: footage
        });
    });

    return {
        call: call,
        trace: trace,
        ok: ok,
        fail: fail,
        register: register,
        undoGroup: undoGroup
    };
}());

/* The steps register their own functions, after PGHost exists. */
#include "organise.jsx"
#include "outputs.jsx"
#include "variables.jsx"
#include "connect.jsx"
#include "settings.jsx"
#include "localise.jsx"
#include "content.jsx"
#include "precomps.jsx"
#include "rebuild.jsx"
#include "footage.jsx"
#include "assets.jsx"
#include "check.jsx"
#include "export.jsx"

/* What the panel calls. */
function pgCall(name, argsJson) {
    return PGHost.call(name, argsJson);
}
