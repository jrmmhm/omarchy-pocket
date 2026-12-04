# 29. The hide waits for the resolution

- Status: accepted
- Date: 2026-11-30
- Answers [#35](https://github.com/jrmmhm/omarchy-pocket/issues/35): a binding
  loop on `resolution` logged at every start
- Owns why `hideDriven()` runs from `Qt.callLater` and what keeps the rest of
  `apply()` safe inside `resolution`'s change handler; the CHANGELOG names
  this file

## Context

`apply()` runs from `onResolutionChanged`, which Qt calls while the
`resolution` binding is still being updated. Anything that handler changes and
that `resolution` read re-enters the binding, and Qt logs "Binding loop
detected" and skips that evaluation. 0002 and 0006 refused this shape for the
pocket's own reads; this time the host closed the circle.

From Omarchy 4.5.0 on the tray draws the layout's `tray` section inside its own
drawer, and that section builds its slots only while it is visible
(`Bar.qml::ModuleList`). A slot that goes gives its widget back to the pool,
which sets the slot's `host` to null and so blanks its `moduleName`
(`WidgetPool.release()`). With `omarchy.tray` a member and a widget in the
`tray` section, hiding the tray from `apply()` destroyed the drawer's slots on
the spot. The walk had collected those slots (they hang inside the tray slot),
and `resolution` had read their names whenever it looked for a member past
them: one that is not installed, which reads every slot on the surface, or an
installed one sitting after the tray. The same mechanism is on the host's
`quattro` branch.

The effect was the warning alone. The next walk settled the values, and folding
and unfolding worked; the warning came once per start, not on every fold,
because the fold's own hide runs from the animation and not from the binding.

Measured offscreen with the real `BarWidget.qml` and the host's facade, Qt
6.12.0: a tray member plus a missing member loops, a tray member plus an
installed member after it loops, the tray alone does not, and an empty `tray`
section does not.

## Options

**A — Defer the hide only.** Chosen. `applyReveal()` asks for `hideDriven()`
through `Qt.callLater`, and `hideDriven()` checks again that the pocket is still
folded when it runs. By then the member's opacity is near 0 and its extent is 0,
so the one turn in between shows nothing.

**B — Defer all of `apply()` from `onResolutionChanged`.** One line, and it
would cut every path from `apply()` back into `resolution`. Rejected: after
every walk the opacity and extent would wait a turn as well, and a rebuilt
member would stand at full width for that turn.

**C — Read the slot names in the walk and keep them with the snapshot.**
Rejected. The host's pool lends a widget from one slot to another when it moves
between sections, and a slot's name is live for that reason.

**D — Leave slots inside another slot out of the walk.** Rejected. It would
make every widget in the tray's drawer impossible to tuck away.

## Decision

**`visible = false` is written a turn after `resolution` settles.** It is the
one write of the fold that the host answers by taking slots down. Whatever
that changes, `resolution` now meets it as an ordinary change and evaluates
again; `apply()` runs once more, finds nothing to do and the chain stops.

`Qt.callLater` runs a deferred call even on a pocket that a loader has just
unloaded (measured on Qt 6.12.0). Both orders are safe: run after
`releaseAll()`, `driven` is empty; run before it, `releaseAll()` gives the
slots back afterwards. The test below unloads a pocket in the turn it asked
for a hide.

**The other writes stay synchronous, and one thing keeps them safe.**
`visible = true` (a member given back, or the pocket opened) builds the
drawer's slots again inside the same handler. The new slots are not in
`walkedSlots`, because the walk is a snapshot that only `refreshWalk()`
replaces, and no existing slot loses its widget to them. So `apply()` must
never call `refreshWalk()` synchronously: that would let these writes back
into `resolution`.

## Consequences

`tests/qml/traydrawer.qml` runs the real widget beside a tray whose drawer
builds its slot only while shown, in five stages: a missing member, an
installed member after the tray, the tray alone, the tray leaving `members`
while folded, and a pocket unloaded in the turn it asked for a hide. Against
the old code its checks passed and four stages logged the binding loop (the
tray alone does not), which `tests/qml/run.sh` fails on.
`tests/qml/neighbourhood.qml` asks for the hidden member one step later.

Measured live on Omarchy 4.5.0, on eDP-1, with `omarchy.tray` made a member and
`omarchy.keyboard-layout` moved into the `tray` section for the run: the old
code logged the loop 12 times at start, the fix not once. Folding, unfolding
and opening the drawer while the pocket was open looked unchanged.

**Left open.**

- During the turn before the hide, a slot of a section laid out by a
  `GridLayout` is visible and, until the next polish, still wide. Only a
  pointer event already queued in that turn could reach it.
- The trusted bar hands its own root, with a live `moduleSlots`, only to
  widgets from the shell's first-party directory. There `release()` inside the
  handler could still re-enter through the registry. An installed plugin, which
  Pocket is, always gets the facade and walks.
- Traced but not run: with Pocket itself inside the `tray` section and
  `omarchy.tray` a member, hiding the tray would unload the pocket, whose
  `releaseAll()` shows the tray again, and the cycle repeats. That is older
  than this change and untouched by it.
- After a fold, `walkedSlots` keeps the drawer's dead slots until the next
  walk, and the slots built on the next unfold are not walked. This matters
  only for a member in the drawer itself.
