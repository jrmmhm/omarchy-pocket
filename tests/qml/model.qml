import QtQuick
import "plugin/Model.js" as Model

// The tooltip text boundary, re-asserted in the engine it actually runs in.
//
// `tests/model-test.js` covers what the escaping does; this covers where it
// does it. Model.js is written for two engines — node's V8 and Qt's V4 — and
// the boundary is the one function in it whose correctness rests on engine
// details rather than on arithmetic: charCodeAt over a string the host handed
// in, Number.toString(16), and the difference between a JS string and the
// sequence type QML delivers for an array-valued setting. node cannot show any
// of that, which is the same bargain steer.qml already makes for the drop
// steering.
//
// Deliberately not a rebuilt copy of Bar.qml's tooltip `Text`. Asserting that
// AutoText and PlainText render identically is green on the unfixed commit —
// the heuristic stops at the first line break and describe() always writes a
// literal first line — so such a test would assert a property that was already
// true and catch nothing. What is worth running here is the code that changed.
//
// Run through tests/qml/run.sh, which builds the import tree this needs.
QtObject {
  id: harness

  property int failures: 0

  function check(label, actual, expected) {
    if (actual === expected) return
    harness.failures++
    console.warn("FAIL: " + label + "\n  expected: " + expected + "\n  actual:   " + actual)
  }

  // Lists compare by value, not by identity. Every ordering fixture below
  // answers with a fresh array, so `===` would fail all of them alike and prove
  // nothing about any of them.
  function checkList(label, actual, expected) {
    harness.check(label, JSON.stringify(actual), JSON.stringify(expected))
  }

  function from(code) { return String.fromCharCode(code) }

  // ------------------------------------------------- one write, one change
  //
  // Helpers for runWriteCases(). tests/model-test.js owns the reasoning behind
  // each of them and runs the same cases in node.

  readonly property string selfId: "jrmmhm.pocket"

  // Built fresh per case by a function rather than declared as a property: the
  // mutator path is handed a JSON round trip, which is plain JS, and a declared
  // property would hand every case the same object.
  function shellFixture() {
    return {
      version: 1,
      theme: { name: "kanagawa" },
      plugins: [{ id: "acme.tool", enabled: true, opts: { n: 1 } }],
      bar: { position: "top", size: 32, layout: {
        left: [{ id: "omarchy.menu", icon: "x" }, "omarchy.workspaces"],
        center: [{ id: "omarchy.clock", format: "%H:%M" }],
        right: [{ id: "omarchy.tray" }, { id: "mehiel.darky", color: "red" }, "omaplug",
                { id: harness.selfId, members: "mehiel.darky, omaplug", showCount: true,
                  note: "hand written" },
                { id: "jerome.focus", mode: 2 }, { id: "omarchy.bluetooth", quirk: 1 }]
      } }
    }
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)) }

  function onlyChange(label, config, write, intend) {
    var expected = harness.clone(config)
    intend(expected)
    var reported
    try { reported = write(config) } catch (e) { reported = "threw: " + e }
    harness.check(label, reported, true)
    harness.check(label + " — and nothing else changed",
                  JSON.stringify(config), JSON.stringify(expected))
  }

  // The host's inline writer, modelled. tests/model-test.js says what it covers
  // and why it is a copy.
  function hostInlineWrite(config, id, settings) {
    var dirty = false
    var regions = ["left", "center", "right"]
    for (var r = 0; r < regions.length; r++) {
      var entries = config.bar.layout[regions[r]] || []
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i] || entries[i].id !== id) continue
        var next = { id: id }
        for (var k in settings) if (k !== "id") next[k] = settings[k]
        if (JSON.stringify(entries[i]) === JSON.stringify(next)) continue
        entries[i] = next
        dirty = true
      }
    }
    return dirty
  }

  function entrySettingsOf(entry) {
    var out = {}
    for (var k in entry) if (k !== "id") out[k] = entry[k]
    return out
  }

  function inlineWrite(config, value, live) {
    return harness.hostInlineWrite(config, harness.selfId,
                                   Model.mergedEntrySettings(live, "members", value))
  }

  function runWriteCases() {
    var self = harness.selfId
    var value = "mehiel.darky, omaplug, omarchy.tray"
    var config

    harness.onlyChange("V4 a members write reports it found the entry", harness.shellFixture(),
      function (c) { return Model.setMembersOnEntry(c, "right", self, value) },
      function (e) { e.bar.layout.right[3].members = value })
    harness.onlyChange("V4 an array-valued members write reports it found the entry",
      harness.shellFixture(),
      function (c) { return Model.setMembersOnEntry(c, "right", self, ["mehiel.darky"]) },
      function (e) { e.bar.layout.right[3].members = ["mehiel.darky"] })

    config = harness.shellFixture()
    config.bar.layout.right[3] = { id: self, showCount: true, note: "hand written" }
    harness.onlyChange("V4 a first members write reports it found the entry", config,
      function (c) { return Model.setMembersOnEntry(c, "right", self, "omaplug") },
      function (e) { e.bar.layout.right[3].members = "omaplug" })

    config = harness.shellFixture()
    config.bar.layout.right[3] = self
    harness.onlyChange("V4 a bare string pocket entry is promoted", config,
      function (c) { return Model.setMembersOnEntry(c, "right", self, "omaplug") },
      function (e) { e.bar.layout.right[3] = { id: self, members: "omaplug" } })

    config = harness.shellFixture()
    config.bar.layout.left.splice(1, 0, config.bar.layout.right.splice(3, 1)[0])
    harness.onlyChange("V4 a members write in the left section reports it found the entry",
      config,
      function (c) { return Model.setMembersOnEntry(c, "left", self, "omarchy.workspaces") },
      function (e) { e.bar.layout.left[1].members = "omarchy.workspaces" })

    harness.onlyChange("V4 a locked write reports it found the entry", harness.shellFixture(),
      function (c) { return Model.setEntrySetting(c, "right", self, "locked", true) },
      function (e) { e.bar.layout.right[3].locked = true })

    config = harness.shellFixture()
    config.bar.layout.right[3].locked = true
    harness.onlyChange("V4 an unlock rewrites the key in its place", config,
      function (c) { return Model.setEntrySetting(c, "right", self, "locked", false) },
      function (e) { e.bar.layout.right[3].locked = false })

    config = harness.shellFixture()
    config.bar.layout.right[3] = self
    harness.onlyChange("V4 a bare string pocket entry is promoted by a locked write", config,
      function (c) { return Model.setEntrySetting(c, "right", self, "locked", true) },
      function (e) { e.bar.layout.right[3] = { id: self, locked: true } })

    config = harness.shellFixture()
    config.bar.layout.right[3].pinned = ["eDP-1"]
    harness.onlyChange("V4 a per-screen write adds this screen to the list the file holds", config,
      function (c) {
        return Model.setEntrySetting(c, "right", self, "pinned",
          function (v) { return Model.withScreen(v, "ASUS VG289", true) })
      },
      function (e) { e.bar.layout.right[3].pinned = ["eDP-1", "ASUS VG289"] })

    config = harness.shellFixture()
    config.bar.layout.right[3].locked = "eDP-1, ASUS VG289"
    harness.onlyChange("V4 a per-screen write removes only this screen", config,
      function (c) {
        return Model.setEntrySetting(c, "right", self, "locked",
          function (v) { return Model.withScreen(v, "eDP-1", false) })
      },
      function (e) { e.bar.layout.right[3].locked = "ASUS VG289" })

    config = harness.shellFixture()
    config.bar.layout.right[3] = self
    harness.onlyChange("V4 a per-screen write promotes a bare string entry", config,
      function (c) {
        return Model.setEntrySetting(c, "right", self, "locked",
          function (v) { return Model.withScreen(v, "eDP-1", true) })
      },
      function (e) { e.bar.layout.right[3] = { id: self, locked: "eDP-1" } })

    var refused = ["id", ""].concat(Model.RESERVED_ENTRY_KEYS)
    for (var w = 0; w < refused.length; w++) {
      config = harness.shellFixture()
      var before = JSON.stringify(config)
      harness.check("V4 a refused key reports false: '" + refused[w] + "'",
                    Model.setEntrySetting(config, "right", self, refused[w], "payload"), false)
      harness.check("V4 a refused key leaves the file alone: '" + refused[w] + "'",
                    JSON.stringify(config), before)
    }

    harness.onlyChange("V4 a far-side member is moved against the pocket", harness.shellFixture(),
      function (c) { return Model.placeMemberBesideSelf(c, "right", "omarchy.bluetooth", self, true) },
      function (e) {
        var r = e.bar.layout.right
        e.bar.layout.right = [r[0], r[1], r[2], r[5], r[3], r[4]]
      })

    config = harness.shellFixture()
    var r = config.bar.layout.right
    config.bar.layout.right = [r[0], r[1], r[3], r[2], r[4], r[5]]
    harness.onlyChange("V4 a far-side bare string member is moved and stays a string", config,
      function (c) { return Model.placeMemberBesideSelf(c, "right", "omaplug", self, true) },
      function (e) {
        var x = e.bar.layout.right
        e.bar.layout.right = [x[0], x[1], x[3], x[2], x[4], x[5]]
      })

    config = harness.shellFixture()
    var pocket = config.bar.layout.right.splice(3, 1)[0]
    config.bar.layout.left = [{ id: "omarchy.menu", icon: "x" }, { id: "agx.screen-time", limit: 5 },
                              pocket, "omarchy.workspaces"]
    harness.onlyChange("V4 a left-section member before the pocket is moved after it", config,
      function (c) { return Model.placeMemberBesideSelf(c, "left", "agx.screen-time", self, false) },
      function (e) {
        var l = e.bar.layout.left
        e.bar.layout.left = [l[0], l[2], l[1], l[3]]
      })

    // The cases after the first three are the hand edits #16 was about; the
    // last two failed in this engine while the merge started from the snapshot.
    function liveOf(c) { return harness.entrySettingsOf(c.bar.layout.right[3]) }

    harness.onlyChange("V4 an inline members write reports it changed the entry",
      harness.shellFixture(),
      function (c) { return harness.inlineWrite(c, value, liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = value })
    harness.onlyChange("V4 an array-valued inline write reports it changed the entry",
      harness.shellFixture(),
      function (c) { return harness.inlineWrite(c, ["omaplug"], liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = ["omaplug"] })

    config = harness.shellFixture()
    config.bar.layout.right[3] = { id: self, showCount: true, note: "hand written" }
    harness.onlyChange("V4 a first inline members write reports it changed the entry", config,
      function (c) { return harness.inlineWrite(c, "omaplug", liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = "omaplug" })

    config = harness.shellFixture()
    config.bar.layout.right[3].showCount = false
    harness.onlyChange("V4 an inline write after a hand edit keeps the edited value", config,
      function (c) { return harness.inlineWrite(c, value, liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = value })

    config = harness.shellFixture()
    config.bar.layout.right[3].added = 1
    harness.onlyChange("V4 an inline write after a hand edit keeps a key added by hand", config,
      function (c) { return harness.inlineWrite(c, value, liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = value })

    config = harness.shellFixture()
    delete config.bar.layout.right[3].note
    harness.onlyChange("V4 an inline write after a hand edit keeps a key deleted by hand deleted",
      config,
      function (c) { return harness.inlineWrite(c, value, liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = value })

    config = harness.shellFixture()
    var old = config.bar.layout.right[3]
    config.bar.layout.right[3] = { id: self, inserted: 1, members: old.members,
                                   showCount: old.showCount, note: old.note }
    harness.onlyChange("V4 an inline write after a hand edit keeps a key inserted mid-entry in place",
      config,
      function (c) { return harness.inlineWrite(c, value, liveOf(c)) },
      function (e) { e.bar.layout.right[3].members = value })
  }

  function longestLine(rejected) {
    var lines = Model.describe({ members: [], rejected: rejected }).split("\n")
    var longest = 0
    for (var i = 0; i < lines.length; i++) longest = Math.max(longest, lines[i].length)
    return longest
  }

  // Driven from a timer for the same reason steer.qml is: Qt.exit() does
  // nothing until the event loop runs, and from Component.onCompleted the
  // process hangs until the runner's timeout kills it — which looks like a pass,
  // because the assertions have already printed by then.
  property Timer starter: Timer {
    interval: 0
    running: true
    onTriggered: harness.runCase()
  }

  function runCase() {
    check("V4 escapes less-than", Model.tooltipSafe("a<b"), "a\\u003cb")
    check("V4 escapes greater-than", Model.tooltipSafe("a>b"), "a\\u003eb")
    check("V4 escapes ampersand", Model.tooltipSafe("a&b"), "a\\u0026b")
    check("V4 escapes backslash", Model.tooltipSafe("a" + harness.from(0x5c) + "b"), "a\\u005cb")
    check("V4 escapes a line break", Model.tooltipSafe("a" + harness.from(0x0a) + "b"), "a\\u000ab")
    check("V4 escapes a line separator", Model.tooltipSafe("a" + harness.from(0x2028) + "b"), "a\\u2028b")
    check("V4 escapes a right-to-left override", Model.tooltipSafe("a" + harness.from(0x202e) + "b"), "a\\u202eb")

    // The counterpart. An id the allowlist would have accepted has to come
    // through untouched, or the line stops naming what the user has to fix.
    check("V4 leaves an accepted id alone", Model.tooltipSafe("omarchy.audio"), "omarchy.audio")
    check("V4 leaves a rejected id with nothing to escape alone",
          Model.tooltipSafe("../evil"), "../evil")

    // The shape the bar actually delivers. A `members` array parsed out of
    // shell.json arrives in QML as a sequence type, which indexes and reports
    // `length` like an array while failing Array.isArray() — the reason
    // toList() duck-types instead. The boundary is downstream of that and must
    // survive the same value.
    var raw = harness.hostileSetting
    var rejected = Model.rejectedMembers(raw, "jrmmhm.pocket")
    check("V4 rejects both hostile entries", rejected.length, 2)

    var tooltip = Model.describe({ members: ["omarchy.audio"], rejected: rejected })
    check("V4 lets no markup character through", /[<>&]/.test(tooltip), false)
    // Three of Pocket's own: the first line, the click hints, the rejected ids.
    check("V4 lets a value forge no line", tooltip.split("\n").length, 3)

    // The click hints, in the engine the bar runs.
    // tests/model-test.js owns the reasoning per case.
    check("V4 explains both clicks",
          Model.describe({ members: ["a", "b"] }),
          "Pocket · 2 widgets\nLMB pin · RMB lock")
    check("V4 describes a locked pocket",
          Model.describe({ members: ["a", "b"], locked: true }),
          "Pocket locked · 2 widgets\nLMB pin · RMB unlock")
    check("V4 lets the pin win the first line and keeps the unlock",
          Model.describe({ members: ["a"], expanded: true, pinned: true, locked: true }),
          "Pocket pinned open\nLMB unpin · RMB unlock")
    check("V4 leaves the right click out where Pocket may not write",
          Model.describe({ members: ["a"], lockable: false }),
          "Pocket · 1 widget\nLMB pin")
    check("V4 leaves out the unlock of a hand-set lock where Pocket may not write",
          Model.describe({ members: ["a"], locked: true, lockable: false }),
          "Pocket locked · 1 widget\nLMB pin")
    check("V4 keeps the hints ahead of every problem line",
          Model.describe({ members: ["a", "b"], missing: ["b"] }).split("\n").slice(1, 3).join("|"),
          "LMB pin · RMB lock|Not on this bar: b")
    check("V4 says a locked pocket of one is singular",
          Model.describe({ members: ["a"], locked: true }).split("\n")[0],
          "Pocket locked · 1 widget")
    check("V4 offers no clicks on an empty pocket",
          Model.describe({ members: [] }),
          "Pocket is empty — drag a widget onto it, or set `members` on its bar entry")
    check("V4 offers no clicks on an unusable pocket",
          Model.describe({ members: ["a"], missing: ["a"] }),
          "Pocket holding nothing — none of the widgets it names can be used\nNot on this bar: a")
    check("V4 still offers the unlock on a locked unusable pocket",
          Model.describe({ members: ["a"], missing: ["a"], locked: true }).split("\n")[1],
          "LMB pin · RMB unlock")
    check("V4 still offers the release on a pinned empty pocket",
          Model.describe({ members: [], pinned: true }).split("\n")[1],
          "LMB unpin · RMB lock")
    check("V4 offers no clicks without a known screen",
          Model.describe({ members: ["a"], surfaceUnknown: true, locked: true }),
          "Pocket cannot tell which screen it is on — it is hiding nothing")

    // Per-screen state, in the engine the bar runs. tests/model-test.js owns
    // the reasoning per case; the lists here arrive as the sequence type a
    // setting delivers, declared below.
    check("V4 names a laptop panel by its connector",
          Model.screenKey({ name: "eDP-1", model: "0x9EA9", serialNumber: "" }), "eDP-1")
    check("V4 names an external screen by its model",
          Model.screenKey({ name: "HDMI-A-1", model: "ASUS VG289", serialNumber: "" }), "ASUS VG289")
    check("V4 adds a serial where there is one",
          Model.screenKey({ name: "DP-2", model: "VS248", serialNumber: "J5LMQS157979" }),
          "VS248 J5LMQS157979")
    check("V4 falls back to the connector without a model",
          Model.screenKey({ name: "DP-1", model: "" }), "DP-1")
    check("V4 drops commas from a model", Model.screenKey({ name: "DP-1", model: "Acme, Inc" }),
          "Acme Inc")
    check("V4 reads missing fields as empty",
          Model.screenKey({ name: "HDMI-A-1", model: undefined, serialNumber: null }), "HDMI-A-1")
    check("V4 has no key without a screen", Model.screenKey(null), "")
    check("V4 has no key without a name", Model.screenKey({ model: "X" }), "")
    check("V4 keeps the last name over a blank answer", Model.screenKeyAfter("ASUS VG289", ""),
          "ASUS VG289")
    check("V4 lets a new name replace the last", Model.screenKeyAfter("eDP-1", "ASUS VG289"),
          "ASUS VG289")
    check("V4 takes the first name", Model.screenKeyAfter("", "eDP-1"), "eDP-1")
    check("V4 has no name from nothing", Model.screenKeyAfter(undefined, null), "")
    checkList("V4 splits a comma string on commas only",
              Model.screenList("eDP-1, ASUS VG289"), ["eDP-1", "ASUS VG289"])
    checkList("V4 reads the sequence type a setting delivers",
              Model.screenList(harness.screensSetting), ["eDP-1", "ASUS VG289"])
    checkList("V4 reads an array-like value like an array",
              Model.screenList({ length: 2, 0: "eDP-1", 1: "ASUS VG289" }), ["eDP-1", "ASUS VG289"])
    checkList("V4 reads the legacy boolean as no screen", Model.screenList(true), [])
    check("V4 finds a listed screen in the sequence type",
          Model.onScreen(harness.screensSetting, "ASUS VG289"), true)
    check("V4 does not find a never-seen screen",
          Model.onScreen(harness.screensSetting, "DELL U2720Q"), false)
    check("V4 never finds the empty key", Model.onScreen(harness.screensSetting, ""), false)
    checkList("V4 switches a screen off in the sequence type and keeps an array",
              Model.withScreen(harness.screensSetting, "eDP-1", false), ["ASUS VG289"])
    checkList("V4 switches a screen on once",
              Model.withScreen(harness.screensSetting, "eDP-1", true), ["ASUS VG289", "eDP-1"])
    check("V4 keeps a comma string a comma string",
          Model.withScreen("eDP-1", "ASUS VG289", true), "eDP-1, ASUS VG289")
    check("V4 replaces the legacy boolean with this screen",
          Model.withScreen(true, "eDP-1", true), "eDP-1")
    checkList("V4 hands a function value the live value",
              Model.mergedEntrySettings({ members: "a", pinned: harness.screensSetting }, "pinned",
                function (v) { return Model.withScreen(v, "eDP-1", false) }),
              { members: "a", pinned: ["ASUS VG289"] })

    // Bounded on the other axis too, which the per-value cap does not cover.
    // Twice, because the harmless flood and the hostile one reach the caps by
    // different routes, and the hostile one is the shape that was measured
    // escaping past a cap applied too early. docs/decisions/0011 has the
    // numbers.
    var harmless = []
    var hostile = []
    var wide = ""
    for (var w = 0; w < 160; w++) wide += "<"
    for (var i = 0; i < 4000; i++) { harmless.push("!"); hostile.push(wide) }
    check("V4 keeps a harmless flood bounded", harness.longestLine(harmless) < 200, true)
    check("V4 keeps a hostile flood bounded", harness.longestLine(hostile) < 200, true)

    // ------------------------------------------------- membership and order
    //
    // These are not a second copy of tests/model-test.js for symmetry's sake.
    // The defect they cover reached the comparator with a NaN, and what a sort
    // does with a NaN comparator is the engine's own business: V8 leaves the
    // order alone, V4 does not. Two of the assertions below were GREEN in node
    // against the unfixed code — measured, not supposed — so node could only
    // ever have said the fix was unnecessary. This file is where they mean
    // something.
    checkList("V4 holds a member whose id is a prototype name",
              Model.parseMembers(["toString", "omaplug"], "jrmmhm.pocket"),
              ["toString", "omaplug"])
    checkList("V4 does not report it as a rejection instead",
              Model.rejectedMembers(["toString", "omaplug"], "jrmmhm.pocket"), [])
    checkList("V4 still collapses a real duplicate",
              Model.parseMembers(["toString", "toString", "omaplug"], "jrmmhm.pocket"),
              ["toString", "omaplug"])

    var namedLayout = ["b", "toString", "a"]
    checkList("V4 ranks a layout id that is a prototype name",
              Model.orderMembers(["a", "toString", "b"], namedLayout), namedLayout)
    check("V4 agrees the result is in layout order",
          Model.membersInLayoutOrder(Model.orderMembers(["a", "toString", "b"], namedLayout),
                                     namedLayout), true)

    // The fixture that had no fixpoint. Ordering alternated between two wrong
    // orders for ever while membersInLayoutOrder() answered false, and every
    // pass of that is one repairMemberOrder() write into the user's shell.json.
    // The last two lines are the ones that say the writing stops.
    var cycleLayout = ["c", "b", "valueOf", "toString", "a"]
    var cycleList = ["a", "toString", "valueOf", "b", "c"]
    checkList("V4 lands the cycling fixture in layout order",
              Model.orderMembers(cycleList, cycleLayout), cycleLayout)
    checkList("V4 orders the result again to the same thing",
              Model.orderMembers(Model.orderMembers(cycleList, cycleLayout), cycleLayout),
              cycleLayout)
    check("V4 gives the repair a fixpoint to stop at",
          Model.membersInLayoutOrder(Model.orderMembers(cycleList, cycleLayout), cycleLayout), true)

    checkList("V4 collects an unknown id at the end, __proto__ included",
              Model.orderMembers(["__proto__", "a", "b"], ["b", "a"]), ["b", "a", "__proto__"])
    checkList("V4 leaves ordinary ids in layout order",
              Model.orderMembers(["omarchy.tailscale", "mehiel.darky", "omaplug"],
                                 ["omarchy.tray", "mehiel.darky", "omaplug", "omarchy.tailscale"]),
              ["mehiel.darky", "omaplug", "omarchy.tailscale"])

    // The sequence type again, this time on the entry shapes toList() cannot
    // read. A hand-written array is exactly where these come from.
    checkList("V4 names the entries it cannot read",
              Model.unreadableEntries(harness.unreadableSetting), [1, 2, 3])
    check("V4 says so in the tooltip",
          Model.describe({ members: [],
                           unreadable: Model.unreadableEntries(harness.unreadableSetting) })
            .indexOf("Not a member entry: 1, 2, 3") !== -1, true)

    // ------------------------------------------------------------- the run
    //
    // The narrowing that lets a member on the wrong side of the mark be dragged
    // out lives on a layout the HOST hands over, and that is a sequence type
    // rather than an array — the same difference toList() duck-types around.
    // gapTouchesMember() now indexes that value at `at` and `at - 1`, and one
    // of those two is deliberately out of range whenever the gap is at either
    // end of the section. node answers `undefined` there and falls through
    // harmlessly; a sequence type is not obliged to, and this is the engine
    // where that shows. See docs/decisions/0016.
    var runLayout = harness.splitLayout
    var runMembers = harness.splitMembers
    check("V4 keeps the run against the group",
          Model.gapTouchesMember(runLayout, runMembers, "jrmmhm.pocket", false,
                                 "jrmmhm.pocket", true), true)
    check("V4 lets the far-side member leave",
          Model.gapTouchesMember(runLayout, runMembers, "omarchy.bluetooth", false,
                                 "jrmmhm.pocket", true), false)
    // The gap past the last entry in the section: `at` equals the layout's
    // length, so the second edge read is out of range by construction.
    check("V4 survives the gap past the last entry",
          Model.gapTouchesMember(runLayout, runMembers, "omarchy.network", true,
                                 "jrmmhm.pocket", true), false)
    // And the gap before the first, where `at - 1` is out of range.
    check("V4 survives the gap before the first entry",
          Model.gapTouchesMember(runLayout, runMembers, "omarchy.tray", false,
                                 "jrmmhm.pocket", true), false)
    check("V4 ejects nothing from a layout without the pocket",
          Model.gapTouchesMember(harness.pocketlessLayout, runMembers, "omaplug", true,
                                 "jrmmhm.pocket", true), true)

    // ----------------------------------------------------------- the cascade
    //
    // cascadeRanks() sorts, and a sort is the engine's business — orderMembers()
    // records what V4 made of a comparator node was content with. The layout
    // arrives as the sequence type the host delivers, so it is declared below
    // rather than built here. tests/model-test.js owns the reasoning per case.
    checkList("V4 leads the cascade with the member against the mark",
              Model.cascadeRanks(["ianswope.snapshots", "mehiel.darky", "omaplug"],
                                 harness.cascadeRight, true), [1, 0, 2])
    checkList("V4 leads a left-section cascade with the first member",
              Model.cascadeRanks(["ianswope.snapshots", "mehiel.darky", "omaplug"],
                                 harness.cascadeLeft, false), [1, 2, 0])
    checkList("V4 keeps the old cascade with no layout",
              Model.cascadeRanks(["a", "b", "c"], [], true), [2, 1, 0])
    checkList("V4 sends a member from another section to the far end",
              Model.cascadeRanks(["omaplug", "omarchy.clock", "mehiel.darky"],
                                 harness.cascadeRight, true), [1, 2, 0])
    checkList("V4 ranks prototype names like any id",
              Model.cascadeRanks(["toString", "valueOf"], ["valueOf", "toString", "jrmmhm.pocket"],
                                 true), [0, 1])
    checkList("V4 takes the members as the sequence type a setting delivers",
              Model.cascadeRanks(harness.cascadeMembers, harness.cascadeRight, true), [1, 0, 2])

    // ------------------------------------------------- one write, one change
    //
    // The whole-file comparison after a successful write, in the engine the bar
    // runs. The functions under test read and write plain objects and arrays,
    // and this is where Array.isArray() and key order are Qt's answer, not
    // node's.
    harness.runWriteCases()

    console.warn(harness.failures === 0 ? "QML OK" : "QML FAILURES " + harness.failures)
    Qt.exit(harness.failures === 0 ? 0 : 1)
  }

  // Declared as a property so the engine hands runCase() the same kind of value
  // a setting does, rather than a literal built inside the function.
  //
  // `example.invalid` is reserved by RFC 2606 and resolves nowhere. It is used
  // instead of a real host because a fixture that ever DID reach a rich text
  // parser would fetch it, and a suite that quietly makes network requests is
  // worse than the defect it is testing for.
  property var hostileSetting: ["<img src=\"http://example.invalid/p.png\">",
                               "a" + String.fromCharCode(0x0a) + "A second Pocket entry exists"]

  // Declared here for the same reason: the entry shapes toList() refuses have
  // to arrive as the sequence type a hand-written `members` array becomes, not
  // as a literal the function builds for itself.
  property var unreadableSetting: [{ id: 5 }, 42, { name: "omaplug" }, "omaplug"]

  // Declared, not built in the function, for the third time and the same
  // reason: layoutIds() hands gapTouchesMember() a value that came from the
  // host, and the out-of-range reads it makes are only interesting on the type
  // the host actually delivers. `omarchy.bluetooth` is a member sitting past
  // the pocket — the arrangement the author's own bar had.
  property var splitLayout: ["omarchy.tray", "omaplug", "agx.screen-time", "jrmmhm.pocket",
                             "omarchy.agents", "omarchy.bluetooth", "omarchy.network"]
  property var splitMembers: ["omaplug", "agx.screen-time", "omarchy.bluetooth"]
  property var pocketlessLayout: ["omaplug", "agx.screen-time", "omarchy.network"]

  // The cascade fixtures, declared for the same reason as the three above.
  property var cascadeRight: ["omarchy.tray", "omaplug", "ianswope.snapshots", "mehiel.darky",
                              "jrmmhm.pocket"]
  property var cascadeLeft: ["jrmmhm.pocket", "omaplug", "ianswope.snapshots", "mehiel.darky",
                             "omarchy.tray"]
  property var cascadeMembers: ["ianswope.snapshots", "mehiel.darky", "omaplug"]

  // A per-screen list as a hand-written array arrives, declared for the same
  // reason as the fixtures above.
  property var screensSetting: [" eDP-1", "ASUS VG289", "eDP-1", 5]
}
