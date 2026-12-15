# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.7.1] — 2026-12-15

A shorter tooltip, a quiet startup log with the tray as a member, and new
recordings in the README that show three members and the new tooltip.

### Changed

- **The tooltip is two lines instead of three.** It reads `Pocket · 2 widgets`
  and `LMB pin · RMB lock`, and the hints still change with the state
  (`LMB unpin`, `RMB unlock`). It no longer says "on this screen".
  [Decision 0030](docs/decisions/0030-the-tooltip-says-it-in-two-lines.md)
  owns the wording.
- **The README is short again.** It now covers what Pocket does, how to install
  and use it, and the few things worth knowing, in the shape larger projects
  use. Everything it said before is kept, word for word, in
  [the guide](docs/guide.md) and in [docs/development.md](docs/development.md).
  Its recordings are re-shot with three members and the new tooltip, as
  [docs/media.md](docs/media.md) describes.

### Fixed

- **No more binding loop warning at startup with the tray as a member.** With
  `omarchy.tray` tucked away and a widget in the tray's drawer, the shell
  logged `Binding loop detected for property "resolution"` at every start
  ([#35](https://github.com/jrmmhm/omarchy-pocket/issues/35)). Only the log
  was affected; the pocket folded and unfolded normally.
  [Decision 0029](docs/decisions/0029-the-hide-waits-for-the-resolution.md)
  owns the details.

### Security

- **`tests/live.sh --full` keeps `shell.json` private.** It used to leave a
  `0600` config readable by other local users after a run, and its snapshot
  could land in a shared directory. Pocket itself is unchanged; only the
  explicitly invoked live tests were affected.
  [Decision 0028](docs/decisions/0028-a-test-that-writes-shell-json-keeps-it-private.md)
  owns the details.

## [0.7.0] — 2026-11-06

Pocket on Omarchy 4.5.0, which reworked how bar widgets are dragged, laid out
and drawn. Tested live on eDP-1, and on eDP-1 beside an ASUS VG289 for the
per-screen checks.
[Decision 0026](docs/decisions/0026-omarchy-4-5-and-the-fold-off-the-run.md)
owns the measurements of the drag, the mark and the fold,
[decision 0027](docs/decisions/0027-the-slide-goes-through-the-layout-and-a-pulled-member-leaves.md)
those of the slide and the removal.

### Fixed

- **Dragging a widget in or out of the pocket works again on Omarchy 4.5.**
  The bar now lets a released widget glide to its place before it ends the
  drag, and the pocket had already forgotten what the release meant by then:
  a member dragged past the mark landed there and stayed a member, and nothing
  dropped on the mark went in. A release just below the bar no longer counts
  as a drop either, now that the bar's window covers the whole screen.
- **The mark's dots sit in the middle of the bar again.** Omarchy 4.5 fits bar
  icons to their painted bounds, which put the dots too high while closed and
  off to the side while open. The mark is now drawn from the upright dots,
  laid flat: the same picture, centred.
- **The widgets beside the pocket slide again on Omarchy 4.5** instead of
  jumping by the whole group's length when it opens and closes. The bar now
  sizes its widgets through a layout, which ignored the width the pocket set;
  the pocket now caps the layout's size and leaves the bar's own sizing alone.
  [Decision 0027](docs/decisions/0027-the-slide-goes-through-the-layout-and-a-pulled-member-leaves.md)
  owns the measurements, as for the next two.
- **A member pulled off the bar leaves `members`.** From Omarchy 4.5 on,
  dragging a widget well away from the bar removes it. Once the bar has
  written that, the pocket takes that one name out and changes nothing else in
  the list.
- **Members in the `center` section are hidden again on Omarchy 4.5.** Every
  one of them was mistaken for the old centre anchor, which 4.5 no longer has.

### Changed

- **The pocket folds as soon as the pointer leaves the mark and its
  members**, instead of waiting for the pointer to leave the whole bar, on
  Omarchy 4.0.3 and later; 4.0.2 and older still wait. In the centre
  sections, where opening slides the mark aside, it stays open while the
  pointer rests where the mark was. A member kept in another section is not
  part of that run, so heading for it folds the pocket on the way.

### Tests

- `tests/live.sh --full` drives every feature on the running bar with a
  virtual pointer, edge cases included, and `--system` adds animations off, a
  vertical bar and the left and centre sections. `shell.json` is restored
  after every block. It samples the widgets beside the pocket while it opens
  and folds, and fails a jump. With a second monitor attached, its `screens`
  block runs the per-screen checks: fold, pin, lock, a summoned panel, the
  slide and the removal on the other screen.
- `tests/qml/layoutextent.qml` drives the slide on layout sections like 4.5's,
  horizontal and vertical, and a member in `center`.

## [0.6.2] — 2026-10-29

The reload fix of 0.6.1, made to hold. Three fresh-context reviews of
everything since 0.5.0 found it could be starved by a busy `shell.json` and
still wrote the old state on a click, a drag or a drop right after a reload.
Tested live on eDP-1 with a second monitor attached;
[decision 0025](docs/decisions/0025-a-reload-reads-the-entry-from-the-file.md)
owns the measurements.

### Fixed

- **The reload fix of 0.6.1 holds when the file is busy and in its first
  moment.** It waited for `shell.json` to go quiet, so a file another plugin
  or an editor kept rewriting kept the old copy in place, and a click right
  after a reload still wrote the old state back. The pocket now reads its
  entry fresh when it needs it, and a click, a drag or a drop reads it first. A change the host makes that happens to restore the old
  value is no longer mistaken for the old copy.
  [Decision 0025](docs/decisions/0025-a-reload-reads-the-entry-from-the-file.md)
  owns the measurements.

## [0.6.1] — 2026-10-29

A hot reload, which `omarchy plugin update` takes, no longer forgets a pin or a
member changed since the last restart, and no longer writes the old state back.
The README's recordings are re-shot on 0.6.0. Tested live on eDP-1 with a
second monitor attached;
[decision 0025](docs/decisions/0025-a-reload-reads-the-entry-from-the-file.md)
owns the measurements.

### Fixed

- **A hot reload no longer forgets what changed since the last restart.**
  After `omarchy plugin update` or a plugin rescan the pocket came back with its
  settings as they were when the shell started: a pin set or released, or a
  member taken in or let go, since then was lost, and the next pin or drag
  wrote the old state back into `shell.json`. The cause is the host's
  ([omacom/omarchy#7691](https://github.com/omacom/omarchy/issues/7691)); the
  reloaded pocket now reads its own entry from `shell.json` instead. For a
  moment right after a reload it still runs on the old copy.
  [Decision 0025](docs/decisions/0025-a-reload-reads-the-entry-from-the-file.md)
  owns the measurements.

### Documentation

- The README's recordings and the stills cut from them are re-shot on 0.6.0, so
  the tray beside the pocket now slides in them instead of jumping. The drag
  take is machine-driven this time, with real relative motion while the button
  is held, and grabs the widget at its edge so the mark stays in view while it
  lights. `docs/media.md` records the new session, regions and encoder settings.

## [0.6.0] — 2026-10-28

The widgets beside the pocket now slide out of the way and back instead of
jumping, a contribution by @D3m0nZOnFire. The mark can no longer be dragged
away from its members or in between them, and the colour that answers a drag
taking a member out works again on Qt 6.12. Tested live on one and two
monitors;
[decision 0023](docs/decisions/0023-the-neighbours-slide-with-the-reveal.md)
and [decision 0024](docs/decisions/0024-the-mark-stays-with-its-run.md) own
the measurements.

### Changed

- **The widgets beside the pocket slide instead of jumping.** The members used
  to fade and grow in place while the room they take on the bar appeared in one
  frame when the pocket opened and vanished in one frame when it closed, so
  everything next to the run (the tray's chevron, typically) jumped by the
  run's whole length. Each member's width now rides its own share of the
  reveal, out and back, at the same pace and curve as the fade; on a vertical
  bar it is the height. Once a member is fully out the bar sizes it again, so a
  label that grows while the pocket is open still has room, and that holds
  after the pocket is hot-reloaded too. One limit: a click on a member while it
  is still sliding out can start a drag.
  [Decision 0023](docs/decisions/0023-the-neighbours-slide-with-the-reveal.md)
  owns the measurements.

### Fixed

- **The mark stays with its members.** Dragging the mark moved only the mark:
  dragged away, it left its members fanning out somewhere else, and dropped
  between them it split the run, and on Omarchy 4.0.3 and later neither could
  be repaired. While a member stands against the mark, a drag of the mark is
  now refused; an empty mark, or one already apart from its members, still
  moves
  ([decision 0024](docs/decisions/0024-the-mark-stays-with-its-run.md)).
- **Letting a member go lights the mark in its own colour again.** The mark
  answers a drag in two colours, one for taking a widget in and one for letting
  a member go. On Qt 6.12 QtQuick's own `Color` singleton shadows the shell's,
  so the theme colours read as nothing, the second colour was never applied,
  and both answers looked the same. The colours are now read through a
  qualified import, as the host's own files do, and the QML harness that had
  failed on this since Qt 6.12 passes again.

## [0.5.0] — 2026-10-05

A right click now locks the pocket shut, and both the pin and the lock belong
to the screen you click on and survive restarts. Tested on two and three
monitors, side by side, stacked, mirrored and plugged in and out, which also
found that a member's panel opened by keybinding left the pocket shut on
Omarchy 4.0.3 and later; that is fixed.
[Decision 0022](docs/decisions/0022-every-screen-tested-and-the-panel-a-keybinding-opens.md)
owns the multi-monitor account.

### Added

- **A right click locks the pocket shut.** A locked pocket does not open when the
  pointer passes over it, closes at once when you lock it, and dims its mark. A
  left click still pins it open, and a member's panel opened by keybinding still
  opens it. The lock belongs to the screen you right-click on: it is the
  `locked` setting on Pocket's own entry, a list of screen names, so it
  survives a restart and leaves your other monitors alone. Requested in #20;
  [decision 0020](docs/decisions/0020-a-right-click-locks-the-pocket-shut.md)
  owns the clicks,
  [decision 0021](docs/decisions/0021-the-pin-and-the-lock-belong-to-a-screen.md)
  the screens.
- **The tooltip says what both clicks do**, directly under its first line, and
  what each would do next: pin or release, lock or unlock, on this screen.

### Changed

- **A right click no longer pins.** It locks instead. The left and middle
  clicks pin as before.
- **The pin survives rebuilds, restarts and reboots, on the screen it was set
  on.** It is the `pinned` setting now, a list of screen names like `locked`.
  It used to be dropped by every drop, every plugin enable and every restart.
  Where Pocket may not write, it still is.
- The tooltip's first line reads `Pocket pinned open` while pinned and
  `Pocket locked shut — holding N widgets` while locked. The separate
  `Pinned — click to release` line and the `click to keep it open` suffix are
  gone; the click hints replace them.
- **A panel opened elsewhere no longer holds an open pocket** on Omarchy 4.0.3
  and later, as long as every member says whether its own panel is open. A
  member that does not keeps the old behaviour: any open panel holds an open
  pocket until it closes.
- The README's notes on more than one monitor are corrected and extended: each
  screen's pocket folds on its own on 4.0.3+, mirroring leaves one bar, and a
  monitor plugged back in keeps its pin
  ([decision 0022](docs/decisions/0022-every-screen-tested-and-the-panel-a-keybinding-opens.md)).

### Fixed

- **A member's panel opened by keybinding opens the pocket** on Omarchy 4.0.3
  and later, on the screen the panel opens on, locked or not, as it already did
  on older versions. On 4.0.3 and later the panel hung from a hidden widget
  while the pocket stayed shut, on every screen ([decision 0022](docs/decisions/0022-every-screen-tested-and-the-panel-a-keybinding-opens.md)).

- **A members write no longer undoes a hand edit to Pocket's own entry** on
  Omarchy 4.0.3 and later. After such an edit, the next write put a key you had
  deleted back and moved a key you had inserted to the end of the entry. Both
  were measured on a live 4.0.4 bar. The write is now built from the settings
  the host hands the running widget, which the edit has already updated (#16,
  [decision 0019](docs/decisions/0019-the-inline-write-starts-from-the-injected-settings.md)).

## [0.4.1] — 2026-09-11

A member reordered inside the pocket fanned out on its own on Omarchy 4.0.3,
because the running pocket was handed back the member list from before the
reorder. The fan-out now follows the bar.
[Decision 0018](docs/decisions/0018-the-fan-out-follows-the-bar-not-the-list.md)
owns the account.

### Added

- **Every successful write path is now checked against the whole file.** A
  refused write was already asserted to leave `shell.json` exactly as it was;
  after a successful one, the suite only looked at the entry beside the pocket.
  Every write path — the host's config mutator, the placement repair, and the
  inline write Omarchy 4.0.3 leaves an installed plugin, run through a model of
  the host's writer — is now compared against the whole file with only the
  intended change applied, in both engines the code runs in. Nothing in the
  plugin changed. (#5)

### Fixed

- **A member reordered inside the pocket no longer fans out on its own.** On
  Omarchy 4.0.3 a reorder leaves the running pocket holding the member list from
  before it: Pocket writes the new order, the host applies it, and a few
  milliseconds later puts the old one back. The fan-out counted along that list,
  so the widget that had just moved arrived by itself, at the place it had left.
  It now counts along the bar, which the host keeps current, and runs from the
  widget against the mark outwards whatever the list says
  ([decision 0018](docs/decisions/0018-the-fan-out-follows-the-bar-not-the-list.md)).
  One more change comes with it, on every Omarchy version: a member that sits in
  another section now fans out last, where in the `right` and `center` sections
  it used to lead the cascade.

### Documentation

- **Decision 0015 described a merge the code no longer does.** It said the
  inline write takes the host's layout snapshot alone as its base; since before
  0.4.0 it also reads the injected `settings`, which win where the two disagree.
  The paragraph is corrected, and it and the README now point at #16, where a
  `members` write on 4.0.3 can change more than `members`.

## [0.4.0] — 2026-09-10

Omarchy 4.0.3 stopped injecting the bar into installed plugins, and Pocket
stopped working — silently, with every guard it promised intact and its whole
test suite green. This release makes it work again on that host without giving
up anything on the ones before it.
[Decision 0015](docs/decisions/0015-the-host-answers-by-capability-now.md) owns
the account.

### Fixed

- **Pocket hides widgets again on Omarchy 4.0.3.** A third-party bar widget
  there receives a capability-scoped facade instead of the bar, and none of the
  properties and functions this plugin reads are on it. Nothing threw
  and nothing warned; the pocket simply held nothing, on a bar that looked
  unchanged. Every host reading now has a preferred source and a fallback,
  chosen at runtime from what the host actually offers and never from a version
  number — so an older Omarchy keeps exactly the behaviour it has today, and a
  future one that hands the API back is used again without another release.
- **Membership is written again.** The host's config mutator is refused for any
  plugin that does not declare `kind: "bar"`, so every write had become a silent
  no-op. Where it is refused, Pocket writes its own entry through the one door
  left open, carrying the whole entry across — without that, a second key on the
  entry would have been deleted by the first drag.
- **The drag gesture works again**, including the mark lighting up before you
  let go. Pocket now works out the bar's insertion line itself, from the pointer and
  the geometry of the slots it can see, with an overlay each widget instance
  builds and removes for itself
  ([decision 0017](docs/decisions/0017-an-overlay-lives-as-long-as-the-pocket-that-built-it.md)).
  The rules that decide what a drop means are unchanged but for the one below.
- **A member on the wrong side of the mark can be taken out again.** The rule
  that decides whether a drop leaves the group counted every id in `members`,
  including the widget being dragged — so a member sitting away from the run had
  itself against both of its own gaps, every short drag near it read as
  "reordering inside the group", and nothing was written. Measured on a live bar
  with a member past the mark: a short drag back into the gap beside it did
  nothing at all. The rule now asks whether the gap touches a member of the
  run on the pocket's own side of the mark, which is the same side
  `firstMisplacedMember()` already named. Everything inside the run, including
  its outermost edge, is still a reorder.
  [Decision 0016](docs/decisions/0016-the-group-is-the-run-not-the-member-list.md)
  owns the account.

### Changed

- **On Omarchy 4.0.3 and later, only the half of the mark facing the members
  takes a widget in.** That host grants no write to another widget's entry, so a
  widget arriving from the far side could not be moved back and would split the
  group — and break the way out of it. The mark says so: the far half does not
  light. Both halves still work on earlier versions.
  ([0002](docs/decisions/0002-members-belong-on-one-side.md) amended.)
- **A misplaced member is named rather than moved**, where the host refuses the
  move. The standing invariant is unchanged wherever it can still run.
- **A member in `center` hides like any other on 4.0.3.** The bar no longer
  builds every centre widget twice with `centerAnchor` set, so the note that
  said otherwise is gone; [Good to know](README.md#good-to-know) has the
  measurement.
- A drop beside a member that is **not** part of the run now takes it out, where
  before it did nothing. That is the fix above, and it is a behaviour change for
  one arrangement: a hand-edited `members` with widgets on both sides of the
  mark. Members inside the run are unaffected.

### Added

- **The tooltip names a member that has hidden itself.** Some widgets disappear
  when they have nothing to report, and the bar only lets you grab a widget it
  is drawing — so such a member cannot be dragged back out, on any Omarchy
  version. It looks exactly like a widget the pocket is holding, so nothing else
  could tell you. Reported on a real bar.
- **`tests/qml/facade.qml`** loads the host's own `Ui/PluginBarApi.qml` instead
  of a stand-in. A mock would have repeated the assumption that let this break
  through a green suite.
- **`tests/live.sh`** asks the running shell whether the bar is drawing what the
  setting says it should. Against a pocket that hides nothing it names every
  member slot that disagrees — the original break, named, and quoted in decision
  0015. It is the only check
  here that needs a machine rather than a checkout, and the only one that would
  have caught this on the day it landed.
- The neighbourhood sweep now also holds Pocket's copy of the bar's drop rule to
  the installed shell's own, pixel by pixel. A one-character drift fails it.
- **`tests/live.sh --gesture`** drives a real drag on the running bar with a
  virtual pointer — one member out past the mark and back in — and fails when
  either drop goes unrecorded. It snapshots `shell.json` first and restores it
  from a trap. It is the only check here that can see the gesture break after
  the first drop.

## [0.3.3] — 2026-09-08

The plugin did not change. Its listing did: nine days on the marketplace,
verified and current, and unfindable by anyone who did not already know its
name. [decision 0014](docs/decisions/0014-the-listing-is-the-only-text-the-store-reads.md)
owns the measurements.

### Changed

- **The description now leads with what the plugin does, in the words people
  search for.** The marketplace publishes the top-level `description` and no
  other prose from this repository: the browse card clips it to a single line,
  and no page renders the README. How much of the catalogue that reaches, before
  and after, is measured in decision 0014. The README tagline is now that
  sentence, verbatim.
- **The README opens on the problem rather than on what a bar is.** Nothing was
  dropped and `Requirements` keeps its place ahead of `Install`; the sentence
  that decides whether a reader wants this moved from fourth to first.

### Fixed

- **The README claimed something about every other grouping widget that is not
  true of all of them.** One listed plugin flips `visible` on the bar's own
  slots exactly as Pocket does, and another deletes entries from the layout
  rather than moving them into `plugins[]` — so the consequences this section
  lists belong to that array rather than to grouping as such. The figure carries
  the same correction. Which plugins were read, and at which commits, is in
  decision 0014.
- **Two sentences promised more than the code holds.** "Every Omarchy tool keeps
  reporting them correctly" in the description, and "Nothing else on your
  desktop can tell that they are hidden" in the README, are both contradicted by
  this project's own `SUPER+CTRL+1…9` finding, which decision 0007 measures.
  Both now name the exception and link to it.

### Added

- Two assertions over `manifest.json`: the description has to fit GitHub's About
  field, and the README tagline has to be its first sentence. Nothing checked
  this field before, which is how the *into one slot* sentence
  [0012](docs/decisions/0012-the-audit-of-the-published-plugin.md) records
  reached the marketplace. Which bound binds, and why it is not the
  marketplace's own, is in decision 0014.

### Documentation

- **The releases this file names are now tagged.** `0.3.1` and `0.3.2` went
  out without a git ref, so three of the version references here answered
  404 while the versions themselves were on every install and on the
  marketplace. Nothing in the plugin changed, and an update brings no tag
  with it. What was measured, why the two were tagged rather than retracted
  into this section, how a tag does and does not travel, and what the
  marketplace listing still says are in
  [decision 0013](docs/decisions/0013-the-releases-that-were-written-but-not-tagged.md).

## [0.3.2] — 2026-08-30

A full audit of the published plugin against the shell it runs in, and of every
claim its README and marketplace entry make against what the code does. All of
it is in
[decision 0012](docs/decisions/0012-the-audit-of-the-published-plugin.md), which
owns the measurements.

### Fixed

- **A member could be missing from the bar with nothing to say so.** A widget id
  is a name, and a few names — `toString`, `constructor`, `valueOf` and four
  more — are answered by any JavaScript object before anything is put in it.
  Pocket kept its duplicate check on such an object, so a member with one of
  those ids was dropped as a duplicate it had never been, and dropped early
  enough that the tooltip did not mention it either.
- **The same cause rewrote your `shell.json` and never settled.** With such an
  id present, the member list could not be put into layout order at all: the
  comparison it rests on produced no answer, and in Qt's engine — the one the
  bar runs — the result had no stable form. Pocket concluded the list was out of
  order for ever and rewrote it into a different wrong order on every bar
  rebuild. The two engines this code runs in disagree here, which is why the
  test suite now runs these cases in both; two of them are green on the broken
  code in the test engine alone.
- **A `members` entry Pocket could not read at all vanished before anything
  could name it.** A list of four such entries left the tooltip reporting an
  empty pocket. They are now named by their position, which is what finds them
  again in the file — and the first line no longer tells a user who configured
  four widgets to go and configure some.
- **Three of the fifteen host properties Pocket reads were guarded against a
  missing bar and not against a renamed symbol.** `bar.moduleSlots` was the
  worst: the widget threw on every evaluation instead of standing down, and the
  tooltip — the surface that exists to explain a pocket that cannot work — was
  among what stopped working. `bar.barDragSource` was the subtlest: nothing
  threw, but the pocket would have stayed fanned out for the rest of the
  session with no way to close it. `bar.urgent` was the mildest. All three are
  guarded now, and the README's promise holds for the whole set.

### Performance

- **The tooltip no longer escapes what it is about to throw away.** The line has
  always been capped; the work behind it was not, so one oversized entry in
  `members` cost real time every time the pointer arrived. It now stops at the
  cap and produces the identical string.

### Documentation

- **The marketplace description contradicted itself.** It said Pocket tucks the
  widgets "into one slot" one sentence before saying they never leave the bar
  layout — and keeping their own slots is the entire argument for this plugin
  over the alternatives.
- **`SUPER+CTRL+1…9` does not renumber for every member.** The count skips
  anything without a panel of its own, which is most of the simple bar widgets.
  Both the README and decision 0007 claimed otherwise, and 0007 also carried a
  mechanism for the multi-monitor half that measurement disproves: a widget
  counts while *any* screen still draws it. Which widgets those are is measured
  in decision 0007.
- Two further sentences the code contradicted: the mark is lit while the pocket
  is pinned as well as during a drag, and a drag reorders `members` even while
  an unparseable id is present.

## [0.3.1] — 2026-08-29

### Fixed

- **A mistyped `members` entry could forge a tooltip line.** A value carrying a
  line break grew a line of its own, and the line it grew could read exactly
  like one of Pocket's own warnings — `A second Pocket entry exists` appeared on
  a bar that has only one. Every value the tooltip names is now escaped, so it
  occupies the one line it was given.
- **A mistyped `members` entry could make the tooltip wider than the screen.**
  The bar's tooltip label does not wrap and the popup window is sized from it,
  so a long enough list of unusable entries asked for a surface wider than any
  display. The line now names what fits and counts the rest; the measurements
  are in decision 0011.
- **The tooltip did not guarantee how it would be rendered.** It is handed to a
  `Text` the host owns, which sets no `textFormat` and therefore decides per
  string whether to parse it as markup — and a positive answer there parses
  `<img src=…>` and fetches it. On 0.3.0 the answer was always plain, because
  Qt's heuristic stops at the first line break and the first line is always
  Pocket's own; that was an accident of two properties nothing asserted, and it
  is now a property of the code with tests to match. This closes the finding the
  Omarchy marketplace review raised against 0.3.0. It is not a privilege
  boundary: anyone who can edit this plugin's layout entry can already run
  arbitrary QML from the same entry, and the CHANGELOG does not claim otherwise.
  See [decision 0011](docs/decisions/0011-the-tooltip-escapes-because-it-does-not-own-its-sink.md).

## [0.3.0] — 2026-08-28

### Documentation

- The README is rewritten for someone who has never heard of a bar widget. It
  opens on a recording of the pocket opening and folding, says what the thing
  is in three paragraphs of plain language, and follows the order every
  neighbouring Omarchy plugin uses. It gained the two sections a published
  plugin needs and did not have: how to remove it, and what it actually
  requires — a Nerd Font among other things, since the mark is a glyph.
- **The README's central claim about competing grouping widgets was wrong.** It
  said that moving a widget into the top-level `plugins[]` array makes Omarchy
  report it as *off*. Omarchy reports it as *on*: `isEnabled()` searches
  `bar.layout` and `plugins[]` alike. The split it really produces is worse and
  is now described accurately — the widget is reported enabled while not being
  on the bar, so its keybinding fails into a log line, an off/on round trip
  mounts it twice, and its settings move to a file no Omarchy tool reads. See
  [decision 0010](docs/decisions/0010-the-publication-review-changes-documentation-not-code.md).
- The two hand-drawn figures of the bar are replaced by recordings of a real
  one, and the third is redrawn. Both drawings had the mark's dots inverted
  since they were made — `U+F01D8` is `md-dots_horizontal` and the glyph turns
  90° as the pocket opens, so collapsed is `•••` and open is `⋮`.
  `pocket-layout.svg` stays, because a config file cannot be photographed; it is
  redrawn with a light-mode variant built in. `docs/media.md` records the
  output, scale, theme, region and encoder settings the captures were made with.
- Eight limits that were real and unwritten are now written: a full pocket can
  draw over the centre clock, the pin does not survive a bar rebuild, a member
  in the `center` section fails every time rather than sometimes, a member in
  another section is hidden as well as warned about, a monitor-profile switch
  makes the members flash, the tooltip is a snapshot taken when the pointer
  arrives, a vertical bar rotates the mark the other way and fans out sideways,
  and a cancelled drag moves the widget only when it was on the far side.
- The whole list of limits would be a wall, so the three that change the first
  hour stay in the running text and the rest fold into themed `<details>`
  blocks.

### Fixed

- A member dragged out of the pocket comes out and stays out. On a bar with more
  than one screen it went straight back in: the removal was written correctly,
  and a few milliseconds later the same gesture added it again. A members-only
  write is an inline settings change, so the host hands the new list to every
  pocket on every screen at once — in the middle of the one assignment that ends
  the drag, and therefore before the pocket the drag was aimed at has finished
  deciding. That pocket then saw a widget that was no longer a member sitting on
  its own mark, which is what asking to be taken *in* looks like. A drag is now
  decided against the member list as it stood when the drag began, so what the
  pocket writes cannot change the answer it is still giving. Both recordings, the
  race read out of the host, and the one thing still open are in
  [decision 0009](docs/decisions/0009-a-drag-decides-against-the-membership-it-started-with.md),
  which closes the case decision 0008 left open.

- The near half of the mark takes a widget in, which it never did. Module slots
  sit flush against one another, so the gap at that edge is exactly as far from
  the pocket as from the widget drawn before it, and the bar resolves the tie in
  favour of whichever it built first — always the neighbour. The pocket asked
  whether the bar had named its own slot, so half the icon answered nothing at
  all, and the README's "from either side" was untrue for it. It now recognises
  both names of that one gap. The drop steering keeps the narrower question and
  refuses where the bar named the neighbour: steering there would have placed
  the widget outside the run while the bar drew its line at the mark — on one
  monitor, not just across several. Measured across the whole neighbourhood in
  [decision 0008](docs/decisions/0008-the-mark-answers-on-both-of-its-edges.md).
- The mark no longer lights up for a drop it would then refuse. A bar carrying a
  second Pocket entry writes nothing at all, which the light did not know.

- The bar's drop marker is no longer read through a property of Pocket's own,
  which the QML engine reported as a binding loop on every pointer move of a
  drag it was steering. What the steering does is unchanged — a change to either
  of the bar's two marker values still re-asserts both — and it now also undoes
  the first of those two writes when the second is refused, so the side a widget
  lands on and the line the bar draws can no longer come apart. See
  [decision 0006](docs/decisions/0006-the-drop-steering-listens-it-does-not-sample.md),
  which also corrects what decision 0005 said about how often this happened.

- On more than one monitor, dragging a widget into the pocket, out of it, or
  around inside it no longer leaves the pocket on another screen fanned out.
  A pocket filtered the bar's shared slot list to its own window only while it
  knew which window that was — and when it did not, it skipped the comparison
  and matched every screen. It then adopted another screen's widgets and handed
  them back visible as it died, while the pocket that owns them had already
  finished and had no reason to look again. The comparison is now unconditional:
  an instance that does not know its own window owns no slot at all. Both ways
  a window goes missing, and what each costs, are in
  [decision 0005](docs/decisions/0005-a-pocket-drives-only-its-own-screens-slots.md).
- The tooltip no longer reports members as "not on this bar" when the pocket has
  not been able to look at the bar. It says which state it is in instead.

- Reordering a widget *inside* the pocket no longer throws it out. It was
  dropped from `members` while the bar left it sitting among the remaining
  members — neither in the pocket nor out of it — and dropped exactly where it
  already sat, nothing on screen changed at all. On a bar with more than one
  monitor this happened at every position inside the group, because the pocket
  on the screen the drag was not on read every member as a stranger; on a
  single monitor it happened at the group's outer edge, on a sub-pixel tie in
  which of the two adjacent slots the bar reported. Membership is now decided
  from the gap the insertion line is drawn in, which is the same on every
  screen and on both sides. See
  [decision 0004](docs/decisions/0004-membership-is-decided-from-the-gap-not-the-slot.md).
- The member list is kept in the order the widgets physically sit in even when
  the pocket writes nothing itself, so the reveal cascade always runs in the
  direction they are actually in. This also closes the `left`-section case
  [decision 0003](docs/decisions/0003-steering-the-bar-s-own-drop-marker.md)
  recorded as open.

### Changed

- The mark answers both directions of the gesture. It lights while a release
  would take a widget in, as before, and now also while a release would let a
  member go — in the colour the bar draws its own insertion line in. Whether
  that reads as two colours is up to the theme, and this entry originally
  claimed more than the code can deliver: the two states take the bar's alert
  role and the theme's accent, and a theme that gives both the same value gives
  one colour for both answers. Measured off a real drag on `solace-sunset`,
  where they are both `#eb5864`; on the shipped `kanagawa` theme the accent
  equals the bar's text colour, so the leaving state reads as unlit.
  [Decision 0010](docs/decisions/0010-the-publication-review-changes-documentation-not-code.md)
  has both measurements. Where a member leaves and
  where it is merely reordered is unchanged: that boundary runs through the
  middle of the icon, where the last gap inside the run meets the first gap
  outside it, and the mark is now what says which of the two you are on.
  [Decision 0008](docs/decisions/0008-the-mark-answers-on-both-of-its-edges.md)
  has the measurement and the two README promises it sits between.
- Dropping a widget onto the pocket from the far side now costs one bar rebuild
  instead of two. While the drag is running, Pocket tells the bar which side of
  the mark the widget belongs on, so the bar places it there in the first place
  and the placement invariant has nothing to repair. The invariant is unchanged
  and still guarantees the result: every host access is optional, so a future
  Omarchy that renames those properties makes the override stop applying rather
  than misbehave. The `left` section keeps the old cost — the side it would need
  is the one the bar resolves past hidden modules, which a collapsed pocket's
  members are. Measured in
  [decision 0002](docs/decisions/0002-members-belong-on-one-side.md), decided in
  [decision 0003](docs/decisions/0003-steering-the-bar-s-own-drop-marker.md).
- The README now names two host limits that look like Pocket bugs and are not:
  a pocket on another screen folds up late, because Omarchy counts bar hover
  once for the whole shell; and on outputs that overlap in the compositor's
  layout, a left click on one screen's bar can land on another screen's pocket,
  because the bar hit-tests clicks against every monitor's targets without
  asking which screen they belong to. Each says why a plugin cannot filter it
  out from the inside. Both have since been measured, and the second one no
  longer carries the cause it was first given — see
  [decision 0007](docs/decisions/0007-the-two-host-limits-measured.md), which
  also settles that no upstream issue tracks the `SUPER+CTRL+1…9` caveat, and
  that the one the README used to cite never did.
- The README now says what the dragged order survives — a restart, a reboot, an
  `omarchy plugin update`, a member whose widget fails to load — and the known
  way to lose it.
- `bash tests/run.sh` now also loads `BarWidget.qml` in Quickshell against a
  fake bar, which is the only way to cover the drop steering's wiring to the
  host at all. It skips itself where Quickshell or an Omarchy shell is absent,
  so CI is unaffected.

## [0.2.0] — 2026-08-27

### Added

- Membership is a drag gesture. Dropping a widget onto the mark puts it away
  from either side; dragging a member past the mark takes it back out. The mark
  lights up while a release would collect it, so the answer is given before the
  drop rather than explained after it. The decision reads the bar's own drop
  target, so what Pocket does and what the bar's insertion line shows cannot
  disagree.
- Members are kept on the side of the pocket they fan out towards. One that
  ends up on the wrong side — dropped in from the far side, or moved there by
  hand — is put back against the pocket. Members already on the correct side
  are never reordered.
- The member list is kept in layout order, so the reveal cascade always runs in
  the direction the widgets physically sit.

### Fixed

- The tooltip no longer claims a second Pocket entry exists on multi-monitor
  setups. It counted mounted instances, and the bar is built once per monitor —
  plus a second time for every center widget when `centerAnchor` is set.
  Measured on a three-monitor session, where one entry reported as three.

### Changed

- Pocket now writes to `shell.json`: its own entry, its own `members` key, and
  the position of a member that ended up on the wrong side of it. Always
  through the host's own config mutator, which writes atomically. Ids the
  parser rejects are preserved rather than deleted by an unrelated drag, and
  the shape found on disk — comma string or array — is the shape written back.
  See [`docs/decisions/0001`](docs/decisions/0001-pocket-writes-its-own-members.md)
  and [`0002`](docs/decisions/0002-members-belong-on-one-side.md).
- The README's claim that Pocket writes no files was accurate for 0.1.0 and is
  no longer true; the reasoning that called writing `shell.json` unsafe was
  wrong even then, since the host writes it atomically.

## [0.1.0] — 2026-08-26

### Added

- First release. Hides the bar widgets named in `members` behind one mark and
  reveals them on hover, without moving any of them out of `bar.layout`.
- Click the mark to pin it open for the session.
- A tooltip that names every member it could not find, could not use, or would
  not touch.

[Unreleased]: https://github.com/jrmmhm/omarchy-pocket/compare/v0.7.1...HEAD
[0.7.1]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.7.1
[0.7.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.7.0
[0.6.2]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.6.2
[0.6.1]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.6.1
[0.6.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.6.0
[0.5.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.5.0
[0.4.1]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.4.1
[0.4.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.4.0
[0.3.3]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.3.3
[0.3.2]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.3.2
[0.3.1]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.3.1
[0.3.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.3.0
[0.2.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.2.0
[0.1.0]: https://github.com/jrmmhm/omarchy-pocket/releases/tag/v0.1.0
