// Unit tests for Model.js and for the one property of manifest.json that the
// shell punishes silently: a settings key named type, exec or source.
//
// Run through tests/run.sh, which is the command the /implement commit gate
// accepts for this repository.
//
// Mutation testing this file: copy the whole repository, not just Model.js and
// tests/. The manifest checks below read manifest.json AND the entry point it
// names, so a partial copy fails before a single mutant is applied — and every
// mutant then reads as killed, which is the one result that looks like success.
// Measured on 2026-08-27: fourteen mutants "killed" against such a baseline, of
// which six had in fact survived. Assert the baseline is green first.

const fs = require("fs")
const path = require("path")
const Model = require("../Model.js")

const ROOT = path.join(__dirname, "..")

let assertions = 0
let failures = 0

function check(label, actual, expected) {
  assertions++
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a !== e) {
    failures++
    console.error(`FAIL: ${label}\n  expected: ${e}\n  actual:   ${a}`)
  }
}

function contains(label, haystack, needle) {
  assertions++
  if (String(haystack).indexOf(needle) === -1) {
    failures++
    console.error(`FAIL: ${label}\n  expected to contain: ${needle}\n  actual: ${haystack}`)
  }
}

// ------------------------------------------------------------- id shape

check("real omarchy id", Model.isWidgetId("omarchy.audio"), true)
check("dashed id", Model.isWidgetId("omarchy-overview"), true)
check("bare id", Model.isWidgetId("omaplug"), true)
check("empty id", Model.isWidgetId(""), false)
check("path traversal is not an id", Model.isWidgetId("../evil"), false)
check("slash is not an id", Model.isWidgetId("a/b"), false)
check("leading dot is not an id", Model.isWidgetId(".hidden"), false)
check("non-string is not an id", Model.isWidgetId(null), false)

// ------------------------------------------------------ member parsing

const SELF = "jrmmhm.pocket"

check("array of strings",
  Model.parseMembers(["omarchy.audio", "omaplug"], SELF), ["omarchy.audio", "omaplug"])
check("comma separated string",
  Model.parseMembers("omarchy.audio, omaplug", SELF), ["omarchy.audio", "omaplug"])
check("whitespace separated string",
  Model.parseMembers("omarchy.audio  omaplug", SELF), ["omarchy.audio", "omaplug"])
check("array of objects",
  Model.parseMembers([{ id: "omarchy.audio" }, { id: "omaplug" }], SELF), ["omarchy.audio", "omaplug"])

// What actually arrives from the bar. shell.json is parsed into a QVariantList
// and injected as a QML sequence: it indexes and reports length, but
// Array.isArray() says false. node cannot produce that type, so these fixtures
// stand in for it — an array-like that is provably not an Array. Without them
// the suite was green while the plugin read an array-valued `members` as empty.
const sequence = { length: 2, 0: "mehiel.darky", 1: "omaplug" }
check("the fixture is not a real Array", Array.isArray(sequence), false)
check("array-like sequence, as the bar injects it",
  Model.parseMembers(sequence, SELF), ["mehiel.darky", "omaplug"])
check("array-like sequence of objects",
  Model.parseMembers({ length: 1, 0: { id: "omaplug" } }, SELF), ["omaplug"])
check("empty sequence", Model.parseMembers({ length: 0 }, SELF), [])
check("an object with no length is not a list",
  Model.parseMembers({ id: "omaplug" }, SELF), [])
check("a number is not a list", Model.parseMembers(7, SELF), [])
check("order is the user's",
  Model.parseMembers("omaplug, omarchy.audio", SELF), ["omaplug", "omarchy.audio"])
check("duplicates collapse",
  Model.parseMembers("omaplug, omaplug", SELF), ["omaplug"])
check("the pocket drops itself",
  Model.parseMembers("omaplug, " + SELF, SELF), ["omaplug"])
check("invalid ids are dropped",
  Model.parseMembers("omaplug, ../evil, a/b", SELF), ["omaplug"])
check("empty string yields nothing", Model.parseMembers("", SELF), [])
check("undefined yields nothing", Model.parseMembers(undefined, SELF), [])
check("null yields nothing", Model.parseMembers(null, SELF), [])
check("trailing comma yields nothing extra",
  Model.parseMembers("omaplug,", SELF), ["omaplug"])

check("rejected ids are reported",
  Model.rejectedMembers("omaplug, ../evil, a/b", SELF), ["../evil", "a/b"])
check("nothing rejected when all are valid",
  Model.rejectedMembers("omaplug, omarchy.audio", SELF), [])
check("the pocket's own id is not a rejection",
  Model.rejectedMembers(SELF, SELF), [])

// A widget id is a name, and on a bare JavaScript object some names are taken
// before anything has been put in it: `"toString" in {}` is true. The
// membership table used to be such an object, so an id the allowlist ACCEPTS
// was skipped as a duplicate it had never seen -- and skipped inside
// parseMembers, which is upstream of rejectedMembers, so the tooltip named
// nothing either. A member the user configured simply was not there.
//
// One assertion per name rather than one per class: a guard over a set is only
// tested where it has been watched failing for each member of the set.
const PROTOTYPE_NAMES = ["toString", "constructor", "valueOf", "hasOwnProperty",
                         "isPrototypeOf", "propertyIsEnumerable", "toLocaleString"]
for (const name of PROTOTYPE_NAMES) {
  check(`the allowlist accepts ${name}`, Model.isWidgetId(name), true)
  check(`a member named ${name} is held`,
    Model.parseMembers([name, "omaplug"], SELF), [name, "omaplug"])
  // The pair is the point. A fix that merely moved the id into `rejected`
  // would satisfy the line above and still leave the user without the widget,
  // so the tooltip must have nothing to say about it.
  check(`a member named ${name} is not a rejection either`,
    Model.rejectedMembers([name, "omaplug"], SELF), [])
}
check("a real duplicate still collapses, prototype name or not",
  Model.parseMembers(["toString", "toString", "omaplug"], SELF), ["toString", "omaplug"])

// Entries toList() cannot read at all -- neither a string nor an object with a
// string `id`. They are dropped before rejectedMembers() runs, so a config made
// entirely of them reported "Pocket is empty" to a user who had written four.
check("an entry with a non-string id is named",
  Model.unreadableEntries([{ id: 5 }, "omaplug"]), [1])
check("a bare number entry is named", Model.unreadableEntries([42, "omaplug"]), [1])
check("a null entry is named", Model.unreadableEntries(["omaplug", null]), [2])
check("an object without an id is named",
  Model.unreadableEntries([{ name: "omaplug" }]), [1])
check("a nested list is named", Model.unreadableEntries([["omaplug"]]), [1])
check("every unreadable position is named, not just the first",
  Model.unreadableEntries([{ id: 5 }, 42, null, { name: "omaplug" }]), [1, 2, 3, 4])
check("readable entries are not named",
  Model.unreadableEntries(["omaplug", { id: "omarchy.audio" }]), [])
check("a comma string has no entries to be unreadable",
  Model.unreadableEntries("omaplug, ../evil"), [])
check("an empty list has none either", Model.unreadableEntries([]), [])
check("nothing configured is not a mistake", Model.unreadableEntries(undefined), [])
check("null is not a mistake either", Model.unreadableEntries(null), [])
// A `members` value that is not a list at all is the same mistake with one
// entry, and answers as that one entry -- which is where the user has to look.
check("a value that is not a list at all answers as its own first entry",
  Model.unreadableEntries({ id: "omaplug" }), [1])
check("a number is not a list either", Model.unreadableEntries(7), [1])

// --------------------------------------------------------- own surface

check("a slot on our own surface is ours",
  Model.ownsSlot({ hostComparesWindows: true, surfaceKnown: true, sameWindow: true }), true)
check("a slot on another surface is not ours",
  Model.ownsSlot({ hostComparesWindows: true, surfaceKnown: true, sameWindow: false }), false)

// The regression this rule exists for, stated twice because it used to be
// answered by skipping the question. An instance that does not know its own
// window matched EVERY slot, adopted another screen's widgets, and handed them
// back visible when it died. Both directions of the host's answer have to be
// refused, or the skip comes back in a different shape.
check("an instance that does not know its surface owns nothing",
  Model.ownsSlot({ hostComparesWindows: true, surfaceKnown: false, sameWindow: false }), false)
check("not knowing the surface overrules a host that says yes",
  Model.ownsSlot({ hostComparesWindows: true, surfaceKnown: false, sameWindow: true }), false)
check("a missing answer from the host is not a yes",
  Model.ownsSlot({ hostComparesWindows: true, surfaceKnown: true }), false)

// The older degradation, deliberately unchanged: a custom bar that publishes no
// window helpers has exactly one surface's worth of answer to give.
check("a host that cannot compare surfaces owns every slot",
  Model.ownsSlot({ hostComparesWindows: false, surfaceKnown: true, sameWindow: false }), true)
check("an uncomparable host still needs a known surface",
  Model.ownsSlot({ hostComparesWindows: false, surfaceKnown: false }), false)
check("a caller that says nothing is refused, not indulged", Model.ownsSlot(), false)

// ------------------------------------------------------- reveal cascade

const rf = Model.revealFraction

check("nothing revealed at rest", rf(0, 0, 4), 0)
check("fully revealed at the end", rf(1, 0, 4), 1)
check("the last member is also fully revealed at the end", rf(1, 3, 4), 1)
check("the last member has not started at the halfway point", rf(0.4, 3, 4), 0)
check("a lone member tracks the scalar exactly", rf(0.37, 0, 1), 0.37)
check("count 0 is treated as one member", rf(0.37, 0, 0), 0.37)

// The point of the cascade: the near member is always at least as far along as
// the far one, and strictly ahead somewhere in the middle.
assertions++
{
  let ordered = true, strictSomewhere = false
  for (let p = 0; p <= 1.0001; p += 0.05) {
    for (let i = 1; i < 4; i++) {
      if (rf(p, i - 1, 4) < rf(p, i, 4)) ordered = false
      if (rf(p, i - 1, 4) > rf(p, i, 4)) strictSomewhere = true
    }
  }
  if (!ordered || !strictSomewhere) {
    failures++
    console.error(`FAIL: the cascade is ordered and actually staggers (ordered=${ordered}, staggers=${strictSomewhere})`)
  }
}

// Every member must still complete, however many there are — a stagger that
// did not shrink with the count would leave the last one no run at all.
for (const n of [1, 2, 4, 8, 20]) {
  check(`every one of ${n} members completes`,
    Array.from({ length: n }, (_, i) => rf(1, i, n)).every(v => v === 1), true)
  check(`none of ${n} members starts early`,
    Array.from({ length: n }, (_, i) => rf(0, i, n)).every(v => v === 0), true)
}

// The cascade's order comes from the layout, not from the list. See
// docs/decisions/0018: the list a running pocket holds can lag the bar.
const cr = Model.cascadeRanks
const RUN_RIGHT = ["omarchy.tray", "omaplug", "ianswope.snapshots", "mehiel.darky", SELF]
const RUN_LEFT = [SELF, "omaplug", "ianswope.snapshots", "mehiel.darky", "omarchy.tray"]

// Rotated, not reversed: a reversed list is also passed by an implementation
// that only reverses it.
check("right: the member against the mark leads, whatever the list says",
  cr(["ianswope.snapshots", "mehiel.darky", "omaplug"], RUN_RIGHT, true), [1, 0, 2])
check("right: a list already in layout order keeps the old cascade",
  cr(["omaplug", "ianswope.snapshots", "mehiel.darky"], RUN_RIGHT, true), [2, 1, 0])
check("left: the first member after the mark leads",
  cr(["ianswope.snapshots", "mehiel.darky", "omaplug"], RUN_LEFT, false), [1, 2, 0])
check("left: a list already in layout order keeps the old cascade",
  cr(["omaplug", "ianswope.snapshots", "mehiel.darky"], RUN_LEFT, false), [0, 1, 2])

// With no layout to read the old list-counted cascade comes back exactly, which
// is what a pocket that has not resolved its own section yet shows.
check("right with no layout is the old cascade", cr(["a", "b", "c"], [], true), [2, 1, 0])
check("left with no layout is the old cascade", cr(["a", "b", "c"], [], false), [0, 1, 2])
check("a missing layout is no layout", cr(["a", "b"], undefined, true), [1, 0])

// A member the section does not hold fans out last, at the far end — not at the
// leading end, where the list-counted cascade put it in the right section.
check("right: a member from another section fans out last",
  cr(["omaplug", "omarchy.clock", "mehiel.darky"], RUN_RIGHT, true), [1, 2, 0])
check("left: a member from another section fans out last",
  cr(["omarchy.clock", "omaplug"], RUN_LEFT, false), [1, 0])
check("right: two unknown ids keep their old relative place behind the known",
  cr(["x.one", "mehiel.darky", "x.two"], RUN_RIGHT, true), [2, 0, 1])

check("a repeated layout id ranks at its first occurrence",
  cr(["omarchy.spacer", "omaplug"], ["omarchy.spacer", "omaplug", "omarchy.spacer", SELF], true),
  [1, 0])
check("an id is compared trimmed", cr([" mehiel.darky ", "omaplug"], RUN_RIGHT, true), [0, 1])
check("an empty id is unknown, never a match for an empty entry",
  cr(["", "omaplug"], ["", "omaplug", SELF], true), [1, 0])
check("a prototype name is an ordinary id",
  cr(["toString", "valueOf"], ["valueOf", "toString", SELF], true), [0, 1])
check("no members, no ranks", cr([], RUN_RIGHT, true), [])
check("a missing list is no members", cr(undefined, RUN_RIGHT, true), [])

// Every result is a permutation of 0..n-1: two members sharing a place would
// arrive together, and a gap would leave one member a stagger step late.
for (const [label, ids, layout, end] of [
  ["right mixed", ["x", "mehiel.darky", "omaplug", "y", "ianswope.snapshots"], RUN_RIGHT, true],
  ["left mixed", ["x", "mehiel.darky", "omaplug", "y", "ianswope.snapshots"], RUN_LEFT, false],
  ["all unknown", ["p", "q", "r", "s"], RUN_RIGHT, true],
]) {
  check(`${label}: the ranks are a permutation`,
    cr(ids, layout, end).slice().sort((a, b) => a - b), ids.map((_, i) => i))
}

check("progress above one is clamped", rf(5, 2, 4), 1)
check("progress below zero is clamped", rf(-5, 0, 4), 0)
check("garbage progress reads as rest", rf("nonsense", 0, 4), 0)
check("an index past the end is the last member", rf(1, 99, 4), rf(1, 3, 4))

// The room a member's slot takes along the bar while it fans out (its width,
// or its height on a vertical bar), which is what slides its neighbours instead
// of moving them in one frame.
const re = Model.revealExtent

check("a member at rest takes no room", re(40, 0), 0)
check("a revealed member takes its full extent", re(40, 1), 40)
check("a member halfway out takes half its extent, rounded", re(41, 0.5), 21)
check("a fraction past the end is clamped to the full extent", re(40, 1.5), 40)
check("a fraction before the start is clamped to nothing", re(40, -0.2), 0)
check("an unreadable extent takes no room", re(undefined, 0.5), 0)
check("a negative extent takes no room", re(-10, 0.5), 0)
check("an unreadable fraction takes no room", re(40, NaN), 0)

// -------------------------------------------------------------- tooltip

// Pinned verbatim, not by substring. This line is the only thing an empty
// pocket ever says, and it once went on explaining a drop rule that had
// already been replaced -- a substring check for "set `members`" was green
// throughout.
check("the empty pocket's line, verbatim",
  Model.describe({ members: [] }),
  "Pocket is empty — drag a widget onto it, or set `members` on its bar entry")
// The count says how many widgets the pocket holds, not how many are hidden:
// the host reads the tooltip once, as the pointer arrives, and that same
// pointer is what opens the pocket -- "hidden" would sit beside the widgets
// sliding out.
check("collapsed pocket names its size",
  Model.describe({ members: ["a", "b"] }).split("\n")[0], "Pocket · 2 widgets")
check("one member is singular",
  Model.describe({ members: ["a"] }).split("\n")[0], "Pocket · 1 widget")

// The first line must describe what is held, not what was configured. A tooltip
// claiming three widgets directly above three lines saying none of them works
// is worse than no tooltip, and this one is the only place those problems ever
// appear.
check("unusable members are not counted as held",
  Model.describe({ members: ["a", "b", "c"], missing: ["a"] }).split("\n")[0],
  "Pocket · 2 widgets")
check("a refused anchor is not counted as held",
  Model.describe({ members: ["a", "b"], anchored: ["b"] }).split("\n")[0],
  "Pocket · 1 widget")
check("nothing usable is said outright, not counted",
  Model.describe({ members: ["a", "b", "c"], missing: ["a", "b"], anchored: ["c"] }).split("\n")[0],
  "Pocket holding nothing — none of the widgets it names can be used")
check("a configured but unusable pocket does not claim to be open",
  Model.describe({ members: ["a"], missing: ["a"], expanded: true }).split("\n")[0],
  "Pocket holding nothing — none of the widgets it names can be used")
check("a member in another section still counts as held",
  Model.describe({ members: ["a", "b"], foreign: ["b"] }).split("\n")[0],
  "Pocket · 2 widgets")
// The two clicks, in one line directly under the first and verbatim, because
// they are the only explanation of the mark anywhere on the bar. Each part says
// what that button would do next, so the text follows the state.
// docs/decisions/0030 has the shape.
check("a collapsed pocket explains both clicks",
  Model.describe({ members: ["a", "b"] }),
  "Pocket · 2 widgets\nLMB pin · RMB lock")
check("an open pocket offers the pin",
  Model.describe({ members: ["a"], expanded: true }),
  "Pocket open\nLMB pin · RMB lock")
check("a pinned pocket offers the release, and says it is pinned",
  Model.describe({ members: ["a"], expanded: true, pinned: true }),
  "Pocket pinned open\nLMB unpin · RMB lock")
check("a locked pocket says so and offers the unlock",
  Model.describe({ members: ["a", "b"], locked: true }),
  "Pocket locked · 2 widgets\nLMB pin · RMB unlock")
check("a locked pocket holding one widget is singular",
  Model.describe({ members: ["a"], locked: true }).split("\n")[0],
  "Pocket locked · 1 widget")
// The pin wins over the lock on screen, so the first line follows the pin --
// and the right click still has to say it would unlock, or the lock is
// invisible for as long as the pin holds.
check("a pinned locked pocket is described as pinned, and can still be unlocked",
  Model.describe({ members: ["a"], expanded: true, pinned: true, locked: true }),
  "Pocket pinned open\nLMB unpin · RMB unlock")
// A right click that cannot write does nothing, so it is not offered -- not
// even as the unlock of a lock set by hand, which that click could not lift.
check("the right click is not offered where Pocket may not write",
  Model.describe({ members: ["a"], lockable: false }),
  "Pocket · 1 widget\nLMB pin")
check("nor the unlock of a hand-set lock where Pocket may not write",
  Model.describe({ members: ["a"], locked: true, lockable: false }),
  "Pocket locked · 1 widget\nLMB pin")
check("the hints come before every problem line",
  Model.describe({ members: ["a", "b"], missing: ["b"] }).split("\n").slice(1, 3),
  ["LMB pin · RMB lock", "Not on this bar: b"])
// Neither click does anything worth saying on an empty pocket or one that can
// use nothing -- unless one of them is what is holding it, which the user has
// to be able to undo. Asserted whole, not by searching for a word: a search for
// one the hint line no longer uses stays green whatever the tooltip says.
check("an empty pocket offers no clicks",
  Model.describe({ members: [] }),
  "Pocket is empty — drag a widget onto it, or set `members` on its bar entry")
check("an unusable pocket offers no clicks",
  Model.describe({ members: ["a"], missing: ["a"] }),
  "Pocket holding nothing — none of the widgets it names can be used\nNot on this bar: a")
check("but a locked unusable pocket still offers the unlock",
  Model.describe({ members: ["a"], missing: ["a"], locked: true }).split("\n")[1],
  "LMB pin · RMB unlock")
check("and a pinned empty pocket the release",
  Model.describe({ members: [], pinned: true }).split("\n")[1],
  "LMB unpin · RMB lock")
check("a pocket that does not know its screen offers no clicks",
  Model.describe({ members: ["a"], surfaceUnknown: true, locked: true }),
  "Pocket cannot tell which screen it is on — it is hiding nothing")

// ------------------------------------------------------ per-screen state

// Which screen a pocket is on (docs/decisions/0021). The fields are the ones
// Quickshell's ShellScreen carries; the values are the ones measured on the
// author's laptop, where the serial number is empty.
check("a laptop panel is named by its connector",
  Model.screenKey({ name: "eDP-1", model: "0x9EA9", serialNumber: "" }), "eDP-1")
check("so are the other internal connector kinds",
  [Model.screenKey({ name: "LVDS-1", model: "x" }), Model.screenKey({ name: "DSI-2", model: "x" })],
  ["LVDS-1", "DSI-2"])
check("an external screen is named by its model, not its port",
  Model.screenKey({ name: "HDMI-A-1", model: "ASUS VG289", serialNumber: "" }), "ASUS VG289")
check("the same monitor on another port keeps its name",
  Model.screenKey({ name: "DP-3", model: "ASUS VG289" }), "ASUS VG289")
check("a serial number, where the stack delivers one, tells twins apart",
  Model.screenKey({ name: "DP-2", model: "VS248", serialNumber: "J5LMQS157979" }), "VS248 J5LMQS157979")
check("a screen without a model falls back to its connector",
  Model.screenKey({ name: "DP-1", model: "", serialNumber: "" }), "DP-1")
check("a model with a comma cannot split the list it is written into",
  Model.screenKey({ name: "DP-1", model: "Acme, Inc  27\"" }), "Acme Inc 27\"")
check("only the connector's start marks an internal panel",
  Model.screenKey({ name: "HDMI-eDP-1", model: "TV" }), "TV")
for (const screen of [null, undefined, {}, { name: "" }, { name: "  ", model: "X" }]) {
  check(`no screen name means no key: ${JSON.stringify(screen)}`, Model.screenKey(screen), "")
}
check("missing fields read as empty, never as the word undefined",
  Model.screenKey({ name: "HDMI-A-1", model: undefined, serialNumber: null }), "HDMI-A-1")

// The latch: a blank answer is a surface unmapped for a moment, so the last
// name holds; a real name always wins.
check("a blank answer keeps the last name", Model.screenKeyAfter("ASUS VG289", ""), "ASUS VG289")
check("a missing answer keeps the last name", Model.screenKeyAfter("eDP-1", undefined), "eDP-1")
check("a new name replaces the last one", Model.screenKeyAfter("eDP-1", "ASUS VG289"), "ASUS VG289")
check("the first name is taken", Model.screenKeyAfter("", "eDP-1"), "eDP-1")
check("nothing before and nothing now is no name", Model.screenKeyAfter(undefined, ""), "")

// The list a per-screen setting holds. Split on commas only: a model name has
// spaces in it, which is exactly what toList() splits `members` on.
check("a comma string names its screens",
  Model.screenList("eDP-1, ASUS VG289"), ["eDP-1", "ASUS VG289"])
check("an array names its screens", Model.screenList(["ASUS VG289", "eDP-1"]), ["ASUS VG289", "eDP-1"])
check("blanks and repeats are dropped",
  Model.screenList(" eDP-1 ,, eDP-1, ,ASUS VG289 "), ["eDP-1", "ASUS VG289"])
check("an array's non-strings are dropped", Model.screenList(["eDP-1", 5, null, { id: "x" }]), ["eDP-1"])
// The shape a hand-written array reaches QML in fails Array.isArray().
check("an array-like value is read like an array",
  Model.screenList({ length: 2, 0: "eDP-1", 1: "ASUS VG289" }), ["eDP-1", "ASUS VG289"])
// The unreleased boolean `locked` of 0020 names no screen.
for (const value of [true, false, undefined, null, "", 1, {}]) {
  check(`${JSON.stringify(value)} names no screen`, Model.screenList(value), [])
}

check("a listed screen is on", Model.onScreen("eDP-1, ASUS VG289", "ASUS VG289"), true)
check("an unlisted screen is off", Model.onScreen("eDP-1", "ASUS VG289"), false)
check("a never-seen screen is off", Model.onScreen(["eDP-1", "ASUS VG289"], "DELL U2720Q"), false)
check("no key is never on, even against a blank entry", Model.onScreen(["", "eDP-1"], ""), false)
check("the legacy boolean is on for no screen", Model.onScreen(true, "eDP-1"), false)
check("a name is matched whole, not as a prefix", Model.onScreen("ASUS VG2", "ASUS VG289"), false)

check("switching a screen on appends it and keeps the others",
  Model.withScreen(["eDP-1"], "ASUS VG289", true), ["eDP-1", "ASUS VG289"])
check("switching it off removes it and keeps the others",
  Model.withScreen(["eDP-1", "ASUS VG289"], "eDP-1", false), ["ASUS VG289"])
check("switching on twice lists it once",
  Model.withScreen(["eDP-1"], "eDP-1", true), ["eDP-1"])
check("switching off an unlisted screen changes nothing",
  Model.withScreen("eDP-1", "ASUS VG289", false), "eDP-1")
check("a comma string stays a comma string",
  Model.withScreen("eDP-1", "ASUS VG289", true), "eDP-1, ASUS VG289")
check("nothing to keep writes the string the manifest declares",
  Model.withScreen("", "eDP-1", true), "eDP-1")
check("the legacy boolean is replaced by a list of this screen",
  Model.withScreen(true, "ASUS VG289", true), "ASUS VG289")
check("an unlock over the legacy boolean writes an empty list",
  Model.withScreen(true, "ASUS VG289", false), "")
check("no key switches nothing on", Model.withScreen(["eDP-1"], "", true), ["eDP-1"])
contains("missing members are named",
  Model.describe({ members: ["a"], missing: ["a"] }), "Not on this bar: a")
contains("the center anchor refusal is named",
  Model.describe({ members: ["a"], anchored: ["a"] }), "center anchor")
contains("a member in another section is named",
  Model.describe({ members: ["a"], foreign: ["a"] }), "another section")
contains("rejected ids are named",
  Model.describe({ members: [], rejected: ["../evil"] }), "Not a widget id: ../evil")
contains("a second pocket is called out",
  Model.describe({ members: ["a"], duplicateInstances: true }), "second Pocket entry")

// The one-way door. A member whose own widget has hidden itself has no drawn
// slot, the bar starts a drag only on a drawn slot, and so the gesture that put
// it in cannot take it out again -- on any host, old or new. Reported on the
// user's own bar: the bluetooth widget went into the pocket while the adapter
// was showing and could not be dragged back out once it stopped.
contains("a member that hides itself is named",
  Model.describe({ members: ["a"], selfHidden: ["a"] }), "Hiding itself")
contains("and the way out is spelled out",
  Model.describe({ members: ["a"], selfHidden: ["a"] }), "edit `members`")
contains("and the id is escaped like every other",
  Model.describe({ members: ["a"], selfHidden: ["a<b"] }), "a\\u003cb")
// It is a line about the resolution, so an instance that never looked must not
// print it, exactly as with the three lines beside it.
check("a pocket that does not know its screen does not claim it either",
  Model.describe({ members: ["a"], selfHidden: ["a"], surfaceUnknown: true })
    .indexOf("Hiding itself") === -1, true)

// An instance without a window resolves nothing, so every member comes back
// unfound. Reporting that as "not on this bar" would be a claim about widgets
// that are in fact sitting right there -- it never looked. Verbatim, because
// this line is the only account anyone gets of that state.
check("a pocket that does not know its screen says so, verbatim",
  Model.describe({ members: ["a", "b"], missing: ["a", "b"], surfaceUnknown: true }).split("\n")[0],
  "Pocket cannot tell which screen it is on — it is hiding nothing")
check("it does not claim its members are absent",
  Model.describe({ members: ["a"], missing: ["a"], surfaceUnknown: true }).indexOf("Not on this bar") === -1,
  true)
// Whole, for the reason the click checks above give: the count reads
// "Pocket · 2 widgets" now, and a search for "holding" would find nothing
// whatever this line said.
check("nor that it is holding them",
  Model.describe({ members: ["a", "b"], surfaceUnknown: true }),
  "Pocket cannot tell which screen it is on — it is hiding nothing")
// The setting text is readable without a window; only the resolution is not.
contains("a rejected id is still named without a screen",
  Model.describe({ members: [], rejected: ["../evil"], surfaceUnknown: true }), "Not a widget id: ../evil")

// -------------------------------------------------- tooltip text boundary

// This widget does not own the item that renders its tooltip. The string goes
// through WidgetButton's onEntered into Bar.qml's showTooltip() and lands in a
// `Text` that sets no `textFormat`, which is `Text.AutoText`: Qt decides per
// string whether to parse it as markup, and a positive answer means StyledText,
// which parses `<img src=...>` and fetches it, over the network included.
//
// The heuristic stops at the first line break, and describe() always writes a
// literal first line, so today the answer is always plain -- measured. That is
// an accident of two properties nothing asserts, which is what these assertions
// are for. See docs/decisions/0011.
//
// One assertion per character rather than one per class. A guard over a set is
// only tested where it has been seen failing for each member of the set; one
// watched red for three characters of four has an untested fourth.
const FROM = (code) => String.fromCharCode(code)

check("less-than is escaped", Model.tooltipSafe("a<b"), "a\\u003cb")
check("greater-than is escaped", Model.tooltipSafe("a>b"), "a\\u003eb")
check("ampersand is escaped", Model.tooltipSafe("a&b"), "a\\u0026b")
check("backslash is escaped", Model.tooltipSafe("a" + FROM(0x5c) + "b"), "a\\u005cb")
check("newline is escaped", Model.tooltipSafe("a" + FROM(0x0a) + "b"), "a\\u000ab")
check("carriage return is escaped", Model.tooltipSafe("a" + FROM(0x0d) + "b"), "a\\u000db")
check("tab is escaped", Model.tooltipSafe("a" + FROM(0x09) + "b"), "a\\u0009b")
check("next line is escaped", Model.tooltipSafe("a" + FROM(0x85) + "b"), "a\\u0085b")
check("soft hyphen is escaped", Model.tooltipSafe("a" + FROM(0xad) + "b"), "a\\u00adb")
check("zero width space is escaped", Model.tooltipSafe("a" + FROM(0x200b) + "b"), "a\\u200bb")
check("line separator is escaped", Model.tooltipSafe("a" + FROM(0x2028) + "b"), "a\\u2028b")
check("paragraph separator is escaped", Model.tooltipSafe("a" + FROM(0x2029) + "b"), "a\\u2029b")
check("right-to-left override is escaped", Model.tooltipSafe("a" + FROM(0x202e) + "b"), "a\\u202eb")
check("arabic letter mark is escaped", Model.tooltipSafe("a" + FROM(0x61c) + "b"), "a\\u061cb")
check("word joiner is escaped", Model.tooltipSafe("a" + FROM(0x2060) + "b"), "a\\u2060b")
check("first strong isolate is escaped", Model.tooltipSafe("a" + FROM(0x2068) + "b"), "a\\u2068b")
check("byte order mark is escaped", Model.tooltipSafe("a" + FROM(0xfeff) + "b"), "a\\ufeffb")
check("interlinear annotation anchor is escaped",
  Model.tooltipSafe("a" + FROM(0xfff9) + "b"), "a\\ufff9b")

// The counterpart, and the one that keeps the escaping from eating the line's
// only purpose: an id the allowlist would have ACCEPTED must come through
// untouched. missing/anchored/foreign carry exactly those, so this is what
// makes routing them through the same boundary free.
const ACCEPTED = ["omarchy.audio", "omarchy-overview", "omaplug", "a", "A0._-",
                  "x".repeat(128)]
for (const id of ACCEPTED) {
  check(`an accepted id survives the boundary: ${id.slice(0, 12)}`,
    Model.isWidgetId(id) && Model.tooltipSafe(id) === id, true)
}
check("a rejected id with nothing to escape survives too",
  Model.tooltipSafe("../evil"), "../evil")

// Every list describe() interpolates goes through the boundary, not only the
// one that can hold a hostile value today. missing, anchored and foreign are
// filled from memberIds, which the allowlist has already been through -- so
// this asserts a property of describe() rather than of where its input came
// from, and a change that quietly routed three of the four straight to join()
// passed every other assertion in this file.
//
// One assertion per list, because that is one guard per place: three of four
// watched failing leaves a fourth that was never watched at all.
const SMUGGLED = "a<b"
// The first line here changed with the "Pocket is empty" fix above; what this
// assertion is for -- that the value reaches the line escaped -- did not.
check("rejected goes through the boundary",
  Model.describe({ members: [], rejected: [SMUGGLED] }),
  "Pocket holding nothing — nothing in `members` could be used\n" +
  "Not a widget id: a\\u003cb")
check("missing goes through the boundary",
  Model.describe({ members: ["a"], missing: [SMUGGLED] }).split("\n")[1],
  "Not on this bar: a\\u003cb")
check("anchored goes through the boundary",
  Model.describe({ members: ["a"], anchored: [SMUGGLED] }).split("\n")[1],
  "Refused, it is the center anchor: a\\u003cb")
// Line 3 rather than 2: a member in another section is still held, so the
// click hint line comes first. The other two above hold nothing and print none.
check("foreign goes through the boundary",
  Model.describe({ members: ["a"], foreign: [SMUGGLED] }).split("\n")[2],
  "In another section, so hiding it looks arbitrary: a\\u003cb")

// The line the whole thing hangs on. mightBeRichText() reads no further than
// the first line break, so line one deciding "plain" is what makes every later
// line inert -- and it is the property that would break silently if someone
// ever interpolated a value into it.
const HOSTILE = ["<img src=\"http://example.invalid/p.png\">", "&lt;b&gt;",
                 "a" + FROM(0x0a) + "A second Pocket entry exists"]
const hostileTooltip = Model.describe({ members: ["omarchy.audio"], rejected: HOSTILE })
check("no markup character reaches the tooltip at all",
  /[<>&]/.test(hostileTooltip), false)
check("and the first line in particular carries none",
  /[<>&]/.test(hostileTooltip.split("\n")[0]), false)

// A value carrying a line break used to forge a whole tooltip line, and the
// line it forged was one of Pocket's own warnings. Three lines are Pocket's
// own: the first, the click hints, and the one naming the rejected ids.
check("a value cannot forge a line", hostileTooltip.split("\n").length, 3)
check("nor smuggle the warning it forged",
  hostileTooltip.indexOf("\nA second Pocket entry exists"), -1)

// Two caps on two axes, because one oversized value and very many small ones
// are different failures and neither bounds the other. The host's `Text` does
// not wrap and Bar.qml sizes its popup window from the line, so an unbounded
// line is an unbounded window; docs/decisions/0011 carries what each measured.
const LONG = "x".repeat(20000)
check("an oversized value is cut", Model.tooltipSafe(LONG).length, 161)
check("and says that it was cut", Model.tooltipSafe(LONG).slice(-1), "…")
check("a flood of values is counted instead of printed",
  Model.tooltipList(new Array(4000).fill("!")).indexOf("+3946 more") !== -1, true)
check("a single oversized value is still named, not only counted",
  Model.tooltipList([LONG]).indexOf("x") === 0, true)

// The bound has to hold for the input it exists for. Cutting the value BEFORE
// escaping it bounds nothing, because one escape turns one character into six
// and hostile input is exactly the input that escapes -- so the cap held for
// the two harmless shapes below and for neither hostile one. What each measured
// is in docs/decisions/0011, which owns those numbers.
//
// Across all four lists, not only `rejected`. They carry different prefixes,
// and the prefix is part of the line: `In another section, so hiding it looks
// arbitrary: ` is 50 characters against `Not a widget id: `'s 17. Measuring the
// shortest one and asserting the result of describe() is how a bound gets
// claimed for a line it was never measured on.
const LINE_LIMIT = 250
const LISTS = ["rejected", "missing", "anchored", "foreign"]
const longestLine = (values) => Math.max(...LISTS.map((list) => {
  const state = { members: ["a"] }
  state[list] = values
  return Math.max(...Model.describe(state).split("\n").map((l) => l.length))
}))

const SHAPES = {
  "a flood of harmless values": new Array(4000).fill("!"),
  "one enormous hostile value": ["<".repeat(20000)],
  "a flood of hostile values": new Array(4000).fill("<".repeat(160)),
  "one enormous harmless value": [LONG],
  "values that are nothing but escapes": new Array(4000).fill("&".repeat(27))
}
for (const [name, values] of Object.entries(SHAPES)) {
  check(`${name} stays bounded`, longestLine(values) < LINE_LIMIT, true)
}

// Astral characters are not escaped -- they carry no markup meaning -- so the
// cut can still fall between the halves of a surrogate pair and leave a string
// that is no longer well formed. node and Qt both carry that without
// complaint, which is precisely why nothing else would report it.
const SURROGATE = "x".repeat(159) + "😀"
check("the cut does not split a surrogate pair",
  /[\uD800-\uDBFF]$/.test(Model.tooltipSafe(SURROGATE).slice(0, -1)), false)

// The escape loop walks the value; the line it feeds keeps 160 characters of
// it. Every input unit costs at least one output unit, so nothing past the
// first MAX_LABEL + 1 units can reach the kept output -- which is what lets the
// loop stop there instead of escaping a megabyte to throw all but 160 of it
// away. These pin the result the shortcut has to reproduce, on both shapes:
// the one where an input character is an output character, and the one where it
// is six of them.
//
// The cap lives in Model.js as MAX_LABEL and is not exported. It is read back
// off the boundary rather than restated here, so this file cannot drift from
// the value it is testing; the absolute number is pinned once, above, by "an
// oversized value is cut".
const MAX_LABEL_CHARS = Model.tooltipSafe("a".repeat(500)).length - 1

check("an oversized plain value keeps its first 160 characters",
  Model.tooltipSafe("a".repeat(500)).slice(0, MAX_LABEL_CHARS), "a".repeat(MAX_LABEL_CHARS))
check("an oversized escaping value keeps its first 160 too",
  Model.tooltipSafe("<".repeat(500)).slice(0, 156), "\\u003c".repeat(26))
check("both still say that they were cut",
  [Model.tooltipSafe("a".repeat(500)).length, Model.tooltipSafe("<".repeat(500)).length],
  [MAX_LABEL_CHARS + 1, MAX_LABEL_CHARS + 1])
check("a surrogate pair sitting exactly on the cut is dropped, not halved",
  /[\uD800-\uDBFF]/.test(Model.tooltipSafe("a".repeat(160) + "😀" + "b".repeat(400))), false)

// The shortcut is sound only while every unit costs at least one unit. Mapping
// a character to "" instead of an escape -- a plausible future edit to the
// ranges table -- would break it, and not one fixture above would notice,
// because they all describe today's escapes rather than the property under
// them. So assert the property. One assertion per range, plus ordinary
// characters, because that is one guard per place.
const COST_SAMPLE = [0x26, 0x3c, 0x3e, 0x5c, 0x00, 0x1f, 0x7f, 0x9f, 0xad, 0x61c,
                     0x200b, 0x200f, 0x2028, 0x202e, 0x2060, 0x206f, 0xfeff, 0xfff9, 0xfffb,
                     0x41, 0x20, 0xe9, 0x4e2d]
for (const code of COST_SAMPLE) {
  check(`u+${code.toString(16)} costs at least one character`,
    Model.tooltipSafe(FROM(code)).length >= 1, true)
}

// The new line, and the reason it exists: four entries configured, none of them
// readable, and the tooltip used to say the pocket was empty and stop there.
check("unreadable entries get their own line",
  Model.describe({ members: [], unreadable: [1, 2, 3, 4] }).split("\n")[1],
  "Not a member entry: 1, 2, 3, 4")
check("and nothing says it when there are none",
  Model.describe({ members: ["a"] }).indexOf("Not a member entry"), -1)
check("the line goes through the boundary like every other",
  Model.describe({ members: [], unreadable: ["a<b"] }).split("\n")[1],
  "Not a member entry: a\\u003cb")

// Appending the explanation is only half the fix. "Pocket is empty — drag a
// widget onto it, or set `members`" is an instruction to do the thing the user
// has already done, and it is the sentence the whole change exists because of.
// It now speaks only for a pocket nobody has configured.
check("a pocket nobody configured still says so",
  Model.describe({ members: [] }).split("\n")[0],
  "Pocket is empty — drag a widget onto it, or set `members` on its bar entry")
check("one that was configured and could not be read does not",
  Model.describe({ members: [], unreadable: [1, 2, 3, 4] }).split("\n")[0],
  "Pocket holding nothing — nothing in `members` could be used")
check("and neither does one whose entries were all refused",
  Model.describe({ members: [], rejected: ["../evil"] }).split("\n")[0],
  "Pocket holding nothing — nothing in `members` could be used")

// The boundary belongs to the tooltip and to nothing else. Every write path
// reads the raw setting through toList(), so a value that was escaped for
// display must never be what gets written back to shell.json.
check("rejectedMembers still reports what the user actually wrote",
  Model.rejectedMembers(["<b>x</b>"], SELF), ["<b>x</b>"])
check("and the write path never sees the escaped form",
  Model.membersValue(Model.nextMembers(Model.toList(["<b>x</b>", "omarchy.audio"]),
    ["omarchy.audio"], "omaplug", "add", true), ["<b>x</b>"]),
  ["omarchy.audio", "<b>x</b>", "omaplug"])

// describe() is pure, and a fixture holding a null element must keep meaning
// what it meant before the boundary existed.
check("a null element still contributes nothing",
  Model.describe({ members: ["a"], missing: [null, "b"] }).split("\n")[1],
  "Not on this bar: , b")

// ------------------------------------------------------- entry identity

check("a bare string entry is its own id", Model.entryIdOf("omaplug"), "omaplug")
check("an object entry answers with id", Model.entryIdOf({ id: "omaplug", members: "x" }), "omaplug")
check("whitespace around an id is not part of it", Model.entryIdOf(" omaplug "), "omaplug")
check("an entry without an id has none", Model.entryIdOf({ members: "x" }), "")
check("null is not an entry", Model.entryIdOf(null), "")

// ------------------------------------------------------- member ordering

const LAYOUT_RIGHT = ["omarchy.tray", "mehiel.darky", "omaplug", "omarchy.tailscale", SELF, "jerome.focus"]

check("members follow the layout, not the order they were added",
  Model.orderMembers(["omarchy.tailscale", "mehiel.darky", "omaplug"], LAYOUT_RIGHT),
  ["mehiel.darky", "omaplug", "omarchy.tailscale"])
check("an already ordered list is left alone",
  Model.orderMembers(["mehiel.darky", "omaplug"], LAYOUT_RIGHT), ["mehiel.darky", "omaplug"])
// The point of the -1 sentinel: an id the layout does not know must not be
// dropped, and two of them must not be reordered against each other either.
check("ids the layout does not know collect at the end, in their own order",
  Model.orderMembers(["../evil", "omaplug", "nope", "mehiel.darky"], LAYOUT_RIGHT),
  ["mehiel.darky", "omaplug", "../evil", "nope"])
// Long enough that an inconsistent comparator cannot come out right by luck:
// V8 insertion-sorts short arrays and will hide a contradictory comparator.
check("many unknowns still land behind every known id, in their own order",
  Model.orderMembers(["z1", "omarchy.tailscale", "z2", "omarchy.tray", "z3",
                      "omaplug", "z4", "mehiel.darky", "z5", "jerome.focus", "z6"], LAYOUT_RIGHT),
  ["omarchy.tray", "mehiel.darky", "omaplug", "omarchy.tailscale", "jerome.focus",
   "z1", "z2", "z3", "z4", "z5", "z6"])
// The rank table was the second bare object, and it failed the other way. The
// guard that keeps the FIRST index of a repeated layout id, `!(key in rank)`,
// answers true for a name nothing put there, so such an id never got a rank at
// all and the comparator subtracted a function. What that produces is the
// engine's business -- V8 leaves the order alone, Qt's V4 does not -- which is
// why tests/qml/model.qml carries this same block. A fixture asserted only
// here would have been green on the broken code.
const NAMED_LAYOUT = ["b", "toString", "a"]
check("a layout id that is a prototype name still gets its rank",
  Model.orderMembers(["a", "toString", "b"], NAMED_LAYOUT), NAMED_LAYOUT)
check("and the check agrees the result is in layout order",
  Model.membersInLayoutOrder(Model.orderMembers(["a", "toString", "b"], NAMED_LAYOUT),
                             NAMED_LAYOUT), true)

// Five elements, because a short array can come out right by luck under an
// inconsistent comparator. This one did not merely come out wrong: it had no
// fixpoint. Ordering alternated between two wrong orders for ever, while
// membersInLayoutOrder() kept answering false and repairMemberOrder() kept
// writing each of them to the user's shell.json. The last two assertions are
// the ones that say that write terminates.
const CYCLE_LAYOUT = ["c", "b", "valueOf", "toString", "a"]
const CYCLE_LIST = ["a", "toString", "valueOf", "b", "c"]
check("the fixture that used to cycle lands in layout order",
  Model.orderMembers(CYCLE_LIST, CYCLE_LAYOUT), CYCLE_LAYOUT)
check("ordering the result again changes nothing",
  Model.orderMembers(Model.orderMembers(CYCLE_LIST, CYCLE_LAYOUT), CYCLE_LAYOUT), CYCLE_LAYOUT)
check("so the repair has a fixpoint to stop at",
  Model.membersInLayoutOrder(Model.orderMembers(CYCLE_LIST, CYCLE_LAYOUT), CYCLE_LAYOUT), true)

// `__proto__` cannot reach parseMembers -- the allowlist wants an alphanumeric
// first character -- but orderMembers runs on the RAW list, which every write
// path builds with toList() and nothing filters. It is an unknown id like any
// other, and the contract for those is that they collect at the end.
check("__proto__ is not a widget id", Model.isWidgetId("__proto__"), false)
check("and it is still reported as a rejection",
  Model.rejectedMembers(["__proto__"], SELF), ["__proto__"])
check("as an unknown id it collects at the end like any other",
  Model.orderMembers(["__proto__", "a", "b"], ["b", "a"]), ["b", "a", "__proto__"])

// Two properties the rewrite now rests on and nothing else states. The lookup
// object answered both by accident -- an empty key was never inserted, and the
// `!(key in rank)` guard kept the first index of a repeated one -- so they have
// to be asserted now that a linear scan answers them on purpose.
//
// The empty-id guard is load-bearing rather than defensive: without it, a
// fuzz over 200000 (list, layout) pairs drawn from an alphabet that includes
// the empty string disagrees with the shipped behaviour 12301 times, because
// an empty member id would match an empty layout entry and rank on a slot that
// names nothing.
check("an empty member id is unknown, not matched against an empty layout entry",
  Model.orderMembers(["", "a"], ["", "a"]), ["a", ""])
check("an empty id among knowns still collects at the end",
  Model.orderMembers(["b", "", "a"], ["a", "b"]), ["a", "b", ""])
// A widget the host allows more than once appears twice in the layout, and the
// members ordered against it have to rank on the FIRST of them -- the last
// would put the run's near end at its far end.
check("a repeated layout id ranks on its first position",
  Model.orderMembers(["b", "a"], ["a", "b", "a"]), ["a", "b"])
check("and a member of that repeated id ranks there too",
  Model.orderMembers(["c", "a"], ["a", "b", "a", "c"]), ["a", "c"])

check("an empty layout leaves everything where it was",
  Model.orderMembers(["b", "a"], []), ["b", "a"])
check("ordering nothing yields nothing", Model.orderMembers([], LAYOUT_RIGHT), [])
check("a missing list yields nothing", Model.orderMembers(undefined, LAYOUT_RIGHT), [])

// -------------------------------------------------- adding and removing

// Works on the RAW list. A round trip through parseMembers would delete the
// ids the tooltip is at that moment asking the user to fix, and that is their
// config, not ours.
check("a member is removed", Model.withoutMember(["a", "b"], "a"), ["b"])
check("removing what is not there changes nothing", Model.withoutMember(["a"], "b"), ["a"])
check("a rejected id survives an unrelated removal",
  Model.withoutMember(["../evil", "a", "b"], "a"), ["../evil", "b"])
check("removing the last member empties the list", Model.withoutMember(["a"], "a"), [])

// ------------------------------------------------------- the next list

// The pocket writes before the bar moves anything, so at this moment the
// dragged widget is still recorded where it came FROM. Ranking it there is
// what would go wrong, and these two fixtures are the proof: the newcomer
// must land against the pocket regardless of where it started.
check("a widget dragged in from the far end still lands nearest the pocket",
  Model.nextMembers(["mehiel.darky", "omaplug"], LAYOUT_RIGHT, "omarchy.tray", "add", true),
  ["mehiel.darky", "omaplug", "omarchy.tray"])
check("a widget dragged in from beyond the pocket lands there too",
  Model.nextMembers(["mehiel.darky", "omaplug"], LAYOUT_RIGHT, "jerome.focus", "add", true),
  ["mehiel.darky", "omaplug", "jerome.focus"])
// In the left section the members sit after the pocket, so the near end is
// the front of the list and the cascade runs the other way.
check("in a left section the newcomer lands at the front",
  Model.nextMembers(["mehiel.darky", "omaplug"], LAYOUT_RIGHT, "omarchy.tray", "add", false),
  ["omarchy.tray", "mehiel.darky", "omaplug"])
check("adding a widget that is already a member only re-seats it",
  Model.nextMembers(["mehiel.darky", "omaplug"], LAYOUT_RIGHT, "mehiel.darky", "add", true),
  ["omaplug", "mehiel.darky"])
check("the survivors are put back into layout order",
  Model.nextMembers(["omarchy.tailscale", "mehiel.darky"], LAYOUT_RIGHT, "omaplug", "add", true),
  ["mehiel.darky", "omarchy.tailscale", "omaplug"])
check("removing leaves the rest in layout order",
  Model.nextMembers(["omarchy.tailscale", "omaplug", "mehiel.darky"], LAYOUT_RIGHT, "omaplug", "remove", true),
  ["mehiel.darky", "omarchy.tailscale"])
check("a rejected id survives either way",
  Model.nextMembers(["../evil", "omaplug"], LAYOUT_RIGHT, "mehiel.darky", "add", true),
  ["omaplug", "../evil", "mehiel.darky"])
check("adding nothing adds nothing",
  Model.nextMembers(["omaplug"], LAYOUT_RIGHT, "", "add", true), ["omaplug"])

// -------------------------------------------------------- serialisation

check("a comma string stays a comma string",
  Model.membersValue(["a", "b"], "a, b"), "a, b")
check("an array stays an array",
  Model.membersValue(["a", "b"], ["a"]), ["a", "b"])
// What the bar actually injects is a sequence type, not an Array — the same
// fixture the parser is pinned against.
check("an array-like sequence is recognised as an array",
  Model.membersValue(["a", "b"], { length: 1, 0: "a" }), ["a", "b"])
// manifest.json declares members as a string with "" for a default, so a
// pocket that never had the key must not suddenly grow an array.
check("nothing to preserve writes the shape the manifest declares",
  Model.membersValue(["a"], undefined), "a")
check("an empty string is still a string", Model.membersValue(["a"], ""), "a")
check("an emptied array stays an array", Model.membersValue([], ["a"]), [])
check("an emptied string stays a string", Model.membersValue([], "a"), "")

// ----------------------------------------------------------- drop rules

function drop(overrides) {
  return Model.dropDecision(Object.assign({
    sourceId: "omarchy.bluetooth", selfId: SELF, anchorId: "omarchy.clock",
    members: ["mehiel.darky", "omaplug"],
    targetIsSelf: false, hasTarget: true, gapTouchesMember: false
  }, overrides))
}

// Aiming at the pocket takes a widget in from either side. An earlier rule
// gave the icon's two halves opposite meanings; on a real bar that meant half
// the thing you aim at does the opposite of what aiming at it looks like.
check("aiming at the pocket takes a widget in",
  drop({ targetIsSelf: true }), "add")
check("and the gap it lands in does not change that",
  drop({ targetIsSelf: true, gapTouchesMember: true }), "add")
check("a neighbour is not the pocket", drop({ targetIsSelf: false }), "none")

// A member stays in for as long as the line is drawn against the group. This
// is asked of the GAP, never of the slot the bar happened to pick: adjacent
// slots share a gap, and the pocket's own resolved slots are filtered per
// monitor. See docs/decisions/0004.
check("a member dropped against the group is only reordered",
  drop({ sourceId: "omaplug", gapTouchesMember: true }), "none")
check("a member dropped in a gap with no member against it leaves",
  drop({ sourceId: "omaplug", gapTouchesMember: false }), "remove")
check("dropping a member onto the pocket from inside the run is a reorder",
  drop({ sourceId: "omaplug", targetIsSelf: true, gapTouchesMember: true }), "none")
check("a member dragged past the pocket leaves",
  drop({ sourceId: "omaplug", targetIsSelf: true, gapTouchesMember: false }), "remove")
// Released off the bar there is no drop target, the bar moves nothing, and
// neither may the pocket — otherwise the most common failed gesture on the
// bar would silently empty the pocket.
check("a member released off the bar stays",
  drop({ sourceId: "omaplug", hasTarget: false }), "none")
check("and stays even where the gap would have said it leaves",
  drop({ sourceId: "omaplug", hasTarget: false, gapTouchesMember: false }), "none")

// The membership branch must take no per-instance input. On a bar built once
// per monitor, barDragTarget is shared while each pocket resolves its member
// slots against its own window — an input like that made the instance the drag
// was NOT on eject the member. This pins the shape: everything but
// targetIsSelf is an id or a plain fact, and targetIsSelf only gates `add`.
check("a member's fate does not depend on which instance is asking",
  drop({ sourceId: "omaplug", gapTouchesMember: true, targetIsSelf: false }),
  drop({ sourceId: "omaplug", gapTouchesMember: true, targetIsSelf: true }))

// One negative fixture per refusal, so each guard is seen refusing rather
// than assumed to.
check("the pocket refuses to hold itself",
  drop({ sourceId: SELF, targetIsSelf: true }), "none")
check("and refuses itself from a gap against the group too",
  drop({ sourceId: SELF, targetIsSelf: true, gapTouchesMember: true }), "none")
check("the pocket refuses the center anchor",
  drop({ sourceId: "omarchy.clock", targetIsSelf: true }), "none")
check("and refuses it from a gap against the group too",
  drop({ sourceId: "omarchy.clock", targetIsSelf: true, gapTouchesMember: true }), "none")
check("a widget that merely shares the anchor's name pattern is fine",
  drop({ sourceId: "omarchy.clockwork", targetIsSelf: true }), "add")
check("with no anchor set, nothing is refused for being one",
  Model.dropDecision({ sourceId: "omarchy.clock", selfId: SELF, anchorId: "",
    members: [], targetIsSelf: true, hasTarget: true }), "add")
check("a drag with no source decides nothing", drop({ sourceId: "" }), "none")
check("an empty state decides nothing", Model.dropDecision({}), "none")
check("no state at all decides nothing", Model.dropDecision(undefined), "none")

// ------------------------------------------------------------- the gap

// The real `right` layout, with the pocket's members ahead of it. Every
// position the bar can mark is walked, and the two targets that denote the
// same gap must answer the same — that agreement is the whole fix.
const RUN = ["omarchy.tray", "mehiel.darky", "ianswope.snapshots", "omaplug",
             "omarchy.tailscale", "omarchy.bluetooth", SELF, "jerome.focus",
             "omarchy.power"]
const RUN_MEMBERS = ["mehiel.darky", "ianswope.snapshots", "omaplug",
                     "omarchy.tailscale", "omarchy.bluetooth"]

function gap(target, after) {
  return Model.gapTouchesMember(RUN, RUN_MEMBERS, target, after, SELF, true)
}

// The defect this replaces: these two are the same gap, at the outer end of
// the run, and the old rule answered them differently — which of them the bar
// reports comes down to a sub-pixel tie in nearestDropTarget.
check("the run's outer gap, reached from outside", gap("omarchy.tray", true), true)
check("the same gap, reached from inside", gap("mehiel.darky", false), true)
// And the gap past the pocket, which must answer "leaves" from both sides.
check("the gap past the pocket, reached from the pocket", gap(SELF, true), false)
check("the same gap, reached from the widget beyond it", gap("jerome.focus", false), false)

check("a gap between two members is against the group", gap("omaplug", true), true)
check("the gap against the pocket from inside the run", gap(SELF, false), true)
check("the gap before the whole section is not", gap("omarchy.tray", false), false)
check("a gap well past the pocket is not", gap("omarchy.power", true), false)
check("nor the one before the last widget", gap("omarchy.power", false), false)

// A widget the section does not hold has no gap here — a member in another
// section is a mistake the tooltip already names, and dragging it there ends
// its membership rather than silently keeping it.
check("a target this section does not hold touches nothing",
  gap("omarchy.audio", false), false)
check("an empty target id touches nothing", gap("", false), false)

// A hand-written layout can hold a malformed entry, which entryIdOf() reports
// as "". These three are the only fixtures that can tell the three id guards
// apart from doing nothing at all: without a malformed entry to land on, an
// empty or unknown target still comes out false by accident — through indexOf
// and an out-of-range read — rather than because the rule refused it. Each was
// watched failing with its guard removed.
// Every layout here carries SELF, and it has to: without the pocket in it the
// rule answers `true` by its own fail-safe, and all six of these would then be
// green for that reason instead of for the guard each one exists to hold.
check("an empty target id does not resolve to a malformed entry",
  Model.gapTouchesMember(["mehiel.darky", "", "omaplug", SELF], ["mehiel.darky"], "", false,
                         SELF, true), false)
check("an empty member id does not match a malformed entry",
  Model.gapTouchesMember(["mehiel.darky", "", "omaplug", SELF], [""], "mehiel.darky", true,
                         SELF, true), false)
check("an unknown target does not fall through to the first gap",
  Model.gapTouchesMember(["mehiel.darky", "omaplug", SELF], ["mehiel.darky"], "nope", true,
                         SELF, true), false)
check("no layout at all touches nothing",
  Model.gapTouchesMember(undefined, RUN_MEMBERS, "mehiel.darky", false, SELF, true), false)
check("no members at all touches nothing",
  Model.gapTouchesMember(RUN, [], "mehiel.darky", false, SELF, true), false)
check("an empty member id is not matched against a gap edge",
  Model.gapTouchesMember(["a", "b", SELF], [""], "a", true, SELF, true), false)

// A single member is touched from both of its sides, so neither of the two
// gaps around it can read as leaving.
check("the only member, from its outer side",
  Model.gapTouchesMember(["omarchy.tray", "omaplug", SELF], ["omaplug"], "omarchy.tray", true,
                         SELF, true), true)
check("the only member, from its inner side",
  Model.gapTouchesMember(["omarchy.tray", "omaplug", SELF], ["omaplug"], SELF, false,
                         SELF, true), true)

// bar.layoutConfig is normalised and pins omarchy.tray to its section's inner
// edge, while the bar's own move works on the raw shell.json section. When a
// hand-written config puts the tray elsewhere the two orders differ by that
// entry — the membership verdicts must not.
const TRAY_LAST = ["mehiel.darky", "omaplug", SELF, "jerome.focus", "omarchy.tray"]
check("the run's outer gap still reads the same with the tray displaced",
  Model.gapTouchesMember(TRAY_LAST, ["mehiel.darky", "omaplug"], "mehiel.darky", false,
                         SELF, true), true)
check("and the gap past the pocket still reads the same",
  Model.gapTouchesMember(TRAY_LAST, ["mehiel.darky", "omaplug"], SELF, true, SELF, true), false)
check("a displaced tray at the far end is not against the group",
  Model.gapTouchesMember(TRAY_LAST, ["mehiel.darky", "omaplug"], "omarchy.tray", false,
                         SELF, true), false)

// ------------------------------------------------- the run, not the members

// The defect this narrowing fixes, measured twice on a live bar: a member the
// user has put on the FAR side of the mark could not be taken out by any drop
// near itself, because the old rule counted it as the group it is not part of.
// SPLIT is that arrangement -- omarchy.bluetooth is a member, sitting past the
// pocket, exactly as the author's own bar had it.
const SPLIT = ["omarchy.tray", "omaplug", "agx.screen-time", SELF,
               "omarchy.agents", "jerome.focus", "omarchy.bluetooth", "omarchy.network"]
const SPLIT_MEMBERS = ["omaplug", "agx.screen-time", "omarchy.bluetooth"]

function split(target, after) {
  return Model.gapTouchesMember(SPLIT, SPLIT_MEMBERS, target, after, SELF, true)
}

// The two gaps either side of the far-side member. Both answered "against the
// group" before, which is what made it unreachable; both have to answer
// "outside" now, from either of the two targets that name them.
check("the gap on the far-side member's inner side lets it leave",
  split("jerome.focus", true), false)
check("the same gap, named from the member itself", split("omarchy.bluetooth", false), false)
check("the gap on its outer side lets it leave too",
  split("omarchy.bluetooth", true), false)
check("and the same gap named from the widget beyond it",
  split("omarchy.network", false), false)

// What must NOT change: the run on the pocket's own side is still the group,
// including its outermost edge, so a member dropped inside it is reordered.
check("the run's inner gap is still against the group", split(SELF, false), true)
check("the run's outer gap is still against the group", split("omarchy.tray", true), true)
check("a gap between two members of the run is still against it",
  split("omaplug", true), true)
check("the gap past the pocket is still outside", split(SELF, true), false)

// The fail-safe. A layout this pocket cannot find itself in has no sides, so
// every gap reads as inside the group and no drop can eject anything. Without
// it, the same call ejects on every drop -- which is why the check is here and
// not left to the argument.
check("a layout without the pocket ejects nothing",
  Model.gapTouchesMember(["omaplug", "omarchy.bluetooth"], ["omaplug"], "omaplug", true,
                         SELF, true), true)
check("nor does one with an empty pocket id",
  Model.gapTouchesMember(SPLIT, SPLIT_MEMBERS, "jerome.focus", true, "", true), true)

// The `left` section is the same rule mirrored: the pocket comes first and the
// run follows it, so `nearestAtEnd` is false and the sides swap. The far-side
// member is the one BEFORE the mark there.
const LEFT_SPLIT = ["omarchy.bluetooth", SELF, "omaplug", "agx.screen-time", "omarchy.network"]
const LEFT_MEMBERS = ["omaplug", "agx.screen-time", "omarchy.bluetooth"]
check("mirrored: the run after the mark is still the group",
  Model.gapTouchesMember(LEFT_SPLIT, LEFT_MEMBERS, SELF, true, SELF, false), true)
check("mirrored: the far-side member before the mark can leave",
  Model.gapTouchesMember(LEFT_SPLIT, LEFT_MEMBERS, "omarchy.bluetooth", false, SELF, false), false)
check("mirrored: the gap before the mark is outside the group",
  Model.gapTouchesMember(LEFT_SPLIT, LEFT_MEMBERS, SELF, false, SELF, false), false)

// A layout that names the same widget twice is legal by hand, and the side test
// has to answer for the copy the gap actually touches rather than for the first
// one it can find. Here the first copy is inside the run and the second is not:
// the gap beside the second must still let it leave.
const TWICE = ["omaplug", SELF, "omarchy.agents", "omaplug", "omarchy.network"]
check("the copy inside the run is against the group",
  Model.gapTouchesMember(TWICE, ["omaplug"], SELF, false, SELF, true), true)
check("the copy outside it is not",
  Model.gapTouchesMember(TWICE, ["omaplug"], "omarchy.agents", true, SELF, true), false)

// ------------------------------------------------------ member order

// Reordering inside the run moves widgets without the pocket writing anything,
// so the list has to notice on sight. Asked as "would ordering change it", so
// the check and the repair cannot disagree.
check("a list already in layout order is in order",
  Model.membersInLayoutOrder(["mehiel.darky", "omaplug"], RUN), true)
check("a swapped pair is not",
  Model.membersInLayoutOrder(["omaplug", "mehiel.darky"], RUN), false)
check("an empty list is in order", Model.membersInLayoutOrder([], RUN), true)
check("one member is always in order",
  Model.membersInLayoutOrder(["omaplug"], RUN), true)
// Ids the layout does not hold keep their place, so a typo the user has not
// fixed yet never makes this rewrite the list forever.
check("an unknown id at the end leaves the list in order",
  Model.membersInLayoutOrder(["mehiel.darky", "omaplug", "typo"], RUN), true)
check("but a real inversion is still seen past one",
  Model.membersInLayoutOrder(["omaplug", "mehiel.darky", "typo"], RUN), false)
check("with no layout to compare against, order cannot be wrong",
  Model.membersInLayoutOrder(["omaplug", "mehiel.darky"], []), true)

// The repair writes back what toList() produced, so it must not run over a
// list toList() cannot reproduce. These two together are why the widget guards
// the invariant on `rejected` being empty: the second says the repair WOULD
// fire on such a list, the first says how it is recognised before it does.
const MANGLES = "not a widget id!, omaplug"
check("a rejected id marks a list that must not be rewritten",
  Model.rejectedMembers(MANGLES, SELF).length > 0, true)
check("because ordering it would change what the user wrote",
  Model.membersInLayoutOrder(Model.toList(MANGLES), RUN), false)
check("and the round trip would split one entry into several",
  Model.membersValue(Model.toList(MANGLES), MANGLES), "not, a, widget, id!, omaplug")

// --------------------------------------------------------- config write

function layoutFixture() {
  return { version: 1, bar: { position: "top", layout: {
    left: [{ id: "omarchy.menu" }],
    right: [{ id: "omarchy.tray" }, { id: SELF, members: ["a"], showCount: true }]
  } } }
}

{
  const config = layoutFixture()
  check("the write reports it found the entry",
    Model.setMembersOnEntry(config, "right", SELF, "a, b"), true)
  check("members is what was written",
    config.bar.layout.right[1].members, "a, b")
  // The user's file is not ours to tidy. Anything else on the entry — a
  // setting from an older version, a key we have never heard of — stays.
  check("every other key on the entry survives",
    config.bar.layout.right[1].showCount, true)
  check("no neighbouring entry is touched",
    config.bar.layout.right[0], { id: "omarchy.tray" })
}

{
  const config = { bar: { layout: { right: ["omarchy.tray", SELF] } } }
  check("a bare string entry is promoted to an object",
    Model.setMembersOnEntry(config, "right", SELF, "a"), true)
  check("the promoted entry keeps its id",
    config.bar.layout.right[1], { id: SELF, members: "a" })
  check("the neighbouring string entry is left as a string",
    config.bar.layout.right[0], "omarchy.tray")
}

// The README promises that the only thing Pocket writes is its own entry. A
// refusal therefore has to leave the file byte-for-byte alone -- scaffolding a
// missing section would be the host's business, not a plugin's, and would make
// that promise false. Each of these checks the return value AND that nothing
// moved.
function untouched(label, config, mutate) {
  const before = JSON.stringify(config)
  check(label, mutate(config), false)
  check(label + " — and the config is untouched", JSON.stringify(config), before)
}

untouched("an entry that is not in the region is reported, not invented",
  layoutFixture(), c => Model.setMembersOnEntry(c, "center", SELF, "a"))
untouched("a region that is not a list is refused",
  { bar: { layout: { right: "not an array" } } },
  c => Model.setMembersOnEntry(c, "right", SELF, "a"))
untouched("a config with no bar at all is refused, not scaffolded",
  {}, c => Model.setMembersOnEntry(c, "right", SELF, "a"))
untouched("a config whose layout is not an object is refused",
  { bar: { layout: 7 } }, c => Model.setMembersOnEntry(c, "right", SELF, "a"))
untouched("an empty id is refused",
  layoutFixture(), c => Model.setMembersOnEntry(c, "right", "", "a"))
untouched("a missing section is refused by the placement repair too",
  {}, c => Model.placeMemberBesideSelf(c, "right", "a", SELF, true))

check("a config that is not an object is refused",
  Model.setMembersOnEntry(null, "right", SELF, "a"), false)

// ---------------------------------------------------- placement repair

const RIGHT_IDS = ["omarchy.tray", "mehiel.darky", "omaplug", SELF, "jerome.focus", "omarchy.bluetooth"]

check("a run entirely on the right side of the pocket is intact",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, ["mehiel.darky", "omaplug"], true), "")
check("a member past the pocket is named",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, ["mehiel.darky", "omarchy.bluetooth"], true),
  "omarchy.bluetooth")
check("the first one is named, not all of them",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, ["jerome.focus", "omarchy.bluetooth"], true),
  "jerome.focus")
// Mirrored: in a left section the members sit after the pocket, so being
// before it is the mistake.
check("in a left section the sides are mirrored",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, ["jerome.focus"], false), "")
check("and a member before the pocket is the mistake there",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, ["mehiel.darky"], false), "mehiel.darky")
// A member in another section is a different mistake and the tooltip already
// names it; repairing it by moving it here would be an unasked-for edit.
check("a member the region does not hold is skipped",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, ["omarchy.clock"], true), "")
check("a pocket that is not in the region reports nothing",
  Model.firstMisplacedMember(["a", "b"], SELF, ["a"], true), "")
check("no members, nothing misplaced",
  Model.firstMisplacedMember(RIGHT_IDS, SELF, [], true), "")

// --------------------------------------------------------------- the run

// What decides whether the mark may be dragged: a member right beside it, on
// the side the members fan out from. docs/decisions/0024.
check("a member against the mark is a run",
  Model.hasRun(RIGHT_IDS, SELF, ["mehiel.darky", "omaplug"], true), true)
check("members further out but not against the mark are no run",
  Model.hasRun(RIGHT_IDS, SELF, ["mehiel.darky"], true), false)
check("a member only on the far side is no run",
  Model.hasRun(RIGHT_IDS, SELF, ["jerome.focus"], true), false)
check("in a left section the run is after the mark",
  Model.hasRun(RIGHT_IDS, SELF, ["jerome.focus"], false), true)
check("and a member before it is no run there",
  Model.hasRun(RIGHT_IDS, SELF, ["omaplug"], false), false)
check("a member in another section is no run",
  Model.hasRun(RIGHT_IDS, SELF, ["omarchy.clock"], true), false)
check("a mark at the edge of its section has no neighbour to be a run",
  Model.hasRun([SELF, "a"], SELF, ["a"], true), false)
check("a pocket the region does not hold has no run",
  Model.hasRun(["a", "b"], SELF, ["a"], true), false)
check("no members, no run",
  Model.hasRun(RIGHT_IDS, SELF, [], true), false)

// The startup guarantee, and the other half of "an empty layout leaves
// everything where it was" above. Both standing invariants run on sight, and
// at the moment a bar surface is built the host has not necessarily handed the
// layout over yet -- `layoutIds()` answers with an empty list until it has. A
// repair that fired against that list would move a widget to satisfy a layout
// nobody published, so the settings a user dragged into place would come back
// rearranged after every restart.
check("a layout the host has not delivered yet moves nothing",
  Model.firstMisplacedMember([], SELF, ["mehiel.darky", "omaplug"], true), "")
check("nor in a left section",
  Model.firstMisplacedMember([], SELF, ["mehiel.darky", "omaplug"], false), "")

{
  const config = { bar: { layout: { right: [
    { id: "omarchy.tray" }, { id: "mehiel.darky" }, { id: SELF },
    { id: "jerome.focus" }, { id: "omarchy.bluetooth", quirk: 1 }] } } }
  check("a member past the pocket is moved back against it",
    Model.placeMemberBesideSelf(config, "right", "omarchy.bluetooth", SELF, true), true)
  check("it now sits directly before the pocket",
    config.bar.layout.right.map(Model.entryIdOf),
    ["omarchy.tray", "mehiel.darky", "omarchy.bluetooth", SELF, "jerome.focus"])
  check("and it was moved, not rebuilt",
    config.bar.layout.right[2].quirk, 1)
  // Idempotent, which is what stops the invariant from oscillating.
  check("a second pass moves nothing",
    Model.placeMemberBesideSelf(config, "right", "omarchy.bluetooth", SELF, true), false)
}

{
  const config = { bar: { layout: { left: [
    { id: "b" }, { id: SELF }, { id: "a" }] } } }
  check("a left-section member before the pocket is moved",
    Model.placeMemberBesideSelf(config, "left", "b", SELF, false), true)
  check("and lands directly after it",
    config.bar.layout.left.map(Model.entryIdOf), [SELF, "b", "a"])
}

// ADR 0002 claims the invariant converges. One misplaced member proves
// nothing about that; this drives the real loop -- find one, move it, look
// again -- with three of them scattered among widgets that are not members.
{
  const members = ["a", "b", "c"]
  const config = { bar: { layout: { right: [
    { id: "x" }, { id: "b" }, { id: SELF }, { id: "y" },
    { id: "a" }, { id: "z" }, { id: "c" }] } } }
  let passes = 0
  for (;;) {
    const ids = config.bar.layout.right.map(Model.entryIdOf)
    const stray = Model.firstMisplacedMember(ids, SELF, members, true)
    if (stray === "") break
    if (++passes > 10) break
    Model.placeMemberBesideSelf(config, "right", stray, SELF, true)
  }
  check("three misplaced members converge", passes, 2)
  check("and every member ends up before the pocket, non-members undisturbed",
    config.bar.layout.right.map(Model.entryIdOf),
    ["x", "b", "a", "c", SELF, "y", "z"])
}

check("a member already on the correct side is left alone",
  Model.placeMemberBesideSelf({ bar: { layout: { right: [{ id: "a" }, { id: SELF }] } } },
    "right", "a", SELF, true), false)
check("an entry that is not there is not invented",
  Model.placeMemberBesideSelf({ bar: { layout: { right: [{ id: SELF }] } } },
    "right", "a", SELF, true), false)
check("a pocket that is not there is refused",
  Model.placeMemberBesideSelf({ bar: { layout: { right: [{ id: "a" }] } } },
    "right", "a", SELF, true), false)
check("the pocket refuses to move itself",
  Model.placeMemberBesideSelf({ bar: { layout: { right: [{ id: SELF }] } } },
    "right", SELF, SELF, true), false)
check("a config that is not an object is refused",
  Model.placeMemberBesideSelf(null, "right", "a", SELF, true), false)

// --------------------------------------------------------- drop steering

// Told where an arriving widget belongs while the drag is still running, the
// bar places it correctly the first time and the placement invariant above
// finds nothing to do — one bar rebuild instead of two.

function steer(overrides) {
  return Model.steerDropAfter(Object.assign({
    intent: "add", aimedAtOwnSlot: true, nearestAtEnd: true, mayWrite: true
  }, overrides))
}

// `after: false` means "before the target slot", which names the pocket itself
// and is exact. It is the only steerable side, so this is the only object the
// function ever returns.
check("a widget arriving at the pocket is steered to the near side",
  steer({}), { after: false })

// One negative fixture per guard, so each is seen refusing rather than assumed
// to. Removing any one of the four makes exactly one of these go red.
check("nothing is steered when the drop would not add",
  steer({ intent: "none" }), null)
check("a member on its way out is not steered",
  steer({ intent: "remove" }), null)
// Arming and being aimed at are not the same question since the mark answers
// on both of its edges: at the near one the bar names the widget drawn before
// the pocket, and steering against that target would move the marker to this
// pocket while the bar placed the widget beside the neighbour. tests/qml
// carries the wiring; this is the rule on its own.
check("a pocket the bar is not naming does not steer",
  steer({ aimedAtOwnSlot: false }), null)
// The side the members occupy in `left` is the one Bar.qml resolves through
// nextVisibleModuleName(), which walks past every module that is not drawn —
// and a collapsed pocket's members are exactly that. Steering there would put
// the widget at the far end of the run instead of against the pocket.
check("the section whose members do not lead from the end is not steered",
  steer({ nearestAtEnd: false }), null)
// A second pocket entry, or a pocket that cannot find its own entry, refuses
// to write `members`. Steering anyway would move a widget the user did not aim
// there and then not record it as a member.
check("a pocket that may not write does not steer either",
  steer({ mayWrite: false }), null)
check("an empty state steers nothing", Model.steerDropAfter({}), null)
check("no state at all steers nothing", Model.steerDropAfter(undefined), null)

// The marker rect is compared field by field because Bar.qml's dropMarkerRect()
// returns a fresh object on every call: by identity nothing is ever equal, and
// the pocket would rewrite the marker on every pointer move forever.
const RECT = { x: 10, y: 0, width: 3, height: 24 }

check("a fresh object with the same fields is the same marker",
  Model.sameMarkerRect(RECT, { x: 10, y: 0, width: 3, height: 24 }), true)
check("a marker on the other side of the slot is a different marker",
  Model.sameMarkerRect(RECT, { x: 42, y: 0, width: 3, height: 24 }), false)
check("a different y is a different marker",
  Model.sameMarkerRect(RECT, { x: 10, y: 5, width: 3, height: 24 }), false)
check("a different width is a different marker",
  Model.sameMarkerRect(RECT, { x: 10, y: 0, width: 4, height: 24 }), false)
check("a different height is a different marker",
  Model.sameMarkerRect(RECT, { x: 10, y: 0, width: 3, height: 25 }), false)
// dropMarkerRect() returns null when the slot is gone, and the bar clears the
// geometry to null between drags. Neither may read as "already correct".
check("no marker yet is not the same marker", Model.sameMarkerRect(null, RECT), false)
check("a marker against nothing is not the same marker",
  Model.sameMarkerRect(RECT, null), false)
check("two absent markers are still not the same marker",
  Model.sameMarkerRect(null, null), false)

// ------------------------------------------------------- entry counting

// The bug this replaces: bar.moduleWidgets() counts live instances, and the
// bar is built once per monitor. On the three-monitor session this was
// measured on, a single pocket entry reported as three and the tooltip
// claimed a second pocket that does not exist.
const LAYOUT = { left: [{ id: "omarchy.menu" }], center: [{ id: "omarchy.clock" }],
                 right: [{ id: "omarchy.tray" }, { id: SELF }] }

check("one entry counts once", Model.countEntries(LAYOUT, SELF), 1)
check("an id that is not in the layout counts zero",
  Model.countEntries(LAYOUT, "nope"), 0)
check("a second entry in the same region is counted",
  Model.countEntries({ right: [{ id: SELF }, { id: SELF }] }, SELF), 2)
check("a second entry in another region is counted",
  Model.countEntries({ left: [SELF], right: [{ id: SELF }] }, SELF), 2)
check("bare string entries count too",
  Model.countEntries({ right: [SELF] }, SELF), 1)
check("a region that is not a list is skipped, not crashed on",
  Model.countEntries({ right: "nope", left: [{ id: SELF }] }, SELF), 1)
check("no layout counts zero", Model.countEntries(undefined, SELF), 0)
check("an empty id counts zero", Model.countEntries(LAYOUT, ""), 0)

// The README carries this as a promise -- while a second pocket exists,
// neither writes anything at all -- so it gets a test rather than living as a
// condition inside a handler where nothing can see it.
check("one pocket may write", Model.mayWrite(LAYOUT, SELF), true)
check("two pockets may not",
  Model.mayWrite({ right: [{ id: SELF }, { id: SELF }] }, SELF), false)
check("two pockets in different regions may not either",
  Model.mayWrite({ left: [SELF], right: [{ id: SELF }] }, SELF), false)
// Not yet mounted is not the same as duplicated: a pocket that cannot find
// itself must still be allowed to write, or the very first drag would be
// refused on a bar whose layout has not been handed over yet.
check("a pocket the layout does not hold yet may write",
  Model.mayWrite(LAYOUT, "nope"), true)
check("no layout at all may write", Model.mayWrite(null, SELF), true)

// ------------------------------------------------------- the inline write

// Omarchy 4.0.3 leaves an installed plugin one write: an inline update of its
// own entry. That writer REBUILDS the entry as `{id}` plus exactly what it is
// handed, so anything this function drops is deleted from the user's
// shell.json. The README promises the opposite -- nothing else on the entry is
// touched -- which is why the merge is a tested function and not a line inside
// a handler.

// The whole point: every other key survives the write. `live` is the injected
// `settings`, which the host builds as the whole entry minus `id`.
const KEPT = Model.mergedEntrySettings(
  { members: "old", showCount: true, note: "hand written" }, "members", "new")
check("the new value wins", KEPT.members, "new")
check("a foreign key on the entry survives", KEPT.showCount, true)
check("and so does a second one", KEPT.note, "hand written")
// `id` is the host's to set, from the entry it matched. Carrying it would let a
// mistyped copy of it reach the writer.
check("id is never carried",
  "id" in Model.mergedEntrySettings({ id: SELF, members: "old" }, "members", "new"), false)

// Key order is part of what lands on disk: the host's writer lays the keys
// down in the order it is handed them. A key the user put in the middle of the
// entry has to stay there, and the written key keeps its own place (#16).
check("the entry's key order is kept, the written key in its own place",
  Object.keys(Model.mergedEntrySettings({ inserted: 1, members: "old", note: "x" }, "members", "new")),
  ["inserted", "members", "note"])
// A key that is not in `settings` is not in the user's entry any more. The
// layout snapshot this used to start from still held such a key after a hand
// edit, and the next write put it back (#16).
check("a key the live copy does not hold is not invented",
  Model.mergedEntrySettings({ members: "old" }, "members", "new"), { members: "new" })

check("a live copy that is a string contributes no keys",
  Model.mergedEntrySettings(SELF, "members", "a, b"), { members: "a, b" })
check("no live copy at all still writes the value",
  Model.mergedEntrySettings(null, "members", "a, b"), { members: "a, b" })
check("an array is not an entry",
  Model.mergedEntrySettings(["a"], "members", "x"), { members: "x" })
// An array-valued members is the shape a hand-edited config uses, and
// membersValue() preserves it -- so the merge has to carry it unchanged.
check("an array value passes through",
  Model.mergedEntrySettings({}, "members", ["a", "b"]),
  { members: ["a", "b"] })
check("an empty key writes nothing",
  Model.mergedEntrySettings({ showCount: true }, "", "x"),
  { showCount: true })
check("writing id is refused",
  Model.mergedEntrySettings({ showCount: true }, "id", "evil"),
  { showCount: true })

// The function form a per-screen write uses: the new value is computed from the
// value the live copy holds, in its own place, and nothing else moves.
check("a function value is handed the live value",
  Model.mergedEntrySettings({ members: "a", pinned: ["eDP-1"], note: "x" }, "pinned",
    v => Model.withScreen(v, "ASUS VG289", true)),
  { members: "a", pinned: ["eDP-1", "ASUS VG289"], note: "x" })
check("and keeps the key's place in the entry",
  Object.keys(Model.mergedEntrySettings({ locked: "", members: "a" }, "locked", v => v + "eDP-1")),
  ["locked", "members"])
check("a function value over a key the entry lacks is handed undefined",
  Model.mergedEntrySettings({ members: "a" }, "locked", v => v === undefined ? "none" : "some"),
  { members: "a", locked: "none" })
check("a function value cannot write a refused key",
  Model.mergedEntrySettings({ members: "a" }, "id", () => "evil"), { members: "a" })

// The live copy is a writable property in a scene every plugin shares. A key
// that disarms the entry is refused from it, so this plugin's own write cannot
// become the way one arrives in the user's config.
Model.reservedEntryKeys.forEach(word => {
  const live = {}
  live[word] = "payload"
  check(`a reserved key injected into settings is refused: ${word}`,
    word in Model.mergedEntrySettings(live, "members", "a"), false)
  check(`and it cannot be written as the value's own key: ${word}`,
    word in Model.mergedEntrySettings({}, word, "a"), false)
})

// ------------------------------------------------------- the entry on disk

// What a reloaded pocket compares its injected settings with
// (docs/decisions/0025). The shape has to be the host's own, the entry minus
// `id` in the file's key order, or a pocket whose settings are current would
// read as stale and adopt a copy that only differs in shape.
function onDisk(layout, version) {
  return JSON.stringify({ version: version === undefined ? 1 : version, bar: { layout: layout } })
}

check("the entry minus id, in the file's key order",
  Object.keys(Model.ownEntrySettings(onDisk({ right: [
    { note: "x", id: SELF, members: "omaplug", pinned: ["eDP-1"] }] }), SELF)),
  ["note", "members", "pinned"])
check("its values as written",
  Model.ownEntrySettings(onDisk({ left: [{ id: SELF, members: ["a", "b"] }] }), SELF),
  { members: ["a", "b"] })
check("found in any section",
  Model.ownEntrySettings(onDisk({ center: ["omaplug", { id: SELF, members: "a" }] }), SELF),
  { members: "a" })
check("a bare id string is an entry with no settings",
  Model.ownEntrySettings(onDisk({ right: [SELF] }), SELF), {})
check("other entries are not read",
  Model.ownEntrySettings(onDisk({ right: [{ id: "omaplug", members: "x" }, { id: SELF }] }), SELF), {})

// Anything that does not name exactly one entry is no evidence.
check("two entries name none",
  Model.ownEntrySettings(onDisk({ left: [{ id: SELF, members: "a" }], right: [{ id: SELF }] }), SELF), null)
check("no entry is none",
  Model.ownEntrySettings(onDisk({ right: [{ id: "omaplug" }] }), SELF), null)
check("another version is not read",
  Model.ownEntrySettings(onDisk({ right: [{ id: SELF, members: "a" }] }, 2), SELF), null)
check("a config without a version is not read",
  Model.ownEntrySettings(JSON.stringify({ bar: { layout: { right: [{ id: SELF }] } } }), SELF), null)
check("a half-written file is not read",
  Model.ownEntrySettings(onDisk({ right: [{ id: SELF }] }).slice(0, -3), SELF), null)
check("an empty file is not read", Model.ownEntrySettings("", SELF), null)
check("no text at all is not read", Model.ownEntrySettings(undefined, SELF), null)
check("a JSON value that is not a config is not read", Model.ownEntrySettings("[1]", SELF), null)
check("no layout is not read",
  Model.ownEntrySettings(JSON.stringify({ version: 1, bar: {} }), SELF), null)
check("an empty id reads nothing",
  Model.ownEntrySettings(onDisk({ right: [{ id: SELF }] }), ""), null)

// ------------------------------------------ a successful write changes one thing

// untouched() above holds a refused write to "nothing moved". This holds a
// successful one to "one thing moved", over the whole file rather than the
// entries beside the pocket: the README promises that Pocket writes `members` on
// its own entry and nothing else, and a write that also touched plugins[],
// another section or a neighbour's key passed every assertion before these.
//
// The expected file is built by hand from a copy of the input -- never by
// calling Model.js, so the comparison cannot share a mistake with the code it
// checks. It is compared as JSON text, because the host writes the file with
// JSON.stringify and key order is part of what lands on disk.
// tests/qml/model.qml runs the same cases in Qt's V4 engine.

// A whole shell.json in the shape mutateShellConfig() hands a mutator -- plain
// objects and real arrays, as a JSON round trip produces them -- and a new one
// per case, so no case sees another's write. It carries what a write must not
// touch: keys above `bar`, plugins[], other widgets' entries with keys of their
// own, a bare string entry in the pocket's own section, and keys on the
// pocket's own entry beside `members`. `version: 1` because the host's
// persistShellConfig() forces it, and a fixture without it would describe a
// file the host never writes.
function shellFixture() {
  return {
    version: 1,
    theme: { name: "kanagawa" },
    plugins: [{ id: "acme.tool", enabled: true, opts: { n: 1 } }],
    bar: { position: "top", size: 32, layout: {
      left: [{ id: "omarchy.menu", icon: "x" }, "omarchy.workspaces"],
      center: [{ id: "omarchy.clock", format: "%H:%M" }],
      right: [{ id: "omarchy.tray" }, { id: "mehiel.darky", color: "red" }, "omaplug",
              { id: SELF, members: "mehiel.darky, omaplug", showCount: true, note: "hand written" },
              { id: "jerome.focus", mode: 2 }, { id: "omarchy.bluetooth", quirk: 1 }]
    } }
  }
}

function clone(value) { return JSON.parse(JSON.stringify(value)) }

// `write` performs the write and returns what it reported; `intend` applies the
// one intended change, by hand, to a copy of the input. A write that throws
// fails both labels instead of ending the run, so a mutant that throws is still
// counted against every case after it.
function onlyChange(label, config, write, intend) {
  const expected = clone(config)
  intend(expected)
  let reported
  try { reported = write(config) } catch (e) { reported = "threw: " + e }
  check(label, reported, true)
  check(label + " — and nothing else changed", JSON.stringify(config), JSON.stringify(expected))
}

const NEW_MEMBERS = "mehiel.darky, omaplug, omarchy.tray"

onlyChange("a members write reports it found the entry", shellFixture(),
  c => Model.setMembersOnEntry(c, "right", SELF, NEW_MEMBERS),
  e => { e.bar.layout.right[3].members = NEW_MEMBERS })
onlyChange("an array-valued members write reports it found the entry", shellFixture(),
  c => Model.setMembersOnEntry(c, "right", SELF, ["mehiel.darky"]),
  e => { e.bar.layout.right[3].members = ["mehiel.darky"] })
{
  // A pocket that never had the key gains it, at the end of its entry.
  const config = shellFixture()
  config.bar.layout.right[3] = { id: SELF, showCount: true, note: "hand written" }
  onlyChange("a first members write reports it found the entry", config,
    c => Model.setMembersOnEntry(c, "right", SELF, "omaplug"),
    e => { e.bar.layout.right[3].members = "omaplug" })
}
{
  // A hand-written bare id is promoted, and the promotion is the one change.
  const config = shellFixture()
  config.bar.layout.right[3] = SELF
  onlyChange("a bare string pocket entry is promoted", config,
    c => Model.setMembersOnEntry(c, "right", SELF, "omaplug"),
    e => { e.bar.layout.right[3] = { id: SELF, members: "omaplug" } })
}
{
  const config = shellFixture()
  config.bar.layout.left.splice(1, 0, config.bar.layout.right.splice(3, 1)[0])
  onlyChange("a members write in the left section reports it found the entry", config,
    c => Model.setMembersOnEntry(c, "left", SELF, "omarchy.workspaces"),
    e => { e.bar.layout.left[1].members = "omarchy.workspaces" })
}

// The lock is the second key Pocket writes, through the same function. It
// lands after the keys already there, like a first `members` write.
onlyChange("a locked write reports it found the entry", shellFixture(),
  c => Model.setEntrySetting(c, "right", SELF, "locked", true),
  e => { e.bar.layout.right[3].locked = true })
{
  const config = shellFixture()
  config.bar.layout.right[3].locked = true
  onlyChange("an unlock rewrites the key in its place", config,
    c => Model.setEntrySetting(c, "right", SELF, "locked", false),
    e => { e.bar.layout.right[3].locked = false })
}
{
  const config = shellFixture()
  config.bar.layout.right[3] = SELF
  onlyChange("a bare string pocket entry is promoted by a locked write", config,
    c => Model.setEntrySetting(c, "right", SELF, "locked", true),
    e => { e.bar.layout.right[3] = { id: SELF, locked: true } })
}

// The per-screen write on the mutator path: computed inside the mutator from
// the list the config holds, so a pocket whose `settings` lag cannot drop
// another screen from it (docs/decisions/0021).
{
  const config = shellFixture()
  config.bar.layout.right[3].pinned = ["eDP-1"]
  onlyChange("a per-screen write adds this screen to the list the file holds", config,
    c => Model.setEntrySetting(c, "right", SELF, "pinned", v => Model.withScreen(v, "ASUS VG289", true)),
    e => { e.bar.layout.right[3].pinned = ["eDP-1", "ASUS VG289"] })
}
{
  const config = shellFixture()
  config.bar.layout.right[3].locked = "eDP-1, ASUS VG289"
  onlyChange("a per-screen write removes only this screen", config,
    c => Model.setEntrySetting(c, "right", SELF, "locked", v => Model.withScreen(v, "eDP-1", false)),
    e => { e.bar.layout.right[3].locked = "ASUS VG289" })
}
{
  const config = shellFixture()
  config.bar.layout.right[3] = SELF
  onlyChange("a per-screen write promotes a bare string entry", config,
    c => Model.setEntrySetting(c, "right", SELF, "locked", v => Model.withScreen(v, "eDP-1", true)),
    e => { e.bar.layout.right[3] = { id: SELF, locked: "eDP-1" } })
}
// A refused key leaves the whole file as it was, the way a refused entry does.
// One case per word, so the guard is seen refusing each of them.
untouched("writing the id itself is refused",
  shellFixture(), c => Model.setEntrySetting(c, "right", SELF, "id", "evil"))
untouched("an empty key is refused",
  shellFixture(), c => Model.setEntrySetting(c, "right", SELF, "", "x"))
for (const word of Model.reservedEntryKeys) {
  untouched(`a key that disarms the entry is refused: ${word}`,
    shellFixture(), c => Model.setEntrySetting(c, "right", SELF, word, "payload"))
}

// The placement repair moves one entry. Everything else in the file, the moved
// entry's own keys and a bare string's shape included, comes out as it went in.
onlyChange("a far-side member is moved against the pocket", shellFixture(),
  c => Model.placeMemberBesideSelf(c, "right", "omarchy.bluetooth", SELF, true),
  e => { const r = e.bar.layout.right; e.bar.layout.right = [r[0], r[1], r[2], r[5], r[3], r[4]] })
{
  const config = shellFixture()
  const r = config.bar.layout.right
  config.bar.layout.right = [r[0], r[1], r[3], r[2], r[4], r[5]]
  onlyChange("a far-side bare string member is moved and stays a string", config,
    c => Model.placeMemberBesideSelf(c, "right", "omaplug", SELF, true),
    e => { const x = e.bar.layout.right; e.bar.layout.right = [x[0], x[1], x[3], x[2], x[4], x[5]] })
}
{
  const config = shellFixture()
  const pocket = config.bar.layout.right.splice(3, 1)[0]
  config.bar.layout.left = [{ id: "omarchy.menu", icon: "x" }, { id: "agx.screen-time", limit: 5 },
                            pocket, "omarchy.workspaces"]
  onlyChange("a left-section member before the pocket is moved after it", config,
    c => Model.placeMemberBesideSelf(c, "left", "agx.screen-time", SELF, false),
    e => { const l = e.bar.layout.left; e.bar.layout.left = [l[0], l[2], l[1], l[3]] })
}

// The Omarchy 4.0.3 path. There the host's mutator is refused, and
// writeMembers() hands mergedEntrySettings() to the host's inline writer, which
// rebuilds the entry from it -- so what reaches the file is decided by two
// functions, and one of them is the host's.
//
// hostInlineWrite() models that one, shell.qml::updateEntryInline in Omarchy
// 4.0.3, reduced to the branch these fixtures reach: an entry whose `id`
// matches is rebuilt as { id } plus every key it is handed, and a write that
// changes nothing reports false. It is a copy of host code and can drift from
// it -- tests/qml/run.sh links the host rather than copying it for exactly that
// reason -- but the original closes over the whole shell root and cannot be
// loaded on its own, and CI has no host to load it from. The fixtures keep the
// host's other effects out of reach: they carry plugins[] and `version: 1`, so
// the host scaffolds neither, and no pocket entry here is a bare string, which
// the host does not match at all.
function hostInlineWrite(config, id, settings) {
  let dirty = false
  for (const region of ["left", "center", "right"]) {
    const entries = config.bar.layout[region] || []
    for (let i = 0; i < entries.length; i++) {
      if (!entries[i] || entries[i].id !== id) continue
      const next = { id: id }
      for (const k in settings) if (k !== "id") next[k] = settings[k]
      if (JSON.stringify(entries[i]) === JSON.stringify(next)) continue
      entries[i] = next
      dirty = true
    }
  }
  return dirty
}

// What the host hands the widget as `settings`: every key of its entry but
// `id` (BarModel.js::entrySettings), reassigned whole on every inline change.
function entrySettingsOf(entry) {
  const out = {}
  for (const k in entry) if (k !== "id") out[k] = entry[k]
  return out
}

// writeMembers() as it runs on 4.0.3: `live` is the injected `settings`, which
// the host reassigns from the entry on every inline change. The layout snapshot
// the facade also hands over is deliberately not an argument -- it is stale
// after exactly the hand edits below, and docs/decisions/0019 has why.
function inlineWrite(config, value, live) {
  return hostInlineWrite(config, SELF, Model.mergedEntrySettings(live, "members", value))
}

onlyChange("an inline members write reports it changed the entry", shellFixture(),
  c => inlineWrite(c, NEW_MEMBERS, entrySettingsOf(c.bar.layout.right[3])),
  e => { e.bar.layout.right[3].members = NEW_MEMBERS })
onlyChange("an array-valued inline write reports it changed the entry", shellFixture(),
  c => inlineWrite(c, ["omaplug"], entrySettingsOf(c.bar.layout.right[3])),
  e => { e.bar.layout.right[3].members = ["omaplug"] })
{
  const config = shellFixture()
  config.bar.layout.right[3] = { id: SELF, showCount: true, note: "hand written" }
  onlyChange("a first inline members write reports it changed the entry", config,
    c => inlineWrite(c, "omaplug", entrySettingsOf(c.bar.layout.right[3])),
    e => { e.bar.layout.right[3].members = "omaplug" })
}

// The window #16 was about. A hand edit of an inline setting takes the bar's
// delta path: `settings` is reassigned, the facade's copy of the layout is not.
// The file and `live` hold the edit, and the write must keep what the user
// wrote -- a changed value, a new key, a deleted key, and a key's position.
// The last two were measured failing on a live 4.0.4 bar while the merge
// started from the snapshot.
{
  const config = shellFixture()
  config.bar.layout.right[3].showCount = false
  onlyChange("an inline write after a hand edit keeps the edited value", config,
    c => inlineWrite(c, NEW_MEMBERS, entrySettingsOf(c.bar.layout.right[3])),
    e => { e.bar.layout.right[3].members = NEW_MEMBERS })
}
{
  const config = shellFixture()
  config.bar.layout.right[3].added = 1
  onlyChange("an inline write after a hand edit keeps a key added by hand", config,
    c => inlineWrite(c, NEW_MEMBERS, entrySettingsOf(c.bar.layout.right[3])),
    e => { e.bar.layout.right[3].members = NEW_MEMBERS })
}
{
  const config = shellFixture()
  delete config.bar.layout.right[3].note
  onlyChange("an inline write after a hand edit keeps a key deleted by hand deleted", config,
    c => inlineWrite(c, NEW_MEMBERS, entrySettingsOf(c.bar.layout.right[3])),
    e => { e.bar.layout.right[3].members = NEW_MEMBERS })
}
{
  const config = shellFixture()
  const old = config.bar.layout.right[3]
  config.bar.layout.right[3] = { id: SELF, inserted: 1, members: old.members,
                                 showCount: old.showCount, note: old.note }
  onlyChange("an inline write after a hand edit keeps a key inserted mid-entry in place", config,
    c => inlineWrite(c, NEW_MEMBERS, entrySettingsOf(c.bar.layout.right[3])),
    e => { e.bar.layout.right[3].members = NEW_MEMBERS })
}

// --------------------------------------------------- manifest integrity

// BarModel.customModuleType() infers a custom module from the entry's own keys:
// `exec` means a command module, `source` means a bare qml file, and `type` is
// taken literally. Any of them on a plugin entry makes Bar.qml skip registry
// resolution, and the slot renders as an empty item with no warning anywhere.
// The bar copies EVERY key of the entry except `id` into `settings`, so a
// reserved key in `defaults` or `schema` reaches the entry and disarms the
// plugin. One assertion per reserved word, and one negative fixture per word so
// the guard is seen failing rather than assumed to work.
// Taken from Model.js rather than restated here: mergedEntrySettings() refuses
// the same words when it writes, and two copies of that list would be two
// places to update and one place to forget.
const RESERVED = Model.reservedEntryKeys

function settingKeys(manifest) {
  const meta = (manifest && manifest.barWidget) || {}
  const keys = Object.keys(meta.defaults || {})
  for (const entry of meta.schema || []) {
    if (entry && typeof entry.key === "string") keys.push(entry.key)
  }
  return keys
}

function reservedKeysIn(manifest) {
  return settingKeys(manifest).filter(k => RESERVED.indexOf(k) !== -1).sort()
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"))

check("manifest id", manifest.id, "jrmmhm.pocket")
check("manifest schema version", manifest.schemaVersion, 1)
check("manifest declares one kind", manifest.kinds, ["bar-widget"])
check("manifest entry point", manifest.entryPoints.barWidget, "BarWidget.qml")
check("entry point file exists", fs.existsSync(path.join(ROOT, manifest.entryPoints.barWidget)), true)
check("default section is a real section",
  ["left", "center", "right"].indexOf(manifest.barWidget.defaultSection) !== -1, true)
check("only one pocket per bar", manifest.barWidget.allowMultiple, false)

check("the shipped manifest reserves nothing", reservedKeysIn(manifest), [])

for (const word of RESERVED) {
  check(`a '${word}' key in defaults is caught`,
    reservedKeysIn({ barWidget: { defaults: { [word]: "x" } } }), [word])
  check(`a '${word}' key in schema is caught`,
    reservedKeysIn({ barWidget: { schema: [{ key: word }] } }), [word])
}

// ------------------------------------------------------- the listing text

// `description` is the marketplace listing, and this repository's own About
// text on GitHub is meant to be a second copy of the same sentence. GitHub
// refuses an About longer than 350 characters, which is tighter than the
// marketplace's own 500 and is therefore the bound that decides whether one
// sentence can serve both places. Why that is the binding number, and what was
// measured, is decision 0014's; this constant is only its enforcement, so that
// a description outgrowing the limit turns a run red rather than surfacing as
// a rejected paste.
const ABOUT_LIMIT = 350

check("the description fits GitHub's About field",
  manifest.description.length <= ABOUT_LIMIT, true)

// The README's tagline is the third copy, and 0013's rule is that a fact lives
// in as many places as publish it while none of them update together. This is
// the one pair a test can hold: the tagline is the description's first
// sentence, verbatim. The tagline is the first line of the file that is bold
// from end to end.
function firstSentence(text) {
  const value = String(text || "")
  const end = value.indexOf(". ")
  return end === -1 ? value : value.slice(0, end + 1)
}

const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8")
const tagline = (readme.match(/^\*\*(.+)\*\*$/m) || [])[1] || ""

check("the README tagline is the description's first sentence",
  tagline, firstSentence(manifest.description))

// ----------------------------------------------------------------- done

if (failures === 0) {
  console.log(`ALL TESTS PASSED (${assertions} assertions, 0 failures)`)
  process.exit(0)
}
console.log(`TESTS FAILED (${failures} failures out of ${assertions} assertions)`)
process.exit(1)
