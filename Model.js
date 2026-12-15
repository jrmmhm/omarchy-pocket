// Pure logic for the Pocket bar widget. Everything here is decidable without a
// running shell, which is what makes it testable — the QML side keeps only the
// parts that need live objects.
//
// Loaded from BarWidget.qml as `import "Model.js" as Model` and from
// tests/model-test.js as a CommonJS module.

// Widget ids as the shell writes them: omarchy.audio, jerome.focus, omaplug,
// omarchy-overview. Anchored on both ends, because a half-matching id would
// resolve to nothing and look like a typo the user cannot see.
var ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

function isWidgetId(value) {
  return typeof value === "string" && ID_PATTERN.test(value)
}

// The `members` setting is written by hand in shell.json or through Omarchy's
// settings form. The form can only produce a string, so both shapes have to
// work: ["omarchy.audio", "omaplug"] and "omarchy.audio, omaplug".
//
// Deliberately not Array.isArray(). The bar parses shell.json into a
// QVariantList and injects it, and what arrives in QML is a sequence type that
// indexes and reports `length` like an array while failing Array.isArray().
// Measured on 2026-08-26: an array-valued `members` parsed as nothing at all,
// silently, and the pocket rendered an empty count over a bar it never touched.
// Duck-typing is the fix; the string case is tested first because a string
// carries `length` too.
function toList(value) {
  if (value === null || value === undefined) return []
  if (typeof value === "string") return value.split(/[,\s]+/)
  if (typeof value.length !== "number") return []

  var out = []
  for (var i = 0; i < value.length; i++) {
    var entry = value[i]
    if (typeof entry === "string") out.push(entry)
    else if (entry && typeof entry.id === "string") out.push(entry.id)
  }
  return out
}

// Order is the user's; duplicates and the pocket's own id are dropped. Naming
// itself would make the pocket hide the slot it lives in, and there would then
// be nothing left to hover.
//
// The list it is building is also what it asks about duplicates. A lookup
// object was the obvious tool and the wrong one: an id is a name, and on a bare
// object some names answer before anything has been put there -- `"toString" in
// {}` is true, and so are `constructor`, `valueOf` and four more, every one of
// which ID_PATTERN accepts. Each was refused as a duplicate it had never seen,
// and refused HERE, upstream of rejectedMembers(), so the tooltip named nothing
// and the member simply was not on the bar. Asking the output list costs a
// linear scan over a run that is four widgets long in every real config, and
// there is no second structure left to disagree with it.
function parseMembers(value, selfId) {
  var raw = toList(value)
  var self = typeof selfId === "string" ? selfId : ""
  var out = []
  for (var i = 0; i < raw.length; i++) {
    var id = String(raw[i]).trim()
    if (id === "" || id === self) continue
    if (!isWidgetId(id)) continue
    if (out.indexOf(id) !== -1) continue
    out.push(id)
  }
  return out
}

// The entries toList() could not read at all -- neither a string nor an object
// carrying a string `id` -- named by their position in the list, 1-based
// because that is how a person counts a JSON array.
//
// A position rather than a value, because the whole reason such an entry was
// dropped is that it carries nothing quotable: `{"name": "omaplug"}` and `42`
// have no id to print back at the user. The position is what finds it again in
// shell.json, which is the same job rejectedMembers() does for a value it can
// still show.
//
// It exists because toList() runs BEFORE rejectedMembers(), so these entries
// were gone before anything could name them: a `members` list made entirely of
// them left the tooltip saying "Pocket is empty" to a user who had written
// four. A `members` value that is not a list at all is the same mistake with
// one entry, and answers as that entry -- which is the place to look.
function unreadableEntries(value) {
  if (value === null || value === undefined) return []
  if (typeof value === "string") return []
  if (typeof value.length !== "number") return [1]

  var out = []
  for (var i = 0; i < value.length; i++) {
    var entry = value[i]
    if (typeof entry === "string") continue
    if (entry && typeof entry.id === "string") continue
    out.push(i + 1)
  }
  return out
}

// Ids the user wrote that this function refused, so the tooltip can name them
// instead of leaving the user with a pocket that quietly holds less than asked.
function rejectedMembers(value, selfId) {
  var raw = toList(value)
  var self = typeof selfId === "string" ? selfId : ""
  var out = []
  for (var i = 0; i < raw.length; i++) {
    var id = String(raw[i]).trim()
    if (id === "" || id === self) continue
    if (isWidgetId(id)) continue
    out.push(id)
  }
  return out
}

// --------------------------------------------------------------- surface

// Whether a bar slot belongs to the surface this pocket lives on.
//
// `Bar.qml` is one object with a window per screen, and every surface's slots
// land in one shared array, so this comparison is the only thing keeping one
// screen's pocket off another screen's widgets. The host owns the comparison
// itself; what belongs here is what to do when its answer is not available.
//
// An instance that does not know its own window matches NOTHING. It used to
// match everything — the comparison was skipped whenever the window was null —
// and null is reachable twice over: a dying instance loses its window while its
// bindings are still live, and a live surface loses its window for as long as a
// monitor move unmaps it. Either way the instance adopted another screen's
// slots, and handed them back visible on the way out. The host's own
// sameWindow() already answers this way; only the caller disagreed.
// docs/decisions/0005 has both paths, their sources, and what each costs.
//
// A host that cannot tell its surfaces apart at all is the separate, older
// case: there is one answer to give and the pocket gives it, which is the
// single-surface degradation a custom bar has always been offered. It is asked
// second on purpose, so that a caller which forgot to say what it knows gets
// the refusal rather than the old answer.
function ownsSlot(state) {
  var s = state || {}
  if (s.surfaceKnown !== true) return false
  if (s.hostComparesWindows !== true) return true
  return s.sameWindow === true
}

// ------------------------------------------------------------ membership

// The bar hands entries over as plain objects after a JSON round-trip, but a
// hand-written shell.json may still carry a bare id string. Both shapes have
// to answer "which widget is this".
function entryIdOf(entry) {
  if (typeof entry === "string") return entry.trim()
  if (entry && typeof entry === "object" && typeof entry.id === "string") return entry.id.trim()
  return ""
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

// Members are kept in the order their widgets physically sit on the bar, not
// in the order they were added, so that shell.json reads the way the bar
// looks. The cascade does not rest on it: cascadeRanks() reads the layout
// itself, because the list a running pocket holds can lag the bar (see
// docs/decisions/0018). The bar decides where a dropped widget lands, so the
// list follows the bar.
//
// Ids the layout does not know — a typo the user has not fixed yet — keep
// their relative order and collect at the end rather than being dropped.
function orderMembers(list, layoutIds) {
  // The layout's own ids, normalised once. A rank is a position in this list,
  // and indexOf() answers with the FIRST one, which is the rule a repeated
  // layout id needs.
  //
  // This used to be a lookup object, and it failed the way parseMembers() did,
  // one step further along. The guard that kept the first index of a repeated
  // id, `!(key in rank)`, answers true for a name nothing put there, so an id
  // called `toString` or `valueOf` never got a rank and the comparator
  // subtracted a function: NaN. What NaN does to a sort is the engine's
  // business, and the two engines this file runs in disagree -- V8 leaves the
  // order alone, Qt's V4 does not, and in V4 the result had no fixpoint at all.
  // membersInLayoutOrder() then answered false for ever and repairMemberOrder()
  // wrote a different wrong order into the user's shell.json on every bar
  // rebuild. tests/qml/model.qml runs the fixtures in the engine that showed it.
  var ids = layoutIds || []
  var known = []
  for (var i = 0; i < ids.length; i++) known.push(String(ids[i]).trim())

  // One rank past the last known position, so every unknown id shares a rank
  // and falls through to its original index. A sentinel that had to be
  // special-cased in the comparator instead produced a comparator that could
  // report a < b and b < a at once; a four-element array still came out right
  // by luck, which is exactly the kind of green that means nothing.
  var unknown = known.length
  var decorated = []
  var source = list || []
  for (var j = 0; j < source.length; j++) {
    var id = String(source[j]).trim()
    // An empty id is unknown rather than looked up: the layout can hold an
    // empty entry too, and matching those to each other would rank a member on
    // a slot that names nothing.
    var at = id === "" ? -1 : known.indexOf(id)
    decorated.push({ value: source[j], rank: at === -1 ? unknown : at, at: j })
  }

  // The `at` tiebreak is not redundant even though ES2019 requires a stable
  // sort: this file also runs in Qt's V4 engine, which makes no such promise.
  // node cannot show the difference, so no test can either — it is here on the
  // engine's terms, not the test suite's.
  decorated.sort(function (a, b) {
    return a.rank === b.rank ? a.at - b.at : a.rank - b.rank
  })

  var out = []
  for (var k = 0; k < decorated.length; k++) out.push(decorated[k].value)
  return out
}

// Whether the member list already sits in the order the widgets physically do.
// Deliberately asked as "would orderMembers() change anything", so that the
// check and the repair can never disagree about what "in order" means.
//
// It has to be checked on sight rather than folded into a gesture: reordering
// a member inside the run moves widgets without this pocket writing anything
// at all. The host can hand a running pocket the old list back after the
// repair has written the new one; this then keeps answering false and the
// repair finds nothing to write, which is harmless, and is why the cascade
// asks the layout instead. docs/decisions/0018 has when and why.
function membersInLayoutOrder(rawList, layoutIds) {
  var source = rawList || []
  var ordered = orderMembers(source, layoutIds)
  for (var i = 0; i < source.length; i++) {
    if (String(ordered[i]).trim() !== String(source[i]).trim()) return false
  }
  return true
}

// Operates on the RAW list — what the user actually wrote — and never on the
// parsed one. Round-tripping through parseMembers would quietly delete the
// very ids the tooltip is at that moment asking the user to fix.
function withoutMember(rawList, id) {
  var drop = String(id || "").trim()
  var out = []
  var source = rawList || []
  for (var i = 0; i < source.length; i++) {
    if (drop !== "" && String(source[i]).trim() === drop) continue
    out.push(source[i])
  }
  return out
}

// The member list a finished drag leaves behind.
//
// The layout is consulted only for the members that did NOT move, because the
// pocket writes before the bar does: at this moment the dragged widget is
// still recorded at its old position, and ranking it there would put it at the
// wrong end of the list. Its new position is not a guess either: a widget
// aimed at the pocket ends up against the pocket, which is the near end of the
// run by definition — whether the drop steering placed it there directly or
// the placement invariant pulled it back afterwards, the end of the run it
// belongs to is the same one. So order the survivors by the layout and append
// the newcomer to the end that faces the pocket.
function nextMembers(rawList, layoutIds, id, intent, nearestAtEnd) {
  var ordered = orderMembers(withoutMember(rawList, id), layoutIds)
  if (intent !== "add") return ordered

  var want = String(id || "").trim()
  if (want === "") return ordered
  return nearestAtEnd ? ordered.concat([want]) : [want].concat(ordered)
}

// Write back the shape that was found. A user who wrote a comma string gets a
// comma string; one who wrote an array keeps an array. With nothing to
// preserve the string wins, because that is what manifest.json declares the
// setting to be.
function membersValue(list, previousRaw) {
  var items = []
  var source = list || []
  for (var i = 0; i < source.length; i++) {
    var id = String(source[i]).trim()
    if (id !== "") items.push(id)
  }

  if (previousRaw !== null && previousRaw !== undefined && typeof previousRaw !== "string"
      && typeof previousRaw.length === "number") {
    return items
  }
  return items.join(", ")
}

// Whether the gap the bar is drawing its insertion line in has one of this
// pocket's members against it, on either side.
//
// The user aims at a gap, and a gap has two slots against it. Asking which of
// the two the bar picked is what made the membership rule wrong twice over.
//
// BarModel.nearestDropTarget resolves to the candidate with the nearest edge,
// and adjacent slots share a gap — so the gap at the outer end of the run came
// back as the neighbour outside it or as the first member inside it, on a
// sub-pixel tie, and those two answers meant opposite things. And the answer
// was drawn from the pocket's resolved member slots, which every instance
// filters to its own window: on a multi-monitor bar the instance the drag was
// not on saw every member as a stranger and concluded the member was leaving.
//
// Ids out of the layout have neither problem. They are the same on every
// screen, and they describe both sides of the gap rather than one of them.
// See docs/decisions/0004.
//
// "One of this pocket's members" is narrower than "any id in `members`", and
// the difference is a member the user has put on the wrong side of the mark.
// The run is what fans out, and it lies on the side firstMisplacedMember()
// already names — which is why both ask onPocketSide() and neither owns the
// answer. Counting a member outside the run made the gaps on both of ITS sides
// read as inside the group, so such a member could not be taken out by any
// drop near itself: measured twice on a real bar, an 89px drag of a far-side
// member back into the gap beside it wrote nothing at all. See
// docs/decisions/0016.
//
// A layout this pocket cannot find itself in answers `true`, which is the safe
// direction: nothing is ejected on the strength of a layout whose sides cannot
// be told apart. It is reachable — `layoutConfig` is a snapshot refreshed on
// registry events and can lag a hand edit, and a surface that has not resolved
// its own slot yet has no region to read. The old rule needed no such guard
// because it never asked where the pocket was.
function gapTouchesMember(layoutIds, memberIds, targetId, after, pocketId, nearestAtEnd) {
  var ids = layoutIds || []
  var want = String(targetId || "").trim()
  if (want === "") return false

  var at = -1
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i]).trim() === want) { at = i; break }
  }
  if (at === -1) return false
  if (after) at += 1

  var self = String(pocketId || "").trim()
  var selfAt = -1
  if (self !== "") {
    for (var s = 0; s < ids.length; s++) {
      if (String(ids[s]).trim() === self) { selfAt = s; break }
    }
  }
  if (selfAt === -1) return true

  // Both edges are answered by POSITION rather than by id. A hand-written
  // layout may carry the same id twice, and the side test needs the index the
  // gap actually touches — resolving the member's id to its first occurrence
  // would answer for the other copy.
  //
  // The range guards inside memberOfRunAt() are on the engine's terms, not the
  // test suite's. In node an out-of-range index is undefined and falls out
  // harmlessly; the layout reaching this from QML is a sequence type, which is
  // not obliged to be so forgiving. node cannot show the difference, so no test
  // can either — the same reason the tiebreak in orderMembers() carries a
  // comment instead of a fixture.
  return memberOfRunAt(ids, at - 1, selfAt, memberIds, nearestAtEnd)
    || memberOfRunAt(ids, at, selfAt, memberIds, nearestAtEnd)
}

// Which side of the mark the run lies on, as one sentence both callers ask.
// With `nearestAtEnd` the members precede the pocket, so the run is at the
// lower indices; in the `left` section it is the other way round. 0004 warns
// that two copies of a membership rule drift apart, and this is the rule
// firstMisplacedMember() was already applying by hand.
function onPocketSide(index, selfAt, nearestAtEnd) {
  return nearestAtEnd ? index < selfAt : index > selfAt
}

// Whether the layout entry at `index` is a member of the run: a member id, on
// the pocket's own side of the mark.
function memberOfRunAt(ids, index, selfAt, memberIds, nearestAtEnd) {
  if (index < 0 || index >= ids.length) return false
  if (!onPocketSide(index, selfAt, nearestAtEnd)) return false

  var id = String(ids[index]).trim()
  if (id === "") return false

  var members = memberIds || []
  for (var m = 0; m < members.length; m++) {
    if (String(members[m]).trim() === id) return true
  }
  return false
}

// What a finished drag means for membership. Deliberately expressed in terms
// of the bar's own drop marker rather than pointer coordinates: barDragTarget
// and barDragAfter are the two values Bar.qml already uses to draw the line,
// so the pocket's answer and the line the user is looking at can never
// disagree.
//
// The rule in two sentences: aiming at the pocket takes a widget in, from
// either side; and a member stays in for as long as the line is drawn against
// the group.
//
// Only `targetIsSelf` is an object identity test, and only the `add` branch
// consults it. That is what keeps it safe on a bar built once per monitor: the
// instance that is not being aimed at falls through to doing nothing, rather
// than to acting on a conclusion the other instances did not reach. Everything
// the membership branch reads is an id, identical on every screen.
function dropDecision(state) {
  var s = state || {}
  var source = String(s.sourceId || "").trim()
  if (source === "") return "none"

  // Naming itself would hide the slot it lives in. Naming the center anchor
  // would be refused later anyway — refusing it here keeps a permanent
  // complaint out of the user's config instead of writing one into it.
  if (source === String(s.selfId || "")) return "none"
  if (s.anchorId && source === String(s.anchorId)) return "none"

  var members = s.members || []
  var isMember = false
  for (var i = 0; i < members.length; i++) {
    if (String(members[i]).trim() === source) { isMember = true; break }
  }

  // Onto the pocket means in, from either side. Splitting the icon so that its
  // two halves meant opposite things was measured on a real bar and felt wrong
  // for the obvious reason: half of the thing you are aiming at did the
  // opposite of what aiming at it looks like.
  if (!isMember) return s.targetIsSelf === true ? "add" : "none"

  // Leaving needs somewhere to land. A drag released off the bar produces no
  // target at all, the bar moves nothing, and neither does the pocket.
  if (s.hasTarget !== true) return "none"

  // Past the pocket, beyond the outer end of the run, or anywhere else on the
  // bar — in each of those the line is drawn in a gap with no member against
  // it, which is what leaving a group looks like. Everywhere inside the run,
  // including its outermost edge, it is a reorder.
  return s.gapTouchesMember === true ? "none" : "remove"
}

// --------------------------------------------------------- drop steering

// Which side of the pocket the bar should be told to place an arriving widget
// on, as { after: <bool> }, or null when the pocket must not touch the bar's
// drop marker at all. See docs/decisions/0003.
//
// Only `after === false` is ever returned, and that is a property of the host
// rather than a simplification. Bar.qml's dropBarModuleAtTarget() resolves
// `after === true` through nextVisibleModuleName(), which walks past every
// module that is not drawn — and a collapsed pocket's members are exactly
// that — so a widget steered that way lands at the far end of the run instead
// of against the pocket. `after === false` names the target slot itself and is
// exact. That is the side the members occupy wherever they lead from the end
// of the list, which is every section but `left`.
//
// The write permission is the same one that decides whether `members` may be
// written at all. Steering without writing would move a widget the user did
// not aim there and then not record it as a member.
//
// `aimedAtOwnSlot` is the bar naming this pocket's own slot as the drop target,
// and it is not implied by the intent: a widget aimed at the mark's near edge
// arms the pocket while `barDragTarget` still points at the widget drawn before
// it. Steering that would write a marker rect computed from THIS slot against a
// target that is the neighbour, and `dropBarModuleAtTarget()` resolves the
// placement from the target — the widget would land beside the neighbour while
// the bar drew its line at the mark. That is a single monitor's defect; on
// several it is also what keeps a drag on one screen from dragging the line
// onto another screen's pocket. See docs/decisions/0008.
function steerDropAfter(state) {
  var s = state || {}
  if (s.intent !== "add") return null
  if (s.aimedAtOwnSlot !== true) return null
  if (s.mayWrite !== true) return null
  if (s.nearestAtEnd !== true) return null
  return { after: false }
}

// Which gap the bar would draw its insertion line in, given the pointer and the
// slots that are actually drawn. This is the host's own `nearestDropTarget`
// rule, reimplemented rather than imported.
//
// Reimplemented, because importing `plugins/bar/BarModel.js` by absolute path
// would make a renamed host file a hard load failure — the one degradation the
// README says this plugin does not have. Copied rather than invented, because
// the answer has to be the bar's: what the pocket decides and the line the user
// is looking at must not disagree, and the bar places the widget from its own
// answer whatever this one says.
//
// The copy is held to the original by tests/qml/neighbourhood.qml, which sweeps
// both over the same neighbourhoods and fails on the first disagreement. That
// is the guard; this comment is only the reason.
//
// The rule itself: every drawn slot offers two edges, the line goes in whichever
// edge is nearest the pointer, and ties keep the first candidate walked — which
// is why the caller must walk slots in the host's order and not, say, sorted by
// position. `after` says the line sits on the far edge of the slot it names.
function nearestDropTarget(candidates, point, vertical) {
  var rows = candidates || []
  var axis = vertical ? Number(point && point.y) : Number(point && point.x)
  if (!isFinite(axis)) return null

  var best = null
  var bestDistance = Infinity
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i]
    if (!row || !row.slot) continue

    var start = Number(vertical ? row.y : row.x)
    var size = Number(vertical ? row.height : row.width)
    if (!isFinite(start) || !isFinite(size) || size <= 0) continue

    var beforeDistance = Math.abs(axis - start)
    var afterDistance = Math.abs(axis - (start + size))
    var after = afterDistance < beforeDistance
    var distance = after ? afterDistance : beforeDistance
    if (distance < bestDistance) {
      best = { slot: row.slot, after: after }
      bestDistance = distance
    }
  }
  return best
}

// The bar's drop marker as Bar.qml computes it: a plain {x, y, width, height}.
// Compared field by field because dropMarkerRect() returns a fresh object on
// every call, so reference equality is always false and the pocket would
// rewrite the marker on every pointer move forever.
function sameMarkerRect(a, b) {
  if (!a || !b) return false
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

// ------------------------------------------------------------- config write

// The entries of one layout section as the user's file actually holds them, or
// null. Deliberately NOT Bar.qml's rawLayoutSection(), which creates whatever
// is missing: the host may scaffold its own config, a plugin may not. If the
// section this pocket claims to live in is absent, the honest conclusion is
// that there is nothing here to edit — not that the file needs a new section.
function rawSection(config, region) {
  if (!isPlainObject(config)) return null
  if (!isPlainObject(config.bar)) return null
  if (!isPlainObject(config.bar.layout)) return null
  var entries = config.bar.layout[region]
  return Array.isArray(entries) ? entries : null
}

// Set one key on this plugin's own entry inside a raw shell.json. The config
// reaching a mutator is whatever the user's file holds, so entries may be bare
// id strings. Every other key on the entry is left exactly as it was, and
// nothing outside the entry is touched. Reports whether it was written at all.
//
// `id` and the keys that disarm an entry are refused before anything is looked
// at, for the reason mergedEntrySettings() refuses them on the other path.
function setEntrySetting(config, region, id, key, value) {
  var want = String(id || "").trim()
  if (want === "") return false

  var name = String(key || "")
  if (name === "" || name === "id" || isReservedEntryKey(name)) return false

  var entries = rawSection(config, region)
  if (entries === null) return false

  for (var i = 0; i < entries.length; i++) {
    if (entryIdOf(entries[i]) !== want) continue
    if (!isPlainObject(entries[i])) entries[i] = { id: want }
    entries[i][name] = nextValue(value, entries[i][name])
    return true
  }
  return false
}

// A value to write is either the value, or a function of the value the entry
// holds now. The function form exists for the per-screen lists: one screen's
// write must change its own key and nothing else in a list every screen shares,
// so it has to start from the freshest copy of that list the write path has —
// the config inside the mutator, `settings` on the inline path.
function nextValue(value, current) {
  return typeof value === "function" ? value(current) : value
}

function setMembersOnEntry(config, region, id, value) {
  return setEntrySetting(config, region, id, "members", value)
}

// Settings keys that disarm a bar entry. `exec` means a command module,
// `source` means a bare qml file, and `type` is taken literally; any of them on
// an entry makes the bar skip registry resolution, and the slot renders as an
// empty item with no warning anywhere. This list is the one owner of that fact:
// tests/model-test.js holds the manifest to it, and mergedEntrySettings()
// refuses to carry one into a write.
var RESERVED_ENTRY_KEYS = ["type", "exec", "source"]

function isReservedEntryKey(key) {
  return RESERVED_ENTRY_KEYS.indexOf(String(key || "")) !== -1
}

// The settings an inline write has to carry.
//
// The host's own inline writer rebuilds the entry as `{id}` plus exactly what
// it is handed, so every key omitted here is DELETED from the user's
// shell.json. The README promises this plugin never touches anything else on
// the entry, and without this merge that promise would be false the first time
// anyone put a second key there — which the author's own bar does.
//
// It is built from ONE copy of the entry: `live`, the widget's own injected
// `settings`. The host hands that over as the whole entry minus `id`, in the
// file's key order (BarModel.js::entrySettings), and assigns it again on every
// inline change through the bar's delta path — so it holds what the user wrote,
// including what the user deleted and where the user put a key.
//
// The two other copies a plugin can see are each stale exactly where this one
// is needed. The facade's `layoutConfig` snapshot is not refreshed by that delta
// path, so a key deleted by hand came back on the next write and a key inserted
// mid-entry moved to its end (#16) — that snapshot used to be the base here. The
// shell facade's `barConfig` is refreshed, but from inside the change handler,
// before the binding it copies has re-evaluated, so it is always one change late
// (omacom/omarchy#11505). docs/decisions/0019 has the measurement and the one
// known way `live` lags, which only ever concerns `members`.
//
// A key that disarms the entry is refused, from `live` and as the written key,
// so this plugin's own write can never be the way one reaches the user's
// config. That is all it can promise: `live` is a writable `var` in a scene
// every plugin shares, and a plugin that wanted to could call the same writer
// directly. `id` is dropped because the host sets it from the entry it matched.
function mergedEntrySettings(live, key, value) {
  var out = {}

  if (isPlainObject(live)) {
    for (var k in live) {
      if (k === "id" || isReservedEntryKey(k)) continue
      out[k] = live[k]
    }
  }

  var name = String(key || "")
  if (name !== "" && name !== "id" && !isReservedEntryKey(name)) out[name] = nextValue(value, out[name])
  return out
}

// This pocket's entry settings as shell.json holds them, in the shape the host
// injects as `settings` (BarModel.js::entrySettings): the entry minus `id`, in
// the file's key order. Null when the text is not a version-1 config or does not
// hold exactly one entry for `selfId`: with two pockets there is no telling
// which entry is this one, and anything unreadable is no evidence at all.
//
// It exists because the host can hand a reloaded pocket settings older than
// the file (omacom/omarchy#7691, docs/decisions/0025).
function ownEntrySettings(text, selfId) {
  var want = String(selfId || "").trim()
  if (want === "") return null

  var config
  try {
    config = JSON.parse(String(text || ""))
  } catch (e) {
    return null
  }
  if (!isPlainObject(config) || config.version !== 1) return null

  var found = null
  var total = 0
  var regions = ["left", "center", "right"]
  for (var r = 0; r < regions.length; r++) {
    var entries = rawSection(config, regions[r])
    if (entries === null) continue
    for (var i = 0; i < entries.length; i++) {
      if (entryIdOf(entries[i]) !== want) continue
      total++
      found = entries[i]
    }
  }
  if (total !== 1) return null

  var out = {}
  if (isPlainObject(found)) {
    for (var k in found) if (k !== "id") out[k] = found[k]
  }
  return out
}

// The first member sitting on the wrong side of the pocket, or "" if the run
// is intact. Members belong on one side — the side the pocket fans them out
// towards — and a member that is not there fans out alone on the wrong side of
// the icon while the rest of the group is on the other. steerDropAfter() keeps
// a far-side arrival from landing there wherever it applies; this is what
// guarantees the result when it does not.
//
// Ids the region does not hold are skipped rather than reported: a member in
// another section is a different mistake, and the tooltip already names it.
function firstMisplacedMember(layoutIds, selfId, memberIds, nearestAtEnd) {
  var ids = layoutIds || []
  var self = String(selfId || "").trim()
  if (self === "") return ""

  var selfAt = -1
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i]).trim() === self) { selfAt = i; break }
  }
  if (selfAt === -1) return ""

  var members = memberIds || []
  for (var m = 0; m < members.length; m++) {
    var want = String(members[m]).trim()
    if (want === "" || want === self) continue
    for (var j = 0; j < ids.length; j++) {
      if (String(ids[j]).trim() !== want) continue
      // The same sentence gapTouchesMember() asks, and deliberately the same
      // function: "on the wrong side of the mark" and "not part of the run"
      // must not be able to disagree. See docs/decisions/0016.
      if (!onPocketSide(j, selfAt, nearestAtEnd)) return want
      break
    }
  }
  return ""
}

// Whether a member sits directly against the pocket, on the side its members
// fan out from: whether there is a run for the mark to be dragged away from.
// Only the neighbour counts, so a mark that already stands apart from its
// members can still be dragged back to them. See docs/decisions/0024.
function hasRun(layoutIds, selfId, memberIds, nearestAtEnd) {
  var ids = layoutIds || []
  var self = String(selfId || "").trim()
  if (self === "") return false

  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i]).trim() !== self) continue
    return memberOfRunAt(ids, nearestAtEnd ? i - 1 : i + 1, i, memberIds, nearestAtEnd)
  }
  return false
}

// Move one entry so it sits directly against the pocket, on the side the
// members fan out towards. Reports whether it moved: a member already on the
// correct side is left exactly where the user put it, which is what keeps
// this from fighting the ordering inside the run.
function placeMemberBesideSelf(config, region, id, selfId, nearestAtEnd) {
  var want = String(id || "").trim()
  var self = String(selfId || "").trim()
  if (want === "" || self === "" || want === self) return false

  var entries = rawSection(config, region)
  if (entries === null) return false

  var from = -1
  var selfAt = -1
  for (var i = 0; i < entries.length; i++) {
    var eid = entryIdOf(entries[i])
    if (eid === want && from === -1) from = i
    if (eid === self && selfAt === -1) selfAt = i
  }
  if (from === -1 || selfAt === -1) return false
  if (nearestAtEnd ? from < selfAt : from > selfAt) return false

  var moved = entries.splice(from, 1)[0]
  var at = from < selfAt ? selfAt - 1 : selfAt
  entries.splice(nearestAtEnd ? at : at + 1, 0, moved)
  return true
}

// How many entries the layout holds for one widget id. This is the honest
// answer to "is there a second pocket": bar.moduleWidgets() counts live
// instances, and the bar is built once per monitor — plus a second time for
// every center widget when centerAnchor is set — so it reports a duplicate on
// any setup with more than one screen.
function countEntries(layout, id) {
  var want = String(id || "").trim()
  if (want === "") return 0

  var regions = ["left", "center", "right"]
  var total = 0
  for (var r = 0; r < regions.length; r++) {
    var entries = layout ? layout[regions[r]] : null
    if (!entries || typeof entries.length !== "number") continue
    for (var i = 0; i < entries.length; i++) if (entryIdOf(entries[i]) === want) total++
  }
  return total
}

// Whether this pocket is allowed to write at all. Two pockets sharing a member
// would fight over it, and the loser's write would land on the winner's entry
// — so neither writes. The README carries this as a promise, which is why it
// is a function with a test rather than a condition inside a handler.
function mayWrite(layout, selfId) {
  return countEntries(layout, selfId) <= 1
}

// Each member's own share of the reveal, so they cascade out of the pocket
// instead of all arriving at once. `index` counts from the member nearest the
// pocket, which is the one that should lead.
//
// The stagger shrinks as the pocket fills: four members at 0.15 each still
// leave every one of them 55% of the run to travel, while a dozen at 0.15
// would leave the last one no time at all. Falling progress reverses the
// cascade for free — the nearest member is the last one to fade.
function revealFraction(progress, index, count, maxStagger) {
  var p = Number(progress)
  if (!isFinite(p)) p = 0
  p = Math.max(0, Math.min(1, p))

  var n = Math.max(1, Math.floor(Number(count)) || 1)
  var i = Math.max(0, Math.min(n - 1, Math.floor(Number(index)) || 0))
  var limit = maxStagger === undefined ? 0.15 : Number(maxStagger)
  var stagger = n > 1 ? Math.min(limit, 0.6 / (n - 1)) : 0
  var span = 1 - stagger * (n - 1)
  if (span <= 0) return p

  return Math.max(0, Math.min(1, (p - stagger * i) / span))
}

// The room a member's slot takes along the bar at its share of the reveal: its
// width, or its height on a vertical bar. The bar lays its slots out in a Row
// (a Column when vertical), so that extent is the only thing that moves the
// neighbours: driving it with the same fraction as the fade slides them along
// with the members instead of jumping them when `visible` flips.
function revealExtent(fullExtent, fraction) {
  var e = Number(fullExtent)
  if (!isFinite(e) || e <= 0) return 0
  var f = Number(fraction)
  if (!isFinite(f)) return 0
  return Math.round(e * Math.max(0, Math.min(1, f)))
}

// Each member's place in the cascade, 0 leading, for the members in the order
// they are handed over. revealFraction() takes this as its `index`.
//
// Counted along the LAYOUT, not along the list: the list a running pocket
// holds can lag the bar after a reorder, and a cascade counted along it ran in
// a direction that was not on screen — the moved widget fanned out on its own.
// docs/decisions/0018 has the measurement, and why the layout does not lag in
// the same way.
//
// Nearest the pocket leads: the highest layout position where the members
// precede it (`nearestAtEnd`), the lowest where they follow it. An id the
// layout does not hold — a member in another section, or a layout not known
// yet — goes to the far end of the cascade, keeping the relative place the old
// list-counted cascade gave it, so a layout that knows nothing reproduces that
// cascade exactly. A repeated layout id ranks at its first occurrence, the
// same rule orderMembers() applies.
//
// The comparator never answers NaN and never contradicts itself; orderMembers()
// records what V4 does with one that does.
function cascadeRanks(ids, layoutIds, nearestAtEnd) {
  var source = ids || []
  var layout = layoutIds || []
  var known = []
  for (var i = 0; i < layout.length; i++) known.push(String(layout[i]).trim())

  var placed = []
  var unplaced = []
  for (var j = 0; j < source.length; j++) {
    var id = String(source[j]).trim()
    var at = id === "" ? -1 : known.indexOf(id)
    if (at === -1) unplaced.push(j)
    else placed.push({ at: at, j: j })
  }

  var towardEnd = nearestAtEnd === true
  placed.sort(function (a, b) {
    if (a.at !== b.at) return towardEnd ? b.at - a.at : a.at - b.at
    return towardEnd ? b.j - a.j : a.j - b.j
  })
  if (towardEnd) unplaced.reverse()

  var ranks = []
  for (var k = 0; k < source.length; k++) ranks.push(0)
  var rank = 0
  for (var p = 0; p < placed.length; p++) ranks[placed[p].j] = rank++
  for (var u = 0; u < unplaced.length; u++) ranks[unplaced[u]] = rank++
  return ranks
}

// ------------------------------------------------------- per-screen state

// Which screen a pocket is on, as a name that survives a restart and a replug.
// The same split the author's monitor tool makes: a laptop panel by its
// connector, because there is exactly one and its EDID description has been
// seen to change under a disk swap; every other screen by what it is rather
// than where it is plugged in, so it keeps its state on another port and a
// different monitor on the same port starts fresh.
//
// "What it is" is the model and the serial number, the two fields Quickshell's
// ShellScreen carries. Where the serial does not arrive, two identical monitors
// share one name and one state; the connector cannot tell them apart reliably
// either, because a dock renumbers it. docs/decisions/0021 has what arrives on
// which stack. Commas are dropped because the setting is a comma-separated list
// by hand.
var INTERNAL_OUTPUT = /^(eDP|LVDS|DSI)-/

function screenKey(screen) {
  if (!screen) return ""
  var name = String(screen.name || "").trim()
  if (name === "") return ""
  if (INTERNAL_OUTPUT.test(name)) return name
  var what = (String(screen.model || "") + " " + String(screen.serialNumber || ""))
    .replace(/,/g, " ").replace(/\s+/g, " ").trim()
  return what !== "" ? what : name
}

// The name a pocket keeps when its window reports a new one. A blank answer is
// a surface unmapped for a moment (a monitor move), not a screen without a
// name, so the last name holds until a real one replaces it.
function screenKeyAfter(previous, live) {
  var next = String(live || "")
  return next !== "" ? next : String(previous || "")
}

// The screens a per-screen setting (`pinned`, `locked`) names. A string is
// split on commas only — a model name has spaces in it — and an array is
// duck-typed for the reason toList() gives. Anything else names no screen,
// which is what the unreleased boolean `locked` of 0020 now reads as: locked
// nowhere, until the next right click writes a list.
function screenList(value) {
  if (value === null || value === undefined) return []
  var raw = []
  if (typeof value === "string") raw = value.split(",")
  else if (typeof value === "object" && typeof value.length === "number") {
    for (var i = 0; i < value.length; i++) if (typeof value[i] === "string") raw.push(value[i])
  }
  var out = []
  for (var j = 0; j < raw.length; j++) {
    var key = raw[j].trim()
    if (key !== "" && out.indexOf(key) === -1) out.push(key)
  }
  return out
}

function onScreen(value, key) {
  var want = String(key || "")
  return want !== "" && screenList(value).indexOf(want) !== -1
}

// The list with this screen switched on or off and every other screen left
// where it was, in the shape it was found in (membersValue() owns that rule).
function withScreen(value, key, on) {
  var want = String(key || "")
  var list = screenList(value).filter(function (k) { return k !== want })
  if (on) list.push(want)
  return membersValue(list, value)
}

// ---------------------------------------------------------- tooltip text

// The plugin's text boundary. Everything a value contributes to the tooltip
// goes through here first, because the widget does not own the item that
// renders it: the string travels through Bar.qml's showTooltip() into a `Text`
// with no `textFormat`, which is `Text.AutoText`. Qt answers that with
// Qt::mightBeRichText(), and a positive answer means StyledText — which parses
// `<img src=…>` and loads it, over the network included. Qt's own documentation
// names two ways out, explicit `Text.PlainText` at the sink or stripping the
// content, and only the second one is a plugin's to take.
//
// Escaping to `&lt;` would be the wrong half of that advice. It is the answer
// for a sink known to be rich; against AutoText it is also a way IN, because
// mightBeRichText() returns true on an `&lt;` before the first line break. The
// `&` has to go, not just the `<` it introduces.
//
// Escapes rather than one replacement glyph, because the only reason this line
// exists is to let the user find the entry again in shell.json. A `<`, an `&`
// and a tab that all render as the same box are three mistakes nobody can tell
// apart. Backslash is escaped along with them, so every backslash in the output
// belongs to an escape this function wrote and no output can be read two ways.
// The cut is the one lossy step, and it says so with its own marker — it can
// land inside an escape, and what is left of one is ASCII letters and digits
// with an ellipsis behind them. See docs/decisions/0011.

// Written as code point ranges rather than as a character class, for two
// reasons that are both about being read. A regex literal full of escapes is a
// line nobody proof-reads, and half of these characters are invisible — spelling
// them out is the only way the set can be checked against what it claims. It
// also keeps this file free of regex escape semantics, which is one engine
// difference fewer between node and Qt's V4.
var TOOLTIP_UNSAFE_RANGES = [
  [0x26, 0x26],     // & — the entity introducer, and on its own enough to turn
                    // Qt's AutoText heuristic to rich by way of &lt;
  [0x3c, 0x3c],     // <
  [0x3e, 0x3e],     // >
  [0x5c, 0x5c],     // backslash, so the escaping below can never be read two ways
  [0x00, 0x1f],     // the C0 controls, newline and tab among them
  [0x7f, 0x9f],     // delete and the C1 controls
  [0xad, 0xad],     // soft hyphen
  [0x61c, 0x61c],   // arabic letter mark, a bidi control like the ones below
  [0x200b, 0x200f], // zero width space through right-to-left mark
  [0x2028, 0x202e], // line and paragraph separator, bidi embedding and override
  [0x2060, 0x206f], // word joiner and the deprecated format characters
  [0xfeff, 0xfeff], // zero width no-break space
  [0xfff9, 0xfffb]  // the interlinear annotation marks
]

// Only U+000A and U+2028 actually forge a line in the host's `Text`; the rest
// of this set is deliberate excess. A tab or a right-to-left override inside a
// widget id is a mistake worth seeing spelled out, and the bidi controls are
// the one group that can rewrite the line's meaning without changing a single
// metric — including the `Not a widget id: ` this file wrote itself.
//
// It is not every invisible character, and does not claim to be: the ordinary
// space separators pass through, and a range test over UTF-16 units cannot
// reach an astral format character at all. What it covers is what can change
// what the line MEANS. See docs/decisions/0011.
function tooltipUnsafe(code) {
  for (var i = 0; i < TOOLTIP_UNSAFE_RANGES.length; i++) {
    if (code >= TOOLTIP_UNSAFE_RANGES[i][0] && code <= TOOLTIP_UNSAFE_RANGES[i][1]) return true
  }
  return false
}

// Two caps, because one oversized value and very many small ones are different
// failures and neither bounds the other. The host's `Text` does not wrap and
// Bar.qml sizes the popup window from it, so an unbounded line is an unbounded
// window; docs/decisions/0011 carries what each measured.
//
// 160 for the value, chosen above ID_PATTERN's own 128-character ceiling so
// that every id the allowlist would have ACCEPTED passes through unchanged —
// this line carries ids that were merely not found, too.
var MAX_LABEL = 160
var MAX_LINE = 160

function tooltipEscape(code) {
  var hex = code.toString(16)
  while (hex.length < 4) hex = "0" + hex
  return "\\u" + hex
}

// One value, rendered so that it means the same thing under every textFormat a
// host may resolve, and occupies exactly one line.
function tooltipSafe(value) {
  if (value === null || value === undefined) return ""

  // Escape first, cut afterwards. The other order is the obvious one and it
  // does not bound anything: one escape turns one character into six, so a
  // value cut to 160 first came back out at 960, and the cap that was supposed
  // to keep the line short only ever held for values that had nothing to
  // escape. The whole point is a bound that holds for hostile input, and
  // hostile input is exactly the input that escapes.
  //
  // That bounds the RESULT and not the walk, and the walk is over whatever
  // shell.json holds: one megabyte in a single entry cost 111 ms per call in
  // node, on a binding the tooltip re-evaluates every time the pointer arrives.
  // Only the first MAX_LABEL + 1 units can reach the kept output, because every
  // input unit produces at least one output unit -- an escape produces six, an
  // ordinary character one, and nothing produces none. So the loop stops there
  // and the result is the same string. Measured against the unsliced function
  // over 20735 differential cases, surrogate pairs laid on every index around
  // the cut included: no difference, and 111 ms became 0.03. The "at least one
  // unit" precondition is asserted in tests/model-test.js, because it is the
  // only thing holding this up and a future edit could take it away silently.
  var text = String(value).slice(0, MAX_LABEL + 1)

  var out = ""
  for (var i = 0; i < text.length; i++) {
    var code = text.charCodeAt(i)
    out += tooltipUnsafe(code) ? tooltipEscape(code) : text.charAt(i)
  }

  if (out.length > MAX_LABEL) {
    out = out.slice(0, MAX_LABEL)
    // Astral characters are not escaped — they carry no markup meaning — so the
    // cut can still fall between the halves of a surrogate pair and leave a
    // string that is no longer well formed. Drop the orphan rather than pass it
    // on. A cut through an escape sequence needs no such care: what is left of
    // it is ASCII letters and digits, which mean nothing anywhere.
    var last = out.charCodeAt(out.length - 1)
    if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, out.length - 1)
    out += "…"
  }

  return out
}

// One tooltip line's worth of values. What does not fit is counted rather than
// left out in silence — the line names a configuration mistake, and a mistake
// the tooltip silently stops mentioning is one the user goes on looking for.
function tooltipList(values) {
  var source = values || []
  var out = []
  var length = 0

  for (var i = 0; i < source.length; i++) {
    var item = tooltipSafe(source[i])
    // The first value is always taken. A single oversized entry is still worth
    // naming, and reporting it only as a count would name nothing at all.
    if (out.length > 0 && length + item.length + 2 > MAX_LINE) break
    length += item.length + (out.length > 0 ? 2 : 0)
    out.push(item)
  }

  var line = out.join(", ")
  var rest = source.length - out.length
  return rest > 0 ? line + ", +" + rest + " more" : line
}

// One tooltip line per condition: what the pocket is doing, what the two
// buttons would do, and then every problem, most actionable first. The pocket
// is the only place these problems surface: a member that never appears
// produces no error anywhere else in the shell.
//
// Every value it interpolates goes through tooltipList(), including the three
// lists that can only hold ids the allowlist already accepted. That those are
// safe is an argument about where they came from, and an argument about
// provenance is exactly what made this tooltip's safety accidental in the first
// place. Here it is a property of the function, and it costs an accepted id
// nothing.
function describe(state) {
  var s = state || {}
  var members = s.members || []
  var rejected = s.rejected || []
  var unreadable = s.unreadable || []
  var missing = s.missing || []
  var anchored = s.anchored || []
  var foreign = s.foreign || []
  var selfHidden = s.selfHidden || []

  // An instance that does not know which bar surface it is on resolved nothing,
  // and every member came back unfound — but it never looked, so saying "not on
  // this bar" would be a claim about widgets that are in fact right there. It
  // gets its own line, and the lines drawn from the resolution are suppressed.
  //
  // Normally a state no one can see, because an instance without a window is on
  // a surface that is not being drawn. It is permanent, and then this line is
  // the only account of it, if the widget ever stops resolving its window at
  // all — losing the `Quickshell` import is the way that happens, and the
  // header of BarWidget.qml is where it is warned about. Kept in step with
  // ownsSlot(): the same condition that makes the pocket own no slot is the one
  // that puts this line up, so the tooltip cannot describe a different pocket
  // than the one on screen.
  var unknown = s.surfaceUnknown === true

  // What the pocket actually holds, not what it was asked to hold. Counting the
  // configuration would let the first line say "holding 3 widgets" directly
  // above three lines explaining that none of them could be used — and this
  // tooltip is the only place any of that surfaces.
  var held = unknown ? 0 : Math.max(0, members.length - missing.length - anchored.length)
  var lines = []

  if (unknown) {
    lines.push("Pocket cannot tell which screen it is on — it is hiding nothing")
  } else if (members.length === 0 && rejected.length === 0 && unreadable.length === 0) {
    lines.push("Pocket is empty — drag a widget onto it, or set `members` on its bar entry")
  } else if (members.length === 0) {
    // Empty, but not for want of being told. Saying "set `members`" here is
    // instructing the user to do the thing they have already done, and the
    // lines below are about to explain why it did not take -- which is the
    // whole reason unreadableEntries() exists.
    lines.push("Pocket holding nothing — nothing in `members` could be used")
  } else if (held === 0) {
    lines.push("Pocket holding nothing — none of the widgets it names can be used")
  } else if (s.pinned) {
    // Ahead of the lock, because the pin wins: a pinned pocket is open whether
    // or not it is locked, and this line describes what is on screen.
    lines.push("Pocket pinned open")
  } else if (s.locked) {
    lines.push("Pocket locked · " + held + " widget" + (held === 1 ? "" : "s"))
  } else if (s.expanded) {
    lines.push("Pocket open")
  } else {
    // "widgets", not "hidden": the host reads this once, as the pointer
    // arrives, and that pointer is what opens the pocket (docs/decisions/0030).
    lines.push("Pocket · " + held + " widget" + (held === 1 ? "" : "s"))
  }

  // What the two buttons do, in one line directly under the first — the one
  // thing on the mark nothing else explains. Each part names what THAT button
  // would do next, so the line changes with the state. Not on an empty pocket,
  // where neither does anything worth saying, unless one of them is what is
  // holding it. The right button is left out where it cannot write
  // (`lockable`), even as the unlock of a lock set by hand, because a hint for
  // a click that does nothing is a hint that lies. docs/decisions/0030 has why
  // it reads "LMB pin · RMB lock" and no longer names the screen.
  if (!unknown && (held > 0 || s.pinned || s.locked)) {
    var hints = [s.pinned ? "LMB unpin" : "LMB pin"]
    if (s.lockable !== false) hints.push(s.locked ? "RMB unlock" : "RMB lock")
    lines.push(hints.join(" · "))
  }
  // Ahead of the rejected line, because it is the earlier failure: these
  // entries never became an id at all, so nothing downstream had anything to
  // refuse. Positions rather than values, for the reason unreadableEntries()
  // gives.
  if (unreadable.length > 0) lines.push("Not a member entry: " + tooltipList(unreadable))
  if (rejected.length > 0) lines.push("Not a widget id: " + tooltipList(rejected))
  if (!unknown && missing.length > 0) lines.push("Not on this bar: " + tooltipList(missing))
  if (!unknown && anchored.length > 0) lines.push("Refused, it is the center anchor: " + tooltipList(anchored))
  if (!unknown && foreign.length > 0) lines.push("In another section, so hiding it looks arbitrary: " + tooltipList(foreign))
  // A one-way door, and the only line here that tells the user the gesture will
  // not get them back out. The bar starts a drag only on a slot it is drawing,
  // so a member whose own widget has hidden itself cannot be dragged anywhere —
  // and from the outside it is indistinguishable from one the pocket is holding.
  if (!unknown && selfHidden.length > 0)
    lines.push("Hiding itself, so it cannot be dragged out — edit `members` to release it: "
      + tooltipList(selfHidden))
  // Named rather than repaired. Moving another widget's entry needs a write
  // this shell no longer grants an installed plugin, so the standing invariant
  // that used to put it back silently has nothing to act with — and a rule that
  // stops working must say so rather than simply stop.
  if (!unknown && typeof s.misplaced === "string" && s.misplaced !== "")
    lines.push("On the wrong side of the mark, and this shell will not let Pocket move it: "
      + tooltipSafe(s.misplaced))
  if (s.duplicateInstances) lines.push("A second Pocket entry exists — they will fight over shared members")

  return lines.join("\n")
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { isWidgetId: isWidgetId, toList: toList, parseMembers: parseMembers,
                     rejectedMembers: rejectedMembers, unreadableEntries: unreadableEntries,
                     revealFraction: revealFraction, revealExtent: revealExtent,
                     cascadeRanks: cascadeRanks,
                     tooltipSafe: tooltipSafe, tooltipList: tooltipList,
                     describe: describe, entryIdOf: entryIdOf, orderMembers: orderMembers,
                     withoutMember: withoutMember, nextMembers: nextMembers,
                     membersValue: membersValue, dropDecision: dropDecision,
                     setMembersOnEntry: setMembersOnEntry, setEntrySetting: setEntrySetting,
                     countEntries: countEntries,
                     mayWrite: mayWrite, firstMisplacedMember: firstMisplacedMember,
                     hasRun: hasRun,
                     placeMemberBesideSelf: placeMemberBesideSelf,
                     steerDropAfter: steerDropAfter, sameMarkerRect: sameMarkerRect,
                     gapTouchesMember: gapTouchesMember, ownsSlot: ownsSlot,
                     membersInLayoutOrder: membersInLayoutOrder,
                     mergedEntrySettings: mergedEntrySettings,
                     ownEntrySettings: ownEntrySettings,
                     screenKey: screenKey, screenKeyAfter: screenKeyAfter,
                     screenList: screenList, onScreen: onScreen,
                     withScreen: withScreen,
                     reservedEntryKeys: RESERVED_ENTRY_KEYS,
                     nearestDropTarget: nearestDropTarget }
}
