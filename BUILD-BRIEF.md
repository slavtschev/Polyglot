# Build brief

## Terms
- **Master**: the original comps, never changed.
- **Output**: a comp the customer delivers (a format: 16x9, 9x16, 1x1, 4x5, 1.91x1).
- **Market**: a country or language (SE, DK, DE...).
- **Variable**: something that changes per market. Type: Text, Footage or Logo.
- **Connect**: link a layer to a variable.
- **Localised**: the folder Polyglot creates, one subfolder per market, mirroring the Output folders.

## Panel
Four tabs: Setup, Content, Check, Export. Setup has five steps in a rail: Organise, Outputs, Variables, Connect, Localise. Content, Check and Export unlock after Localise.
The grid strip (markets across, outputs down, one square per comp) sits above every step.

## Setup
1. **Organise.** Two checks (items inside folders, clear comp names). A suggested folder structure (Assets, Precomps, Output, Localised), shown only as a suggestion. Fonts: one default font, plus a font per market that needs one (installed fonts only). Fonts are not a variable.
2. **Outputs.** Folder tree of the project. Ticking a folder selects everything inside. Comps selected in the Project panel are ticked automatically.
3. **Variables.** Name and type. Drag to reorder, menu to rename or delete.
4. **Connect.** Select a layer, pick the variable, connect. Or connect by layer name across outputs. Show "X of N outputs". Layers inside precomps are allowed. One variable may have several layers in one output, and need not appear in every output.
   Settings are per variable, with per-layer exceptions:
   - Text: scale down to fit the box (paragraph text only). Check flags below 70%.
   - Footage: Fill, Fit, Width, Height, None. Video length: Keep, Trim, Loop. Focus point per layer. Check flags enlargement above 120%.
   - Logo: Contain, Width, Height, never cropped. 3 x 3 position per layer.
5. **Localise.** Choose markets (search, groups like Nordics, DACH). Show "Will create N comps" before anything is made. Create the comps; precomps holding a connected layer are copied per market. Show progress on the grid. Cancel stops; one undo reverts. Running Setup again offers: add markets, remove markets, Rebuild all from the master (warn: hand edits are lost, content is kept).

## Content
Table: markets down, variables across, Master row read-only on top. Enter writes to the comps immediately. "= DE" means a market uses another market's text. Shift+Enter is a line break. Footage and logo cells take a file. Import and export CSV. Preview of the selected market in each format with a time control. Narrow panel: market list, then one market as a form.

## Check
Only exceptions: missing content, text scaled below 70% or outside the frame, footage enlarged above 120%. Group by issue or by market. For the selected item show the text in every format with the scale percentage under each. Actions: Accept, Edit text, Change settings, Open comp, Add file. Passed checks (fonts, files, comp names) listed below, shown above if there is a problem.

## Export
Tree with Master and Localised folders. A preset per folder, with a per-comp override. Presets screen: name, Render settings template, Output module template, or copy from a selected Render Queue item. Save-to folder; "match the project's folders". "N items not reviewed" is a warning, not a block. Send adds each comp to the Render Queue with its preset, then to Media Encoder.

## States to build
First run (tabs locked), no comps, returning, failed Localise (what failed and why, on the grid), just localised (cells empty, master shown as a hint), layer missing (reconnect or mark not used).

## Naming
Localised comps: <comp>_<MARKET>, for example BlackFriday_16x9_SE. Folder: Localised/<MARKET>/<same path as Output>.

## Out of scope
Cloud rendering, accounts, Google Sheets, machine translation, anything on the web.
