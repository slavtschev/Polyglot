# Spikes

`SPIKES.md` in the repo root holds the questions and the results. This
folder holds the scripts that answer them.

## Running them

1. Open a **test project** in After Effects — not real client work. The
   suite changes the open project while it runs.
   For spikes 1 and 5 to be meaningful the project wants at least one
   output comp that nests a precomp.
2. Preferences › Scripting & Expressions › tick **Allow Scripts to Write
   Files and Access Network**. Without it the report cannot be written.
3. File › Scripts › **Run Script File…** and pick `spikes/run-spikes.jsx`.
4. Choose a phase and press **Run spikes**.

Results are written to `spikes/out/` as JSON, and as Markdown ready to
paste into `SPIKES.md`.

## The three phases

Spikes 0 and 9 ask whether data survives a save and reopen, which no
single run can answer. So they come in two halves:

| Phase | What it does |
|---|---|
| **Run** | Spikes 1–8, in one pass. The usual choice. |
| **Write** | Spikes 0 and 9 plant data. Then save, close and reopen the project. |
| **Verify** | Spikes 0 and 9 read it back and report what survived. |

## Side effects

Every destructive spike works inside one undo group and undoes itself when
it is done, so the project is left as it was.

Two exceptions:

- **Spike 2** sends items to Adobe Media Encoder, which cannot be undone.
  It is skipped unless you tick "Spike 2 may open Adobe Media Encoder" in
  the runner. Clear Media Encoder's queue by hand afterwards.
- **Spike 0, write phase** deliberately leaves its data in place — that is
  the point — and writes a `.polyglot.json` beside the `.aep` to test the
  sidecar option. Delete it afterwards if the sidecar is not chosen.

## What is already verified without After Effects

`host/fit.jsx` holds the footage, logo and text fitting maths as pure
functions. `node tools/test-fit.mjs` exercises it over every source and
format combination, both check thresholds, and the focus point. Spikes 4
and 5 then prove that applying those numbers to real layers puts them
where the maths said.

`node tools/check-es3.mjs` guards the ExtendScript rules in `CLAUDE.md`:
no `let`/`const`, no arrow functions, no template literals, no trailing
commas.

## Never run against whatever happens to be open

After Effects reopens the last project on launch. Twice in development
that was a client project, and a setup script written for the test
project ran against it — writing Polyglot settings into its XMP. Nothing
was saved and it was cleaned out, but the near miss is the point.

`spikes/run-headless.jsx` refuses any project but `polyglot-test.aep`.
**Anything else driven at the host should open with the same check**,
including a throwaway script written to answer one question — those are
exactly the ones that get fired without thinking:

```javascript
var path = (app.project && app.project.file) ? app.project.file.fsName : "";
if (path.indexOf("polyglot-test.aep") === -1) {
    // say so in the log and return; touch nothing
}
```

Checking the project is *saved* is not enough. Writing to the XMP of an
unsaved-but-open client project still modifies it in memory, and the
person then has to decide what to do about a dirty project they did not
dirty.

## If a spike fails

`SPIKES.md`: stop, write what failed and why, and send it to the designer.
The design adapts, not the other way round. The runner says so too when it
reports a failure.
