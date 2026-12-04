import QtQuick
import Quickshell
import "plugin" as Pk

// The real BarWidget.qml beside a tray whose drawer holds a widget, the setup
// of issue #35. From Omarchy 4.5.0 on the tray draws the layout's `tray`
// section inside its own drawer, and that section builds its slots only while
// it is visible (Bar.qml::ModuleList); a slot that goes hands its widget back
// to the pool, which blanks the slot's `moduleName` (WidgetPool.release()).
//
// So hiding the tray destroys the drawer's slots on the spot, and
// `resolution` had read their names whenever a member was looked for past
// them. Hidden from inside the binding's own change handler, that was a
// binding loop logged at every start. tests/qml/run.sh fails any case whose
// output carries one, which is the main assertion here; the checks below make
// sure each stage really is the one it claims to be. docs/decisions/0029.
//
// Each configuration is a surface of its own, because the walk is per surface.
// The bar publishes no slot registry and no window helpers, as the facade does
// not, so the pocket walks its surface and owns every slot it finds.
//
// Run through tests/qml/run.sh, which builds the import tree and runs this
// offscreen.
QtObject {
  id: harness

  property int failures: 0

  function check(label, actual, expected) {
    if (actual === expected) return
    harness.failures++
    console.warn("FAIL: " + label + "\n  expected: " + expected + "\n  actual:   " + actual)
  }

  // What the pocket reads off a bar, and nothing it guards on the property:
  // no `moduleSlots`, no `slotWindow`, no `sameWindow`.
  component FakeBar: QtObject {
    property var barDragTarget: null
    property var barDragTargetGeometry: null
    property bool barDragAfter: false
    property var layoutConfig: ({})
    property var activePopout: null
    property bool barHovered: false
    property bool vertical: false
    property string fontFamily: "monospace"
    property color barForeground: "#ffffff"
    property int barSize: 26
    property QtObject shell: null
    function showTooltip(target, text) { }
    function hideTooltip(target) { }
    function registerClickTarget(target) { }
    function unregisterClickTarget(target) { }
  }

  // A module slot as far as the walk and `resolution` read one. Its name comes
  // from the widget it holds, as the host's does (Bar.qml::ModuleSlot).
  component Slot: Item {
    property var host: null
    property string region: "right"
    readonly property string moduleName: host ? host.moduleName : ""
    property var activeItem: null
    property bool hovered: false
    property bool dragSource: false
    width: 20
    height: 26
  }

  // One bar surface: the tray, optionally a member after it, and the pocket.
  component Stage: FloatingWindow {
    id: stage

    property string members: ""
    property bool withKeyboard: false
    property int drawerDestroyed: 0

    readonly property var pocket: loader.item
    property alias pocketLoaded: loader.active
    readonly property Item tray: traySlot
    readonly property int drawerSlots: drawer.count

    property FakeBar bar: FakeBar {
      layoutConfig: ({
        right: stage.withKeyboard
          ? [{ id: "omarchy.tray" }, { id: "omarchy.keyboard-layout" }, { id: "jrmmhm.pocket" }]
          : [{ id: "omarchy.tray" }, { id: "jrmmhm.pocket" }],
        tray: [{ id: "x.drawer" }]
      })
    }

    visible: true
    width: 200
    height: 26

    // Clear of the window's corner: the offscreen pointer rests at (0, 0), and
    // a pocket that slid under it once the tray was hidden would report a hover
    // and open.
    Row {
      x: 100

      Slot {
        id: traySlot
        host: ({ moduleName: "omarchy.tray" })
        activeItem: trayWidget

        Item {
          id: trayWidget

          // The drawer's section: a slot while it is shown, none while it is
          // not, keyed on its effective visibility as the host's list is.
          Item {
            id: section
            Repeater {
              id: drawer
              model: section.visible ? 1 : 0
              delegate: Slot {
                region: "tray"
                host: ({ moduleName: "x.drawer" })
                // WidgetPool.release(): the slot gives its widget back.
                Component.onDestruction: {
                  host = null
                  stage.drawerDestroyed++
                }
              }
            }
          }
        }
      }

      Slot {
        visible: stage.withKeyboard
        width: stage.withKeyboard ? 20 : 0
        host: stage.withKeyboard ? ({ moduleName: "omarchy.keyboard-layout" }) : null
      }

      Slot {
        host: ({ moduleName: "jrmmhm.pocket" })
        activeItem: loader.item

        // Loaded, and handed its bar from a callLater afterwards, the way the
        // host's WidgetHost does it.
        Loader {
          id: loader
          sourceComponent: Component {
            Pk.BarWidget { settings: ({ members: stage.members }) }
          }
          onLoaded: Qt.callLater(function () { item.bar = stage.bar })
        }
      }
    }
  }

  // The issue's own shape: a member that is not installed, so the search for
  // it reads every slot on the surface.
  property Stage missing: Stage { members: "omarchy.tray, ghost.missing" }
  // No missing member at all: one that sits after the tray is searched for
  // past the drawer just the same.
  property Stage after: Stage { members: "omarchy.tray, omarchy.keyboard-layout"; withKeyboard: true }
  // The tray alone, which never read past the drawer.
  property Stage alone: Stage { members: "omarchy.tray" }
  // The tray leaving the pocket while it is folded: given back from inside the
  // same change handler, which builds the drawer again.
  property Stage leaving: Stage { members: "omarchy.tray, ghost.missing" }
  // A pocket unloaded in the turn it asked for a hide. The hide may still run
  // on the dying instance, before or after it gives everything back, and the
  // tray has to end up shown either way.
  property Stage dying: Stage { members: "omarchy.tray, ghost.missing" }

  property Timer steps: Timer {
    interval: 600
    running: true
    property int step: 0
    onTriggered: {
      step++
      harness["step" + step]()
    }
  }

  function next(ms) {
    harness.steps.interval = ms
    harness.steps.restart()
  }

  function step1() {
    var hiding = [["missing", harness.missing, 1, 1], ["after", harness.after, 2, 0],
                  ["alone", harness.alone, 1, 0], ["leaving", harness.leaving, 1, 1],
                  ["dying", harness.dying, 1, 1]]
    for (var i = 0; i < hiding.length; i++) {
      var name = hiding[i][0], s = hiding[i][1]
      // Preconditions: without them the stage is not the one it claims to be.
      harness.check(name + ": the pocket holds the tray", s.pocket.resolution.slots.indexOf(s.tray) !== -1, true)
      harness.check(name + ": and finds the members it should", s.pocket.resolution.slots.length, hiding[i][2])
      harness.check(name + ": and misses the ones it should", s.pocket.resolution.missing.length, hiding[i][3])
      harness.check(name + ": the tray is tucked away", s.tray.visible, false)
      harness.check(name + ": which took the drawer's slot with it", s.drawerDestroyed > 0 && s.drawerSlots === 0, true)
    }

    harness.leaving.pocket.settings = { members: "ghost.missing" }

    // A member change re-runs `resolution`, which asks for a hide; the pocket
    // goes before that hide can run.
    harness.dying.pocket.settings = { members: "omarchy.tray" }
    harness.dying.pocketLoaded = false

    harness.after.pocket.sessionPinned = true
    harness.after.pocket.expanded = true
    harness.next(900)
  }

  function step2() {
    harness.check("leaving: the tray is given back", harness.leaving.tray.visible, true)
    harness.check("leaving: and its drawer is built again", harness.leaving.drawerSlots, 1)
    harness.check("leaving: the pocket no longer holds it",
      harness.leaving.pocket.resolution.slots.indexOf(harness.leaving.tray), -1)

    harness.check("dying: the unloaded pocket gives the tray back", harness.dying.tray.visible, true)
    harness.check("dying: and its drawer is built again", harness.dying.drawerSlots, 1)

    harness.check("after: opened, the tray is shown", harness.after.tray.visible, true)
    harness.check("after: and its drawer with it", harness.after.drawerSlots, 1)

    harness.after.pocket.sessionPinned = false
    harness.after.pocket.expanded = false
    harness.next(1000)
  }

  function step3() {
    harness.check("after: folded, the tray is tucked away again", harness.after.tray.visible, false)
    harness.check("after: and its drawer is gone again", harness.after.drawerSlots, 0)

    console.warn(harness.failures === 0 ? "QML OK" : "QML FAILURES " + harness.failures)
    Qt.exit(harness.failures === 0 ? 0 : 1)
  }
}
