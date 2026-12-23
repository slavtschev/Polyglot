/*
    store.jsx  -  where Polyglot keeps what it knows.

    Spike 0 settled this: project XMP, written as a real property in our own
    namespace. It lives inside the .aep, so Save As and Collect Files carry
    it, there is no second file to keep in sync, and it has room - 60KB
    round-tripped intact, where a layer or item comment stops dead at 15,999
    bytes.

    Two things that do NOT work, both measured:
      - markers written into the raw xmpPacket string. After Effects
        regenerates the packet on save and drops anything that is not a
        real XMP property.
      - comments, for anything but marks. The 16KB ceiling is reached by a
        project of any size.

    Marks stay on layers as "◆ name", per CLAUDE.md. They are not in here.

    ES3 only.
*/

var PGStore = (function () {

    var NS = "http://polyglot.design/ns/1.0/";
    var PREFIX = "pg";
    var PROP = "data";
    /* another project's data, moved aside when this one is first
       written to, until a person says what to do with it */
    var HELD = "held";
    var VERSION = 1;

    var loaded = false;
    /* a store that was read but does not describe this project */
    var heldBack = null;

    function ready() {
        if (loaded) {
            return true;
        }
        try {
            if (ExternalObject.AdobeXMPScript === undefined) {
                ExternalObject.AdobeXMPScript = new ExternalObject("lib:AdobeXMPScript");
            }
            XMPMeta.registerNamespace(NS, PREFIX);
            loaded = true;
            return true;
        } catch (e) {
            return false;
        }
    }

    function blank() {
        return {
            version: VERSION,
            defaultFont: null,
            /* the PostScript name beside the family: After Effects sets a
               font by PostScript name, never by family */
            defaultFontPS: null,
            marketFonts: {},
            marketFontsPS: {},
            variables: [],
            outputs: [],
            markets: [],
            /* what a localised comp is called: {place, strip}, or null
               for a project that has never been asked. naming.jsx reads
               it; nothing else builds a comp name. */
            naming: null,
            /* markets this project added for itself, as {code, name}.
               They are here rather than in the extension's config file so
               that they travel with the .aep and survive a reinstall. */
            customMarkets: [],
            /* fit settings per variable: {forAll, perLayer} */
            settings: {},
            /* the files a Footage variable can be set to, per
               variable: [{name, path}]. A background that comes in ten
               versions is one variable with ten options, not ten
               variables, and a market picks from them rather than
               finding the file on disk again. */
            options: {},
            content: {},
            /* the size and leading a marked layer was designed at, keyed
               "<comp>\u0000<layer>". Fitting shrinks the type, so without
               this the next write would fit against the shrunken size and
               the text could only ever get smaller. */
            designed: {},
            /* the same for a layer that takes a file, keyed "<comp
               id>:<layer id>": {was, left}, how it was designed and how
               Polyglot last left it */
            placed: {},
            /* which comp each market's precomp copies were made from:
               {market: {<the original's id>: <the copy's id>}} */
            copies: {},
            /* what a person has looked at and accepted, keyed to the
               content it was accepted against */
            accepted: {},
            /* export: the presets, what uses them, and where it goes */
            presets: [],
            folderPresets: {},
            compPresets: {},
            saveTo: "",
            matchFolders: true,
            /* set when a person says a store whose comps are nowhere in
               this project is nonetheless this project's - see
               belongsHere */
            claimed: false
        };
    }

    /* Does this data describe the project that is open?

       Polyglot's data lives in the project's XMP, which is what makes
       Save As and Collect Files carry a working panel. A brand-new
       project turned up holding another one's content, so the data is
       checked against the project rather than trusted: a store that
       names output comps, none of which are here, was written for
       something else. A store with no outputs yet has nothing to check
       and is taken as this project's.

       A comp with the right name is proof enough. An id alone is not:
       ids are only unique inside one project, so a new project easily
       has some item wearing one of the old numbers. Ids count only when
       every output's id is a comp here, which is what a project whose
       comps were all renamed looks like.

       Deleting every output comp on purpose would read the same way,
       so nothing is thrown away - the data is held back, and the panel
       offers to keep it or forget it. */
    function belongsHere(data) {
        var outputs = data.outputs || [];
        var i, item;

        if (data.claimed || outputs.length === 0 || !app.project) {
            return true;
        }
        for (i = 0; i < outputs.length; i++) {
            if (compCalled(outputs[i].name)) {
                return true;
            }
        }
        for (i = 0; i < outputs.length; i++) {
            item = itemById(outputs[i].id);
            if (!item || !(item instanceof CompItem)) {
                return false;
            }
        }
        return true;
    }

    function itemById(id) {
        var proj = app.project;
        var i;
        if (!id) {
            return null;
        }
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i).id === id) {
                return proj.item(i);
            }
        }
        return null;
    }

    function compCalled(name) {
        var proj = app.project;
        var i;
        if (!name) {
            return null;
        }
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof CompItem && proj.item(i).name === String(name)) {
                return proj.item(i);
            }
        }
        return null;
    }

    /* Always returns a usable object. A project Polyglot has never touched,
       and a packet we cannot read, both look like a fresh start rather than
       an error, because that is what they are to the user. */
    function read() {
        if (!app.project || !ready()) {
            return blank();
        }
        try {
            heldBack = null;
            var meta = new XMPMeta(app.project.xmpPacket || "");
            var aside = parsedFrom(meta, HELD);
            var parsed = parsedFrom(meta, PROP);
            if (parsed && !belongsHere(parsed)) {
                /* held back, not destroyed: the panel asks */
                heldBack = parsed;
                return blank();
            }
            heldBack = aside;
            return parsed || blank();
        } catch (e) {
            return blank();
        }
    }

    function parsedFrom(meta, prop) {
        var v = meta.getProperty(NS, prop);
        return v ? settled(merge(blank(), JSON.parse(String(v.value)))) : null;
    }

    /* Logo used to be a type of its own. It was footage that is never
       cropped, which is footage on Fit, so that is what it is read as.
       Its three fits all came out at the same scale, and its position
       per layer means the same thing for footage. */
    function settled(data) {
        var i, v, own;
        for (i = 0; i < data.variables.length; i++) {
            v = data.variables[i];
            if (v.type !== "Logo") {
                continue;
            }
            v.type = "Footage";
            own = PGGet(data.settings, v.name) || {};
            own.forAll = { fit: "Fit", length: "Keep" };
            own.perLayer = own.perLayer || {};
            data.settings[v.name] = own;
        }
        return data;
    }

    /* Writing touches the project, so it belongs in the caller's undo
       group. Returns true, or throws a plain sentence.

       Data that is being held back is moved aside first. It used to be
       written over by the first thing anyone did in the project, which
       made "held back" last exactly one click. */
    function write(data) {
        read();
        put(data, heldBack);
        return true;
    }

    function put(data, aside) {
        if (!app.project) {
            throw new Error("No project is open in After Effects.");
        }
        if (!ready()) {
            throw new Error("Polyglot could not open the XMP library, so it cannot save to this project.");
        }
        var payload = JSON.stringify(merge(blank(), data));
        var meta = new XMPMeta(app.project.xmpPacket || "");
        meta.setProperty(NS, PROP, payload);
        if (aside) {
            meta.setProperty(NS, HELD, JSON.stringify(aside));
        } else {
            meta.deleteProperty(NS, HELD);
        }
        app.project.xmpPacket = meta.serialize();
        heldBack = aside;
    }

    /* Read, change one thing, write. */
    function update(fn) {
        var data = read();
        fn(data);
        write(data);
        return data;
    }

    /* Shallow for our own keys, so a store written by an older version
       gains the newer keys instead of losing them. */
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
        out.version = VERSION;
        return out;
    }

    /* What was held back, if anything. read() has to have run first,
       which every caller does. */
    function foreign() {
        return heldBack;
    }

    /* The person says the held-back data is this project's after all.
       It is written back with the flag that stops the question being
       asked again. Refused when something has been set up here since:
       there is one store, and taking the old one would lose the new. */
    function claim() {
        var now = read();
        var was = heldBack;
        if (!was) {
            throw new Error("There is nothing held back to keep.");
        }
        if (now.variables.length || now.outputs.length) {
            throw new Error("This project has been set up since. Forget what is stored for it in Organise first, then take the older data.");
        }
        was.claimed = true;
        put(was, null);
        return true;
    }

    /* The held-back data, thrown away, and this project's own kept. */
    function dropForeign() {
        put(read(), null);
        return true;
    }

    return {
        read: read,
        write: write,
        update: update,
        blank: blank,
        foreign: foreign,
        claim: claim,
        dropForeign: dropForeign,
        namespace: NS
    };
}());
