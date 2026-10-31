# Polyglot: After Effects panel (CEP)

Polyglot turns one After Effects template into every market version: you connect layers to variables once, then enter content per market, check the exceptions, and send the comps to Media Encoder.

This is a clean build. The folder holds a scaffold only (manifest, CSInterface.js, folder layout). Do not copy logic from any earlier experiment, and do not ship any employer-specific code or names.

## Read first
1. BUILD-BRIEF.md  what to build, in the product's own words
2. SPIKES.md       risky assumptions to test BEFORE building UI
3. tokens.css      design tokens (provisional until brand v1.2)

## Rules
- Spikes first. Report pass or fail in SPIKES.md. If one fails, stop and tell the designer; the design adapts, not the other way round.
- UI copy is British English, plain and exact ("Scaled to 64%", "Created 48 of 50"). Words to use: connect, variable, output, market, comp, master. Never "field", "build", "Google Drive".
- ExtendScript (host/) is ES3: no let/const, no arrow functions, no JSON object (use a json2 polyfill), no trailing commas.
- Every host function returns JSON: { ok: true, data } or { ok: false, error: "plain sentence" }. Never throw across the bridge.
- One user action = one undo group (app.beginUndoGroup / endUndoGroup), closed in a finally path.
- The panel only shows what After Effects really supports: label colours, layer comments, thumbnails. No overlays on the comp viewer.
- Marks live on layers as a comment "◆ name". No second file to keep in sync unless Spike 0 says otherwise.
- Design rules: no gradients, glass, pills or cards-in-cards. Lime means done or primary action only. Coral means a person must decide. Mono type only for data (codes, counts, comp names, paths). Minimum text size 11px.
- Keep files small and readable: one module per concern, no 1,000-character lines.

## Dev setup (macOS)
- Work in a normal git folder. Symlink it into /Library/Application Support/Adobe/CEP/extensions/com.polyglot.panel (never edit the installed copy).
- Enable unsigned panels: defaults write com.adobe.CSXS.<n> PlayerDebugMode 1 (for each CSXS version you target).
- In After Effects: Preferences > Scripting & Expressions > "Allow Scripts to Write Files and Access Network".
- Debug the panel in Chrome via the port set in .debug.
