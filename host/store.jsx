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
            /* the files a Footage or Logo variable can be set to, per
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
       names output comps, none of which are here by id or by name, was
       written for something else. A store with no outputs yet has
       nothing to check and is taken as this project's.

       Deleting every output comp on purpose would read the same way,
       so nothing is thrown away - the data is held back, and the panel
       offers to keep it or forget it. */
    function belongsHere(data) {
        var outputs = data.outputs || [];
        var i, named;

        if (data.claimed || outputs.length === 0 || !app.project) {
            return true;
        }
        for (i = 0; i < outputs.length; i++) {
            if (itemById(outputs[i].id) || compCalled(outputs[i].name)) {
                return true;
            }
        }
        return false;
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
            var meta = new XMPMeta(app.project.xmpPacket || "");
            var v = meta.getProperty(NS, PROP);
            if (!v) {
                return blank();
            }
            var parsed = merge(blank(), JSON.parse(String(v.value)));
            if (!belongsHere(parsed)) {
                /* held back, not destroyed: the panel asks */
                heldBack = parsed;
                return blank();
            }
            heldBack = null;
            return parsed;
        } catch (e) {
            return blank();
        }
    }

    /* Writing touches the project, so it belongs in the caller's undo
       group. Returns true, or throws a plain sentence. */
    function write(data) {
        if (!app.project) {
            throw new Error("No project is open in After Effects.");
        }
        if (!ready()) {
            throw new Error("Polyglot could not open the XMP library, so it cannot save to this project.");
        }
        var payload = JSON.stringify(merge(blank(), data));
        var meta = new XMPMeta(app.project.xmpPacket || "");
        meta.setProperty(NS, PROP, payload);
        app.project.xmpPacket = meta.serialize();
        return true;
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
       asked again. */
    function claim() {
        if (!heldBack) {
            return false;
        }
        heldBack.claimed = true;
        write(heldBack);
        heldBack = null;
        return true;
    }

    return {
        read: read,
        write: write,
        update: update,
        blank: blank,
        foreign: foreign,
        claim: claim,
        namespace: NS
    };
}());
