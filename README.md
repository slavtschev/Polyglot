# Polyglot

An After Effects panel (CEP). Polyglot turns one template into every
market version: you connect layers to variables once, then enter content
per market, check the exceptions, and send the comps to Media Encoder.

- `CLAUDE.md` — the rules this build follows
- `BUILD-BRIEF.md` — what to build, in the product's own words
- `SPIKES.md` — the risky assumptions, and the results
- `spikes/README.md` — how to run the spikes

## Where things are

| Path | What |
|---|---|
| `CSXS/manifest.xml` | the panel's manifest. Minimum host: After Effects 2023 |
| `index.html` | a holding page. There is no UI yet, on purpose |
| `host/host.jsx` | the After Effects side of the bridge |
| `host/fit.jsx` | footage, logo and text fitting maths. Pure, and tested |
| `host/json2.jsx` | JSON for ExtendScript, which has none of its own |
| `spikes/` | the spike suite |
| `tools/` | dev checks, run with node |
| `css/tokens.css` | design tokens, provisional until brand v1.2 |

## State

Scaffold and spikes. **No UI** — `SPIKES.md` says the spikes are run and
reported before any interface is built, and if one fails the design
adapts rather than the build working around it.

## Dev setup (macOS)

Unsigned panels are already enabled on the build machine
(`PlayerDebugMode` is `1` for CSXS 9–13). The repo is symlinked into the
per-user extensions folder:

```
~/Library/Application Support/Adobe/CEP/extensions/com.polyglot.panel -> ~/Dev/polyglot
```

In After Effects: Preferences › Scripting & Expressions › **Allow Scripts
to Write Files and Access Network**.

The panel then appears under Window › Extensions › **Polyglot**. Debug it
in Chrome at `localhost:8099` (the port is set in `.debug`).

### The bundle id is temporary

The manifest declares `com.polyglot.panel.dev`, not `com.polyglot.panel`.
An older installed build already claims `com.polyglot.panel` at version
8.0.0, and CEP resolves a duplicate id by taking the highest
`ExtensionBundleVersion` — so this 0.1.0 scaffold would never load beside
it. A distinct id means both load: this one as "Polyglot", the old one as
"Polyglot v8.0".

To reclaim the real id, retire the old build (needs an admin password, so
run it in Terminal.app rather than from a chat Run button, which cannot
prompt):

```
sudo mv "/Library/Application Support/Adobe/CEP/extensions/com.polyglot.panel.text" ~/Dev/retired-cep/
```

Then change the three ids in `CSXS/manifest.xml` and the one in `.debug`
back to `com.polyglot.panel`.

## Checks

```
node tools/check-es3.mjs    # the ExtendScript rules in CLAUDE.md
node tools/test-fit.mjs     # the fitting maths
```
