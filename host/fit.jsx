/*
    fit.jsx  -  the footage, logo and text fitting maths.

    Pure arithmetic: nothing here touches the After Effects API, so it can
    be tested on its own and exercised against real layers by the spikes.

    Footage settings, from BUILD-BRIEF.md:
      Fill    cover the frame, crop the overflow
      Fit     fit inside the frame, letterbox the rest
      Width   match the frame's width, whatever the height does
      Height  match the frame's height
      None    leave it alone
    Logo settings: Contain, Width, Height - and never cropped, so Contain
    is Fit by another name and Width and Height are clamped so the other
    axis cannot overflow.

    A focus point is where in the source the interesting part is, as a
    fraction: {x: 0.5, y: 0.5} is the middle, {x: 0.5, y: 0} the top edge.

    ES3 only.
*/

var PGFit = (function () {

    /* ---------- footage ---------- */

    /* source {w, h}, frame {w, h}, mode, focus {x, y} in 0..1
       Returns the scale as a fraction of the source's own size, the
       position of the layer's anchor in frame coordinates, and whether
       anything was cropped or enlarged. */
    function footage(source, frame, mode, focus) {
        var sx = frame.w / source.w;
        var sy = frame.h / source.h;
        var s;

        switch (mode) {
        case "Fill":
            s = Math.max(sx, sy);
            break;
        case "Fit":
            s = Math.min(sx, sy);
            break;
        case "Width":
            s = sx;
            break;
        case "Height":
            s = sy;
            break;
        case "None":
            s = 1;
            break;
        default:
            throw new Error("unknown footage mode: " + mode);
        }

        return place(source, frame, s, focus, false);
    }

    /* Logos are never cropped. Contain is Fit; Width and Height are
       capped at the Fit scale so the other axis cannot spill out. */
    function logo(source, frame, mode, position) {
        var sx = frame.w / source.w;
        var sy = frame.h / source.h;
        var contain = Math.min(sx, sy);
        var s;

        switch (mode) {
        case "Contain":
            s = contain;
            break;
        case "Width":
            s = Math.min(sx, contain);
            break;
        case "Height":
            s = Math.min(sy, contain);
            break;
        default:
            throw new Error("unknown logo mode: " + mode);
        }

        return place(source, frame, s, gridFocus(position), true);
    }

    /* A logo's 3 x 3 position becomes a focus point, so one placement
       routine serves both. */
    function gridFocus(position) {
        var cols = { left: 0, centre: 0.5, right: 1 };
        var rows = { top: 0, middle: 0.5, bottom: 1 };
        var parts = String(position || "middle centre").split(" ");
        var v = "middle";
        var h = "centre";
        var i, p;
        for (i = 0; i < parts.length; i++) {
            p = parts[i];
            if (rows.hasOwnProperty(p)) {
                v = p;
            } else if (cols.hasOwnProperty(p)) {
                h = p;
            }
        }
        return { x: cols[h], y: rows[v] };
    }

    function place(source, frame, s, focus, neverCrop) {
        var f = normaliseFocus(focus);
        var w = source.w * s;
        var h = source.h * s;

        /* Where the focus point lands if the layer's centre sits in the
           middle of the frame, then shifted so the focus point is at the
           same fraction of the frame. */
        var x = frame.w * f.x - (w * f.x - w / 2);
        var y = frame.h * f.y - (h * f.y - h / 2);

        /* Keep the frame covered when the layer is bigger than it: do not
           let a focus point pull an edge inside the frame. */
        if (w >= frame.w) {
            x = clamp(x, frame.w - w / 2, w / 2);
        } else if (neverCrop) {
            x = clamp(x, w / 2, frame.w - w / 2);
        }
        if (h >= frame.h) {
            y = clamp(y, frame.h - h / 2, h / 2);
        } else if (neverCrop) {
            y = clamp(y, h / 2, frame.h - h / 2);
        }

        return {
            scale: s,
            scalePercent: s * 100,
            size: { w: w, h: h },
            position: { x: x, y: y },
            cropped: w > frame.w + 0.001 || h > frame.h + 0.001,
            letterboxed: w < frame.w - 0.001 || h < frame.h - 0.001,
            enlarged: s > 1
        };
    }

    function normaliseFocus(focus) {
        if (!focus) {
            return { x: 0.5, y: 0.5 };
        }
        return {
            x: clamp(typeof focus.x === "number" ? focus.x : 0.5, 0, 1),
            y: clamp(typeof focus.y === "number" ? focus.y : 0.5, 0, 1)
        };
    }

    function clamp(v, lo, hi) {
        if (lo > hi) {
            /* the frame is wider than the layer in this axis; centre it */
            return (lo + hi) / 2;
        }
        return v < lo ? lo : (v > hi ? hi : v);
    }

    /* Check flags enlargement above 120%. */
    function footageNeedsAPerson(result, limitPercent) {
        var limit = limitPercent || 120;
        return result.scalePercent > limit + 0.001;
    }


    /* ---------- text ---------- */

    /* Scale a text layer down until it fits its box.

       measure(fontSize) must return the text's rendered size {w, h} at
       that font size. The search is a bisection on font size, because
       line wrapping makes the relationship between size and height a
       staircase rather than a straight line - halving the size does not
       halve the height once a line reflows.

       Bisection assumes that if a size fits, every smaller size fits too.
       Reflow makes that a staircase but keeps it monotone, which Spike 4
       checks against real After Effects measurement rather than trusting.

       Returns the font size to use and the percentage of the original. */
    function textToFit(originalFontSize, box, measure, options) {
        var opt = options || {};
        var minPercent = typeof opt.minPercent === "number" ? opt.minPercent : 10;
        var tolerance = typeof opt.tolerance === "number" ? opt.tolerance : 0.5;
        var maxSteps = typeof opt.maxSteps === "number" ? opt.maxSteps : 20;

        /* Each call to measure() is a round trip into After Effects -
           set the size, read the rectangle back - and this runs for every
           connected layer on every entry. So the count is the thing to
           keep down, and nothing is measured twice. */
        var calls = 0;

        function sizeOf(size) {
            calls++;
            return measure(size);
        }

        function fitsBox(m) {
            return m.w <= box.w + 0.5 && m.h <= box.h + 0.5;
        }

        var atOriginal = sizeOf(originalFontSize);
        if (fitsBox(atOriginal)) {
            return {
                fontSize: originalFontSize,
                percent: 100,
                scaled: false,
                steps: calls,
                hitFloor: false
            };
        }

        var lo = originalFontSize * (minPercent / 100);
        var hi = originalFontSize;

        /* One measurement already says how far over the text is, and size
           and measured size move together closely enough to guess from.
           Bracket the guess tightly: a wrong guess costs one measurement
           before the full range is used instead. */
        var ratio = Math.min(box.w / Math.max(atOriginal.w, 0.001),
                             box.h / Math.max(atOriginal.h, 0.001));
        var guessLo = Math.max(lo, originalFontSize * ratio * 0.8);
        var guessHi = Math.min(hi, originalFontSize * ratio * 1.1);

        var loFits = false;
        if (guessLo > lo && guessHi > guessLo) {
            if (fitsBox(sizeOf(guessLo))) {
                lo = guessLo;
                loFits = true;
                if (guessHi < hi && !fitsBox(sizeOf(guessHi))) {
                    hi = guessHi;
                }
            }
        }

        /* Even the floor may be too big for this box. */
        if (!loFits && !fitsBox(sizeOf(lo))) {
            return {
                fontSize: lo,
                percent: minPercent,
                scaled: true,
                steps: calls,
                hitFloor: true
            };
        }

        var mid;
        while (hi - lo > tolerance && calls < maxSteps) {
            mid = (lo + hi) / 2;
            if (fitsBox(sizeOf(mid))) {
                lo = mid;
            } else {
                hi = mid;
            }
        }

        return {
            fontSize: lo,
            percent: (lo / originalFontSize) * 100,
            scaled: true,
            steps: calls,
            hitFloor: false
        };
    }

    /* ---------- fitting paragraph text, computed ----------

       Spike 4a: paragraph text cannot be measured. After Effects hides
       what overflows the box and sourceRectAtTime reports only what is
       drawn, so every size measures as fitting.

       What can be measured is a point-text layer with the same font and
       string: it is never hidden, and its width is exactly linear in font
       size - 35.46px per point, identical at every size tested. So one
       measurement gives the width of one unwrapped line at any size, and
       the rest is arithmetic: wrap it, count the lines, compare the block
       against the box.

       The wrap is greedy on spaces, which is what After Effects does. It
       is still an estimate - kerning across a break, and hyphenation,
       are not modelled - so everything is held to a margin, and the
       answer errs small. A figure from this is a calculation, not a
       measurement, and the panel says so. */

    /* Greedy wrap on spaces. charWidth is the average width of one
       character at the size in question; a word is measured by its
       length, which is what makes this an estimate. */
    function wrapLines(text, charWidth, boxWidth) {
        var words = String(text).split(/\s+/);
        var lines = 1;
        var used = 0;
        var i, w, space, over;

        /* Anything not a sane positive number means there is nothing to
           wrap against, and guessing would be worse than saying one line. */
        if (!isFinite(boxWidth) || !isFinite(charWidth) || boxWidth <= 0 || charWidth <= 0) {
            return { lines: 1, longestWord: 0 };
        }

        var longestWord = 0;
        space = charWidth;

        for (i = 0; i < words.length; i++) {
            if (!words[i].length) {
                continue;
            }
            w = words[i].length * charWidth;
            if (w > longestWord) {
                longestWord = w;
            }
            if (used === 0) {
                used = w;
            } else if (used + space + w <= boxWidth) {
                used += space + w;
            } else {
                lines++;
                used = w;
            }
            /* A word longer than the box is broken by After Effects.

               Counted, not stepped: subtracting a box width at a time
               costs one iteration per line, so a narrow box or a wide
               character runs for billions of iterations and wedges the
               host - After Effects stops answering entirely, which looks
               exactly like a crash. Measured: charWidth 108 into a box
               0.000001 wide took 7.5 billion steps. */
            if (used > boxWidth) {
                over = Math.floor(used / boxWidth);
                lines += over;
                used -= over * boxWidth;
            }
        }
        return { lines: lines, longestWord: longestWord };
    }

    /* The largest font size at which the text fits the box, worked out
       rather than measured.

       measured: {widthPerPoint, lineHeightPerPoint, characters} from one
       point-text measurement. margin: how much of the box to hold back,
       0.04 being four per cent. */
    function textToFitComputed(originalFontSize, box, measured, options) {
        var opt = options || {};
        var minPercent = typeof opt.minPercent === "number" ? opt.minPercent : 10;
        var margin = typeof opt.margin === "number" ? opt.margin : 0.04;
        var text = opt.text || "";

        var usableW = box.w * (1 - margin);
        var usableH = box.h * (1 - margin);
        var chars = Math.max(1, measured.characters);

        /* Lines are spaced by the leading, not by the height of the
           glyphs. Using the glyph height would under-count a multi-line
           block and let text overflow - the one direction this must never
           err in. After Effects' auto leading is 1.2x the font size. */
        var leadingPerPoint = typeof measured.leadingPerPoint === "number"
            ? measured.leadingPerPoint
            : 1.2;

        function fitsAt(size) {
            var charWidth = (measured.widthPerPoint * size) / chars;
            var wrapped = wrapLines(text, charWidth, usableW);
            /* the first line takes its glyph height, each one after it a
               full leading */
            var height = (measured.lineHeightPerPoint * size) +
                ((wrapped.lines - 1) * leadingPerPoint * size);
            return {
                ok: height <= usableH && wrapped.longestWord <= usableW,
                lines: wrapped.lines,
                height: height
            };
        }

        var at = fitsAt(originalFontSize);
        if (at.ok) {
            return {
                fontSize: originalFontSize,
                percent: 100,
                scaled: false,
                lines: at.lines,
                hitFloor: false,
                computed: true
            };
        }

        var lo = originalFontSize * (minPercent / 100);
        var hi = originalFontSize;

        if (!fitsAt(lo).ok) {
            return {
                fontSize: lo,
                percent: minPercent,
                scaled: true,
                lines: fitsAt(lo).lines,
                hitFloor: true,
                computed: true
            };
        }

        /* Free now: no round trips, so search finely. */
        var mid, steps = 0;
        while (hi - lo > 0.05 && steps < 60) {
            steps++;
            mid = (lo + hi) / 2;
            if (fitsAt(mid).ok) {
                lo = mid;
            } else {
                hi = mid;
            }
        }

        /* not "final": a reserved word in ES3, and ExtendScript refuses
           the whole file for it without saying which word */
        var settled = fitsAt(lo);
        return {
            fontSize: lo,
            percent: (lo / originalFontSize) * 100,
            scaled: true,
            lines: settled.lines,
            hitFloor: false,
            computed: true
        };
    }

    /* Check flags below 70%. */
    function textNeedsAPerson(result, limitPercent) {
        var limit = limitPercent || 70;
        return result.hitFloor || result.percent < limit - 0.001;
    }

    return {
        footage: footage,
        logo: logo,
        gridFocus: gridFocus,
        textToFit: textToFit,
        textToFitComputed: textToFitComputed,
        wrapLines: wrapLines,
        footageNeedsAPerson: footageNeedsAPerson,
        textNeedsAPerson: textNeedsAPerson
    };
}());
