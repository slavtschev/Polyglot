/*
    variables.jsx  -  Setup step 3.

    BUILD-BRIEF.md: "Name and type. Drag to reorder, menu to rename or
    delete." Type is Text, Footage or Pre-comp. Fit settings belong to Connect,
    not here.

    A variable's name is not just a label: it is what the mark on a layer
    says. So renaming one rewrites every mark that names it, and deleting
    one clears them, both inside the caller's single undo group. Leaving
    that out would quietly orphan every connection.

    A variable also has a group, which is only organisation: a project
    with thirty variables is one long list, and people think in roles -
    headline, legal, product shot - rather than in Text and Footage,
    which say how a thing is written into After Effects rather than what
    it is for. The group is deliberately NOT part of the name, because
    the name is the mark: renaming a group would otherwise rewrite every
    mark on every layer in every localised comp, for a change of heading.
    Names stay unique across the whole project for the same reason.

    ES3 only.
*/

(function () {

    var TYPES = ["Text", "Footage", "Pre-comp"];

    function validType(t) {
        var i;
        for (i = 0; i < TYPES.length; i++) {
            if (TYPES[i] === t) {
                return true;
            }
        }
        return false;
    }

    /* A name has to survive being written into a layer comment and read
       back out, so it cannot start with the mark character or be blank. */
    function checkName(name, existing, allowSame) {
        var n = String(name === undefined || name === null ? "" : name)
            .replace(/^\s+/, "").replace(/\s+$/, "");
        var i;

        if (!n.length) {
            return { ok: false, error: "A variable needs a name." };
        }
        if (n.indexOf(PGMarks.character) !== -1) {
            return { ok: false, error: "A variable name cannot contain ◆, because that is how a mark starts." };
        }
        if (n.length > 64) {
            return { ok: false, error: "That name is too long. Keep it under 64 characters." };
        }
        for (i = 0; i < existing.length; i++) {
            if (existing[i].name === n && n !== allowSame) {
                return { ok: false, error: "There is already a variable called '" + n + "'." };
            }
        }
        return { ok: true, name: n };
    }

    PGHost.register("getVariables", function () {
        var data = PGStore.read();
        var counts = PGMarks.countAll();
        var out = [];
        var i, v;
        for (i = 0; i < data.variables.length; i++) {
            v = data.variables[i];
            out.push({
                name: v.name,
                type: v.type,
                group: v.group || "",
                /* how many layers already carry this mark, so the panel can
                   warn before a delete throws connections away */
                marks: counts[v.name] || 0
            });
        }
        return PGHost.ok({ variables: out, types: TYPES });
    });

    /* A group is a heading, so it is held to much less than a name. */
    function checkGroup(group) {
        var g = String(group === undefined || group === null ? "" : group)
            .replace(/^\s+/, "").replace(/\s+$/, "");
        if (g.length > 40) {
            return { ok: false, error: "That group name is too long. Keep it under 40 characters." };
        }
        return { ok: true, group: g };
    }

    PGHost.register("addVariable", function (args) {
        var type = (args && args.type) ? String(args.type) : "Text";
        if (!validType(type)) {
            return PGHost.fail("'" + type + "' is not a variable type. Use Text, Footage or Pre-comp.");
        }

        var data = PGStore.read();
        var checked = checkName(args ? args.name : "", data.variables, null);
        if (!checked.ok) {
            return PGHost.fail(checked.error);
        }
        var grouped = checkGroup(args ? args.group : "");
        if (!grouped.ok) {
            return PGHost.fail(grouped.error);
        }

        return PGHost.undoGroup("Polyglot: add the variable '" + checked.name + "'", function () {
            var after = PGStore.update(function (d) {
                d.variables.push({ name: checked.name, type: type, group: grouped.group });
            });
            return PGHost.ok({ variables: after.variables });
        });
    });

    /* Moving a variable to another group, or out of one. Nothing in the
       project changes: no mark says which group a variable is in.

       An order may come with it, because dragging a row from one group
       into another is one gesture and should be one undo step. The
       order is checked the same way reorderVariables checks it. */
    PGHost.register("setVariableGroup", function (args) {
        /* One name or many: filing twenty variables one at a time would
           be twenty undo steps for one decision. */
        var names = (args && args.names) ? args.names : [String(args ? args.name : "")];
        var data = PGStore.read();
        var at = [];
        var i, found;

        for (i = 0; i < names.length; i++) {
            found = indexOfName(data.variables, String(names[i]));
            if (found === -1) {
                return PGHost.fail("There is no variable called '" + names[i] + "'.");
            }
            at.push(found);
        }
        if (!at.length) {
            return PGHost.fail("Polyglot was not told which variable to group.");
        }
        var grouped = checkGroup(args ? args.group : "");
        if (!grouped.ok) {
            return PGHost.fail(grouped.error);
        }

        var order = (args && args.order) ? args.order : null;
        var sorted = null;
        if (order) {
            sorted = inThisOrder(data.variables, order);
            if (!sorted.ok) {
                return PGHost.fail(sorted.error);
            }
        }

        var said = at.length === 1 ? "'" + names[0] + "'" : at.length + " variables";

        return PGHost.undoGroup("Polyglot: group " + said, function () {
            var after = PGStore.update(function (d) {
                var k;
                for (k = 0; k < at.length; k++) {
                    d.variables[at[k]].group = grouped.group;
                }
                if (sorted) {
                    d.variables = inThisOrder(d.variables, order).list;
                }
            });
            return PGHost.ok({ variables: after.variables, moved: at.length });
        });
    });

    /* Renaming a group renames it on every variable that is in it, which
       is one store write rather than a mark rewritten on every layer -
       the reason the group is not part of the name. */
    PGHost.register("renameGroup", function (args) {
        var from = args ? String(args.from) : "";
        var grouped = checkGroup(args ? args.to : "");
        if (!grouped.ok) {
            return PGHost.fail(grouped.error);
        }

        return PGHost.undoGroup("Polyglot: rename the group '" + from + "'", function () {
            var moved = 0;
            var after = PGStore.update(function (d) {
                var i;
                for (i = 0; i < d.variables.length; i++) {
                    if ((d.variables[i].group || "") === from) {
                        d.variables[i].group = grouped.group;
                        moved++;
                    }
                }
            });
            return PGHost.ok({ variables: after.variables, moved: moved });
        });
    });

    /* A copy of each variable named, directly under the one it came
       from: same type, same group, same fit settings, and the next free
       name. Nobody is asked for a name first - the copy is there, and
       renaming it is one more thing to do to it if it needs doing.

       The marks are not copied: a mark names one variable, so the copy
       starts unconnected. */
    PGHost.register("duplicateVariable", function (args) {
        var names = namesFrom(args);
        var data = PGStore.read();
        var i, checked;

        if (!names.length) {
            return PGHost.fail("Polyglot was not told which variable to duplicate.");
        }
        for (i = 0; i < names.length; i++) {
            if (indexOfName(data.variables, names[i]) === -1) {
                return PGHost.fail("There is no variable called '" + names[i] + "'.");
            }
            checked = checkName(nextName(data.variables, names[i]), data.variables, null);
            if (!checked.ok) {
                return PGHost.fail(checked.error);
            }
        }

        return PGHost.undoGroup("Polyglot: duplicate " + spoken(names), function () {
            var made = [];
            var after = PGStore.update(function (d) {
                var j, at, source, to;
                for (j = 0; j < names.length; j++) {
                    at = indexOfName(d.variables, names[j]);
                    source = d.variables[at];
                    to = nextName(d.variables, names[j]);
                    d.variables.splice(at + 1, 0, {
                        name: to, type: source.type, group: source.group || ""
                    });
                    /* the fit settings come with it: a duplicate that
                       fits differently from the one it was copied from
                       is a surprise, not a copy */
                    if (d.settings && PGHas(d.settings, names[j])) {
                        d.settings[to] = JSON.parse(JSON.stringify(d.settings[names[j]]));
                    }
                    made.push(to);
                }
            });
            return PGHost.ok({ variables: after.variables, names: made });
        });
    });

    /* "title" -> "title 2", and a copy of "title 2" is "title 3" rather
       than "title 2 2". On past anything already taken. */
    function nextName(variables, from) {
        var stem = from.replace(/ \d+$/, "");
        var n = 2;
        while (indexOfName(variables, stem + " " + n) !== -1) {
            n++;
        }
        return stem + " " + n;
    }

    /* One name or many, for the calls that take either. */
    function namesFrom(args) {
        var given = (args && args.names) ? args.names : ((args && args.name) ? [args.name] : []);
        var out = [];
        var i;
        for (i = 0; i < given.length; i++) {
            out.push(String(given[i]));
        }
        return out;
    }

    function spoken(names) {
        return names.length === 1 ? "'" + names[0] + "'" : names.length + " variables";
    }

    PGHost.register("renameVariable", function (args) {
        var from = args ? String(args.from) : "";
        var data = PGStore.read();
        var found = indexOfName(data.variables, from);

        if (found === -1) {
            return PGHost.fail("There is no variable called '" + from + "'.");
        }
        var checked = checkName(args ? args.to : "", data.variables, from);
        if (!checked.ok) {
            return PGHost.fail(checked.error);
        }
        if (checked.name === from) {
            return PGHost.ok({ variables: data.variables, marksChanged: 0 });
        }

        return PGHost.undoGroup("Polyglot: rename '" + from + "' to '" + checked.name + "'", function () {
            /* the marks first: if that fails, the store is not left
               describing a rename that did not happen */
            var changed = PGMarks.rename(from, checked.name);
            var after = PGStore.update(function (d) {
                d.variables[found].name = checked.name;
                /* settings are keyed by name, so they move with it */
                if (d.settings && d.settings[from]) {
                    d.settings[checked.name] = d.settings[from];
                    delete d.settings[from];
                }
                /* so is everything entered for it. Left behind, a
                   rename emptied the variable in every market. */
                var m;
                for (m in d.content) {
                    if (PGHas(d.content, m)) {
                        move(d.content[m], from, checked.name);
                        move(d.accepted, m + "/" + from, m + "/" + checked.name);
                    }
                }
                move(d.options, from, checked.name);
            });
            return PGHost.ok({ variables: after.variables, marksChanged: changed });
        });
    });

    function move(map, from, to) {
        if (map && PGHas(map, from)) {
            map[to] = map[from];
            delete map[from];
        }
    }

    /* One or many, in one undo step. */
    PGHost.register("deleteVariable", function (args) {
        var names = namesFrom(args);
        var data = PGStore.read();
        var i;

        if (!names.length) {
            return PGHost.fail("Polyglot was not told which variable to delete.");
        }
        for (i = 0; i < names.length; i++) {
            if (indexOfName(data.variables, names[i]) === -1) {
                return PGHost.fail("There is no variable called '" + names[i] + "'.");
            }
        }

        return PGHost.undoGroup("Polyglot: delete " + spoken(names), function () {
            var cleared = 0;
            var j;
            for (j = 0; j < names.length; j++) {
                cleared += PGMarks.clear(names[j]);
            }
            var after = PGStore.update(function (d) {
                var k;
                for (k = 0; k < names.length; k++) {
                    d.variables.splice(indexOfName(d.variables, names[k]), 1);
                    /* its fit settings go with it, or they sit in the
                       store describing a variable that no longer exists */
                    if (d.settings && PGHas(d.settings, names[k])) {
                        delete d.settings[names[k]];
                    }
                }
            });
            return PGHost.ok({ variables: after.variables, marksCleared: cleared });
        });
    });

    /* Reorder only: the names and types must match what is already stored,
       so a stale panel cannot rename or retype anything by sending a list. */
    PGHost.register("reorderVariables", function (args) {
        var data = PGStore.read();
        var sorted = inThisOrder(data.variables, (args && args.order) ? args.order : []);
        if (!sorted.ok) {
            return PGHost.fail(sorted.error);
        }

        return PGHost.undoGroup("Polyglot: reorder the variables", function () {
            var after = PGStore.update(function (d) {
                d.variables = sorted.list;
            });
            return PGHost.ok({ variables: after.variables });
        });
    });

    /* The same variables in the order these names give, or why not. */
    function inThisOrder(variables, order) {
        var reordered = [];
        var seen = {};
        var i, at;

        for (i = 0; i < order.length; i++) {
            at = indexOfName(variables, String(order[i]));
            if (at === -1 || PGHas(seen, order[i])) {
                return { ok: false, error: "Polyglot could not reorder the variables: the list it was given does not match the project." };
            }
            seen[order[i]] = true;
            reordered.push(variables[at]);
        }
        if (reordered.length !== variables.length) {
            return { ok: false, error: "Polyglot could not reorder the variables: the list it was given is missing some." };
        }
        return { ok: true, list: reordered };
    }

    function indexOfName(list, name) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i].name === name) {
                return i;
            }
        }
        return -1;
    }
}());
