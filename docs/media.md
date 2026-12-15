# How the figures were made

The README's two recordings are of a real bar on a real machine, not a mockup.
That makes them honest and it makes them perishable: every number below is a
property of *that* session, and a capture taken on a different output, scale or
theme will not line up with the ones in the repository. This file is what makes
a re-shoot possible without guessing.

The set in the repository is the third. The first predated the slide of
[decision 0023](decisions/0023-the-neighbours-slide-with-the-reveal.md), so the
tray jumped where it now slides; the second, for 0.6.0, showed that slide with
six members in the pocket. The third, for the two-line tooltip of
[decision 0030](decisions/0030-the-tooltip-says-it-in-two-lines.md), cuts the
pocket down to three members whose icons hold up at bar size and takes the tray
off the bar (see below), so nothing slides beside the run any more.

## The setup to use

This is the combination every take is shot with. It is a decision, not a
measurement: re-measure the numbers in the sections below, but set the bar up
like this before you do, so a re-shoot shows the same picture as the last one.

| | |
| :--- | :--- |
| Theme | `solace-sunset`, set for the takes and reverted to the desktop's own theme afterwards. Its red and its accent are the same colour, so both drop states light alike (see below). |
| Members | Exactly three: `omarchy.tailscale`, `mehiel.darky` and `omaplug`. Their icons are the ones that render cleanly at bar size; with more members, or others among them, the open pocket looked crowded and uneven. |
| Right section | `omarchy.keyboard-layout` (zero width on this machine), then the run `omaplug`, `mehiel.darky`, `omarchy.tailscale` directly against `jrmmhm.pocket`, then whatever the desktop has right of the mark. The members form one contiguous run, as [the guide](guide.md#where-to-put-it-on-the-bar) requires. |
| Tray | `omarchy.tray` comes off the bar for every take. Since Omarchy 4.6 any drag along the bar opens the tray's drawer (`barDragging` in the host's `Tray.qml`), which puts the desktop's own tray icons in frame and pushes the bar past the crop. It is off the hover take too, so the two recordings show the same bar. |
| Other plugins | Widgets that are not members come off the bar for the takes rather than standing visible beside the run. |
| Bar background | `"background": "opaque"`. A glassy bar lets the wallpaper show through, and in `solace-sunset` that is a dark stem crossing the right section. |
| Tooltip | The two-line tooltip, which for this setup reads `Pocket · 3 widgets` / `LMB pin · RMB lock`. A member that is not on the bar would add a third line, which is one more reason to keep every member on it. |
| Output | The laptop panel only, with no second monitor attached. |
| Workspace | An empty workspace on the recorded output, switched to by the take script itself immediately before the recorder starts (see below), so the strip below the bar is wallpaper. |
| `shell.json` | Copied with `cp -p` before the first change, restored afterwards and checked with `cmp` and `stat` (mode `0600`). It holds the whole bar. |

## The session

| | |
| :--- | :--- |
| Omarchy | `4.6.1-1`: what `omarchy version` and `pacman -Q omarchy` report, and what owns `plugins/bar/Bar.qml`. The in-tree marker `/usr/share/omarchy/version` still reads `4.0.0.alpha`; where anything in this repository names a host version, the package is the one it means. |
| Quickshell / Qt | 0.3.2 (`0.3.2.r7.g2b4501a-15`) / 6.12.1 |
| Hyprland | 0.57.2 |
| Output | `eDP-1`, 1920×1200 device px at `scale = 1.6666666` → 1152×720 logical, alone. |
| Bar | `position = top`, 26 logical px tall (the default), `[font] base-size = 12`, `background = opaque` for the takes |
| Bar font | JetBrainsMono Nerd Font; the mark is `U+F01D9` laid flat when folded and upright when open ([decision 0026](decisions/0026-omarchy-4-5-and-the-fold-off-the-run.md)) |
| Theme | `solace-sunset`: `accent #eb5864`, `foreground #f2e0c8`, `background #1c1d36`. Set for the takes and reverted afterwards. |
| Pocket | 0.7.0 with the unreleased two-line tooltip (branch `feat/tooltip-two-lines`), in `right`, three members, all on the bar |

The theme matters more than it looks. `bar.active` is generated from the theme's
red and `Color.accent` from its accent, and in this one both are `#eb5864`, so
the two drop states light the same colour, which is what the README says and
what the drag recording shows. The desktop's own themes at the time, Solace Dawn
and Solace Night, would not have: their red and their accent differ (each
theme's `colors.toml`).

## Finding the mark

Do not write the mark's coordinate down. The right section is right-anchored and
reflows whenever any widget appears or disappears: an icon that hides itself
when it has nothing to say (the battery on mains, the agents widget, a tray
item) moves everything on its left. A coordinate measured five minutes earlier
aims at the neighbour.

Measure it instead, immediately before the take. `omarchy-shell shell
debugBarGeometry` gives every slot, but in surface-local coordinates and with no
monitor field, so with a second monitor attached a slot is only known to be on
the screen you are recording once hovering it opens that screen's pocket.
`open_pocket()` in `tests/pointer.py` does exactly that, and the take scripts
call it before every take. From a capture the mark has a signature no other icon
on the bar has: three blobs of near-equal tiny width at even spacing, where
every other glyph is one blob or two of unequal size.

## Capturing

The region is computed, not typed: it starts 30 logical px left of the leftmost
slot drawn while the pocket is open (here `omaplug`, at x = 852) and runs to the
screen edge. With the bar above that gave x = 822 and a width of 330. Regions are
in the compositor's logical coordinate space, the same space `slurp` returns.

```bash
# hover demo: 180 logical px tall, room for the tooltip under the bar
gpu-screen-recorder -w region -region 330x180+822+0 \
  -f 30 -k h264 -fm cfr -cursor yes -q very_high -o hover-raw.mp4

# drag demo
gpu-screen-recorder -w region -region 330x40+822+0 \
  -f 30 -k h264 -fm cfr -cursor yes -q very_high -o drag-raw.mp4
```

**Shoot on an empty workspace, and switch to it from the script.** The hover
take keeps a strip below the bar for the tooltip, and that strip is whatever the
desktop shows there. A take for this set was spoiled because the workspace was
switched by hand and the operator then went back to their terminal to answer a
question: the recorder caught the terminal under the bar. The take script now
focuses the empty workspace itself (`hl.dsp.focus({workspace="3"})`), refuses to
record if it holds a window, and switches back when the take ends.

**Let the pointer leave the bar the moment you release.** Dropping a widget into
the pocket hides it, which narrows the section, which slides every widget left
of the drop point sideways, under a pointer that stayed where it was. A take for
the first set was spoiled that way: the pointer came to rest on the mark, the
tray chevron arrived underneath it, and its drawer unfolded into frame for half a
second. Nothing about it is a defect; it is the same reflow the README describes
for a widget dropped beside a collapsed pocket, seen from the pointer's side.

`omarchy screenrecord` (bound to `ALT+PRINT`) wraps the same recorder and picks
its region with `slurp`; it is the easier path if you do not need the region to
match a previous take.

The recorder writes the region at device scale and pads anything shorter than
128 device px to 128 with black rows. The hover take came out 550×300 with the
bar's top edge at y = 0; the drag take came out 550×128 with the bar at y = 31.
The bar is 43 px tall, and the tooltip's lowest row is y = 129. Find those
numbers by walking rows from the top until one is no longer black, rather than
trusting these. **Crop before you look at a frame or publish it:** below the bar
is whatever was on the desktop.

## Converting

```bash
# hover demo: bar plus a strip of wallpaper, so the tooltip is in frame
ffmpeg -ss 2.6 -t 6.4 -i hover-raw.mp4 -vf \
  "crop=514:144:36:0,fps=15,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];\
[b][p]paletteuse=dither=none:diff_mode=rectangle" -loop 0 -y docs/pocket-demo.gif

# drag demo: bar only
ffmpeg -ss 2.6 -t 17 -i drag-raw.mp4 -vf \
  "crop=514:43:36:31,fps=15,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];\
[b][p]paletteuse=dither=none:diff_mode=rectangle" -loop 0 -y docs/pocket-drag.gif
```

The crop starts 36 px into the frame, which leaves 28 px of empty bar left of
the open pocket's first icon. Both takes are scripted, so each gesture starts
about three seconds in and the `-ss` is the same. A hand-made take is more
comfortable as one long recording with the gesture somewhere inside it: start
the recorder, take your time, trim afterwards. Find the gesture by scanning
frames for the lit mark rather than by watching the clip: it is the only thing
in frame that is red. A contact sheet of the cropped take (`fps=2` or `fps=4`
into `tile=`) shows the whole clip in one picture.

`dither=none` and `diff_mode=rectangle` are the two settings that matter. Bar
chrome has far fewer than 256 colours, so dithering adds noise that only defeats
the compression; and the background does not move, so writing back the smallest
changed rectangle per frame is exactly the right mechanism. Together they turn
the seventeen-second drag take into about 260 KB and the six-second hover take,
strip of wallpaper included, into about 100 KB. GIF is the format because it is the only
animated one GitHub gives a play/pause control and honours
`prefers-reduced-motion` for, and because a file in the repository still works
in a clone, a fork and a tarball.

| File | Size | Previous set |
| :--- | ---: | ---: |
| `docs/pocket-demo.gif` | 514×144, 102 KB | 780×192, 334 KB |
| `docs/pocket-drag.gif` | 514×43, 261 KB | 780×43, 204 KB |
| `docs/bar-states.png` | 514×90, 23 KB | 780×90, 30 KB |
| `preview.png` | 1280×640, 73 KB | 1280×640, 77 KB |

`docs/bar-states.png` is two frames of the raw hover recording (2.0 s into
`hover-raw.mp4`, before the pointer arrives, and 5.0 s into it, with the
pointer on the mark), cropped identically to the bar (`crop=514:42:36:0`: ffmpeg
rounds a crop of these yuv420 frames to an even height, and asking for 43 gave
42, which also keeps out the bar's last row) and stacked with a 6 px gap of
`#0d1117`, so the two states are the same pixels of the same bar rather than two
photographs that nearly line up.

`preview.png` is those two strips on a 1280×640 ground, a vertical gradient from
`#191a34` to `#0f1020`. The title is Noto Sans Bold 70 in `#f2e0c8` with its top
at y = 125, the tagline Noto Sans 24 in `#b9ae9c` at y = 212. The strips are
scaled by 128.2 %, the factor the previous set's 780 px strips needed to reach
1000 px, so the icons keep their size on the card; at 514 px that makes them
661×56 px with a 1 px `#2c2e52` border, centred across, with their tops at
y = 303 and y = 441, each
labelled underneath in Noto Sans 18, `#7d7590` (`collapsed`, `pointed at`). The
community directory generates its card from a root `preview.png` if one is there.

## Driving the pointer

Both recordings are machine-driven, by a short script written for the session
and not kept in the repository; what it did is below, close enough to rewrite
it.

The hover take is a warp per frame through Hyprland's cursor dispatcher
(`hl.dsp.cursor.move`), at 60 Hz and smoothstep-eased in and out, so the
movement reads as a hand rather than a jump: 3.0 s at rest below the frame
after the recorder is started, 0.9 s to the middle of the mark, 2.8 s
on it, 0.7 s back out, 3.2 s for the fold and a rest. Relative motion through
`uinput` would be run through libinput's pointer acceleration and land somewhere
different every take.

The drag take moves the other way round: warps only *before* the press, and real
relative motion for everything while the button is held. It reuses
`tests/pointer.py` (`Pointer`, `open_pocket()` to find the screen's surface,
`nudge_by()` for the 30 px that start the drag) and replaces `glide_to()` with
a slower copy: steps of at most 4 px every 22 ms instead of 8 px every 20 ms,
still corrected against `hyprctl cursorpos` after each one. The pointer is
warped to 70 px below the bar, outside the frame, and glides up onto the widget,
so it enters the picture as a hand would. The widget was `omarchy.audio`. The
target is read from `debugBarGeometry` during the drag: two px inside the mark's
left edge going in, one px inside the left edge of the widget that had followed
it (`omarchy.monitor`) going out. Then 1.0 s at rest on the target before the
release, and a quick glide down out of the frame. Between the two drags the
pointer comes up onto the mark, waits 1.2 s for the pocket to open, and glides
along to the widget.

That records the drop. The mark is lit going in and coming out. `shell.json`
was not byte-identical after the in-and-out pair this time: `omarchy.audio` came
back before `omarchy.mv7plus` instead of after it. `omarchy.mv7plus` draws
nothing on this machine, and a zero-width slot shares its edge with its
neighbour, which is probably why the drop resolved to the other side of it. The bar looks the same
either way, and the backup is restored at the end regardless. The first set
could not be shot this way: there the grab was moved by compositor warps, and it
did not survive the pointer coming to rest, so what it recorded was the
*cancelled* drag Pocket documents rather than the drop ([decision
0010](decisions/0010-the-publication-review-changes-documentation-not-code.md)).
Do not warp while the button is held.

The widget going in is grabbed at its right edge rather than its middle. The
dragged image hangs off the pointer by where it was pressed, so a widget pressed
in the middle covers the mark at the very moment it lights; pressed at its right
edge, the image trails to the left of the pointer and the mark stays in view.

The host of this session no longer draws the red insertion line the 0.6.0 set
shows; it opens a gap where the widget would land, outlined like a ghost of it.
The drag recording shows that gap walking along the bar.
