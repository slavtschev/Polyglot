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

| # | AE version | Result | What we learned |
|---|---|---|---|
| 0 | | | |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |
| 7 | | | |
| 8 | | | |
| 9 | | | |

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
