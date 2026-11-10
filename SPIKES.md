# Spikes (run before any UI)

Each spike is a small script run in a real project. Record PASS or FAIL, the AE version, and what you learned. Check that every API exists in the lowest AE version we support (decide the minimum first; suggestion: AE 2023).

| # | Question | Test | Pass if |
|---|---|---|---|
| 0 | Where does Polyglot store its data (variables, connections, settings, content)? | Try: layer comments only; project XMP; a sidecar JSON next to the .aep; a hidden item inside the project | It survives save, reopen, and "Collect files", with no second file to keep in sync. Pick one. |
| 1 | Can we copy a comp and any precomp holding a connected layer per market, and relink so market comps use their own copies? | Duplicate Output comp and nested precomps for 10 markets; replaceSource on the nested layers | 50 comps, none shares a precomp with another market, master untouched |
| 2 | Can we queue into Media Encoder next to existing Render Queue items? | Add 5 comps with templates, queueInAME, with items already in the queue | Only our items are sent, existing items untouched |
| 3 | Is Rebuild and Remove one undo step? | Wrap in beginUndoGroup, run, Edit > Undo | One undo restores the project fully, including folders |
| 4 | Can we measure and scale text to fit its box? | sourceRectAtTime vs the box; scale until it fits; read back the percentage | Percentage matches what the user sees, within 1% |
| 5 | Footage fit maths: Fill, Fit, Width, Height, focus point | Place images of different aspect ratios in 5 formats | Result matches the setting; focus point respected |
| 6 | Video length: Keep, Trim, Loop | Footage shorter and longer than the comp | Trim and Loop behave without leaving gaps or errors |
| 7 | Preview stills | Save a frame of a comp at a time to a temp PNG and show it in the panel | A PNG appears within about a second for a normal comp |
| 8 | Fonts: which are installed, and can a text layer use a given font? | Read the font list; set a market font on a text layer | List matches the system; the font is applied; missing fonts are detected |
| 9 | Marks | Write "◆ name" into the layer comment; read it back after save and reopen; set a label colour | Survives save; label colour set |

If a spike fails: stop, write what failed and why, and send it to the designer.

## Running them

See `spikes/README.md`. In short: open a test project, turn on "Allow
Scripts to Write Files and Access Network", then File > Scripts > Run
Script File... and pick `spikes/run-spikes.jsx`.

Spikes 0 and 9 need two passes — a **write** phase, then a save, close and
reopen, then a **verify** phase — because surviving a reopen cannot be
tested in one run.

## Minimum version

**After Effects 2023 (23.0)**, decided at handoff. 2023, 2024, 2025 and
2026 are all installed on the build machine, so every spike can be checked
against the floor rather than assumed. The runner warns if it is run on
anything older.

## Results

Fill this in from `spikes/out/spike-results-*.md` after each run. One row
per spike per AE version tested.

**All ten spikes pass on After Effects 2026 (26.0x67).**

**These results are 2026 only.** The agreed floor is 2023, and 2023 has not
been run yet. Spike 8 is the one expected to differ: `app.fonts` arrived in
After Effects 24.0.

| # | AE version | Result | What we learned |
|---|---|---|---|
| 0 | 2026 (26.0x67) | **PASS** | Store it in **project XMP, through the XMP API**. 60KB round-tripped intact, non-ASCII included, inside the .aep — so Save As and Collect Files carry it and there is no second file. Writing markers into the raw `xmpPacket` string does **not** work: After Effects regenerates the packet on save and a 4,679-byte block vanished. Layer and item comments survive but cap at **15,999 bytes**, too small for content across many markets. A sidecar survives but is the second file CLAUDE.md rules out. |
| 1 | 2026 (26.0x67) | **PASS** | 10 markets × (1 output + 2 precomps) = 30 comps, no precomp shared between two markets, master untouched, and one undo put it all back. `duplicate()` then `replaceSource` on nested layers, depth-first, handles precomps inside precomps. |
| 2 | 2026 (26.0x67) | **PASS** | 5 items sent to Media Encoder, all reaching status QUEUED, and the queue left exactly as found. Two rules this gave Export, both learned the hard way: `queueInAME` sends **every** item whose render flag is on, so Polyglot must clear that flag on items it does not own **and put it back afterwards** — clearing and walking away is itself the damage; and an item with templates applied but **no output file** sits at `NEEDS_OUTPUT`, where `queueInAME` returns without error, does nothing, and does not even launch Media Encoder. Templates on this machine: `Best Settings` / `H.264 - Match Render Settings - 15 Mbps`. |
| 3 | 2026 (26.0x67) | **PASS** | One undo group covering 10 items across 3 markets, folders included, is restored exactly by a single Edit > Undo. Caveat for the build: `app.findMenuCommandId("Undo")` returns **2371, which does not undo**. Undo is command id **16**. Because 2371 is truthy, a "use the looked-up id if we got one" fallback always picks the wrong command and fails silently. |
| 4 | 2026 (26.0x67) | **FAIL** — *corrected, see 4a* | Recorded as a pass. It was not. Its checks were self-consistent against a measurement that does not mean what it appears to: `sourceRectAtTime` on paragraph text returns the **visible** extents, so overflowing text is never reported as overflowing. The bisection converged, and every step of it was measuring nothing. |
| 5 | 2026 (26.0x67) | **PASS** | 300 placements — 5 formats × 4 source aspect ratios × 5 modes × 3 focus points — land within 0.6px of what `host/fit.jsx` predicts. Fill covers, Fit stays inside and touches one axis, Width and Height match their axis, None leaves the size alone. The focus point moves the layer only where there is slack, and never pulls an edge inside the frame. |
| 6 | 2026 (26.0x67) | **PASS** | Keep leaves the clip alone and reports the gap (3s of empty comp after a 2s clip — Check must flag it). Trim ends exactly at the comp's end, never past it. Loop fills the comp via time remap + `loopOut("cycle")`, with the remap staying inside the clip. Caveat: time remap is enabled with **`layer.timeRemapEnabled = true`**; `property("Time Remap").enabled` throws *canSetEnabled is false*. |
| 7 | 2026 (26.0x67) | **PASS** | `saveFrameToPng` works — but it is **asynchronous**. It returns a deferred object at once and the PNG lands later; looked at immediately there is no file, no error and no clue. With a poll-until-stable wait, 5 of 5 PNGs appeared, slowest 356ms including the wait. A live preview with a time control is realistic, but it must poll for the file and debounce. |
| 8 | 2026 (26.0x67) | **PASS** | 1,137 styles across 371 families via `app.fonts.allFonts` — which is **nested**: families, each holding its styles (`allFonts[0][0].postScriptName`). Reading `allFonts[i].postScriptName` gives `undefined` with no error. A font applies and reads back. A missing font **is** detectable, two ways: a family the project never referenced returns **no match at all**, and one it has referenced returns a match with **`isSubstitute: true`**. Checking only `isSubstitute` misses the common case. Applying a missing name is otherwise accepted silently, with a `fontLocation` pointing at a real CoreSync file — so never trust the name or the location. |
| 9 | 2026 (26.0x67) | **PASS** | All 5 marks survived save, close and reopen: `◆ name` in the layer comment came through with the ◆ intact, label colours held, and the variable name parses back out of every comment. Marks need no second file. |

### A note on loops inside After Effects

Two bugs in the fitting code wedged After Effects so completely that it
stopped answering scripts at all, and both looked from outside like a
busy or crashed host rather than a bug:

- `var final` — a future-reserved word in ES3. ExtendScript refuses the
  whole file, so every script that included `host.jsx` silently did
  nothing. `tools/check-es3.mjs` now catches reserved words.
- a word-breaking loop that subtracted a box width at a time, so its cost
  was the ratio between them. A narrow box or a wide character ran for
  billions of iterations: measured at 7.5 billion steps for a character
  width of 108 into a box 0.000001 wide. Counted with division now, and
  `tools/test-wrap.mjs` asserts the arithmetic is bounded for extreme and
  nonsensical inputs, not merely plausible ones.

The lesson for anything else that runs in the host: a loop that is merely
slow in a browser is fatal here, because the script engine is the only
way in. Once it is wedged, nothing can be read back out — not even to
find out what went wrong.

### Spike 4a — paragraph text cannot be measured, so it cannot be fitted

Found while building Content, and it overturns Spike 4.

After Effects hides paragraph text that overflows its box, and
`sourceRectAtTime` reports only what is drawn. Measured on one real
layer: box **1190 × 238**, 83 characters, font **Arial**.

| Font size | Reported rect | "Fits"? |
|---|---|---|
| 255pt | 638 × 186 | yes |
| 160pt | 985 × 150 | yes |
| 100pt | 982 × 94 | yes |
| 60pt | 1076 × 56 | yes |
| 40pt | 1119 × 38 | yes |
| 20pt | 709 × 19 | yes |

Every size fits, and the reported height is about **one line** at any
size. The measurement is not of the laid-out paragraph. Spike 4 passed
because its checks compared that number against itself.

`boxText` is **read-only**, so a layer cannot be flipped to point text to
measure it either.

**What does work.** A separate point-text layer, same font and string,
measures the real text, and the ratio is exactly linear — 35.46 px of
width per point of font size, identical at every size tested. So the
width of one unwrapped line is known for any size from a single
measurement.

**What that costs.** Wrapping then has to be *computed*, not measured:
lines ≈ single-line width ÷ box width. Real wrapping breaks at word
boundaries, so the true line count can be higher, and a long word can
exceed the box on its own. Any figure Polyglot shows — "Scaled to 64%" —
becomes a calculation with a safety margin, not a measurement, and
Check's "below 70%" threshold measures that calculation.

**Decided: option 1** — compute the fit, with a margin. Built as
`PGFit.textToFitComputed`, driven by one measurement of a throwaway
point-text layer per write (not per layer: width depends on the font and
the string, not on the comp). Lines are spaced by the leading, not by the
glyph height, because under-counting a block is the one direction this
must never err in. Held to a 4% margin, and a word that cannot fit the
box width is refused rather than accepted. `tools/test-wrap.mjs` checks
the wrap against an independently written reference over 96 combinations,
and checks that the chosen size fits while 8% larger does not.

**Still to confirm in After Effects**: that the computed size really does
make the text fit a real box. The arithmetic is tested; the round trip is
not.

**The three ways out, for the record:**

1. Compute the fit from a point-layer measurement, with a margin. Fast
   and automatic; the percentage is an estimate and can occasionally be
   wrong in the safe direction.
2. Drop automatic scaling. Check flags text that is too long and the
   person fixes it in the comp. Honest, and more work for them.
3. Ask the customer to use point text where it must scale. Exact, but it
   gives up wrapping.

Nothing is built on a guess in the meantime: Content writes the text and
the font and does not scale, and says so.

### Spike 3a — an undo group cannot span host calls

Found while building Localise, and it decides how that step works.

Spike 3 proved that one undo group inside **one** script is restored by a
single Edit > Undo. Localise needs more than that: board D-06 shows the
grid filling market by market with a Cancel button, and a script that runs
to completion blocks After Effects entirely, so live progress means one
host call per market.

Measured on 2026: `beginUndoGroup` in call 1, items created in calls 1 and
2, `endUndoGroup` in call 3 — then one undo. Of three items created, **one
was reverted**. After Effects closes the group when each script ends, so
each call is its own undo step.

**So the design has to choose, and cannot have both:**

| | Live progress and Cancel | One Edit > Undo reverts |
|---|---|---|
| One call for everything | no — After Effects is frozen throughout | yes |
| One call per market | yes | no — one undo per market |

What is built: one call per market, so the grid fills and Cancel works.
Reverting is a Polyglot action — "Remove the localised comps" — which is
one undo group of its own and is the same action the brief already needs
for removing a market on a re-run. Edit > Undo after a Localise of ten
markets undoes one market, not all ten, and the panel says so rather than
letting the user discover it.

Worth the designer's decision: that is a departure from "Cancel stops; one
undo reverts" in BUILD-BRIEF.md.

### What this asks of the design

Three things the designer should know, none of them blocking:

1. **Previews are asynchronous.** Content's time control cannot preview every
   frame as it moves. It needs to debounce, and a heavy comp needs a visible
   wait. 356ms was a simple comp; a real one will be slower.
2. **Comments cap at 15,999 bytes.** Marks are fine — they are short. But no
   per-market content can live in a comment. That is why storage is XMP.
3. **The font picker depends on After Effects 24.0.** `app.fonts` does not
   exist in 2023. At the agreed floor, Organise cannot list installed fonts
   as designed. The fallback that does work is to let the user type a family
   and verify it with `getFontsByFamilyNameAndStyleName` — no match, or
   `isSubstitute`, means it is not installed. Worth a decision: raise the
   floor to 2024, or accept the typed fallback on 2023.

### How these were run

`spikes/make-test-project.jsx` builds the project, then
`spikes/run-headless.jsx` runs the suite with the phase taken from
`spikes/out/control.json`, with `spikes/save-close-reopen.jsx` between the
write and verify phases. The headless runner refuses any project but
`polyglot-test.aep`.

Five of the first runs' failures were faults in the spikes, not in After
Effects: the wrong undo command, `enabled` instead of `timeRemapEnabled`,
checking for an async file synchronously, a flat read of a nested font list,
and a render-queue comparison that flagged the spike's own deliberate change
as damage. Each was diagnosed against the host before anything was recorded
here, because a false failure would send the design the wrong way.

Spike 2 leaves items in Media Encoder's own queue. Clear them by hand; its
render files go to `spikes/out/ame/`.

### Answered before After Effects

The fitting maths in `host/fit.jsx` is pure arithmetic, so the parts that
do not need the host are already settled by `node tools/test-fit.mjs`:

- Fill covers the frame, Fit stays inside it and touches one axis, Width
  and Height match their axis, None leaves the size alone — over 5 formats
  x 5 source aspect ratios.
- A logo is never cropped in Contain, Width or Height, and the 3 x 3
  position pins it to the right edge or centre.
- A focus point moves the layer only where there is slack, and never pulls
  an edge inside the frame.
- The 120% enlargement and 70% text thresholds flag at the right side of
  the line.
- Scaling text down lands on the largest size that fits, and reports a
  percentage that is the real font-size ratio.

Spikes 4 and 5 are what turn that into an answer about After Effects: they
apply those numbers to real layers and read back what the host actually
did.

## Leading is absolute, and it does not follow the font size

Found while verifying the Content tab against the test project, not by a
spike - which is the point of writing it down.

Fitting shrank `fontSize` from 255pt to 77.7pt and reported that the text
fitted. It did not. Only the first of three lines rendered; the rest was
clipped away.

`TextDocument.leading` is a value in pixels, not a ratio. Setting a
smaller `fontSize` leaves it exactly where it was, so a block designed at
255pt keeps 255px between its lines however small the type gets. In a
238px box that leaves room for one line.

Two things made it hard to see:

- `sourceRectAtTime` reports only the *visible* part of paragraph text,
  so the overflow does not appear in any measurement. This is the same
  trap as Spike 4, now sprung on the computed path: the layer measured
  1134x73 inside a 1190x238 box and looked comfortable.
- The arithmetic was right. `textToFitComputed` was handed
  `leadingPerPoint` and assumed the leading would scale with the type.
  Nothing scaled it.

The fix is in `writeOne`: scale `leading` by the same ratio as the font
size whenever `autoLeading` is off. A render is the only honest check -
the number the panel reports and the pixels After Effects draws were in
disagreement, and only one of them is the product.

**Check a fit by rendering a frame, never by measuring the layer.**

## Fit from the designed size, not the current one

`writeOne` took its starting size from the layer, which is the size the
*last* write left behind. Writing twice fitted the second string against
the first string's shrink, so text could only ever get smaller and a
short string could never come back to full size.

The size and leading a layer was designed at are now remembered in the
store under `designed`, keyed `"<comp>\u0000<layer>"`, the first time
Polyglot touches that layer, and `removeLocalised` drops the entries for
comps it deletes. Verified in After Effects: long string -> 77.7pt,
short string -> back to 255pt, long string again -> 77.7pt.

## ExtendScript gives every object operator methods, and they are truthy

The panel sat on "no project" while After Effects plainly had one open.
`projectInfo` was returning *"Polyglot could not package its answer."* -
`JSON.stringify` was throwing.

The trigger turned out to be a hyphen. `JSON.stringify({v: "a-b"})`
failed; `{v: "test.aep"}` was fine. In `json2.jsx`, `quote()` tested its
escape table with truthiness:

```javascript
if (ESC[c]) { out += ESC[c]; }
```

ExtendScript supports operator overloading, and it implements it by
putting methods named after the operators on `Object.prototype`. So
every object, including a plain literal, answers to `"-"`, `"+"`, `"*"`
and `"/"` with a native function - which is truthy. Measured in After
Effects:

```
typeof ({})["-"]   ->  function
truthy on {}       ->  [-+*/]
```

Four ordinary characters therefore took the escape branch. Every file
path contains `/`, so *every* project made the panel fail, and a project
named with a hyphen failed twice over.

The fix is `Object.prototype.hasOwnProperty.call(ESC, c)`.

**Never test an object-as-map with truthiness in ExtendScript. Use
hasOwnProperty.** Only single-character keys collide, so maps keyed by
names are safe; maps keyed by one character are not.

`tools/test-json.mjs` guards this. Node has no such methods, so the test
puts them on the sandbox realm's `Object.prototype` first - they have to
go on the realm the literal is created in, or the test proves nothing.

## The ExtendScript engine is persistent, and json2 only installs once

After fixing the above, the bug appeared to survive the fix. It had not:
`json2.jsx` installs itself only when `JSON.stringify` is missing, and
the broken one from an earlier run was still resident in the engine,
which lives as long as After Effects does.

To load changed host code without restarting After Effects:

```javascript
JSON = undefined; PGHost = undefined;
$.evalFile(new File("/path/to/host/host.jsx"));
```

Worth remembering before concluding that a fix did not work.

## The panel can be inspected while it runs inside After Effects

With `PlayerDebugMode` set, CEP exposes a remote debugger on the port in
`.debug` (8099 here). `http://127.0.0.1:8099/json` lists the page, and a
WebSocket to it speaks the usual DevTools protocol: `Runtime.evaluate`
to call `Bridge.call(...)` or click a control, `Page.captureScreenshot`
to see the panel, `Emulation.setDeviceMetricsOverride` to check it at the
460px docked width. This is how the "no project" bug was traced from the
panel through the bridge to the host without touching the UI by hand.

## The same operator-method bug had broken Export outright

`presetFor` picks a preset: the comp's own, else its folder's, else the
`"*"` everything-else key, else the first preset. `"*"` is one of the
four names ExtendScript puts on `Object.prototype`, so

```javascript
if (folderPresets["*"]) { return folderPresets["*"]; }
```

was taken on **every** export, returned a native function, and
`presetNamed` then found no preset by that name. Every comp failed with
"no preset is set for it", so nothing was ever queued and the send
reported "None of the comps could be queued".

`PGHas(map, key)` and `PGGet(map, key)` now live in `host.jsx` and are
used wherever a map is probed. `tools/check-es3.mjs` flags any
`map["-"]`, `map["+"]`, `map["*"]` or `map["/"]` bracket read; because
the linter normally collapses string literals, that rule runs over a
second copy with the comments stripped but the strings intact.

## Export's send, verified in After Effects

With the preset bug fixed, `sendToMediaEncoder` was run against
`polyglot-test.aep`:

- the render queue went from 0 items to 1;
- the item was `BlackFriday_16x9_DE` at status QUEUED, with the preset's
  render settings and output module applied;
- the output file was set, which Spike 2 says the send does nothing
  without: `exports/DE/BlackFriday_16x9_DE.mp4`, the market folder
  created by "match the project's folders";
- `problems` was empty and `existingLeftAlone` 0.

`queueInAME(false)` returned without error, and the comp was confirmed
present in Media Encoder's queue. The whole chain works: panel ->
bridge -> host -> After Effects render queue -> Media Encoder.

Confirming that last hop took a person looking at AME. Nothing on disk
shows it: AME keeps its queue in memory and only flushes `batch.xml`
later, and Screen Recording is not granted on this machine, so its
window cannot be read from here. Note also that Media Encoder being
*running* proves nothing - it had been up for six days before the send,
so launching is not a signal that the handoff happened.

## The 2023 floor: what reading the code says, before running it

The manifest claims `AEFT [23.0,99.9]`. `app.fonts` arrived in 24.0, so
the font paths are the part of the floor that cannot work as designed.
Every use of `app.fonts` in `host/` is guarded, so nothing throws, but
the behaviour at the floor is:

- `installedFonts` answers `{available: false, why: ...}`, and the panel
  shows "Fonts cannot be listed here" in place of the picker. There is
  **no fallback** - no text entry, no way to name a font by hand - so on
  After Effects 2023 a default font or a market font cannot be set at
  all.
- `resolvePostScript` returns null, so `defaultFontPS` stays null and
  `writeOne` skips the font assignment. Localised text keeps whatever
  font the source layer was designed with.

That is a defensible degradation for a single-font project and a real
gap for a market that needs its own face (Cyrillic, Greek, CJK). It
should be a decision rather than an accident: either raise the floor to
24.0, or give the picker a by-name fallback at the floor.

**Not yet verified by running.** The suite could not be run on 2023 in
this session: it reports by writing files, and that version has
"Allow Scripts to Write Files and Access Network" switched off. Turning
that on is the user's call, as `spikes/README.md` already says. Spike 8
is expected to fail there and say so in its own words; the rest of the
suite is the part genuinely worth watching.

## After Effects accepts a font name it has never heard of

Measured in 26.0 while building the by-name font fallback, by setting
`TextDocument.font` on a throwaway layer and reading it back:

| name | result |
|---|---|
| `ArialMT` | accepted |
| `Arial` | accepted |
| `Helvetica Neue` | throws, *Contains invalid character 32* |
| `NoSuchFontXYZ` | **accepted, and reads back unchanged** |

So a round trip says whether a name is *usable*, never whether the font
is *installed*. After Effects stores a name it does not know without
complaint and substitutes a face when it draws.

This was going to be the fallback's validation, and it would have been a
false pass of exactly the Spike 4 kind - a check that always says yes.
What the fallback actually does is reject names After Effects refuses
outright (spaces and other invalid characters), and say plainly that it
cannot check installation on a host without `app.fonts`.

Worth knowing beyond the fallback: nothing on a pre-24.0 host can verify
a font, Check included, because `fontInstalled` needs `app.fonts` too.

## Setting a font for a market had no workflow

Found by the user, not by a test. "+ Add market font" called
`openChooser("")`, and `forMarket` was computed as
`pick.market !== null && pick.market !== ""` - false for `""`. So the
chooser titled itself "The default font for all connected text" and
`useFont` called `setDefaultFont`: **the button for adding a market font
set the default font instead**, with nothing to say so.

There is now a market step before the font step, offering this project's
markets plus the ones Polyglot ships names for, minus those that already
have a font; and an existing market font can be removed. `fontSettings`
returns `markets` so the step has something to offer before Localise has
run.

## The step rail was printing through, and it was paint, not layout

The step labels looked as though body text were printed over them
whenever the body was scrolled. Twice I called it crowding and left it.

It was neither. `elementsFromPoint` over the labels returns only the
rail, and the rectangles do not intersect: the rail ends at the pixel
the body begins. The body scrolls directly beneath a rail with
`background: transparent`, and a transparent strip over a scrolling
container never gets repainted, so the pixels that scrolled past stayed
on screen.

Giving `.p-steps` `background: var(--panel)` fixes it. A transparent
band above a scroll container is the bug; hit-testing disagreeing with
the screen is the tell.

## After Effects does not expose Render Queue selection

Board D-12 draws a "Copy from selected Render Queue item" button in the
New preset form - set a render queue item up by hand, then lift its
settings into a preset. Measured in 26.0:

```
item.selected        undefined
item.getSettings     function
om.getSettings       function
om.templates         object
```

There is no selection to read. `app.project.selection` covers project
items, not queue items, so the button cannot work as drawn.

It is not dead, though: the queue can be enumerated, so the panel could
offer its items in a list and copy from the one a person picks. That
needs a different preset, because a preset currently stores two template
*names* and `getSettings` returns settings dictionaries - which would
mean storing the dictionaries and applying them with `setSettings`
instead of `applyTemplate`. Not built; recorded as a decision rather
than a silent omission.

## Checking the built tabs against the design boards

Every built tab read against its board. Headings, subheads, labels,
notes and footers match throughout; what follows is only what differed.

| Board | Divergence | Status |
|---|---|---|
| D-03 Organise | market rows lacked the chevron the board draws | fixed |
| D-03 Organise | font list showed the style, not a specimen in the market's script | fixed |
| D-04 Outputs/Variables/Connect | - | matches |
| D-05 Connect settings | - | matches |
| D-06 Localise | - | matches |
| D-09 Content | customer text was not serif | fixed |
| D-09 Content | no persistent "Scaled to 64%" beside the text | fixed |
| D-11 Check | - | matches |
| D-12 Export | "Copy from selected Render Queue item" | cannot be built as drawn, above |

Two smaller notes. The board's focus-point picker has a "Pick in comp"
button beside the thumbnail; the panel instead lets the thumbnail itself
be clicked, which does the same job without a round trip through After
Effects. And the board's `.dsh` selected-layer box is called `.picked`
here, styled identically.

The Content file cells remain unbuilt, as they were before this pass.

**Worth saying about method**: the font section had been verified against
the sample and passed, because the sample mirrored the same broken flow -
it agreed with itself. The boards are the only independent check.
