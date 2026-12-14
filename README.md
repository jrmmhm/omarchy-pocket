<div align="center">

# Pocket

**Hide the bar widgets you rarely use behind one mark and reveal them on hover — a drawer that declutters a crowded bar.**

[![tests](https://img.shields.io/github/actions/workflow/status/jrmmhm/omarchy-pocket/ci.yml?branch=main&style=flat&label=tests&logo=github&logoColor=white)](https://github.com/jrmmhm/omarchy-pocket/actions/workflows/ci.yml)
[![Omarchy 4.x](https://img.shields.io/badge/Omarchy-4.x-1f6feb?style=flat)](https://omarchy.org)
[![bar widget](https://img.shields.io/badge/kind-bar--widget-8957e5?style=flat)](https://github.com/basecamp/omarchy)
[![MIT](https://img.shields.io/badge/license-MIT-3fb950?style=flat)](LICENSE)

[Install](#install) · [Usage](#usage) · [Settings](#settings) · [Good to know](#good-to-know) · [Full guide](docs/guide.md)

</div>

![The pocket opening as the pointer arrives, the tray beside it sliding aside, and folding up again when it leaves](docs/pocket-demo.gif)

Every tool you install puts another icon on your Omarchy bar, and past a dozen
you stop reading it and start hunting through it. Pocket gives the bar a
drawer: the icons you rarely need wait behind a single mark, slide out when you
point at it, and tuck themselves away again when you move on. Think of the
overflow menu on a phone, except the icons inside keep working exactly as they
did before.

## Features

- **Drag to tidy up.** Drop a widget on the mark to put it away. Drag it back
  out past the mark to return it. No config file to edit.
- **Hover to reveal.** Hidden icons slide out in a short cascade, with the same
  timing as Omarchy's own tray drawer, and fold away once the pointer leaves.
- **Nothing moves.** Hidden widgets keep their own bar slots and settings, so
  Omarchy's tools still find them.
  [Why that matters](docs/guide.md#why-this-one-keeps-your-setup-honest)
- **Pin it open or lock it shut, per screen.** A left click keeps the pocket
  open, a right click keeps it closed, separately on each monitor, and both
  survive a restart.
- **Nothing gets lost.** Remove or disable Pocket and every hidden widget comes
  back.
- **Light.** No network access and no background processes.

## Requirements

- Omarchy 4.x with its Quickshell bar
- A Nerd Font as the bar font. The mark is a Nerd Font glyph, and without one
  the bar shows an empty box in its place.

## Install

```bash
omarchy plugin add https://github.com/jrmmhm/omarchy-pocket.git --enable
```

Omarchy warns that plugins run as unsandboxed code inside your shell, then asks
you to confirm and which bar section to put it in (`--yes` skips both prompts
in a script). Then drag the widgets you want hidden onto the mark. Pocket is
also listed on the
[Omarchy plugin marketplace](https://plugins.omarchy.org/plugin.html?id=jrmmhm.pocket).

## Usage

![Dragging a widget onto the mark puts it away; dragging it back out past the mark returns it](docs/pocket-drag.gif)

| To | Do this |
| :--- | :--- |
| Hide a widget | Drag it onto the mark |
| See hidden widgets | Point at the mark |
| Bring a widget back | Point at the mark to open the pocket, then drag the widget out past the middle of the mark |
| Keep the pocket open | Left-click the mark; click again to release |
| Keep the pocket shut | Right-click the mark; right-click again to unlock |

While you drag, the mark lights up whenever letting go would change what the
pocket holds, so you know the result before you drop. In the right section the
hidden widgets come first and the mark last; in the left section the mark comes
first. That keeps the mark from sliding away under your pointer. The guide covers
[dragging](docs/guide.md#putting-things-in-taking-them-out) and
[placement](docs/guide.md#where-to-put-it-on-the-bar) in detail.

## Settings

Pocket keeps its settings on its own entry in `~/.config/omarchy/shell.json`
and changes nothing else on that entry. You can edit them by hand, and the file
reloads by itself.

```json
{ "id": "jrmmhm.pocket", "members": ["omaplug", "omarchy.tailscale"] }
```

| Setting | Holds | Usually set by |
| :--- | :--- | :--- |
| `members` | Ids of the widgets to hide | Dragging |
| `pinned` | Screens the pocket stays open on | Left-clicking the mark |
| `locked` | Screens the pocket stays shut on | Right-clicking the mark |

Accepted formats and how screens are named are in the
[guide](docs/guide.md#settings).

## Good to know

- **Open the pocket before you drag a hidden widget out.** A hidden widget is
  not on the bar to grab.
- **Keep hidden widgets in the pocket's own section.** One in another section
  is hidden too, but fans out over there on its own.
- **A widget that hides itself can't be dragged back out.** A battery widget
  without a battery, for example. Remove it from `members` by hand; the tooltip
  names it.
- **A widget dropped right beside a closed pocket goes in.** One drag back out
  undoes it.
- **`SUPER+CTRL+1…9` can shift.** Hiding a widget with a panel of its own, such
  as audio or network, renumbers the panels after it.
- **The tooltip explains problems.** It names every member Pocket can't find or
  won't touch.

Multi-monitor setups, vertical bars and the remaining limits are in the
[guide](docs/guide.md#good-to-know).

## Remove

```bash
omarchy plugin remove jrmmhm.pocket
```

Every hidden widget comes back. The `members` list does not, because removing
the plugin deletes its bar entry. Copy that line out of `shell.json` first if
you might come back.

## Documentation

- [Guide](docs/guide.md): everything above in detail, plus multi-monitor
  setups, vertical bars and known limits
- [Development](docs/development.md): the test suites and how to run them
  against a live bar
- [Design decisions](docs/decisions/): why Pocket works the way it does, with
  measurements
- [Changelog](CHANGELOG.md)

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/jrmmhm/omarchy-pocket/issues).
If Pocket tidied up your bar, a heart on its
[marketplace page](https://plugins.omarchy.org/plugin.html?id=jrmmhm.pocket)
helps other people find it.

## License

[MIT](LICENSE)
