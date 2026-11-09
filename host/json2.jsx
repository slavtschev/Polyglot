/*
    json2.jsx  -  JSON for ExtendScript (ES3).

    ExtendScript has no JSON object. This is a small, complete
    stringify/parse pair, written to the ES3 rules in CLAUDE.md:
    no let/const, no arrow functions, no trailing commas.

    Parsing is a real recursive-descent parser, not eval, so the same
    file can be used by host/ on data read back from a project.

    Installs itself as the global JSON only if one is missing.
*/

if (typeof JSON === "undefined") {
    JSON = {};
}

if (typeof JSON.stringify !== "function") {
    JSON.stringify = (function () {

        var ESC = {
            "\b": "\\b",
            "\t": "\\t",
            "\n": "\\n",
            "\f": "\\f",
            "\r": "\\r",
            "\"": "\\\"",
            "\\": "\\\\"
        };

        function quote(s) {
            var out = "\"";
            var i, c, code;
            for (i = 0; i < s.length; i++) {
                c = s.charAt(i);
                /* hasOwnProperty, never truthiness: ExtendScript gives
                   every object inherited operator-overloading methods
                   named "-", "+", "*" and "/", so ESC["-"] is a native
                   function and a plain truthiness test escapes four
                   ordinary characters. Every file path contains "/", so
                   this made projectInfo fail on any real project. */
                if (Object.prototype.hasOwnProperty.call(ESC, c)) {
                    out += ESC[c];
                } else {
                    code = s.charCodeAt(i);
                    if (code < 32 || code > 126) {
                        /* control characters and anything non-ASCII: escape it,
                           so the file is safe to write in any encoding. */
                        out += "\\u" + pad4(code.toString(16));
                    } else {
                        out += c;
                    }
                }
            }
            return out + "\"";
        }

        function pad4(h) {
            while (h.length < 4) {
                h = "0" + h;
            }
            return h;
        }

        function isArray(v) {
            return Object.prototype.toString.call(v) === "[object Array]";
        }

        function walk(value, indent, gap) {
            var i, k, parts, inner, keys;

            if (value === null) {
                return "null";
            }
            switch (typeof value) {
            case "string":
                return quote(value);
            case "number":
                return isFinite(value) ? String(value) : "null";
            case "boolean":
                return String(value);
            case "undefined":
            case "function":
                return undefined;
            }

            inner = indent + gap;
            parts = [];

            if (isArray(value)) {
                if (value.length === 0) {
                    return "[]";
                }
                for (i = 0; i < value.length; i++) {
                    k = walk(value[i], inner, gap);
                    parts.push(k === undefined ? "null" : k);
                }
                return gap
                    ? "[\n" + inner + parts.join(",\n" + inner) + "\n" + indent + "]"
                    : "[" + parts.join(",") + "]";
            }

            keys = [];
            for (k in value) {
                if (value.hasOwnProperty(k)) {
                    keys.push(k);
                }
            }
            keys.sort();
            for (i = 0; i < keys.length; i++) {
                k = walk(value[keys[i]], inner, gap);
                if (k !== undefined) {
                    parts.push(quote(keys[i]) + (gap ? ": " : ":") + k);
                }
            }
            if (parts.length === 0) {
                return "{}";
            }
            return gap
                ? "{\n" + inner + parts.join(",\n" + inner) + "\n" + indent + "}"
                : "{" + parts.join(",") + "}";
        }

        return function (value, replacer, space) {
            var gap = "";
            var i;
            if (typeof space === "number") {
                for (i = 0; i < space; i++) {
                    gap += " ";
                }
            } else if (typeof space === "string") {
                gap = space;
            }
            return walk(value, "", gap);
        };
    }());
}

if (typeof JSON.parse !== "function") {
    JSON.parse = (function () {

        var text, at;

        function error(m) {
            throw new Error("JSON.parse: " + m + " at character " + at);
        }

        function ch() {
            return at < text.length ? text.charAt(at) : "";
        }

        function next(expected) {
            if (expected && expected !== ch()) {
                error("expected '" + expected + "', found '" + ch() + "'");
            }
            at++;
        }

        function white() {
            while (at < text.length && text.charAt(at) <= " ") {
                at++;
            }
        }

        function word() {
            if (text.substr(at, 4) === "true") {
                at += 4;
                return true;
            }
            if (text.substr(at, 5) === "false") {
                at += 5;
                return false;
            }
            if (text.substr(at, 4) === "null") {
                at += 4;
                return null;
            }
            error("unexpected '" + ch() + "'");
        }

        function number() {
            var start = at;
            var n;
            if (ch() === "-") {
                next();
            }
            while (ch() >= "0" && ch() <= "9") {
                next();
            }
            if (ch() === ".") {
                next();
                while (ch() >= "0" && ch() <= "9") {
                    next();
                }
            }
            if (ch() === "e" || ch() === "E") {
                next();
                if (ch() === "-" || ch() === "+") {
                    next();
                }
                while (ch() >= "0" && ch() <= "9") {
                    next();
                }
            }
            n = Number(text.substring(start, at));
            if (!isFinite(n)) {
                error("bad number");
            }
            return n;
        }

        function string() {
            var out = "";
            var c, hex, i, u;
            next("\"");
            while (at < text.length) {
                c = ch();
                if (c === "\"") {
                    next();
                    return out;
                }
                if (c === "\\") {
                    next();
                    c = ch();
                    if (c === "u") {
                        next();
                        hex = "";
                        for (i = 0; i < 4; i++) {
                            hex += ch();
                            next();
                        }
                        u = parseInt(hex, 16);
                        if (isNaN(u)) {
                            error("bad \\u escape");
                        }
                        out += String.fromCharCode(u);
                        continue;
                    }
                    switch (c) {
                    case "b": out += "\b"; break;
                    case "f": out += "\f"; break;
                    case "n": out += "\n"; break;
                    case "r": out += "\r"; break;
                    case "t": out += "\t"; break;
                    case "\"": out += "\""; break;
                    case "\\": out += "\\"; break;
                    case "/": out += "/"; break;
                    default: error("bad escape '\\" + c + "'");
                    }
                    next();
                    continue;
                }
                out += c;
                next();
            }
            error("unterminated string");
        }

        function array() {
            var out = [];
            next("[");
            white();
            if (ch() === "]") {
                next();
                return out;
            }
            while (at < text.length) {
                out.push(value());
                white();
                if (ch() === "]") {
                    next();
                    return out;
                }
                next(",");
                white();
            }
            error("unterminated array");
        }

        function object() {
            var out = {};
            var k;
            next("{");
            white();
            if (ch() === "}") {
                next();
                return out;
            }
            while (at < text.length) {
                k = string();
                white();
                next(":");
                out[k] = value();
                white();
                if (ch() === "}") {
                    next();
                    return out;
                }
                next(",");
                white();
            }
            error("unterminated object");
        }

        function value() {
            white();
            switch (ch()) {
            case "{": return object();
            case "[": return array();
            case "\"": return string();
            case "-": return number();
            default:
                return (ch() >= "0" && ch() <= "9") ? number() : word();
            }
        }

        return function (source) {
            var result;
            text = String(source);
            at = 0;
            result = value();
            white();
            if (at < text.length) {
                error("trailing characters");
            }
            return result;
        };
    }());
}
