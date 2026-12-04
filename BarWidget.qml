import QtQuick
// For the `Layout` attached properties of a slot that a section layout sizes,
// and to recognise such a layout (layoutSized()).
import QtQuick.Layouts
// Quickshell, not just its submodules: the QsWindow attached property used to
// tell this bar surface from the one on the other monitor lives in the base
// module, and without it the lookup silently yields null — at which point one
// screen's pocket would drive the other screen's widgets.
import Quickshell
import Quickshell.Io
import qs.Commons
// Qualified, because QtQuick has a `Color` singleton of its own and on Qt 6.12
// it shadows the shell's: a bare `Color.accent` reads undefined. The host's own
// files import it the same way.
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// A bar widget that tucks its neighbours away.
//
// It never moves a widget. The members stay exactly where the user put them in
// `bar.layout`, in their own module slots, built by the bar itself — the pocket
// flips `visible` on those slots, and a Row does not lay out an invisible child.
// On the way in and out it also drives their opacity, scale and extent, and
// hands the extent back to the slot once they are out. That is the whole
// mechanism, and it is the reason every Omarchy tool keeps telling the truth
// about a tucked-away widget: `inBar` still finds it, `findPanelWidget` still
// finds it, its settings still live on its own entry.
//
// Membership can be changed by dragging, and that is what the pocket writes:
// its own `members` key, on its own layout entry, through the host's own config
// mutator — and its per-screen `pinned` and `locked` lists the same way. The
// gesture itself belongs to the bar — the pocket only reads the drop marker the
// bar is already drawing. See
// docs/decisions/0001-pocket-writes-its-own-members.md, 0020 and 0021.
//
// The alternative — mounting other widgets' components inside this one — is
// what ianswope.stack does, and it forces the members out of `bar.layout`,
// which is where all four of its defects come from.
BarWidget {
  id: root
  moduleName: "jrmmhm.pocket"

  // ------------------------------------------------------------- settings

  readonly property var memberIds: Model.parseMembers(setting("members", ""), root.moduleName)
  readonly property var rejectedIds: Model.rejectedMembers(setting("members", ""), root.moduleName)

  // Positions of entries the parser could not read at all. They are dropped
  // inside toList(), which runs before rejectedIds can see anything, so without
  // this a `members` list made only of them left the tooltip reporting an empty
  // pocket to someone who had configured four widgets.
  readonly property var unreadableAt: Model.unreadableEntries(setting("members", ""))

  // A hot reload can hand this pocket settings older than shell.json. The host
  // patches an inline change into the running widget but not into its slot's
  // entry, and a reload injects that entry again (omacom/omarchy#7691). The
  // next pin or drag would then put the old members and pins back, because the
  // inline write rebuilds the entry from `settings` (0019). So the pocket reads
  // its own entry from the file, and while the host is still handing it the
  // slot's frozen copy, takes the file's instead. docs/decisions/0025.
  property string configPath: Quickshell.env("HOME") + "/.config/omarchy/shell.json"

  // The file's copy once it has been taken over, or null.
  property var adoptedSettings: null

  // Set when the slot's own `moduleSettings` changes. A host whose slots follow
  // their entry (the fix in omacom/omarchy#7692) never injects a frozen copy,
  // and the file is left be.
  property bool slotTracksEntry: false

  // Whether the file has been asked about the `settings` held now. The order
  // repair writes on its own, from `settings`, so it waits for this: run on
  // the frozen copy it would put that copy back into the file a turn after a
  // reload.
  property bool settingsChecked: false

  // Not before this pocket has found its slot: the frozen copy is the slot's,
  // and a walk can find it late. Asked again the moment it does.
  function reconcileSettings() {
    if (!root.ownSlot) return
    root.adoptFileSettings()
    root.settingsChecked = true
  }

  // A click on the mark, a drag, a drop or a write that comes before the
  // timer asks the file first, so none of them acts on the frozen copy.
  function settleSettings() {
    if (!root.settingsChecked) root.reconcileSettings()
  }

  onOwnSlotChanged: reconcileTimer.restart()

  // Only `settings` the host injected from the slot's entry, or the copy taken
  // over from the file, are replaced. Anything else came from the host's delta
  // path and is newer than both. Told apart by identity: the host injects the
  // slot's own object, and a delta is always a new one, even one equal in value.
  //
  // The file is read here and nowhere else, fresh, a moment after the pocket is
  // born or finds its slot: the file lags the host's own config (0025).
  function adoptFileSettings() {
    var slot = root.ownSlot
    if (root.slotTracksEntry || !("moduleSettings" in slot)) return
    var current = root.settings
    if (current !== slot.moduleSettings && current !== root.adoptedSettings) return
    configFile.reload()
    var onDisk = Model.ownEntrySettings(configFile.text(), root.moduleName)
    if (onDisk === null || JSON.stringify(onDisk) === JSON.stringify(current)) return
    root.adoptedSettings = onDisk
    root.settings = onDisk
  }

  Connections {
    target: root.ownSlot
    ignoreUnknownSignals: true
    function onModuleSettingsChanged() { root.slotTracksEntry = true }
  }

  FileView {
    id: configFile
    path: root.configPath
    // Read on demand only, and then at once: reload() blocks with this.
    preload: false
    blockAllReads: true
    printErrors: false
  }

  Timer {
    id: reconcileTimer
    interval: 1000
    repeat: false
    onTriggered: root.reconcileSettings()
  }

  // ------------------------------------------------------------- identity

  // The bar exists once per monitor and every surface's slots land in the same
  // `bar.moduleSlots` array, so a pocket has to filter to its own window or it
  // would hide the other screen's widgets too.
  //
  // Null is a state, not an impossibility: a dying instance loses its window
  // while its bindings still run, and a live surface loses its window for as
  // long as a monitor move unmaps it. Both are answered in Model.ownsSlot(),
  // which matches nothing rather than everything. See docs/decisions/0005.
  readonly property var ownWindow: root.QsWindow ? root.QsWindow.window : null

  // Whether the host publishes the two helpers that tell one bar surface's
  // slots from another's. A custom bar need not, and then there is nothing to
  // filter with and one answer to give.
  readonly property bool hostComparesWindows: !!bar
    && typeof bar.slotWindow === "function" && typeof bar.sameWindow === "function"

  // This instance does not know which bar surface it is on. Deliberately not
  // conditioned on the host as well: ownsSlot() refuses on an unknown window
  // whatever the host can do, so conditioning the tooltip differently would let
  // it describe a pocket other than the one on screen.
  readonly property bool surfaceUnknown: ownWindow === null

  // Which screen this pocket is on, by a name that survives a restart and a
  // replug: what the per-screen `pinned` and `locked` lists are keyed by.
  // Model.screenKey() owns the rule, docs/decisions/0021 the measurement.
  readonly property string liveScreenKey: Model.screenKey(root.ownWindow ? root.ownWindow.screen : null)

  // Latched rather than bound. A monitor move unmaps the surface for a moment
  // (0005), and a name that went blank for that moment would drop the pin and
  // the lock and bring them back in whatever order the bindings run — a pinned
  // and locked pocket would fold and reopen on every undock. Writable, so that
  // tests/qml can put two screens' pockets in one offscreen window.
  property string screenKey: ""
  onLiveScreenKeyChanged: screenKey = Model.screenKeyAfter(screenKey, liveScreenKey)

  function canonical(id) {
    return bar && typeof bar.canonicalWidgetId === "function"
      ? bar.canonicalWidgetId(String(id || ""))
      : String(id || "")
  }

  // A custom bar may not carry centerAnchor at all; treat that as "no anchor".
  //
  // The facade does not carry it either, but the shell it hands over publishes
  // the whole bar config as a detached copy, and the anchor is in there. It is
  // refreshed on registry events rather than on every config change, so it can
  // lag a hand-edited `centerAnchor` — which is why it is not the only guard;
  // anchoredByStructure() below answers from the scene, which cannot lag.
  readonly property string anchorId: {
    if (bar && ("centerAnchor" in bar)) return canonical(bar.centerAnchor)
    var config = bar && bar.shell ? bar.shell.barConfig : null
    return config && typeof config.centerAnchor === "string" ? canonical(config.centerAnchor) : ""
  }

  // Whether a slot is the centre anchor, decided by where it hangs rather than
  // by its id. The anchored slot is mounted directly beside the section loaders,
  // while every ordinary slot is laid out by a `Row` or a `Column` — and those
  // carry `spacing`. That one slot is the only place in Bar.qml where a slot's
  // `visible` holds a binding of the host's own, so writing it would destroy
  // that binding for the rest of the session with nothing to report it.
  //
  // Asked only where the host is present and does not publish `centerAnchor`.
  // Both halves are needed: `bar` is null until the host injects it, on every
  // version, so testing the property alone would arm this against a bar that
  // does publish an anchor and would refuse a centre member the previous
  // behaviour hid. That is the one place this could have changed behaviour on
  // an older Omarchy, and the hard requirement is that it does not.
  //
  // A slot that a section layout sizes is in a section by construction. From
  // Omarchy 4.5.0 on every section is a GridLayout, which has no `spacing`
  // either, and there is no centre anchor at all: asked by `spacing` alone,
  // every member in `center` was refused (docs/decisions/0027).
  function anchoredByStructure(slot) {
    if (!bar) return false
    if ("centerAnchor" in bar) return false
    if (!slot || String(slot.region || "") !== "center") return false
    if (root.layoutSized(slot)) return false
    var holder = slot.parent
    return !holder || holder.spacing === undefined
  }

  // ----------------------------------------------------------- resolution

  // Reading `barSlots` and `bar.centerAnchor` inside the binding is what makes
  // this reactive: the array is replaced on every register/unregister, so a
  // layout rebuild — which destroys and recreates every slot — re-runs this and
  // lets apply() re-assert the tucked state the rebuild reset.
  readonly property var resolution: {
    var slots = root.barSlots
    var ids = root.memberIds
    var anchor = root.anchorId
    var mine = root.ownWindow

    var found = [], missing = [], anchored = [], foreign = []

    for (var i = 0; i < ids.length; i++) {
      var want = root.canonical(ids[i])
      var hit = null

      for (var j = 0; j < slots.length; j++) {
        var slot = slots[j]
        if (!slot || root.canonical(slot.moduleName) !== want) continue
        if (!Model.ownsSlot({
              hostComparesWindows: root.hostComparesWindows,
              surfaceKnown: mine !== null,
              sameWindow: root.hostComparesWindows && mine !== null
                ? bar.sameWindow(bar.slotWindow(slot), mine) : false
            })) continue
        hit = slot
        break
      }

      if (hit === null) { missing.push(ids[i]); continue }

      // The anchored center slot is the one place in Bar.qml where a module
      // slot's `visible` carries a binding of the host's own. Writing it would
      // destroy that binding for the rest of the session, and nothing would
      // report it. Refuse instead, and say so in the tooltip.
      if ((anchor !== "" && hit.region === "center" && want === anchor)
          || root.anchoredByStructure(hit)) {
        anchored.push(ids[i])
        continue
      }

      if (hit.region !== root.ownRegion && root.ownRegion !== "") foreign.push(ids[i])

      found.push(hit)
    }

    return { slots: found, missing: missing, anchored: anchored, foreign: foreign }
  }

  // Members whose own widget has hidden itself — the battery with no battery,
  // the bluetooth icon with the adapter off, a widget that only appears when it
  // has something to say.
  //
  // It earns a tooltip line because it is a one-way door: the bar starts a drag
  // only on a slot it is drawing, so a member in this state cannot be taken out
  // by the gesture that put it in, on any host, and the only way back is to edit
  // `members`. From the outside it looks exactly like a widget the pocket is
  // holding, so nothing else can tell the user.
  //
  // Two things decide where this may live, and both are load-bearing.
  //
  // It asks `slot.visible` and therefore may NOT sit inside `resolution`:
  // `resolution` feeds apply(), apply() writes `visible` on these very slots,
  // and that is the loop 0002 refused — a cycle through a binding's own writes,
  // whether or not the value ever changes. It sits here, where nothing
  // downstream writes anything. The suite caught it the first time it was put
  // in the wrong place.
  //
  // And it is asked only while the slot IS shown, because `Item.visible` is
  // EFFECTIVE visibility: it reads false whenever an ancestor is invisible, and
  // a collapsed pocket makes the slot invisible — so without that guard every
  // member would report as hiding itself the moment the pocket closed.
  // tests/live.sh caught that one, on the first run against a real bar.
  //
  // The cost is that the line arrives on the second hover rather than the
  // first, which is the snapshot behaviour the README already describes for
  // every line that reports a state the pointer has just caused.
  readonly property var selfHiddenMembers: {
    var list = root.resolution.slots
    var out = []
    for (var i = 0; i < list.length; i++) {
      var slot = list[i]
      if (!slot || slot.visible !== true) continue
      if (slot.activeItem && slot.activeItem.visible === false) out.push(slot.moduleName)
    }
    return out
  }

  // This pocket's own module slot. `activeItem === root` is already exact per
  // instance — every bar surface builds its own — so no window filter belongs
  // here. Identity against this object is also what makes the drop rule below
  // correct on a multi-monitor bar without mapping a single coordinate.
  readonly property var ownSlot: {
    var slots = root.barSlots
    for (var i = 0; i < slots.length; i++) {
      if (slots[i] && slots[i].activeItem === root) return slots[i]
    }
    return null
  }

  // Which section this pocket itself sits in, read off its own slot so a member
  // in a different section can be called out as the layout mistake it is.
  readonly property string ownRegion: ownSlot ? String(ownSlot.region || "") : ""

  // The layout as the bar holds it, which is the only honest answer to "how
  // many pockets are there". Guarded because a custom bar need not have it.
  readonly property var barLayout: bar && ("layoutConfig" in bar) ? bar.layoutConfig : null

  // Whether the host hands out its slot registry at all. Omarchy 4.0.3 stopped
  // doing so for installed plugins: a third-party bar widget is given the
  // capability-scoped `Ui/PluginBarApi` facade instead of the bar, and that
  // facade publishes none of the symbols this file used to read — 0015 lists
  // them. Asked
  // as "is the property there", never as a version number, so a host that gives
  // it back is used again without changing a line here.
  readonly property bool hostPublishesSlots: !!bar && bar.moduleSlots !== undefined
    && bar.moduleSlots !== null

  // This bar surface's own root item, and the anchor for everything the fallback
  // does. Quickshell's content item rather than Qt's `Window.contentItem`: both
  // deliver pointer events — measured on the live bar, one at a time, because
  // measured together only the upper one reports — but the Qt window is
  // destroyed and rebuilt when a monitor moves, while this one is reparented and
  // survives. See docs/decisions/0015.
  readonly property var surfaceRoot: root.QsWindow ? root.QsWindow.contentItem : null

  // A module slot, recognised by what it carries rather than by its type, which
  // is a `component` inside Bar.qml and not nameable from here. All three are
  // required together: the section loader carries `region` alone, and a custom
  // command module carries `moduleName` alone, so either one on its own would
  // collect something that must never be driven.
  function isModuleSlot(item) {
    if (!item) return false
    return item.moduleName !== undefined && item.region !== undefined
      && item.activeItem !== undefined
  }

  function collectSlots(item, out) {
    if (!item) return out
    if (root.isModuleSlot(item)) out.push(item)
    var kids = item.children
    if (kids) {
      for (var i = 0; i < kids.length; i++) root.collectSlots(kids[i], out)
    }
    return out
  }

  // The slots found by walking this surface. Deliberately the WHOLE surface and
  // not this pocket's own row: a member in another section is hidden today, and
  // the centre anchor is mounted beside the section loaders rather than inside
  // one, so a walk over the row alone would silently stop hiding the first and
  // stop refusing the second. 0015 has what the live bar measured.
  //
  // Everything it finds is on this surface by construction — `children` is the
  // visual tree of one window — which is why the fallback needs no window
  // filter at all.
  property var walkedSlots: []

  function sameSlotSet(a, b) {
    if (a.length !== b.length) return false
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
    return true
  }

  // The walk is a snapshot where `bar.moduleSlots` was a live array, and that
  // difference is the whole of this function's reason to exist. The host
  // replaced its array on every register and unregister, so every binding that
  // read it re-ran; nothing re-runs a walk. Slots are created in layout order,
  // so a pocket early in its section — every `left` pocket — completes before
  // the slots after it exist and would find nothing at all.
  //
  // It also has to replace the array only when the set actually changed, which
  // is the other half of matching the host. Assigning a fresh array on every
  // call notifies every downstream binding whether or not anything moved, and
  // `resolution` feeds `apply()`, which re-asserts state that feeds back here:
  // measured as a binding loop on the tooltip — the one surface that exists to
  // explain a pocket that cannot work, dark again, and for the second time.
  function refreshWalk() {
    if (root.hostPublishesSlots) return
    var next = root.collectSlots(root.surfaceRoot, [])
    if (root.sameSlotSet(root.walkedSlots, next)) return
    root.walkedSlots = next
  }

  // Every point where the set of slots can have changed. `callLater` catches the
  // rest of the current build, the timer catches a build that outlives it, and
  // the layout signal catches every later change. A drag adds one more, in the
  // overlay below, because that is the moment the answer has to be right.
  onBarLayoutChanged: {
    root.checkRemoval()
    refreshWalk()
    Qt.callLater(refreshWalk)
    root.attachOverlay()
    root.rearmOverlayHover()
    settle.restart()
  }

  function rearmOverlayHover() {
    var glass = root.overlay
    if (glass && typeof glass.rearmHover === "function") glass.rearmHover()
  }

  onSettingsChanged: {
    refreshWalk()
    // The host can inject the frozen copy again after it was taken over (0025).
    if (root.ownSlot && root.settings === root.ownSlot.moduleSettings && !root.slotTracksEntry) {
      root.settingsChecked = false
      reconcileTimer.restart()
    }
  }

  // The settling pass after any change that rebuilds the bar. It redoes both
  // things a rebuild can leave behind — a walk taken before the later slots
  // existed, and an overlay that could not be built yet — and it
  // is bounded rather than repeating, so a bar that is already correct costs
  // one comparison and nothing else. Both calls are idempotent.
  Timer {
    id: settle
    interval: 250
    repeat: false
    onTriggered: {
      root.refreshWalk()
      root.attachOverlay()
      root.rearmOverlayHover()
    }
  }

  // Every module slot this pocket may look at. On a host that publishes its
  // registry this is exactly what it always was; on one that does not, it is the
  // walk above.
  //
  // Guarded on the property and not on the bar, which is the lesson this
  // property was already carrying: `bar ? bar.moduleSlots : []` guards a null
  // bar and not a renamed one, and a host without it handed `slots.length` an
  // undefined — five TypeErrors per evaluation, and the tooltip that exists to
  // explain a broken pocket was itself the thing that went dark.
  readonly property var barSlots: root.hostPublishesSlots ? bar.moduleSlots : root.walkedSlots

  function layoutIds(region) {
    var entries = root.barLayout ? root.barLayout[region] : null
    var out = []
    if (!entries || typeof entries.length !== "number") return out
    for (var i = 0; i < entries.length; i++) out.push(root.canonical(Model.entryIdOf(entries[i])))
    return out
  }

  // ---------------------------------------------------------------- state

  property bool expanded: false

  // Whether this pocket can keep a per-screen state at all: it knows which
  // screen it is on, and it may write its entry.
  readonly property bool persistsScreenState: root.screenKey !== "" && root.mayWriteMembers

  // Pinned open on this screen. A per-screen setting, so it survives a restart
  // and every rebuild, and it stays on the screen it was set on. The session
  // pin is the old unwritten one, kept for a pocket that cannot persist one —
  // a second Pocket entry, a host with no write left, a screen with no name
  // yet — so the click still does what it says there. docs/decisions/0021.
  property bool sessionPinned: false
  readonly property bool pinned: root.sessionPinned
    || (root.persistsScreenState && Model.onScreen(setting("pinned", ""), root.screenKey))

  // Locked shut on this screen: the pointer no longer opens the pocket. A mode
  // rather than a pointer aid, kept per screen like the pin. Read whether or
  // not this pocket may write, as before: a lock set by hand still holds where
  // the right click cannot lift it. See docs/decisions/0020 and 0021.
  readonly property bool locked: Model.onScreen(setting("locked", ""), root.screenKey)

  // This screen switched on or off in a per-screen list, every other screen
  // left as the write path finds it. A function rather than a value, so the
  // list is read inside the write from the freshest copy that path has
  // (Model.nextValue()): a pocket whose `settings` lag must not drop another
  // screen from a list they share.
  function screenChange(on) {
    var key = root.screenKey
    return function (current) { return Model.withScreen(current, key, on) }
  }

  function setPinned(on) {
    if (on === root.pinned) return
    if (!on) {
      root.sessionPinned = false
      if (root.pinned) root.writeSettings({ pinned: root.screenChange(false) })
      return
    }
    if (root.persistsScreenState && root.writeSettings({ pinned: root.screenChange(true) })) return
    root.sessionPinned = true
  }

  // One write for both keys: locking drops this screen's pin, so the pocket the
  // user just locked actually closes, and a lock and an unpin that landed
  // separately could be split by a refusal or a rebuild between them. Another
  // screen's pin is that screen's and stays.
  function toggleLock() {
    if (!root.persistsScreenState) return
    var lock = !root.locked
    var changes = { locked: root.screenChange(lock) }
    var wasSessionPinned = root.sessionPinned
    if (lock) {
      root.sessionPinned = false
      if (Model.onScreen(setting("pinned", ""), root.screenKey)) changes.pinned = root.screenChange(false)
    }
    if (!root.writeSettings(changes)) {
      root.sessionPinned = wasSessionPinned
      return
    }
    // Asked again after the write, not left to onLockedChanged: the lock and
    // the dropped pin arrive in the same `settings`, and inside the lock's own
    // change handler `pinned` can still answer for the pin a moment ago.
    root.foldIfLocked()
  }

  // Every slot this pocket has currently taken over. Kept as its own list
  // rather than derived from `resolution`, because the restore has to reach
  // slots that have *left* the member list — and, on destruction, slots the
  // binding can no longer be evaluated for.
  property var driven: []

  readonly property bool selfHovered: pocketHover.hovered

  readonly property bool memberHovered: {
    var list = root.resolution.slots
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].hovered) return true
    return false
  }

  // A bar panel covers the whole screen with an input mask while it is open, so
  // no hover reaches the bar at all during that time. Without this the pocket
  // would fold up underneath the panel the user just opened from it.
  //
  // A host that will not say WHOSE panel is open — the facade hands every popout
  // this plugin does not own over as an anonymous `{ foreign: true }` — is asked
  // the member instead: a member whose own widget keeps the host's panel
  // contract (`open()`, `close()`, `opened`, the test Bar.qml's
  // panelNavigationSlots() makes) and reports `opened`. A keybinding opens the
  // focused screen's copy, and the resolution is this surface's slots, so only
  // that screen's pocket opens. Without it a summoned member's panel hung from
  // a hidden slot on every 4.0.3+ host, and the pocket stayed shut — measured,
  // docs/decisions/0022. Asked only for the marker, so a host that hands over
  // the object answers exactly as before.
  readonly property bool memberPanelOpen: {
    var active = bar ? bar.activePopout : null
    if (!active) return false
    var list = root.resolution.slots
    for (var i = 0; i < list.length; i++) {
      var item = list[i] ? list[i].activeItem : null
      if (!item) continue
      if (item === active) return true
      if (active.foreign === true && root.keepsPanelContract(item) && item.opened === true) return true
    }
    return false
  }

  function keepsPanelContract(item) {
    return !!item && typeof item.open === "function" && typeof item.close === "function"
      && item.opened !== undefined
  }

  // The same question for a member that does not keep that contract, on a host
  // that will not say whose panel is open. Such a member's panel cannot be told
  // from anyone else's, so any foreign popout holds the pocket.
  //
  // Holding on it is right: a panel opened from the pocket must not fold the
  // pocket away underneath itself. Opening on it is not — `activePopout` is
  // shell-wide, so every pocket on every monitor would fan out the moment
  // anything anywhere opened a panel, and the README promises nothing opens by
  // itself. Hence `expanded &&`, the same shape and the same reason as
  // dragHoldsOpen below.
  //
  // Only where some member lacks the contract: a member that keeps it is
  // answered exactly by memberPanelOpen above, and holding for it here as well
  // kept a pocket open on one screen for a panel opened on another.
  readonly property bool foreignPanelHold: {
    if (!root.expanded) return false
    var active = bar ? bar.activePopout : null
    if (!active || active.foreign !== true) return false
    var list = root.resolution.slots
    for (var i = 0; i < list.length; i++) {
      var item = list[i] ? list[i].activeItem : null
      if (item && !root.keepsPanelContract(item)) return true
    }
    return false
  }

  // Requiring `expanded` means this can only ever keep the pocket open, never
  // open it. It is needed because hover is not something to fall back on
  // during a drag: Qt delivers no hover events at all while another item holds
  // the mouse grab, so every hover flag is frozen at whatever it last was.
  readonly property bool dragHoldsOpen: expanded && dragSource !== null

  // The lock takes away the pointer's two terms and nothing else. The pin still
  // wins, because it is the click the user made last on this screen; a member's
  // panel still opens it, because a panel summoned by keybinding is asked for
  // and has to hang from a widget that is drawn.
  readonly property bool holdOpen: pinned || (!locked && (selfHovered || memberHovered))
    || memberPanelOpen || foreignPanelHold || dragHoldsOpen

  // Counted off the layout rather than off live instances. `bar.moduleWidgets`
  // counts what is mounted, and the bar is built once per monitor — plus a
  // second time for every center widget when centerAnchor is set — so it
  // reported a second pocket on every setup with more than one screen.
  readonly property bool duplicateInstances: Model.countEntries(root.barLayout, root.moduleName) > 1

  // Whether this pocket may act on the layout at all — one property rather than
  // the same pair of conditions repeated at each call site, because the drop
  // steering below has to refuse in exactly the cases the writes refuse in. Two
  // copies of that rule drifting apart is what would let the pocket move a
  // widget the user did not aim there and then not record it as a member.
  readonly property bool mayWriteMembers: Model.mayWrite(root.barLayout, root.moduleName)
    && root.ownRegion !== ""

  // ------------------------------------------------------- pointer overlay

  // An invisible, non-painting item spanning this bar surface, carrying the two
  // pointer handlers that answer what the host stopped answering: where the
  // pointer is while it is NOT pressed (what the fold guard asks, see
  // pointerOnRun()), and where it is WHILE another item holds the mouse grab
  // (the drag the host described with `barDragTarget`).
  //
  // Both halves are needed and neither substitutes for the other. Qt delivers
  // hover only while no exclusive grabber exists — the same line sits in every
  // release from 6.5 to 6.11, so it is a design and not a bug — and a
  // PointHandler answers only while a point is pressed, resetting its position
  // to (0,0) on release. A PointHandler that takes a PASSIVE grab keeps
  // receiving every move and the release regardless of the foreign exclusive
  // grab, which is what makes the drag readable at all.
  //
  // It has to hang here rather than on this widget: the passive grab is only
  // available to an item hit at press time, before the slot's own MouseArea
  // grabs, and in reverse paint order that means an item above the whole bar.
  // Measured on the live bar: continuous positions throughout a drag, correct
  // drag source, and no effect on the host's own gesture.
  //
  // Created only where the host has stopped publishing the drag, so a bar that
  // still does gets no overlay at all and behaves exactly as before.
  property var overlay: null

  readonly property bool overlayWanted: !!bar && !("barDragSource" in bar)

  readonly property string overlayName: "jrmmhm.pocket.overlay"

  Component {
    id: overlayComponent

    Item {
      id: glass
      objectName: root.overlayName
      z: 99999

      // Owned by the one pocket instance that built it, and destroyed by that
      // instance and no other. Every handler body below runs in the QML context
      // of the instance that CREATED this item and dies with it. Shared between
      // the instances of a surface, the overlay outlived its creator on the
      // first rebuild, and from then on no press ever reached `pressed`: the
      // gesture worked once per session. See docs/decisions/0017.

      property bool hovered: false
      property bool pressed: false
      property real sceneX: 0
      property real sceneY: 0

      // Parented to the surface root and NOT to this item, which is the whole
      // difference between a bar that still hovers and one that does not.
      //
      // Qt walks a hover down the children in reverse paint order, and
      // `deliverHoverEventRecursive` breaks out of that loop as soon as any
      // HoverHandler reports itself hovered — `blocking` only decides whether
      // the walk stops entirely, not whether it skips the remaining SIBLINGS.
      // This item sits above the whole bar by construction, so a handler here
      // was visited first every time and the bar underneath never saw a hover
      // at all: the mark stopped fanning out on pointer, and nothing in the
      // plugin could tell, because from the inside it simply never happened.
      // Measured on the live bar, and the reason the earlier build appeared to
      // work is that its overlay was never built.
      //
      // The same function says where a handler may sit without doing that:
      // "Don't propagate to siblings, only to ancestors". An ancestor is
      // served after its children, so this sees every pointer on the surface
      // and takes none of them away. It is also where the host puts its own
      // bar hover — a HoverHandler on the bar's strip-filling loader.
      HoverHandler {
        id: surfaceHover
        parent: glass.parent
        blocking: false
        onHoveredChanged: glass.hovered = hovered
        onPointChanged: {
          if (glass.pressed) return
          glass.sceneX = point.scenePosition.x
          glass.sceneY = point.scenePosition.y
        }
      }

      // For tests/qml/facade.qml, which has to reach the handler from outside to
      // see that it goes with this item and that a surviving one stays armed.
      readonly property var hoverHandler: surfaceHover

      // A bar rebuild destroys and recreates every item on this surface while a
      // hover is in flight, and Qt's hover bookkeeping does not always survive
      // it: measured on the live bar as `hovered` stuck true at a frozen
      // position on the one surface the drop happened on, with no leave event
      // ever arriving. A frozen position over the run would hold the pocket
      // open for the rest of the session.
      //
      // Re-arming is the reset: a disabled handler drops its hover, and an
      // enabled one takes it again from the next pointer event. The cost is one
      // stale `false` for a pointer that is resting on the bar and not moving,
      // and it is a cost worth paying — while the pointer is on the pocket or on
      // one of its members, `holdOpen` holds it open through their own hover.
      function rearmHover() {
        surfaceHover.enabled = false
        glass.hovered = false
        surfaceHover.enabled = true
      }

      // The handler is declared here but reparented onto the surface root, and
      // that moves its ownership with it: destroying this item does NOT destroy
      // the handler. Measured — it is still there afterwards, and `destroy()`
      // does not take it either, because `destroy()` only works on objects that
      // were created dynamically. With one overlay per instance that would leave
      // a live handler on the surface for every rebuild, so it is handed back
      // before this item goes: switched off, and parented to this item again,
      // which takes its ownership back with it. Measured: gone with the item.
      function retire() {
        surfaceHover.enabled = false
        surfaceHover.parent = glass
      }

      PointHandler {
        // target: null keeps it a pure observer — it moves nothing and takes no
        // exclusive grab, so the bar's own drag is untouched.
        target: null
        onActiveChanged: {
          glass.pressed = active
          if (active) {
            glass.sceneX = point.scenePosition.x
            glass.sceneY = point.scenePosition.y
          }
        }
        onPointChanged: {
          if (!active) return
          glass.sceneX = point.scenePosition.x
          glass.sceneY = point.scenePosition.y
        }
      }
    }
  }

  function attachOverlay() {
    if (!root.overlayWanted || root.overlay !== null) return
    var host = root.surfaceRoot
    if (!host) return
    var glass = overlayComponent.createObject(host)
    if (!glass) return
    glass.width = Qt.binding(function () { return host.width })
    glass.height = Qt.binding(function () { return host.height })
    root.overlay = glass
  }

  // Inline, and only ever this instance's own overlay. Nothing adopts one any
  // more, so there is no claim to wait for — and a Qt.callLater scheduled from
  // an instance that is being destroyed is dropped without a word, which would
  // leave the overlay on the surface for good.
  //
  // Taken off the surface before it is destroyed, because destroy() is
  // deferred: in that gap an item still in the window goes on being
  // hit-tested, and its destructor would reach into the window. The bar takes
  // its own items out of the window before deleting them — measured, an old
  // pocket instance loses its window well before it is destroyed — and this
  // does the same, so no rebuild adds a deferred delete of an item still
  // attached to one. Why that matters is the open question in 0017.
  function detachOverlay() {
    var glass = root.overlay
    root.overlay = null
    if (!glass) return
    glass.retire()
    glass.parent = null
    glass.destroy()
  }

  // A monitor move unmaps the surface and hands back a new root item. The
  // overlay belongs to the old one and is built again on the new one, and the
  // walk was over the old tree, so both are redone here.
  onSurfaceRootChanged: {
    root.detachOverlay()
    root.attachOverlay()
    root.refreshWalk()
  }

  // The host injects `bar` from a callLater after the loader completes, so at
  // Component.onCompleted it is still null and every question asked of it
  // answers as if there were no host at all. Attaching only from there left the
  // overlay unbuilt for the life of the instance: hiding still worked, because
  // the walk needs no host, and the gesture was silently dead — the mark never
  // lit and no drop ever landed, which is exactly the shape of failure this
  // whole change exists to stop shipping.
  //
  // Hung on the capability rather than on `bar` itself, so it also answers the
  // case of a host that hands the drag back later.
  onOverlayWantedChanged: {
    if (root.overlayWanted) root.attachOverlay()
    else root.detachOverlay()
  }

  // ----------------------------------------------------------------- drag

  // The bar already owns widget drag-and-drop, and it publishes the three
  // values it draws its own drop marker from: the slot being dragged, the slot
  // the drop would land on, and which side of that slot the marker sits on.
  // Reading those three is the whole of this feature. The pocket starts no
  // drag, grabs no pointer, and never asks where the cursor is — so what it
  // decides and what the user is looking at cannot disagree.
  //
  // Pointer coordinates were the obvious alternative and are the wrong tool:
  // Qt delivers no hover at all under a mouse grab, scene coordinates are per
  // window, and a bar surface exists per monitor. Object identity has none of
  // those problems.
  // `barDragSource` is guarded on the property for the same reason `barSlots`
  // is, and it was the last one that needed it. Not because anything throws:
  // because `dragHoldsOpen` below asks `dragSource !== null`, and an undefined
  // is not null. A host that renamed this symbol made that term true the first
  // time the pocket opened, `holdOpen` latched, and the fold timer returned
  // early on every tick for the rest of the session — the pocket stayed fanned
  // out with no way to close it. Measured against a bar publishing everything
  // else: `dragHoldsOpen` and `holdOpen` both true with no drag in existence.
  //
  // The remaining three drag reads need no guard and are left alone, which is
  // checkable rather than assumed: `barDragTarget` is only ever read through
  // `!!` or an identity test against a slot, and `barDragAfter` through
  // `=== true`, so an undefined cannot survive either; `barDragTargetGeometry`
  // is read only inside steerDrop(), behind an `in` check.
  readonly property bool hostPublishesDrag: !!bar && ("barDragSource" in bar)

  // The dragged slot, read off the slots themselves. Every ModuleSlot mirrors
  // the host's answer as its own `dragSource`, so the surface still carries it
  // even when the facade does not — and only the surface the drag is ON carries
  // it, which is why exactly one pocket ever acts on a gesture. That is a
  // per-instance input into a rule 0004 asked to keep free of them; it is safe
  // for the reason 0004 gives for `targetIsSelf`, because the instance that is
  // not being aimed at falls through to doing nothing rather than to acting on
  // a conclusion the others did not reach. See docs/decisions/0015.
  readonly property var walkedDragSource: {
    var slots = root.barSlots
    for (var i = 0; i < slots.length; i++) {
      if (slots[i] && slots[i].dragSource === true) return slots[i]
    }
    return null
  }

  // Where the bar would draw its insertion line, computed here because the
  // facade no longer says. The pointer comes from the overlay — hover is dead
  // under the host's grab, a passive grab is not — and the geometry from the
  // slots, which this surface can still see. Everything else about the gesture,
  // including every rule in 0004, 0008 and 0009, is unchanged and reads these
  // two values exactly as it read the host's.
  //
  // Walked in `barSlots` order and not sorted: the host breaks a tie by keeping
  // the first candidate it walked, and adjacent slots sit flush, so the order is
  // part of the answer.
  readonly property var localDrop: {
    if (root.hostPublishesDrag) return null
    var glass = root.overlay
    if (!glass || glass.pressed !== true) return null

    var source = root.walkedDragSource
    if (!source) return null

    var strip = root.barStrip()
    if (!strip) return null

    // Off the bar strip is no target at all, which is what a release outside
    // the bar has to mean — the host makes the same test against the same strip
    // (Bar.qml::moduleDropAtScene). The window is no longer that bound: from
    // Omarchy 4.5.0 on it spans the whole screen.
    var here = strip.mapFromItem(null, glass.sceneX, glass.sceneY)
    if (here.x < 0 || here.x > strip.width || here.y < 0 || here.y > strip.height) return null

    var slots = root.barSlots
    var rows = []
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i]
      if (!slot || slot === source) continue
      // What is not drawn is not a candidate, and a collapsed pocket's own
      // members are exactly that.
      if (slot.visible !== true || slot.width <= 0 || slot.height <= 0) continue
      var at = { x: slot.x, y: slot.y }
      try { at = slot.mapToItem(null, 0, 0) } catch (e) { }
      rows.push({ slot: slot, x: at.x, y: at.y, width: slot.width, height: slot.height })
    }

    return Model.nearestDropTarget(rows, { x: glass.sceneX, y: glass.sceneY },
                                   root.vertical === true)
  }

  // The item the bar paints itself in: this widget's ancestor that hangs
  // directly off the surface root. From Omarchy 4.5.0 on the surface spans its
  // screen and that item is the strip along its edge (Bar.qml::BarPanel's
  // `barStrip`, a notch floor included); before, it filled the window, which
  // was the strip. Found by structure, so neither the bar's size nor its edge
  // has to be known here.
  function barStrip() {
    var top = root.surfaceRoot
    if (!top) return null
    var item = root
    while (item && item.parent !== top) item = item.parent
    return item || top
  }

  readonly property var dragSource: root.hostPublishesDrag ? bar.barDragSource
    : root.walkedDragSource
  readonly property var dragTarget: root.hostPublishesDrag ? (bar ? bar.barDragTarget : null)
    : (root.localDrop ? root.localDrop.slot : null)
  readonly property bool dragAfter: root.hostPublishesDrag ? (bar ? bar.barDragAfter === true : false)
    : (root.localDrop ? root.localDrop.after === true : false)
  readonly property string dragSourceId: dragSource ? canonical(dragSource.moduleName) : ""
  readonly property string dragTargetId: dragTarget ? canonical(dragTarget.moduleName) : ""

  // What this pocket held when the drag began, and what the whole gesture is
  // decided against.
  //
  // Deliberately not the live list. A members-only write is an inline settings
  // change, so the host patches it into EVERY instance's `settings` — including
  // the instances whose falling edge has not run yet, because `clearBarDrag()`
  // nulls `barDragSource` in one statement and the entire cascade, this
  // pocket's write included, happens inside it. The instance the drag is aimed
  // at then recomputes with the member already stripped while its own slot is
  // still the drop target, and `dropDecision()` reads that as a widget arriving
  // from outside: the gesture that has just taken a widget out puts it straight
  // back, within the same handful of milliseconds. It needs a second instance to
  // happen at all, which is why a single-window harness never saw it. Both write
  // recordings and their timings are in docs/decisions/0009.
  //
  // Copied rather than referenced, so that the snapshot does not rest on
  // Model.parseMembers() returning a fresh array on every evaluation.
  property var dragMembers: []

  // Read by the drop decision and by nothing else. What the pocket holds NOW —
  // `resolution`, the tooltip, `misplacedMember`, `membersMisordered` — stays on
  // the live list: those describe the bar, not the gesture, and freezing them
  // would make the tooltip contradict the widgets beside it.
  readonly property var gestureMembers: root.dragSeen ? root.dragMembers : root.memberIds

  // The gap the bar is drawing its line in, answered from ids rather than from
  // this instance's own resolved slots. `resolution` is filtered to one window,
  // and the bar is built once per monitor — reading it here made the instance
  // the drag was NOT on see every member as a stranger and eject it.
  //
  // The last two arguments are what narrows "a member" to "a member of the
  // run": without them the rule cannot tell which side of the mark the group
  // is on, and a member the user has put on the far side reads as the group on
  // both of its own sides — which is the way out of the pocket closing behind
  // it. See docs/decisions/0016.
  readonly property bool dropGapTouchesMember: Model.gapTouchesMember(
    root.layoutIds(root.ownRegion), root.gestureMembers, root.dragTargetId, root.dragAfter,
    root.moduleName, root.membersLeadFromEnd)

  // The slot the bar names when it draws its line against the mark's NEAR edge.
  //
  // Module slots sit flush against one another — Bar.qml lays them out in a
  // `Row` with `spacing: 0` — so that edge is at exactly the same distance from
  // two candidates, and `BarModel.nearestDropTarget()` breaks the tie by
  // keeping the first one it walked. `moduleSlots` is appended in slot creation
  // order, which is layout order, so the pocket loses the tie at its near edge
  // to whatever is drawn before it and wins the one at its far edge. Measured
  // across the whole neighbourhood in docs/decisions/0008.
  //
  // Walked in layout order rather than in `moduleSlots` order, because the two
  // agree everywhere except for the second copy the bar builds of every centre
  // widget when `centerAnchor` is set, whose registration order is its own.
  //
  // Reading `slot.visible` here is not the loop 0002 refused. That one read it
  // inside the binding that writes it; nothing downstream of this one writes
  // `visible` — it reaches the drop decision, the mark's colour and the
  // steering, and stops there.
  readonly property var slotBeforeSelf: {
    var ids = root.layoutIds(root.ownRegion)
    var slots = root.barSlots
    var mine = root.ownWindow
    var last = null
    // A slot answers for one layout entry and then steps aside. The host lets
    // some widgets be added twice — a spacer, the indicators — and taking the
    // first slot carrying the id every time would answer with the earlier copy
    // for both of them: the mark's real neighbour would go unrecognised while
    // a gap further out armed the pocket instead. Slots are created in layout
    // order, so consuming them in that order pairs the nth entry with the nth
    // slot.
    var used = []

    for (var i = 0; i < ids.length; i++) {
      if (ids[i] === root.moduleName) break

      for (var j = 0; j < slots.length; j++) {
        var slot = slots[j]
        if (!slot || slot.region !== root.ownRegion) continue
        if (root.canonical(slot.moduleName) !== ids[i]) continue
        if (used.indexOf(slot) !== -1) continue
        if (!Model.ownsSlot({
              hostComparesWindows: root.hostComparesWindows,
              surfaceKnown: mine !== null,
              sameWindow: root.hostComparesWindows && mine !== null
                ? bar.sameWindow(bar.slotWindow(slot), mine) : false
            })) continue
        // What is not drawn is not a candidate: moduleDropAtScene() skips a
        // slot that is invisible or has no size, so the bar can never name it —
        // and a collapsed pocket's own members are exactly that.
        if (slot.visible !== true || slot.width <= 0 || slot.height <= 0) continue
        used.push(slot)
        last = slot
        break
      }
    }
    return last
  }

  // Aiming at the mark means aiming at either of its two edges. The far one the
  // bar names by this slot; the near one it names by the widget drawn before
  // it, with the marker on that widget's far side — the same gap under its
  // other name. Without the second term the near half of the mark never armed
  // at all, which is what made the README's "from either side" untrue for half
  // the icon while 0002 believed it had settled the question.
  //
  // Both terms are object identity against slots this instance can see, so the
  // instance that is not being aimed at still falls through to doing nothing.
  // That is the property 0004 asks the `add` branch to keep, and the reason the
  // steering below may still be hung on the narrower of the two.
  readonly property bool aimsAtSelf: !!root.dragTarget
    && (root.dragTarget === root.ownSlot
        || (root.dragAfter && root.dragTarget === root.slotBeforeSelf))

  // Aiming at the gap the members occupy, which on a host that cannot be
  // steered is the only gap a widget may join from.
  //
  // With steering, "from either side" is honest: a far-side arrival is placed
  // against the pocket, and where the override does not apply the standing
  // invariant pulls it back. Neither is available once the host refuses a write
  // to another widget's entry — so a far-side release would leave the widget on
  // the far side for good, splitting the run around the mark and, worse, making
  // "drag a member past the mark to take it out" stop working there, because the
  // gap past the mark would then have a member against it.
  //
  // Refusing that release is the smaller loss, and it is not a silent one: this
  // is the same predicate that lights the mark, so the far half simply does not
  // light and the answer is visible before the button comes up. See
  // docs/decisions/0015; docs/decisions/0002 gains the amendment.
  readonly property bool aimsAtNearSide: {
    if (!root.dragTarget) return false
    var atSelf = root.dragTarget === root.ownSlot
    if (root.membersLeadFromEnd) {
      return (atSelf && !root.dragAfter)
        || (root.dragAfter && root.dragTarget === root.slotBeforeSelf)
    }
    return atSelf && root.dragAfter
  }

  readonly property string dropIntent: {
    if (!root.dragSource) return "none"
    return Model.dropDecision({
      sourceId: root.dragSourceId,
      selfId: root.moduleName,
      anchorId: root.anchorId,
      members: root.gestureMembers,
      targetIsSelf: root.hostPublishesDrag ? root.aimsAtSelf : root.aimsAtNearSide,
      hasTarget: !!root.dragTarget,
      gapTouchesMember: root.dropGapTouchesMember
    })
  }

  // Lit while a release would take a widget in. `mayWriteMembers` is what
  // commitDrop() checks, and until now the light did not: a bar carrying a
  // second pocket entry lit the mark and then wrote nothing, which is the one
  // thing the light is not allowed to do.
  readonly property bool dropArmed: dropIntent === "add" && mayWriteMembers

  // Lit while a release would let a member go. Unlike the add above, this
  // answer is taken from ids alone (0004), so every screen's pocket reaches it
  // in the same instant — the light has to ask separately whether the drag is
  // on this surface. The resolved member slots are already filtered to it, so
  // asking them costs no further reading of the host.
  readonly property bool dropReleases: dropIntent === "remove" && mayWriteMembers
    && root.resolution.slots.indexOf(root.dragSource) !== -1

  // What the drag last meant. The decision has to be taken when the drag ENDS,
  // and Bar.qml clears every drag property in one breath at that moment.
  property string pendingIntent: "none"
  property string pendingId: ""
  property bool dragSeen: false

  // From Omarchy 4.5.0 on, Bar.qml no longer clears the drag in its release
  // handler: the released widget's ghost glides to where it lands, and only
  // then is the drag cleared (Bar.qml::settleBarDrag; 0026 has the length).
  // The overlay sees the button come up at the start of that glide, the drop
  // target goes with it, and an intent recomputed then reads "no target,
  // nothing to do" — every drop came to nothing, and the host moved the widget
  // all the same.
  //
  // So on the overlay's path the intent is taken only while the button is
  // down, and sealed the moment it comes up during a drag: a new press during
  // the glide (which is what makes the host finish it) must not re-aim a drop
  // already released. The seal is lifted when the drag ends. A host that
  // publishes the drag itself answers until it clears it, as before.
  property bool intentSealed: false

  readonly property bool overlayPressed: !!root.overlay && root.overlay.pressed === true

  onOverlayPressedChanged: {
    if (!root.overlayPressed && root.dragSource && !root.hostPublishesDrag) root.intentSealed = true
  }

  onDropIntentChanged: {
    if (!root.dragSource) return
    // Asked of the overlay directly: which of this handler and the seal's runs
    // first when the button comes up is the engine's to choose.
    if (!root.hostPublishesDrag
        && (root.intentSealed || !root.overlay || root.overlay.pressed !== true)) return
    root.pendingIntent = root.dropIntent
    root.pendingId = root.dragSourceId
  }

  // The mark stays with its run. The bar moves only the entry that is dragged,
  // so a mark dragged away leaves its members where they were, fanning out
  // apart from it, and a mark dropped between them splits the run. Neither can
  // be repaired afterwards: from 4.0.3 on the host lets a plugin write no other
  // widget's entry. So the drag is refused instead, while a member stands
  // against the mark; a mark already apart from its members, or an empty one,
  // still moves. docs/decisions/0024.
  readonly property bool draggingSelf: !!root.dragSource && root.dragSource === root.ownSlot

  onDraggingSelfChanged: {
    if (!root.draggingSelf) return
    root.settleSettings()
    if (!Model.hasRun(root.layoutIds(root.ownRegion), root.moduleName, root.memberIds,
                      root.membersLeadFromEnd)) return
    // Not from here. This runs inside Bar.qml's position handler, at the line
    // that names the drag source, and the handler goes on to set `dragging`
    // after it: cancelled now, that flag would outlive the grab, and the next
    // press on the mark would drop it wherever the pointer went.
    Qt.callLater(root.refuseSelfDrag)
  }

  // Disabling an item takes the pointer grab from everything in it, so the
  // bar's MouseArea gets `canceled` instead of `released` and drops nothing.
  // Asked again, because the button may have come up in the meantime.
  function refuseSelfDrag() {
    var slot = root.ownSlot
    if (!slot || !root.draggingSelf) return
    slot.enabled = false
    slot.enabled = true
  }

  // The slot this drag lifted, and whether it was one this pocket hides. The
  // slot and not its id: the host lets one id be added twice, and pulling the
  // other copy off the bar must not touch the member.
  property var dragSlot: null
  property bool dragSlotDriven: false

  onDragSourceChanged: {
    if (root.dragSource) {
      // Before the snapshot every decision of this drag is made from.
      root.settleSettings()
      root.intentSealed = false
      root.dragSeen = true
      root.dragMembers = root.memberIds.slice()
      root.dragSlot = root.dragSource
      root.dragSlotDriven = root.driven.indexOf(root.dragSource) !== -1
      return
    }

    // A widget let go of past the host's removal threshold: the host says so
    // on its slot before it clears the drag (Bar.qml::removeBarDrag), and that
    // release is no drop. A member removed this way is forgotten once its
    // entry has left the layout (awaitRemoval()). A host without the property
    // reads undefined here and goes on as before.
    var lifted = root.dragSlot
    var removed = !!lifted && lifted.removalPending === true
    var removedMember = removed && root.dragSlotDriven ? root.canonical(lifted.moduleName) : ""
    root.dragSlot = null
    root.dragSlotDriven = false

    // Always cleared on the falling edge. Bar.qml calls clearBarDrag() on every
    // press too, and a sample left from the previous drag must never be able to
    // decide the next one.
    //
    // The intent is read before the snapshot is dropped, because dropping it
    // re-evaluates dropIntent synchronously. Nothing comes of that today — the
    // drag source is already null and the binding refuses on it — but the two
    // lines are in this order on purpose and not by accident.
    var intent = root.dragSeen ? root.pendingIntent : "none"
    var id = root.pendingId
    root.intentSealed = false
    root.dragSeen = false
    root.dragMembers = []
    root.pendingIntent = "none"
    root.pendingId = ""
    if (removed) {
      if (removedMember !== "") root.awaitRemoval(removedMember)
      return
    }
    if (intent !== "none") root.commitDrop(intent, id)
  }

  // ------------------------------------------------- removed off the bar

  // A member the host has announced it is removing, and how many entries
  // carried its id when it did. The host writes the removal only once the
  // widget's poof has played (Bar.qml::poofTimer, commitBarRemoval), and it can
  // fail to: the layout may have changed under it, or the shell gone away. So
  // the member is forgotten when one of its entries has actually left the
  // layout, and the announcement lapses after `removalPatience` without one.
  // An entry that leaves later is not this gesture's doing. docs/decisions/0027.
  property string removalId: ""
  property int removalCount: 0
  property int removalPatience: 3000

  Timer {
    id: removalTimer
    interval: root.removalPatience
    onTriggered: root.removalId = ""
  }

  function awaitRemoval(id) {
    root.removalId = id
    root.removalCount = root.entriesNamed(id)
    removalTimer.restart()
  }

  // Every section, not only the three Model.countEntries() knows: from 4.5.0
  // on the layout has centerBegin, centerEnd and the tray's as well.
  function entriesNamed(id) {
    var layout = root.barLayout
    var n = 0
    if (!layout) return 0
    for (var region in layout) {
      var entries = layout[region]
      if (!entries || typeof entries === "string" || typeof entries.length !== "number") continue
      for (var i = 0; i < entries.length; i++)
        if (root.canonical(Model.entryIdOf(entries[i])) === id) n++
    }
    return n
  }

  function checkRemoval() {
    if (root.removalId === "") return
    if (root.entriesNamed(root.removalId) >= root.removalCount) return
    var id = root.removalId
    root.removalId = ""
    removalTimer.stop()
    root.forgetRemoved(id)
  }

  // That one id out of `members`, and nothing else: no reordering, and a
  // member that is missing for another reason stays named.
  function forgetRemoved(id) {
    if (!root.mayWriteMembers) return
    root.settleSettings()
    var raw = root.setting("members", "")
    var list = Model.toList(raw)
    var next = Model.withoutMember(list, id)
    if (next.length === list.length) return
    root.writeMembers(Model.membersValue(next, raw))
  }

  // -------------------------------------------------------- drop steering

  // Left to itself, the bar places a widget where its own drop marker said, so
  // one aimed at the pocket from the far side lands on the far side and the
  // invariant below has to move it back — a second layout write, and therefore
  // a second full rebuild of every widget on every monitor. Told where the
  // widget belongs while the drag is still running, the bar places it correctly
  // the first time and the invariant finds nothing to do.
  //
  // Everything here is optional by construction. A missing property or a
  // renamed dropMarkerRect() makes the override stop applying, and the
  // invariant still produces the correct layout — one rebuild slower. That is
  // why the invariant was not replaced by this. See docs/decisions/0003.

  readonly property var steerAfter: Model.steerDropAfter({
    intent: root.dropIntent,
    aimedAtOwnSlot: !!root.dragTarget && root.dragTarget === root.ownSlot,
    nearestAtEnd: root.membersLeadFromEnd,
    mayWrite: root.mayWriteMembers
  })

  // The re-entrancy guard, and the only thing that stops the recursion:
  // steerDrop() writes the two properties whose change signals called it, and
  // Qt delivers those synchronously.
  property bool steering: false

  // Listened to, rather than sampled into a property of this widget's own. A
  // property that reads these two values with a handler that writes them back
  // is a cycle through that property's own binding: Qt finds its update()
  // re-entered, prints "Binding loop detected" and SKIPS the re-evaluation, so
  // the flag above was never even reached. The near miss is measured too:
  // hanging the handlers on the mirror properties this file already has
  // (`dragAfter`) loops in exactly the same way, because any binding that
  // transitively depends on what its handler writes does. docs/decisions/0006
  // has the engine version and the counts.
  //
  // Both signals call the same function and that function re-asserts BOTH
  // values, so a change to either fixes both. Bar.qml writes them one after the
  // other on every pointer move, and reacting to only one would make the
  // outcome depend on which it writes last: reverse those two assignments and
  // the bar would draw its insertion line on one side of the pocket while
  // placing the widget on the other. A marker that lies is worse than no
  // override at all.
  //
  // ignoreUnknownSignals is what keeps this host access optional like every
  // other one here: a custom bar that publishes neither property gets silence.
  Connections {
    target: root.bar
    ignoreUnknownSignals: true
    function onBarDragAfterChanged() { root.steerDrop() }
    function onBarDragTargetGeometryChanged() { root.steerDrop() }
  }

  function steerDrop() {
    if (root.steering) return
    if (!root.steerAfter) return
    if (!bar || !("barDragAfter" in bar) || !("barDragTargetGeometry" in bar)) return
    if (typeof bar.dropMarkerRect !== "function") return

    var want = root.steerAfter.after
    var rect = bar.dropMarkerRect(root.ownSlot, want)
    if (!rect) return

    // The rect is compared field by field, not by identity: dropMarkerRect()
    // returns a fresh object every call. Comparing only `after` would not do
    // either — in the order Bar.qml writes today the `after` assignment
    // triggers this, and the geometry assignment that follows would then find
    // `after` already correct and stop, leaving the line drawn on the side the
    // widget is not going to.
    if (bar.barDragAfter === want && Model.sameMarkerRect(bar.barDragTargetGeometry, rect)) return

    // Guarded so a host that turned one of these readonly cannot leave the flag
    // latched and the override off for the rest of the session. Both values are
    // applied or neither: the write that decides the placement goes first, so a
    // refusal there applies nothing at all, and a refusal on the geometry is
    // rolled back. Leaving that one half-written is the one outcome this
    // override must never produce — measured against a host with a readonly
    // geometry, it placed the widget against the pocket while the bar kept
    // drawing its line on the far side. The invariant below carries the result
    // either way. `finally` would say this more directly, but Qt 5's qmlformat
    // segfaults on it, and that is the parser named in the README.
    root.steering = true
    var hostAfter = bar.barDragAfter
    try {
      bar.barDragAfter = want
      bar.barDragTargetGeometry = rect
    } catch (e) {
      try { bar.barDragAfter = hostAfter } catch (e2) { }
    }
    root.steering = false
  }

  // ---------------------------------------------------------- persistence

  // The widget just taken in, held visible until the bar's own release handler
  // has returned. Qt cancels a pressed MouseArea the moment its item becomes
  // invisible, and that MouseArea is still mid-release: hiding the slot any
  // earlier revokes its grab, which clears the bar's click suppression and
  // turns the drop into a click on the widget that was dropped. Dropping the
  // power widget into the pocket would open the power menu.
  property string heldVisibleId: ""

  function isHeld(slot) {
    return root.heldVisibleId !== "" && !!slot
      && root.canonical(slot.moduleName) === root.heldVisibleId
  }

  function releaseVisibleHold() {
    if (root.heldVisibleId === "") return
    root.heldVisibleId = ""
    root.apply()
  }

  // Whether the host's own config mutator has ever been observed to run. It is
  // the only honest test available: the trusted bar's mutator returns
  // `undefined`, the facade's returns `false` without calling the mutator at
  // all, and the inline writer returns `false` for "nothing to change" as well
  // — so no return value separates "refused" from "did nothing". Whether OUR
  // function body ran does.
  //
  // It gates the placement repair, which is the one write that reaches another
  // widget's entry and therefore the one the fallback cannot carry.
  property bool hostMutatorRuns: true

  // The one place `members` is written, whichever way the host allows.
  //
  // Preferred is the host's own mutator over the whole config, which is what
  // this plugin has always used and what keeps a hand-written entry — a bare id
  // string — working, because setMembersOnEntry() converts it in place.
  //
  // The fallback is the single write an installed plugin still has in Omarchy
  // 4.0.3: an inline update of its OWN entry. It rebuilds the entry from what it
  // is handed, so it is handed the whole entry (see Model.mergedEntrySettings).
  // It cannot match a bare id string, so a hand-written entry of that shape has
  // no write path left there at all — the tooltip is what says so.
  //
  // Every key this plugin owns goes through here — `members`, and the
  // per-screen `pinned` and `locked` — under the same permission, so a second
  // pocket entry refuses all of them. Several keys go out as one write. A
  // value may be a function of the value the entry holds (Model.nextValue()).
  function writeSettings(changes) {
    if (!root.mayWriteMembers) return false
    if (!bar || !bar.shell) return false
    root.settleSettings()

    var region = root.ownRegion
    var selfId = root.moduleName
    var keys = Object.keys(changes)

    if (typeof bar.shell.mutateShellConfig === "function") {
      var written = false
      bar.shell.mutateShellConfig(function (config) {
        var all = true
        for (var i = 0; i < keys.length; i++)
          all = Model.setEntrySetting(config, region, selfId, keys[i], changes[keys[i]]) && all
        written = all
      })
      if (written) return true
    }

    if (typeof bar.shell.updateEntryInline !== "function") return false
    // The injected `settings` and not the layout snapshot: the snapshot goes
    // stale on an inline-only config change (#16, docs/decisions/0019).
    var next = root.settings
    for (var k = 0; k < keys.length; k++)
      next = Model.mergedEntrySettings(next, keys[k], changes[keys[k]])

    // The one key `settings` is known to hold stale: after a reorder the host
    // can hand a running pocket its old `members` back (docs/decisions/0018).
    // Carried as it stands, a write of any other key would put that old order
    // back into shell.json, and the order repair would not see it — the value
    // it compares does not change. So it goes out in layout order, which is
    // exactly what repairMemberOrder() would write, under the same guard.
    if (keys.indexOf("members") === -1 && root.membersMisordered) {
      var raw = root.setting("members", "")
      next.members = Model.membersValue(
        Model.orderMembers(Model.toList(raw), root.layoutIds(region)), raw)
    }

    return bar.shell.updateEntryInline(selfId, next) === true
  }

  function writeSetting(key, value) {
    var changes = {}
    changes[key] = value
    return root.writeSettings(changes)
  }

  function writeMembers(value) {
    return root.writeSetting("members", value)
  }

  // Written synchronously, before the bar persists its own move. Deferring it
  // is not an option: the bar's move reassigns the layout, which destroys and
  // rebuilds every widget on every monitor, and a deferred callback would be
  // reaching for an instance that no longer exists. Running first is also
  // harmless — a members-only change is an inline settings change, which the
  // bar patches into the running widgets instead of rebuilding them, and the
  // move that follows reads the config this call already updated.
  function commitDrop(intent, id) {
    if (!root.mayWriteMembers) return
    root.settleSettings()

    var region = root.ownRegion
    var raw = root.setting("members", "")
    var next = Model.nextMembers(Model.toList(raw), root.layoutIds(region), id, intent,
                                 root.membersLeadFromEnd)
    var value = Model.membersValue(next, raw)

    root.heldVisibleId = intent === "add" ? String(id) : ""

    if (root.writeMembers(value)) Qt.callLater(root.releaseVisibleHold)
    else root.releaseVisibleHold()
  }

  // ------------------------------------------------------- placement repair

  // Members belong on the side the pocket fans them out towards. A member that
  // is not there would fan out alone on the wrong side of the icon while the
  // rest of the group is on the other — which reads as the pocket having lost
  // it. The steering above keeps a far-side arrival from landing there in the
  // first place wherever it applies; this is what guarantees the result when it
  // does not, and what repairs a hand-edited config either way.
  //
  // Written as a standing invariant rather than as a step in the drop, because
  // it cannot be a step in the drop: the bar persists its own move AFTER this
  // widget has written, and would overwrite any correction made first. The
  // move also rebuilds every widget, so whatever repairs the placement has to
  // be something the NEW instance does on sight. That it also repairs a
  // hand-edited config is the better half of the bargain.
  //
  // It converges: each pass moves exactly one widget to the correct side, and
  // there is no rule that moves one back.
  readonly property string misplacedMember: Model.firstMisplacedMember(
    root.layoutIds(root.ownRegion), root.moduleName, root.memberIds, root.membersLeadFromEnd)

  // Never written straight from a handler. A bar surface exists per monitor,
  // every one of them reaches this conclusion at the same moment, and the write
  // rebuilds the whole bar — done inline it would land in the middle of the
  // Repeater still creating the delegates that are asking for it. Deferred, the
  // first write wins and the instances the rebuild replaces find nothing left
  // to do; Qt.callLater collapses the repeats per object for free.
  function scheduleRepair() {
    if (root.misplacedMember === "") return
    Qt.callLater(root.repairPlacement)
  }

  // The one write that reaches an entry this plugin does not own, and therefore
  // the one the inline fallback cannot carry: it edits only its own entry. Where
  // the host's mutator is refused this simply does nothing, and the tooltip
  // names the misplacement instead of a rule silently ceasing to hold.
  //
  // It cannot loop when it is refused: nothing changes, so `misplacedMember`
  // does not change, so its handler does not fire again.
  function repairPlacement() {
    if (root.misplacedMember === "") return
    if (!root.mayWriteMembers) return
    if (!bar || !bar.shell || typeof bar.shell.mutateShellConfig !== "function") return

    var region = root.ownRegion
    var id = root.misplacedMember
    var selfId = root.moduleName
    var nearestAtEnd = root.membersLeadFromEnd

    var ran = false
    bar.shell.mutateShellConfig(function (config) {
      ran = true
      Model.placeMemberBesideSelf(config, region, id, selfId, nearestAtEnd)
    })
    root.hostMutatorRuns = ran
  }

  onMisplacedMemberChanged: scheduleRepair()

  // ---------------------------------------------------- member order repair

  // The member list is kept in the order the widgets physically sit in, and
  // reordering a member inside the run is the one way that order changes
  // without this pocket writing anything — the bar moves the widget, and
  // membership does not change, so no gesture of ours runs. The same standing
  // invariant shape as the placement repair above, and separate from it
  // because it is a different mistake and a much cheaper one: `members` is an
  // inline settings change, which the bar patches into the running widgets
  // instead of rebuilding them. See docs/decisions/0002 for what each costs.
  //
  // It converges for the same reason: ordering by the layout is idempotent,
  // and nothing puts the list back out of order.
  //
  // It writes back what toList() produced, so it must not run over a list
  // toList() cannot reproduce. A hand-written entry with spaces in it comes
  // back split, and joined again it is no longer what the user wrote — a typo
  // would be silently rewritten into several ids, one of them possibly a
  // duplicate. An id the parser rejects is exactly that marker, and the
  // tooltip is already asking the user to fix it. Every gesture that writes
  // has the same lossy step, but a gesture is asked for; this is not.
  readonly property bool membersMisordered: root.rejectedIds.length === 0
    && !Model.membersInLayoutOrder(
      Model.toList(root.setting("members", "")), root.layoutIds(root.ownRegion))

  function scheduleReorder() {
    if (!root.membersMisordered) return
    Qt.callLater(root.repairMemberOrder)
  }

  function repairMemberOrder() {
    if (!root.membersMisordered) return
    if (!root.mayWriteMembers) return
    if (!root.settingsChecked) return

    var raw = root.setting("members", "")
    var value = Model.membersValue(
      Model.orderMembers(Model.toList(raw), root.layoutIds(root.ownRegion)), raw)

    root.writeMembers(value)
  }

  onMembersMisorderedChanged: scheduleReorder()
  onSettingsCheckedChanged: scheduleReorder()

  // ------------------------------------------------------------ animation

  // One animated scalar, everything else derived from it — the shape the stock
  // tray drawer uses, with its duration and curve, so the two read as the same
  // gesture. Driving each slot's opacity from a per-slot animation instead
  // would put N competing animations on objects this widget does not own.
  readonly property int animationDuration: 600
  property real revealProgress: expanded ? 1 : 0

  Behavior on revealProgress {
    NumberAnimation { duration: root.animationDuration; easing.type: Easing.OutCubic }
  }

  // Which end of the member list sits against the pocket. In the right section
  // the members precede it, so the last one is its neighbour and should lead
  // the cascade; in the left section the first one does.
  readonly property bool membersLeadFromEnd: ownRegion !== "left"

  // Members grow out of the edge that faces the pocket rather than swelling in
  // place, which reads as coming out of it. Scale is visual only — it moves no
  // layout and touches nothing the bar computes.
  readonly property int growthOrigin: membersLeadFromEnd ? Item.Right : Item.Left

  onRevealProgressChanged: applyReveal()

  // Each driven slot's place in the cascade, counted along the bar rather than
  // along `members`. The list this instance holds can lag the bar after a
  // reorder, and counting along it made the moved widget fan out alone, at the
  // place it had left. Model.cascadeRanks() owns the rule; docs/decisions/0018
  // the measurement.
  //
  // Reads `driven`, the slots' own names and the layout, and nothing that
  // applyReveal() writes, so it cannot feed back into the reveal it steers.
  readonly property var revealRanks: {
    var list = root.driven
    var names = []
    for (var i = 0; i < list.length; i++) names.push(list[i] ? root.canonical(list[i].moduleName) : "")
    return Model.cascadeRanks(names, root.layoutIds(root.ownRegion), root.membersLeadFromEnd)
  }

  function applyReveal() {
    var list = root.driven
    var n = list.length
    var ranks = root.revealRanks

    for (var i = 0; i < n; i++) {
      if (root.isHeld(list[i])) continue
      var order = ranks.length === n ? ranks[i] : (root.membersLeadFromEnd ? (n - 1 - i) : i)
      var f = Model.revealFraction(root.revealProgress, order, n)
      root.setSlotProperty(list[i], "transformOrigin", root.growthOrigin)
      root.setSlotProperty(list[i], "opacity", f)
      root.setSlotProperty(list[i], "scale", 0.6 + 0.4 * f)
      root.setSlotExtent(list[i], f)
    }

    // The extent has already shrunk to nothing by now; hiding the members only
    // takes them out of the bar's hit testing and geometry reports.
    //
    // Later rather than now, because this runs inside `resolution`'s own
    // change handler, and the host answers a hidden slot at once: the tray
    // takes its drawer's slots down, blanking names `resolution` has just
    // read, which re-entered the binding (issue #35, docs/decisions/0029).
    Qt.callLater(root.hideDriven)
  }

  // --------------------------------------------------------------- effect

  function setSlotProperty(slot, name, value) {
    // Slots die with the bar surface, and a rebuild can hand us one mid-teardown.
    try { if (slot) slot[name] = value } catch (e) { }
  }

  function setSlotVisible(slot, value) { setSlotProperty(slot, "visible", value) }

  // The bar's Row (Column when vertical) moves a slot's neighbours by the
  // slot's extent along it alone, so that extent rides the member's share of
  // the reveal and the neighbours slide with the fade. Clipped while it is
  // shorter than what it paints. Fully out, the host's own sizing goes back, so
  // a widget whose label changes while the pocket is open still sizes itself.
  //
  // A section that is a layout -- a GridLayout from Omarchy 4.5.0 on
  // (Bar.qml::ModuleList) -- does not read `width`: it sizes the slot from the
  // slot's `Layout.preferredWidth`, which the host binds to the full size, and
  // overrules a written width on its next pass. The pocket caps that size
  // instead, through the slot's `Layout.maximumWidth`: a layout clamps a
  // preferred size into [minimum, maximum], so the host's own binding stays
  // untouched and the neighbours slide. docs/decisions/0027.
  function setSlotExtent(slot, fraction) {
    if (fraction >= 1) {
      root.restoreSlotExtent(slot)
      return
    }
    if (!root.isSizedSlot(slot)) return
    var implicit = root.vertical ? "implicitHeight" : "implicitWidth"
    var extent = Model.revealExtent(slot[implicit], fraction)
    root.setSlotProperty(slot, "clip", true)
    if (root.layoutSized(slot)) {
      root.setSlotMaximum(slot, root.vertical ? "maximumHeight" : "maximumWidth", extent)
      return
    }
    root.setSlotProperty(slot, root.vertical ? "height" : "width", extent)
  }

  // A reset, not a binding: `undefined` hands the size back to the slot, which
  // then follows its implicit size natively, in nobody's context. A binding made
  // here would belong to this instance and stop with it, and a hot reload would
  // leave a released member frozen at the width it had at that moment
  // (docs/decisions/0023). Both axes, because resetting one that was never
  // driven changes nothing. In a layout the reset is -1, which Qt documents as
  // "back to the implicit maximum": no limit, for an item that is not itself a
  // layout.
  function restoreSlotExtent(slot) {
    if (!root.isSizedSlot(slot)) return
    if (root.layoutSized(slot)) {
      root.setSlotMaximum(slot, "maximumWidth", -1)
      root.setSlotMaximum(slot, "maximumHeight", -1)
    } else {
      root.setSlotProperty(slot, "width", undefined)
      root.setSlotProperty(slot, "height", undefined)
    }
    root.setSlotProperty(slot, "clip", false)
  }

  function setSlotMaximum(slot, name, value) {
    try { slot.Layout[name] = value } catch (e) { }
  }

  // Every Item has an implicit size; only the QtObject stand-ins in tests/qml
  // do not, and they have no extent to drive.
  function isSizedSlot(slot) { return !!slot && "implicitWidth" in slot }

  // Whether a Qt Quick layout sizes this slot, rather than a Row or a Column
  // placing it. Asked of the slot's parent each time, never of a version.
  function layoutSized(slot) {
    var holder = slot ? slot.parent : null
    return !!holder && (holder instanceof GridLayout || holder instanceof RowLayout
                        || holder instanceof ColumnLayout)
  }

  // Asked again when it runs: the pocket may have opened in the meantime.
  function hideDriven() {
    if (root.expanded || root.revealProgress > 0.001) return
    for (var i = 0; i < root.driven.length; i++) {
      if (root.isHeld(root.driven[i])) continue
      root.setSlotVisible(root.driven[i], false)
    }
  }

  function apply() {
    var wanted = root.resolution.slots

    // Anything we previously took over and no longer own goes back first — a
    // member removed from the setting, or refused as the center anchor, must
    // not stay invisible just because it left the list.
    for (var i = 0; i < root.driven.length; i++) {
      var old = root.driven[i]
      if (wanted.indexOf(old) === -1) root.release(old)
    }

    root.driven = wanted.slice()

    // Shown up front, with no room yet: applyReveal() grows the room with the
    // reveal, and hides them again only once it has shrunk back to nothing.
    if (root.expanded) {
      for (var j = 0; j < wanted.length; j++) root.setSlotVisible(wanted[j], true)
    }

    root.applyReveal()
  }

  function release(slot) {
    root.setSlotProperty(slot, "opacity", 1)
    root.setSlotProperty(slot, "scale", 1)
    root.setSlotProperty(slot, "transformOrigin", Item.Center)
    root.restoreSlotExtent(slot)
    root.setSlotVisible(slot, true)
  }

  function releaseAll() {
    for (var i = 0; i < root.driven.length; i++) root.release(root.driven[i])
    root.driven = []
  }

  onResolutionChanged: apply()
  onExpandedChanged: apply()

  // A rebuild can hand the pocket back with the pointer already resting on it,
  // and holdOpen would then never *change* — it was already true when this
  // instance was born.
  Component.onCompleted: {
    // A binding's first value raises no change signal, so the latch takes it
    // here — before holdOpen is asked, because a persisted pin is part of it.
    // On Omarchy 4.0.4 the window arrives after this and the handler above
    // takes it instead (measured, 0021); this covers a host that builds the
    // widget inside its window.
    screenKey = Model.screenKeyAfter(screenKey, liveScreenKey)
    // Before anything reads `barSlots`: on a host that does not publish its
    // registry the walk IS the registry, and an empty one resolves nothing.
    root.attachOverlay()
    root.refreshWalk()
    // Slots are built in layout order, so a pocket early in its section has
    // neighbours that do not exist yet. callLater catches the rest of this
    // build; the timer catches a build that outlives it.
    Qt.callLater(root.refreshWalk)
    settle.restart()
    // Also for a pocket whose `settings` never change after this, which the
    // order repair would otherwise wait for forever.
    reconcileTimer.restart()

    if (holdOpen) expanded = true
    apply()
    // The instance that could see the misplacement is the one the drop's own
    // rebuild created, and a binding that starts out non-empty never changes,
    // so it would never fire its handler. The same holds for the order.
    scheduleRepair()
    scheduleReorder()
  }

  // Without this, disabling or hot-reloading the plugin leaves someone else's
  // widgets invisible with no way back short of restarting the shell.
  Component.onDestruction: {
    releaseAll()
    root.detachOverlay()
  }

  onHoldOpenChanged: if (holdOpen) expanded = true

  // Locking folds at once, without waiting for the pointer to leave the mark
  // the way the fold timer does — the pointer is on the mark, because that is
  // where the right click was. Only when nothing else holds it: folding underneath a
  // member's open panel, or on another screen whose pocket is pinned, would hide
  // a widget something is still using, and `holdOpen` would never change again
  // to bring it back.
  //
  // The terms are asked one by one rather than through `holdOpen`, because
  // `holdOpen` depends on `locked` and this is `locked`'s own change handler: a
  // binding that depends on the changing property has not necessarily been
  // re-evaluated yet when the handler runs (the same ordering is
  // omacom/omarchy#11505), and the stale answer would be the hover that held it
  // a moment ago. None of these depends on `locked`. `pinned` can still be
  // stale here when it changed in the same `settings`, which is why the right
  // click asks again once its write has returned (toggleLock()).
  function foldIfLocked() {
    if (!locked) return
    if (pinned || memberPanelOpen || foreignPanelHold || dragHoldsOpen) return
    expanded = false
  }

  onLockedChanged: foldIfLocked()

  // The pocket folds as soon as the pointer has left the run — the mark and
  // its members — wherever on the bar it went (docs/decisions/0026).
  //
  // The run is asked by where the pointer is, not only by which slot reports a
  // hover, because Qt hovers on motion. In the centre sections opening the
  // pocket slides the mark away from the pointer that opened it, and the
  // member that slides under that still pointer reports nothing. Asked by
  // hover alone, the pocket folded there, the mark slid back under the
  // pointer, and it opened and folded for as long as the pointer rested on it
  // — measured on the live bar. Where the pointer is comes from the overlay's
  // surface hover; across the whole strip, so the slivers above and below a
  // widget shorter than the bar count as the run.
  //
  // A host that publishes its drag builds no overlay, and publishes its bar
  // hover as well: there the pocket waits for the pointer to leave the bar, as
  // it always did.
  function pointerOnRun() {
    var glass = root.overlay
    if (!glass) return !!bar && ("barHovered" in bar) && bar.barHovered === true
    if (glass.hovered !== true) return false

    var strip = root.barStrip()
    if (!strip) return false
    var at = strip.mapFromItem(null, glass.sceneX, glass.sceneY)
    if (at.x < 0 || at.x > strip.width || at.y < 0 || at.y > strip.height) return false

    var along = root.vertical === true ? "y" : "x"
    var extent = root.vertical === true ? "height" : "width"
    var slots = [root.ownSlot].concat(root.driven)
    var from = Infinity, to = -Infinity
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i]
      if (!slot || slot.visible !== true || !(slot[extent] > 0)) continue
      // A member in another section is not part of the run beside the mark.
      if (slot !== root.ownSlot && String(slot.region || "") !== root.ownRegion) continue
      var corner
      try { corner = slot.mapToItem(strip, 0, 0) } catch (e) { continue }
      from = Math.min(from, corner[along])
      to = Math.max(to, corner[along] + slot[extent])
    }
    return from <= to && at[along] >= from && at[along] <= to
  }

  // A tick counts as idle when nothing holds the pocket open, and it folds on
  // the second idle tick in a row: a pointer crossing a sliver no slot covers
  // finds it still open. A lock takes the pointer's say away, here as in
  // `holdOpen`.
  readonly property int foldAfterIdleTicks: 2
  // Reset whenever the fold timer starts, which is every way back to an open,
  // unpinned pocket: opened, or released from a pin.
  property int idleTicks: 0

  function foldTick() {
    if (root.holdOpen || (!root.locked && root.pointerOnRun())) {
      root.idleTicks = 0
      return
    }
    root.idleTicks++
    if (root.idleTicks >= root.foldAfterIdleTicks) root.expanded = false
  }

  // A repeating tick rather than a one-shot restarted on hover-end. Omarchy's
  // own bar polls hover the same way for its tooltip, for the same reason: a
  // leave event is not something to build a state machine on. A one-shot can be
  // spent by a hover-end that a guard then refuses, after which nothing re-arms
  // it and the pocket stays open forever.
  Timer {
    interval: 120
    repeat: true
    running: root.expanded && !root.pinned
    onRunningChanged: if (running) root.idleTicks = 0
    onTriggered: root.foldTick()
  }

  // ----------------------------------------------------------------- view

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  HoverHandler { id: pocketHover }

  BarIconButton {
    id: button
    bar: root.bar
    // Lit in two unrelated situations, and the older comment here named only
    // one of them. While a drag is running it is the answer to "would letting
    // go change what the pocket holds", given before the drop rather than
    // explained after it, and the same predicates decide the write, so the
    // light cannot promise something the drop then refuses. With no drag at
    // all it means the pocket is pinned open — a state the user asked for by
    // clicking, and the tooltip names it in words.
    active: root.pinned || root.dropArmed || root.dropReleases
    // Locked reads as switched off. Not while the mark is lit, though: dimming
    // the light a drag answers with would weaken the one answer it gives before
    // the button comes up, and a pinned pocket is open, not shut.
    dimmed: root.locked && !root.pinned && !root.dropArmed && !root.dropReleases
    // Two answers, two colours, because they are opposite answers and the
    // difference is the whole gesture: taking a widget in keeps the colour the
    // bar gives an active widget, letting a member go borrows the colour
    // Bar.qml paints its own insertion line in — the line the user is looking
    // at while the pocket decides. A theme whose accent is its bar text reads
    // that state as unlit, which is the state it replaced.
    // `urgent` is guarded on the property and not only on the bar, for the
    // reason `barSlots` above is: a null check answers a missing host, not a
    // renamed symbol, and assigning an undefined to a `color` leaves the button
    // painting whatever it painted last while warning once per evaluation.
    activeColor: root.dropReleases
      ? Commons.Color.accent
      : (root.bar && ("urgent" in root.bar) ? root.bar.urgent : Commons.Color.urgent)
    // Deliberately not the stock tray's chevron: the tray sits in the same
    // section doing a visually similar thing, and two identical glyphs side by
    // side are two things a user cannot tell apart. Dots read as "there is more
    // here", and turning them upright rides the same scalar as everything else,
    // so it is the drawer's move by construction rather than by a copied number.
    //
    // The upright dots (md-dots_vertical), laid flat by the rotation, rather
    // than the flat ones (md-dots_horizontal) turned upright: the same picture
    // at every angle. Omarchy 4.5.0 fits a bar icon to its painted bounds, and
    // the flat glyph came out of that above the middle of the bar while the
    // upright one sits in it (tests/qml/glyph.qml asks; 0026 has the numbers).
    text: String.fromCodePoint(0xf01d9)
    // Derived from the animated scalar, so it must not carry a Behavior of its
    // own — two animations on one value fight and the slower one wins twice.
    textRotation: (root.vertical ? 90 : 0) - 90 + root.revealProgress * 90

    // The plugin's only text sink, and the reason Model.describe() escapes what
    // it interpolates. From here the string travels through WidgetButton's
    // onEntered into Bar.qml's showTooltip(), and lands in a `Text` that sets no
    // `textFormat` — so the host, not this file, decides whether it is parsed as
    // markup. Nothing assigned here may depend on that decision.
    tooltipText: Model.describe({
      members: root.memberIds, expanded: root.expanded, pinned: root.pinned,
      locked: root.locked, lockable: root.persistsScreenState,
      rejected: root.rejectedIds, unreadable: root.unreadableAt,
      missing: root.resolution.missing,
      anchored: root.resolution.anchored, foreign: root.resolution.foreign,
      selfHidden: root.selfHiddenMembers,
      duplicateInstances: root.duplicateInstances, surfaceUnknown: root.surfaceUnknown,
      // Only once the repair has been observed to be refused. Reporting it
      // before that would name a state the very next callLater is about to fix.
      misplaced: root.hostMutatorRuns ? "" : root.misplacedMember
    })

    // The pointer is the primary gesture; the click is the way out of the cases
    // where no leave event is coming — a panel grabbing input, a workspace
    // switch teleporting the cursor.
    //
    // Both are written per screen: the pin and the lock each change this
    // screen's name in a list on Pocket's own entry, so they survive a restart
    // and leave every other screen alone (docs/decisions/0021). The right click
    // locks, every other button pins and never touches the lock. A left click
    // reaches the pocket through the bar's own hit test, which on overlapping
    // outputs can pick another screen's pocket (docs/decisions/0007): there it
    // pins that screen, and the pin stays until it is clicked off. The right
    // click bypasses that hit test. The host passes the button as `code`; see
    // docs/decisions/0020.
    onPressed: function(code) {
      // Before `pinned` and `locked` are read, so the click answers what the
      // file holds rather than a frozen copy (0025).
      root.settleSettings()
      if (code === Qt.RightButton) {
        root.toggleLock()
        return
      }
      root.setPinned(!root.pinned)
      if (root.pinned) root.expanded = true
    }
  }
}
