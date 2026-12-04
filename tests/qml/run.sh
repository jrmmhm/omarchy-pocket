#!/usr/bin/env bash
# Loads the real BarWidget.qml in Quickshell against a fake bar, and asserts the
# drop steering still steers. Run from tests/run.sh, ahead of the node suite, so
# that a red run here can never be followed by the node suite's success line.
#
# Skipped rather than failed when Quickshell or an Omarchy shell is not present:
# GitHub's runners have neither, and the CI workflow says so. The same bargain
# the qmlformat job already makes -- what this covers is covered locally or not
# at all, and that is still more than nothing, because nothing is what the node
# suite and qmlformat together can say about this file.
#
# The harness imports qs.Commons and qs.Ui, which only exist inside an installed
# shell, so the import tree is built here rather than checked in: symlinks to the
# shell's own modules, and one to this repository, so the file under test is the
# working tree and never a copy that can drift from it.
set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"

if ! command -v qs >/dev/null 2>&1; then
  echo "QML SKIPPED (quickshell is not installed)"
  exit 0
fi

SHELL_DIR=""
for candidate in "${OMARCHY_PATH:-}/shell" /usr/share/omarchy/shell "$HOME/.local/share/omarchy/shell"; do
  if [ -d "$candidate/Commons" ] && [ -d "$candidate/Ui" ]; then
    SHELL_DIR="$candidate"
    break
  fi
done

if [ -z "$SHELL_DIR" ]; then
  echo "QML SKIPPED (no omarchy shell found to import qs.Commons and qs.Ui from)"
  exit 0
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
ln -s "$SHELL_DIR/Commons" "$WORK/Commons"
ln -s "$SHELL_DIR/Ui" "$WORK/Ui"
ln -s "$ROOT" "$WORK/plugin"
# The bar's own drop-target arithmetic, linked rather than copied for the same
# reason the plugin is: neighbourhood.qml asserts what THIS host answers, and a
# copy would go on passing after the host changed its mind.
ln -s "$SHELL_DIR/plugins/bar" "$WORK/host"
# The pocket reads its own entry from a file under $HOME (`configPath` in
# BarWidget.qml, docs/decisions/0025). Every case gets an empty home of its own, so no
# case reads the user's real config, and reload.qml writes the file it needs.
mkdir -p "$WORK/home/.config/omarchy"

# `model` is listed in both branches on purpose. It needs nothing from the host
# at all -- it runs Model.js in Qt's V4 engine and asserts against it -- so a
# shell that costs us the neighbourhood sweep must not silently cost us this one
# too. A case that quietly stops running is the kind of green tests/run.sh warns
# about in its own header.
CASES="model steer steer-readonly noslots neighbourhood facade cascade extent layoutextent selfdrag reload traydrawer"
if [ ! -f "$SHELL_DIR/plugins/bar/BarModel.js" ]; then
  echo "QML SKIPPED (neighbourhood: this shell has no plugins/bar/BarModel.js to sweep against)"
  CASES="model steer steer-readonly noslots facade cascade extent layoutextent selfdrag reload traydrawer"
fi

# The facade case loads the host's own Ui/PluginBarApi.qml rather than a
# stand-in, which is the whole point of it -- a mock would repeat the same
# assumption that let the 4.0.3 break through a green suite. A shell that
# predates the facade simply has no such file, and there the case has nothing to
# say rather than something wrong.
if [ ! -f "$SHELL_DIR/Ui/PluginBarApi.qml" ]; then
  echo "QML SKIPPED (facade: this shell has no Ui/PluginBarApi.qml to load)"
  CASES="$(printf '%s\n' $CASES | grep -v '^facade$' | tr '\n' ' ')"
fi

# The glyph case measures the mark's ink as the bar draws it, which takes the
# bar's Nerd Font. Without one there is nothing to measure but an empty box.
if fc-list : family 2>/dev/null | grep -qi 'nerd'; then
  CASES="$CASES glyph"
else
  echo "QML SKIPPED (glyph: fontconfig knows no Nerd Font to draw the mark with)"
fi

status=0
for name in $CASES; do
  cp "$HERE/$name.qml" "$WORK/$name.qml"

  # neighbourhood.qml needs a real window -- Model.ownsSlot() refuses every slot
  # to an instance that does not know its surface -- and a real window must not
  # appear on the user's screens in the middle of a test run. The other two need
  # none and keep the platform they were written for.
  #
  # Captured rather than piped: Quickshell does not exit through a pipe here.
  if [ "$name" = "neighbourhood" ] || [ "$name" = "noslots" ] || [ "$name" = "facade" ] \
      || [ "$name" = "cascade" ] || [ "$name" = "extent" ] || [ "$name" = "layoutextent" ] \
      || [ "$name" = "selfdrag" ] \
      || [ "$name" = "reload" ] || [ "$name" = "glyph" ] || [ "$name" = "traydrawer" ]; then
    output="$(HOME="$WORK/home" QT_QPA_PLATFORM=offscreen timeout 60 qs -p "$WORK/$name.qml" 2>&1)"
  else
    output="$(HOME="$WORK/home" timeout 60 qs -p "$WORK/$name.qml" 2>&1)"
  fi

  if printf '%s\n' "$output" | grep -q "Binding loop"; then
    echo "QML FAILED ($name: the engine reported a binding loop)"
    printf '%s\n' "$output" | grep "Binding loop" | head -3
    status=1
    continue
  fi

  # A thrown binding is not a failed assertion. Qt leaves the property at its
  # last value and prints the TypeError to stderr, so a case can assert a stale
  # but plausible value and pass while the widget is in fact broken -- which is
  # exactly the shape the noslots case exists to catch. Scoped to this plugin's
  # own file, because the harness deliberately hands the host objects that are
  # not bars and the host may complain about them without anything being wrong.
  # Every error class, not TypeError alone: a binding that throws a
  # ReferenceError leaves the same stale value behind and used to pass. Matched
  # on "Error" rather than on the whole line, because Qt's wording is not ours
  # to depend on. It does not catch a warning -- "Unable to assign [undefined]
  # to QColor" carries no Error -- and that is deliberate: the fake bars here
  # omit host properties on purpose, so warnings are expected and only the
  # assertions may judge them.
  if printf '%s\n' "$output" | grep -qE "@plugin/.*Error"; then
    echo "QML FAILED ($name: the plugin threw)"
    printf '%s\n' "$output" | grep -E "@plugin/.*Error" | head -5
    status=1
    continue
  fi

  if ! printf '%s\n' "$output" | grep -q "QML OK"; then
    echo "QML FAILED ($name)"
    printf '%s\n' "$output" | grep -E "FAIL:|QML FAILURES|expected:|actual:" | head -20
    status=1
    continue
  fi

  echo "QML PASSED ($name)"
done

exit "$status"
