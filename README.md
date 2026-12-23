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
| `index.html` | the panel itself |
| `host/host.jsx` | the After Effects side of the bridge |
| `host/fit.jsx` | footage and text fitting maths. Pure, and tested |
| `host/json2.jsx` | JSON for ExtendScript, which has none of its own |
| `spikes/` | the spike suite |
| `tools/` | dev checks, run with node |
| `css/tokens.css` | design tokens, provisional until brand v1.2 |
| `config/markets.json` | the markets Polyglot offers, and the groups |
| `css/panel.css` | the panel's design layer, and the bundled brand faces |
| `js/` | the panel: bridge, shell, and one file per step |
| `host/store.jsx` | the XMP store, as Spike 0 settled it |
| `host/marks.jsx` | the `◆ name` a layer carries, as Spike 9 settled it |
| `host/naming.jsx` | what a localised comp is called. Pure, and tested |
| `js/markets.js` | the markets, config file and the project's own |
| `host/precomps.jsx` | whole pre-comps, one per market, and a frame of a comp |
| `host/assets.jsx`, `js/assets.js` | files and pre-comps swapped in the comps somebody chose |
| `host/footage.jsx` | a missing file, found again |
| `js/comptree.js` | the comps in their folders, to tick; Outputs and Assets share it |
| `js/groups.js` | the variable list, gathered under headings. Tested |
| `js/pics.js` | the picture of a file or a comp, wherever one is shown |
| `js/frames.js` | a market's comps beside the master's; Check and Content share it |
| `js/csv.js` | the words as a sheet, out and in. Tested |
| `js/stored.js` | what Polyglot has stored, behind the button beside Refresh |
| `host/rebuild.jsx` | a market's comps made again from the master |
| `tools/serve.py` | static server for the browser preview, no-store |

## State

All ten spikes pass on After Effects 2026 (`SPIKES.md`). The panel shell
is built, and the first two Setup steps work against a real project:

- **Organise** — the two checks. The suggested structure, the names of
  the localised comps, and the fonts are one line each underneath,
  folded until they are wanted, because none is needed to start. The
  fonts come with the default and per-market font saved into the project's XMP.
  A market font is added through a market step first, then the font.
  That step offers the whole market catalogue and the project's own
  custom markets, and a code it has never seen can be typed in and
  added from there — fonts are often the first thing set for a new
  market, since the words cannot be read until they can be rendered,
  and the market joins the project rather than only the font table. A
  chooser lists the fonts the project already uses above the two
  thousand installed, because a font one market uses is usually the
  next answer; and both the default and any market font have a Remove
  of their own. With no default font Polyglot writes the words and
  leaves each layer in the face it already has.
- **Outputs** — the project's folders and comps as a tree. A chosen comp
  that has since been deleted is named rather than silently dropping out
  of every count, since the choice is stored by item id. Ticking a
  folder ticks everything in it, a part-ticked folder shows the part
  mark, and comps selected in After Effects' Project panel arrive ticked.
  The chosen comps go to the store when the step is left, so a half-made
  choice is never written.

- **Variables** — a name and a type, drag to reorder. Click chooses,
  Shift+Click chooses everything between, Cmd+Click or the square adds
  one. Rename, duplicate and delete are icons on the row. A variable's
  name is what the mark on a layer says, so renaming rewrites every mark
  that names it (and carries its content along) and deleting clears them,
  each in one undo step. Both say how many layers they will touch first.

- **Connect** — the variables with how many outputs each is connected in.
  The one you pick opens underneath in two lines: the layer selected in
  After Effects with Connect beside it, then where the variable is, By
  name, Settings and Disconnect. It used to list every output between
  the layer and the button, which put the button below the fold; the
  outputs, and the layers in each, now unfold when asked for and scroll
  in a space of their own. By name takes every layer of a given name
  across all outputs, precomps included. Disconnect takes a variable off
  every layer it is on.

  Its **settings** open from a connected variable, and differ by type:
  Text gets the scale-to-fit switch and says which layers are paragraph
  text and so can be scaled at all; Footage gets fit and video length,
  and per layer a focus point on Fill or one of nine positions on any
  other fit. A logo is footage: a file with a transparent background
  starts on Fit, which never crops, until a person chooses otherwise.
  The focus point is set on the master's own picture. A layer that
  differs from the rest says so in white. Nothing
  is applied to the comps here — these are the rules Localise and Content
  follow and Check measures against, and the arithmetic is `host/fit.jsx`.

- **Localise** — choose markets by search or by group, see the total
  before anything is made, held at the bottom edge while the list of
  markets scrolls, then watch the grid fill market by market.
  With markets in the project already, their comps are filled in that
  grid and only the new ones are open, and the total counts only those.
  The catalogue holds 37 markets and a project can add its own, which
  are kept in the project rather than in the extension's config file so
  that they survive a reinstall and travel with the .aep.
  What is ticked is listed as chips with an × on each, because a group
  adds a dozen at once and finding one row again is not an answer.
  Only precomps that hold a connected layer are copied, so a market gets
  its own copies of what changes and shares the rest.

  Each market gets the shape the project itself is asked for in
  Organise: `Localised/<MARKET>/Output/…` for the comps you deliver,
  `Localised/<MARKET>/Precomps/…` for the copies made to feed them, and
  `Localised/<MARKET>/Assets` for the files added to it — each in
  whatever sub-folders the originals had. All three used to be one heap,
  and the files were not even that: every market's footage landed in one
  flat `Assets` at the top of the project, which is the thing Organise
  asks the person not to do.

  A file is imported once per market rather than once per project. Two
  items pointing at one file cost nothing on disk, and it means removing
  a market can take its folder without reaching into another market's
  comps and leaving them with no footage.

  **What the panel believes comes from the project, not from the store.**
  The store says which markets were asked for; only the comps say which
  of them are there. Every refresh counts them, so a market shows as
  localised, as missing some comps, or as having none left — and the
  last of those is a market whose comps someone deleted in After
  Effects. Content, Check and Export work on the markets that have
  comps, which is why a deleted market stops offering rows to fill in
  and comps to render. Its text is kept: someone was paid to write it,
  the comps can be made again, and Content's **Write again** puts it
  back. **Forget** drops a market that has no comps left; it refuses
  while any of them exist, because that is Remove's job.

  Refresh says what it found — "7 comps gone, SE has no comps left", or
  "Checked the project — nothing changed". A button that reports nothing
  cannot be told from one that does nothing, and for a while this one
  really did nothing, because the question it asked was answered from
  the store.

**Rebuilding** (board D-07) is for when the master changes late. In
Localise, one market or all of them: the comps are copied again from the
master as it is now, and the market's words, files, pre-comps and font
are put back in them. The panel asks first, because anything changed by
hand inside the old comps is lost and they leave the Render Queue.

- The new comps are finished before the old ones go. If something stops
  it half way the new ones are taken out and the market is as it was.
- A comp of your own that used a market's comp is given the new one. If
  the master no longer has that format, the old comp stays, with
  "(before)" in its name.
- A pre-comp that was chosen for a market and deleted since cannot be
  made again, so the market's copy of it is kept.
- A file that is not on disk or in the project any more is named, and
  stays on record for when it is found.
- One market is one undo step. A market with no comps left can be
  rebuilt too, which puts its content back at the same time.

Removing is in the same place: a market at a time, or all at once.

## Markets, and where they are made

A market that Polyglot does not list can be made in Organise, with its
font, or in Localise. Both write the same list in the project, and
Localise shows the project's own first. Organise lists them with or
without a font; removing one there takes its font with it, and is not
offered once the market has comps. A code that is already listed is not
refused into a dead end: the form offers to set that market's font.

## The way through, and the way in

Setup's rail, the numbers on the tabs and the Next buttons are the
guided way through, and nothing about them depends on being followed.
The brief locked Content, Check and Export until something was
localised; that kept out a person who only wanted to render two comps or
swap a file, so every tab is open from the start and does what it can
with the project as it is:

- **Content** shows the project's own files, to swap wherever used.
- **Check** runs the project's own checks: fonts, comp names, files.
- **Export** lists every comp in the project.

## Names

The brief says `<comp>_<MARKET>`. In use the market code is wanted at
the front, where a project panel sorted by name groups a market
together, so it is a setting in Organise — prefix or suffix — shown
against three of the project's own comps rather than an invented
example.

Taking a prefix off the master's own names was offered for a while —
`SE_MASTER_BlackFriday` is nobody's idea of a name — and it is not any
more: the rule that decides what counts as a master prefix fits far too
many names to be safe advice, and the cost of getting it wrong is a
comp nobody can find. A project that was given one keeps it, since
every comp it has made is named that way; it is read and carried, never
set.

Changing the scheme renames the comps already made, and is not offered
as a choice: Polyglot finds a localised comp by building its name, so
comps left under the old scheme would read as missing and the project
would hold two schemes at once. The rename also moves the store's keys
that are comp names — the designed size of each layer, and the fit
percentage per comp — which would otherwise hand a rebuilt comp a stale
size and leave Check reading percentages for comps that no longer exist.

Nothing else builds a name. This was six hand-written strings across
four files, one of which had already started parsing a name back with
`lastIndexOf("_")`; it is `host/naming.jsx` now, with `tools/test-naming.mjs`
over the rules.

A project that has never been asked is read, not guessed: one with
markets already localised was localised by a build that only ever wrote
suffixes, so that is what its comps are called. The first market a new
project localises settles the scheme and writes it down.

A market's folder holds the market's work and nothing else. The
master's own top folder — often `EN`, or `Master`, or the campaign's
name — is not repeated inside it: a project whose comps live in `EN`
was making `Localised/SE/Output/EN`, which reads as the wrong market
inside the right one. A folder deeper down with that same name is the
same marker, so it is renamed to the market instead. Polyglot works out
which folder that is by looking at where the master's output comps
live; when they are spread across several top folders there is nothing
that means "the master", and nothing is dropped.

## Groups

A variable has a group, and the group is only a heading. Thirty
variables are one long list, read down three times over - in Setup, in
Connect, and in Content for every market - so the three screens gather
it the same way, from `js/groups.js`, and show the same sections in the
same order. Past eight variables Setup also offers a search, which
looks at the group as well as the name: typing "legal" finds everything
filed under Legal even when no name says so.

The group is deliberately not part of the name. The name is what the
mark on a layer says, so renaming a group would otherwise rewrite every
mark on every layer in every localised comp - for a change of heading.
Instead it is a field of its own, renamed in one store write, and names
stay unique across the whole project.

Typing "Headline / Awareness" into the name field is how a group is
usually made: it reads as a path, it saves a second field, and the line
underneath says what it did while it is being typed. What is stored is
still a group and a name, separately. Dragging a row onto a row of
another group moves it there, in one undo step, because that is one
gesture.

The row is the selector, as in any list: a click chooses that one,
Shift+Click everything between, Cmd+Click or the square adds one. What
can be done to a variable is on its own row, at the right - rename,
duplicate, delete - and shows under the pointer or when the row is the
one chosen. Four buttons used to open beneath the row, which moved the
rest of the list down and offered Group for a single variable. Group is
in the footer once two or more are chosen, with copy and delete for the
set; for one variable, dragging it or the right-click menu does it.

Renaming happens where the name is: double-click it, press the pencil,
or F2. Enter keeps it, Escape does not. Duplicating asks nothing. The
copy takes the next free number ("title 2"), appears directly beneath
the original, chosen, so F2 renames it. It has the same type, group and
fit settings and no marks, because a mark names one variable. Deleting
asks only if layers are marked, and asks on the row.

Type - Text, Footage, Pre-comp - is not a category. It says how a thing is
written into After Effects, not what it is for, which is why three of
them cannot organise a list that people think about as headlines, legal
lines and product shots.

## Versions

A background that comes in ten versions is one variable with ten
options, not ten variables. Every file given to a market joins that
variable's list, so the list builds itself out of use and nobody has to
set one up first; **Add files…** takes several at once for the times
somebody does. A market then picks from the list instead of finding the
same file on disk again, and each option shows the other markets on it,
so which market got which version is one glance rather than a tour of
the markets.

A file can come from three places — swap from project, upload asset,
download asset, in that order, which is the order they are reached
for. They are a segmented control: three ways to do one thing, one of
which is open at a time. As three borderless buttons they read as a
line of prose and nobody pressed them.

Beside them, once there is something to act on, are the versions this
variable has and a Clear. Clearing puts the market's layers back to
the master's own footage — there was no way back from a file before,
short of setting another one.

The project is the first of them: chosen on disk, pasted as a link, or
picked from the footage already in the project. The third is used where
it stands rather than imported a second time — it is the person's own
footage, in their own folders, and a copy of it in the market's Assets
would be the same file twice in one project. Only items that still
point at a file are offered, since a solid or a placeholder has nothing
to put in the store and nothing for Export to find.

The project's footage is browsed by its folders, not listed flat. A
flat list is fine for the five items a new project has and unusable in
a project with any history in it; people know where they filed
something, so the fastest way to a file is the path they filed it
under. Searching flattens it again, because then the path is the thing
not known. Folders carry what is deeper inside them in their count — a
folder that said 0 would be a folder nobody opens.

The folders open in place, one triangle each, and several can be open
at once. It was a drill-down with a crumb trail first, which answers
"where am I" but not "what else is there": opening one folder shut the
one before it, and the way back up was a line of small text that
nobody read as a control.

What is stored is the path, not an imported item. A market that imports
does so into its own Assets folder, because removing a market takes
that folder with it, so an option is a choice rather than a thing in
the project.

Taking an option off the list changes no comp: the file a market was
given is already in its comps. The panel says so, and names the markets
still on it.

This is the pick-list half of a variable with sub-variables. The other
half - a second axis, Awareness and Consideration across every market,
which multiplies the comps - is a product decision and is not built.

## Content

A market can read another market's words instead of having its own —
Austria reads Germany's German, and Mexico and Spain are two markets
with one language and two sets of words — while keeping its own
footage and logo either way. That was a segmented control offering the
first two other markets, which is no help when the one you want is the
third, and it never said what it meant; it is a line that reads "Words
— its own" or "Words — the same as DK", and a list of every market
behind Change, with the sentence above it.

**One count.** Content, Check, Export and the number on the Check tab
count the same items, from `PGCheck` in `host/check.jsx`: missing, text
scaled below 70%, footage enlarged past 120%, and not accepted. A cell
in Content is coral exactly when Check lists it, so what has been
accepted there is quiet here.

The All/Flagged switch is only drawn when it would divide the list.
Early on every market is flagged — a Footage variable with no file yet
is one — so the two were the same list and the switch read
as broken; it says what it would have said instead.

There are three views.

**Grid** is the first: markets down the side, variables across, as board
D-08 draws it. The market names, the headings and the master's row stay
put while the rest scrolls, because in a 460px panel something always
is. Words are typed in the cell: Tab goes right, Enter down the column,
Shift+Enter breaks the line, Escape puts back what was there and
Cmd+Enter applies. A cell being typed in opens to show all of its words.
Files are pictures. What a cell has to say about itself — "= DE",
"Scaled to 64%" — is a line under the words. Search, Flagged and the words or files switch keep
whole rows and columns, so what is left is still a grid. The dots in a
heading, shown on hover, do a thing to the whole column. The panel only
draws it; what is stored and how it is written did not change.

**By market** is a list of markets, then one market as a form: its
words, and a line per file. Clicking a market's name in the grid opens
the same form.

Over the form is a **preview**: the market's comp beside the master's,
the same frames Check uses, with the formats to choose between. It stays
in view while the form scrolls, and sits beside it from 760px. It shows
what has been applied, not what is being typed, because After Effects
draws it and a write takes about half a second. It can be hidden.

**CSV** takes the words out as a sheet and brings translations back:

    Variable,Master,SE,DK
    title,Black Friday Deals,Black Friday-deals,Black Friday-tilbud

A line per variable, the master's words, then a column per market. Only
text goes in it. Coming in, commas, semicolons and tabs are all read, a
sheet turned on its side is too, and markets can be named by code or by
name. An empty cell is "not translated yet" and changes nothing. What is
different is put in the grid as if it had been typed, so it can be looked
through before **Apply** writes it; markets and variables this project
does not have are named. A file that is not UTF-8 is read as Excel's
older alphabet, and the panel says to check the accents.

**Pre-comps** are swapped as files are: a Pre-comp variable shows the
master's comp until a market is given another, which is an answer and
not a gap, so neither Content nor Check asks for one. A comp with
nothing connected in it is shared between markets. One with connected
layers is copied for each, into `Localised/<M>/Precomps`, and filled
with that market's words and files as it goes in; the copy is kept and
used again. The store keeps the comp that was chosen, and the layer may
show the market's copy of it. A comp holding the variable's own layer is
listed and cannot be chosen, because it would be inside itself. A comp of
the same size keeps the layer's transform exactly; any other follows the
fit. The layer keeps its place in time.

What a layer was before the first file went in is remembered (`placed`
in the store), so the second file is measured against the design and not
against the first, and going back to the master's puts size, place and
timing back too.

A picture of a comp is a frame from its middle. After Effects writes it
in its own time (Spike 7), so the panel asks for one, waits until the
file stops growing, and only then asks for the next. Where After Effects
may not write files there are names and no pictures.

**Assets** needs no variable and no market, so it is the whole tab until
there are some. It starts with the comps being worked on: Setup's
outputs, or others chosen there without changing those. It shows the
files and pre-comps they use, however deep, and in how many of them.

A swap is a change to layers in those comps, never to the item, so the
original stays in the project and in every other comp. An upload comes
in as a new item beside it. The same asset can become one file in one
format and another in the next. Swaps wait, old beside new, until Apply
makes them all in one undo step. The layer's record (`placed` in the
store) says what it was designed with, so a second swap is measured
against the design, and Restore puts size, place and timing back. It is
one click on the picture, or for some comps on the swap screen, and it
does not wait for Apply. A market that was swapped along goes back too.

An upload is named after what it stands in for, `logo.png` to
`logo_swap.png`, then `logo_swap2.png`, with its own extension. So is a
copied pre-comp. A file picked from the project keeps its name. The swap
screen shows every comp the asset is used in as chips; ticking one that
was not being worked on adds it to those that are.

A pre-comp that comps outside the choice use too is copied first, and
the copy is changed. The screen names it before the swap. Going back
leaves the copy in place. Markets keep what they show unless "Also in"
is pressed, and one given its own file in Content keeps that either way.
A missing file is the exception to all this: it has no original to
lose, so Find points the item itself at the file.

**Changing a file is a picture, then a file.** Clicking a picture opens
the files for that variable, and clicking one of those places it and
comes back. It shows what has been used for the variable before, then
the project's own footage in its own folders, with stills and video
apart. Upload and Link are at the top. Nothing is confirmed, because it
is one undo step and the message says what happened.

Several markets take one file together: tick their pictures (or Choose
all, or Shift+Click), choose once. The markets are also chips at the top
of the library, so a file being chosen for one can be sent to more. That
is one write and one undo step in After Effects, not one per market.

A file dragged from Finder onto a picture goes into that market; dropped
on a ticked one it goes into all that are ticked. This depends on the
path a panel is given for a dropped file, which the browser preview can
only imitate.

Text is held until **Apply**. The brief asked for "Enter writes to the
comps immediately", and that is what was built first; in use it meant
every half-finished line was an edit to the project and an undo step of
its own, so typing is now kept in the panel and written when you press
Apply (Enter applies the field you are in). A field waiting to be
written says "Not applied", and so does the market in the list, so
nothing is lost by walking away.

**Scale-to-fit is under the words it applies to.** It lived in Connect
with the rest of a variable's settings, which is where it is decided but
not where it is found out about: text turns out to be too long while it
is being typed, and Content is where a person is standing when that
happens. The switch is still the variable's - the row says "every
market" rather than letting it read as this market's - and point text
gets a sentence about having no box to shrink into instead of a switch
that cannot do anything.

Turning it on or off writes the words again in every market that has
them, from either screen. The fit is worked out as the text is written,
so a switch that only saved the setting would change nothing until
somebody next edited a field, and a switch that only wrote the market
you happened to be looking at would be a worse lie than no switch.

Real time, as far as After Effects allows: a write across five comps is
about 650ms, so fitting on every keystroke would stutter. It happens on
Apply and on the switch, and the percentage is on screen immediately.

A market can take its text from another ("= DE"), and its footage and
logo stay its own. **Write again** writes a market's stored text into
the comps as it stands, for when the two have come apart — comps
deleted and made again hold the master's words while the store still
holds the market's.

**Link** fetches a file over https and saves it in a `Polyglot
downloads` folder beside the project — never a temporary folder, because
After Effects keeps a path, not a copy. The fetch uses
Node, which the manifest now asks CEP for (`--enable-nodejs`): a panel is
served from `file://`, so its own `fetch` is cross-origin to everything
and is refused before it starts. Where Node is missing the panel's fetch
is tried and says plainly when the server refuses it.

Verified on a real project: the text and the font reach every connected
layer in that market's comps, the master is untouched, inheritance and
its refusals behave, and a write across five comps takes about 650ms.

**A layer keeps the weight it was designed in.** A font is stored as a
family and one PostScript name, and writing that name everywhere turned
a Light headline into a Regular one. Each layer's designed style is
remembered the first time Polyglot touches it, and the market's family
is resolved in that style; where the family has no such weight, the
market's own face is used, so the text is never left in a font the
market cannot read.

**Where a file lands.** The fit maths answers with a position measured
from the frame's own top-left corner, and that corner is now found in
the space the layer's Position is written in — `position - turn(anchor *
scale)`, rotation included. Before, the frame-relative answer went
straight into Position, which placed every layer as though its frame
began at the comp's origin: the right size in the wrong place, unless
the layer happened to sit at the origin. A layer whose transform is
keyframed is left alone and reported, rather than being flattened.

**Text fitting is computed, not measured.** Spike 4a: After Effects hides
paragraph text that overflows its box, so every font size measures as
fitting. The fit is worked out instead, from one measurement of the same
string as point text, wrapped in arithmetic and held to a 4% margin. The
maths is covered by `tools/test-wrap.mjs`; the round trip through After
Effects is **not yet confirmed**.

Two places the settings screen differs from board D-05, both deliberate:
the board offers "Pick in comp" for a focus point, which was dropped,
because clicking the picture is simpler;
and the board groups unchanged layers as "3 more", where this lists them,
which reads better once a layer can differ.

### One thing worth knowing about Connect

Output comps share their precomps until Localise copies them per market.
So a layer inside a shared precomp connects every output that uses it: one
layer can read as "5 of 5", and disconnecting it from one output removes it
from all of them. The panel says both — a note under the outputs, and the
list of outputs a disconnect also took it from.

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
- The wordmark is Manrope, bundled in `css/fonts` with its licence (SIL
  Open Font License). Everything else is Archivo, and Martian Mono for
  codes and data.

## Check

Only exceptions, as the brief says: missing content, text scaled below
70%, and footage enlarged past 120%. Text outside the frame is not
checked yet, and the tab says so. The quiet checks — fonts, files, comp names — sit underneath,
and are lifted above the list when one of them fails. The Check tab
carries the number of items still needing a person.

Picking an item opens it: the market's comp beside the master's it was
made from, as After Effects draws them, then every format small with
what the text came out at in each, the one that failed outlined in
coral. Picking a format shows it large. The frame is the comp's middle
one. From 760px wide the list stays on the left and the frames are on
the right.

One button is lime. With a file missing it is Add file; for everything
else it is Accept. Change settings opens that variable's settings.

Every item carries the comps it is about, not only the ones that were
scaled, so Open comp has one to open on all of them — it used to do
nothing on a missing-content item, because only a scaled one knew a
comp's name. The comps are the ones that variable is actually in, read
from the marks: a market's first output comp is the wrong one to open
when the variable is not in it, and that is what "the wrong comp"
turned out to mean. A layer inside a precomp counts as being in the
comp that uses it, which is the comp a person wants to look at.

Opening one opens the comp the layer is *in*. When the marked layer
sits inside a precomp, the output comp opens first, for context, and
the precomp opens in front of it with the layer selected — opening the
output comp alone left a person looking for a layer that is not in it,
which is what "it doesn't take me to the composition I would expect"
meant. After Effects comes forward when a comp opens and the panel may
be behind it, so the panel says which comp it opened, and names the
output it came out of when the two differ.

Add file and Replace file open the files for that variable in Content,
with the item's market already chosen.

A file that has been set is no longer reported as missing: until
December 2026 every file-backed variable was, whether it had one or not.
Footage enlarged past 120% is an item of its own, with the size in each
format and Replace file.

Accept is stored against the content it was accepted for, so changing
the text brings the item back rather than leaving it hidden.

What the tab checks is written on the tab, behind "What is checked?".
It reads as a list of complaints with no statement of what was looked
at or what to do about it, and the answer to "how is this meant to
work" belongs on the screen rather than in a handover document.

## Export

**Outputs** is what Setup made. **Any comp** is every comp in the
project, for rendering without setting anything up, and is all there is
when no outputs were chosen. Comps selected in After Effects arrive
ticked there; a tick is for this export only and changes no output. Any
comp is sent by its id, since two in a project can share a name, and the
second of a pair is saved with a 2 after it. "Match the project's
folders" puts these in the project's own folders, with no Master above.

The tree with Master beside Localised, each row carrying the preset it
will use; one marked **Changed**, in white, is a choice made for that
one comp rather than inherited from its folder. Presets are made once — a name
and two Render Queue templates — and assigned to folders. A save-to
folder, and "match the project's folders", which mirrors the Output
folder's shape under each market.

"N flagged in Check" is a warning and never a block, as the brief
says: Send stays enabled and the warning links to Check.

Both send buttons need three things — comps ticked, a preset, and a
folder to save into — and used to sit there disabled when one was
missing, which reads as a broken panel rather than as a step not done.
The reason is now said twice: beside the buttons, where the eye goes
when a button will not press, and at the top of the screen, where it
can be fixed. A project with no preset is offered a standard one —
Best Settings and H.264 where the installation has it, chosen from the
templates After Effects reports rather than from a name typed in here,
since those names differ between versions and languages — so a first
export is not a detour through a settings screen.

There are two ways out, and the **Render Queue** is the one the panel
leads with: the comps land in After Effects' own queue with their
templates and their output files, and you press Render. Nothing depends
on Dynamic Link, nothing leaves After Effects, and what Polyglot set is
what renders. Items already in the queue are left exactly as they are.

**Media Encoder** is the other, and it is where Spike 2 earns its keep,
because both of its findings fail silently:

- `queueInAME` sends **every** item whose render flag is on, so anything
  already in the queue has its flag cleared first and **restored
  afterwards**, in a finally path. The Sent screen says how many were
  left alone.
- An item with templates but **no output file** sits at `NEEDS_OUTPUT`
  and the send does nothing at all, without even launching Media
  Encoder. So every item gets a file, under the mirrored folders.

If no item reaches `QUEUED`, nothing is sent and it says so rather than
reporting a success that did not happen.

## What reacts, and what it means

One set of rules for the whole panel, at the end of `css/panel.css`: a
thing that reacts can be pressed, and a thing that can be pressed reacts.

Lime is for two things: what is done, and the one main button on a
screen. What is chosen, ticked or open is white. Coral is what a person
has to decide. The words are the same on every tab: **flagged** is
anything Check lists, and it is **missing**, **scaled** or **enlarged**.

A step in Setup is ticked when what it asks for is there, not when a
person has gone past it: both checks pass, there is an output, there is
a variable, every variable is connected somewhere, every localised
market has all its comps.

- a hand over what works, an arrow over the rest; lines that are only to
  be read never light up
- hover lifts the surface, in light and never in lime, because lime says
  something is done
- a line that opens something moves its chevron; what can be done to a
  line appears on it
- in the two trees the whole line works, not only the box on it
- what was just changed is lit once and fades
- a white ring for the keyboard, and only for the keyboard
- no movement when the system asks for less of it

**Nothing is repainted under a finger.** A paint replaces every button,
and a click is a press and a release on the same one. The press that
brings the panel forward from After Effects also gives it focus, focus
makes it read the project again, and the answer used to arrive between
the two: that is why Connect took two clicks, and it could have been any
button. While something is pressed a paint is owed (`watchPresses` in
`js/app.js`) and is paid once the click has been through.

## When a screen cannot be drawn

A view clears the body and then paints into it, so anything it throws
halfway through leaves an empty tab and no word of why. That is how a
deleted function went unnoticed: the rewrite that added groups to
`js/variables.js` took `emptyList()` with it and left the line that
calls it, so every project that had not defined a variable yet opened
a blank Variables tab. Nothing in the panel, the console or the checks
said a word.

Two things came out of it. `js/app.js` draws each view inside a try,
and shows the error, the first lines of the stack, and a note that the
rest of the panel still works. And `tools/check-js.mjs` fails on a
call to a plain name the module neither declares nor imports — it
strips comments, strings and regex literals first, because those are
full of prose with brackets in it and `var(--lime)` is not a call.

## What is stored, and forgetting it

Polyglot's data lives in the project file (see **State**), which is
what makes Save As and Collect Files carry a working panel — and what
makes a copy of a project start with the original's markets, content
and files. That is the right behaviour and it surprises people, so
the button beside Refresh opens a screen of what is actually stored: the variables, the output
comps, the markets that have content, the markets that have comps, and
how many files are set. A panel that looks like it is remembering
another project is answered by reading what it holds.

Each kind opens to the things in it, and any of them can be ticked and
forgotten: one variable, one market's content, one font. Forget
everything is still there for all of it. Either way the comps, the
folders and the files stay exactly where they are. It forgets; it does
not delete.

A brand-new project turned up holding another project's content, so
the data is now checked against the project rather than trusted. A
store that names output comps, none of which this project has, was
written for something else: it is held back, the panel behaves as a
project Polyglot has never touched, and a strip above the tabs says what
was found and offers to forget it or to keep it. A store with no outputs
yet has nothing to check and is taken as this project's.

An output counts as here when a comp has its name, or when every id in
the store belongs to a comp. The first version accepted any one id on
any item, and item ids are small numbers that every project has, so it
could take a stranger's data for its own. What is held back is also kept
apart under a name of its own (`held`), so working in the project no
longer writes over it before the question is answered.

Nothing is thrown away on a guess, because deleting every output comp
on purpose reads exactly the same way — hence the two buttons rather
than a silent wipe. Keeping it writes a flag that stops the question
being asked again.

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
node tools/check-js.mjs     # the panel's own JavaScript
node tools/test-fit.mjs     # the fitting maths
node tools/test-naming.mjs  # what a localised comp is called
node tools/test-groups.mjs  # how the variable list is gathered
node tools/test-csv.mjs     # the words out as a sheet, and back
node tools/test-host.mjs    # the store, variables, forgetting and Check, on a pretend project
node tools/test-json.mjs    # the bundled JSON
node tools/test-wrap.mjs    # the computed fit
```
