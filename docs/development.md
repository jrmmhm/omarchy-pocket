# Developing Pocket

```bash
bash tests/run.sh                    # ALL TESTS PASSED (N assertions, 0 failures)
bash tests/live.sh                   # asks the RUNNING bar; needs a shell
bash tests/live.sh --gesture         # DRIVES a real drag; restores shell.json
bash tests/live.sh --full [--system] # DRIVES every feature; restores shell.json
qmlformat BarWidget.qml > /dev/null  # parses, or exits 1
```

`Model.js` holds everything decidable without a running shell and is unit-tested
with `node` — and, because Qt's own JavaScript engine answers differently where
it matters, in that engine too. A green `node` run is half the answer here, not
the whole one: two assertions in this suite pass in `node` against code the bar
would break on.

`BarWidget.qml` keeps only what needs live objects. `tests/qml/` loads it in
Quickshell and pins the drop steering — which fails silently in both directions
it can fail — the membership a drag is decided against, the fan-out order when
the member list it holds lags the bar, the room the neighbours slide by and
that a member gets its own size back even after the pocket is unloaded, that
the mark refuses its own drag while a member stands against it, that a
hot-reloaded pocket takes its entry from the file and writes nothing stale,
what the two clicks do through the host's own button, how the widget degrades
when the host stops publishing a symbol it reads, and that its copy of the bar's
drop rule still agrees with the bar's own, swept pixel by pixel against the
installed shell's `BarModel.js`. It runs as part of `tests/run.sh` and skips
itself where Quickshell or an Omarchy shell is absent, which is every CI runner.

Two of those cases exist because the rest could not have caught the Omarchy
4.0.3 break: the suite was green throughout while the plugin sat on a live bar
hiding nothing ([decision 0015](decisions/0015-the-host-answers-by-capability-now.md)
has the count). A fake bar cannot notice that the real one stopped answering.
`tests/qml/facade.qml` therefore loads the host's own `Ui/PluginBarApi.qml`
rather than a stand-in, and `tests/live.sh` asks the running shell whether the
bar is drawing what the setting says it should. The second one is not part of
`tests/run.sh` — it needs a machine, not a checkout — and it is the only check
here that would have caught that break on the day it landed.

`tests/live.sh --gesture` goes one step further and drives a real drag with a
virtual pointer, one member out past the mark and back in. The gesture broke on
4.0.3 in a way only a real button press could see — it worked once per session
([decision 0017](decisions/0017-an-overlay-lives-as-long-as-the-pocket-that-built-it.md)).
It moves the pointer on your screens, snapshots `shell.json` before it starts,
and puts it back from a trap.

`tests/live.sh --full` drives everything else the same way, after a host
update for instance: the reveal and the fold and their edges, the pin and the
lock, every kind of drop the [guide](guide.md#putting-things-in-taking-them-out)
describes, a member's panel, a rescan and a restart. With `--system` it also
turns Hyprland's animations off, docks the bar vertically and moves the pocket
to the left and centre sections, and puts each of them back. With a second
monitor attached it also runs the per-screen checks there. Each check prints
PASS or FAIL;
[decision 0026](decisions/0026-omarchy-4-5-and-the-fold-off-the-run.md)
has the run that found the centre sections' oscillation.

Note that the shell's plugin file-watcher does not follow symlinks, so if you
develop against a symlinked checkout, apply changes with `omarchy restart shell`.

Design decisions live in [`decisions/`](decisions/). How the figures and
recordings in the [README](../README.md) and the [guide](guide.md) were made,
and on what, is in [`media.md`](media.md).
