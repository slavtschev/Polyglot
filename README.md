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
| `config/markets.json` | the markets Polyglot offers, and the groups |
| `css/panel.css` | the panel's design layer, and the bundled brand faces |
| `js/` | the panel: bridge, shell, and one file per step |
| `host/store.jsx` | the XMP store, as Spike 0 settled it |
| `host/marks.jsx` | the `◆ name` a layer carries, as Spike 9 settled it |
| `tools/serve.py` | static server for the browser preview, no-store |

## State

All ten spikes pass on After Effects 2026 (`SPIKES.md`). The panel shell
is built, and the first two Setup steps work against a real project:

- **Organise** — the two checks, the suggested structure, and the fonts,
  with the default and per-market font saved into the project's XMP.
- **Outputs** — the project's folders and comps as a tree. Ticking a
  folder ticks everything in it, a part-ticked folder shows the part
  mark, and comps selected in After Effects' Project panel arrive ticked.
  The chosen comps go to the store when the step is left, so a half-made
  choice is never written.

- **Variables** — a name and a type, drag to reorder, a menu to rename or
  delete. A variable's name is what the mark on a layer says, so renaming
  rewrites every mark that names it and deleting clears them, each in one
  undo step. Both say how many layers they will touch first.

- **Connect** — the variables with how many outputs each is connected in.
  The one you pick opens underneath: its outputs, the layer selected in
  After Effects, and the two ways to connect — the selected layer, or
  every layer of a given name across all outputs, precomps included.

  Its **settings** open from a connected variable, and differ by type:
  Text gets the scale-to-fit switch and says which layers are paragraph
  text and so can be scaled at all; Footage gets fit and video length,
  with a focus point per layer; Logo gets fit and a 3 x 3 position per
  layer. A layer that differs from the rest wears a lime label. Nothing
  is applied to the comps here — these are the rules Localise and Content
  follow and Check measures against, and the arithmetic is `host/fit.jsx`.

- **Localise** — choose markets by search or by group, see the total
  before anything is made, then watch the grid fill market by market.
  Only precomps that hold a connected layer are copied, so a market gets
  its own copies of what changes and shares the rest. Content, Check and
  Export unlock once there are comps, and lock again if they are removed.

Board D-07, adding and removing one market at a time and rebuilding from
the master, is not built; until it is, Localise offers "Remove the
localised comps" so there is a way back out.

## Content

A list of markets, then one market as a form. Board D-08 draws a table,
markets down and variables across, in a **1472px** panel; board D-09
draws the same data in **460px**, which is what a docked panel is, so the
form is what most people see and it is what is built. The table follows
when the panel is wide.

Text applies when you press Enter or leave the field — there is no save
step. A market can take its text from another ("= DE"), and its footage
and logo stay its own. Choosing files is **not built**, and the fields
say so rather than offering a control that does nothing.

Verified on a real project: the text and the font reach every connected
layer in that market's comps, the master is untouched, inheritance and
its refusals behave, and a write across five comps takes about 650ms.

**Text fitting is computed, not measured.** Spike 4a: After Effects hides
paragraph text that overflows its box, so every font size measures as
fitting. The fit is worked out instead, from one measurement of the same
string as point text, wrapped in arithmetic and held to a 4% margin. The
maths is covered by `tools/test-wrap.mjs`; the round trip through After
Effects is **not yet confirmed**.

Two places the settings screen differs from board D-05, both deliberate:
the board offers "Pick in comp" for a focus point, which needs a host
interaction that does not exist yet, so the picture is clickable instead;
and the board groups unchanged layers as "3 more", where this lists them,
which reads better once a layer can differ.

### One thing worth knowing about Connect

Output comps share their precomps until Localise copies them per market.
So a layer inside a shared precomp connects every output that uses it: one
layer can read as "5 of 5", and disconnecting it from one output removes it
from all of them. The panel says both — a note under the outputs, and the
list of outputs a disconnect also took it from. Content, Check
and Export stay locked until Localise has run, as the brief requires.

Known gaps:

- **The floor is claimed, not tested.** The manifest says
  `AEFT [23.0,99.9]`, but the spikes have only ever been run on 2026.
  An attempt to run them on 2023 was abandoned: that version has
  "Allow Scripts to Write Files and Access Network" switched off, and
  the suite reports by writing files.
- **At a 2023 floor no font can be set at all.** `app.fonts` arrived in
  24.0. Every use of it is guarded, so nothing throws, but
  `installedFonts` answers "not available" and the panel shows a message
  where the picker would be, with no by-name fallback; `resolvePostScript`
  returns null, so `writeOne` skips the font and localised text keeps the
  one it was designed with. Fine for a single-font project, a real gap
  for a market needing its own face. Open decision: raise the floor to
  24.0, or give the picker a fallback. See SPIKES.md.
- The wordmark asks for Manrope, which the design system does not ship.
  It falls back to Archivo 800 rather than fetching over the network.

## Check

Only exceptions, as the brief says: missing content, and text scaled
below 70%. The quiet checks — fonts, files, comp names — sit underneath,
and are lifted above the list when one of them fails. The Check tab
carries the number of items still needing a person.

Picking an item opens it: the formats it appears in with what the text
came out at in each, the one that failed outlined in coral, and the
master text beside the market's. The actions depend on the issue, as
board D-11 has them — scaled text offers Accept, Edit text, Change
settings and Open comp; a missing file leads with Add file.

Accept is stored against the content it was accepted for, so changing
the text brings the item back rather than leaving it hidden.

Two things it does not do yet: footage enlarged above 120%, since files
cannot be chosen; and the frames show each format's shape rather than a
rendered still, which needs the preview work.

## Export

The tree with Master beside Localised, each row carrying the preset it
will use; a preset shown in lime is a choice made for that one comp
rather than inherited from its folder. Presets are made once — a name
and two Render Queue templates — and assigned to folders. A save-to
folder, and "match the project's folders", which mirrors the Output
folder's shape under each market.

"N items not reviewed" is a warning and never a block, as the brief
says: Send stays enabled and the warning links to Check.

Sending is where Spike 2 earns its keep, because both of its findings
fail silently:

- `queueInAME` sends **every** item whose render flag is on, so anything
  already in the queue has its flag cleared first and **restored
  afterwards**, in a finally path. The Sent screen says how many were
  left alone.
- An item with templates but **no output file** sits at `NEEDS_OUTPUT`
  and the send does nothing at all, without even launching Media
  Encoder. So every item gets a file, under the mirrored folders.

If no item reaches `QUEUED`, nothing is sent and it says so rather than
reporting a success that did not happen.

## Looking at the panel without After Effects

`js/host-detect.js` notices there is no host and `js/sample.js` serves the
numbers from the design board, so the panel can be opened in a browser to
review the design:

```
python3 tools/serve.py          # then open http://127.0.0.1:8777/index.html
```

It sends `no-store`, because plain `http.server` sends no cache headers at
all and the browser then serves an edited file from cache — which costs
more time than the server saves.

The sample enforces exactly the rules the host enforces. A sample that
accepts what After Effects refuses is worse than none: the panel looks
like it works, then fails in the host.

A coral strip across the top says it is sample data, so it can never be
mistaken for the real thing.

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
