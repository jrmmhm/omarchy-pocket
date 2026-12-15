# 30. The tooltip says it in two lines

- Status: accepted
- Date: 2026-12-15
- Amends [0020](0020-a-right-click-locks-the-pocket-shut.md): both clicks
  share one line under the first, and the first line drops "shut" and
  "holding"
- Amends [0021](0021-the-pin-and-the-lock-belong-to-a-screen.md): the hints no
  longer say "on this screen"
- Owns the tooltip's wording; `tests/model-test.js` asserts it verbatim

## Context

The owner found the tooltip too wordy and unclean. A collapsed pocket read

```
Pocket holding 2 widgets
Left click: pin it open on this screen
Right click: lock it shut on this screen
```

and the host sets every line centred (`Bar.qml`, `tooltipLabel`), so three
lines of different length looked ragged. What had to survive: the state, what
each button would do next, and the right button left out where Pocket may not
write.

## Options

**Mouse button glyphs.** The owner's first choice. Material Design Icons has
`mouse-left-click` and `mouse-right-click` since 7.4.47 (codepoints `F1D07` and
`F1D0A`), but Nerd Fonts 3.5.1 carries that set only up to `F1AF0`, and the
installed JetBrainsMono Nerd Font has neither codepoint. The host renders the
tooltip as plain text in the bar font, so Pocket cannot ship its own image
there; on nearly every bar the glyphs would draw as empty boxes. Not possible
until a Nerd Fonts release carries them.

**Plain words in one line** (`Click pins · Right-click locks · this screen`).
Rejected by the owner as still too long.

**Pin and lock glyphs for the action, words for the button.** Possible
(`md-pin`, `md-lock` and their off variants are in the font), not chosen.

**`LMB pin · RMB lock`.** Chosen.

## Decision

**Two lines.** The first says the state, the second both buttons:

| State | First line | Second line |
| :--- | :--- | :--- |
| closed | `Pocket · 2 widgets` | `LMB pin · RMB lock` |
| open | `Pocket open` | `LMB pin · RMB lock` |
| pinned | `Pocket pinned open` | `LMB unpin · RMB lock` |
| locked | `Pocket locked · 2 widgets` | `LMB pin · RMB unlock` |
| may not write | unchanged | `LMB pin`, or `LMB unpin` when pinned |

The empty, unusable and unknown-screen first lines are unchanged, and so are
the conditions under which the hint line appears at all.

**"widgets", not "hidden".** The first draft read `Pocket · 2 hidden`. The host
reads a tooltip once, as the pointer arrives, and that pointer is what opens
the pocket, so on nearly every hover "2 hidden" would have stood beside the two
widgets sliding out. The count says what the pocket holds, which is true open
or closed.

**No "on this screen".** The owner judged it self-evident that a click on one
screen's mark acts on that screen. The per-screen behaviour itself is 0021's
and unchanged.

**The right button stays out where Pocket may not write, even as an unlock.**
A lock set by hand still holds there (0021), but the right click cannot lift
it, so `RMB unlock` would promise a click that does nothing.

## Consequences

The hint line no longer says that the pin holds the pocket *open* and the lock
holds it *shut*; the first line names the pinned state once it is set, and the
guide's [The mark](../guide.md#the-mark) explains both. `LMB` and `RMB` are
gamer and terminal shorthand the host itself does not use; the owner preferred
them for their length.

Tests that checked for the absence of the hints by searching for a word the old
lines used would have passed whatever the tooltip said. They now compare whole
lines, and one case was added: a hand-set lock where Pocket may not write
offers `LMB pin` alone.

The recordings in the README predate this and show the old tooltip; they are
re-shot separately ([media](../media.md)).
