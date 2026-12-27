# Global Search for Herdr Desktop

Search recent output, titles, folders and tab names across local workspace panes. No daemon, index, package install or network service. Tested with herdr-app 0.1.21 and hc 0.1.23 on Linux.

![Global Search across synthetic deployment logs](docs/demo.gif)

The demo uses the native popup with synthetic data and an illustrated, shortened terminal reveal. [Static preview](preview.png) · [Rebuild recipe](RECIPE.md)

## Install

From the extracted project directory, review the JavaScript first. A mod runs with your desktop permissions. These Linux commands install into the default app home and stop if the destination already exists:

```bash
(
  set -eu
  dest="${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}/mods/global-search"
  test ! -e "$dest" || { echo "Already installed: $dest"; exit 1; }
  herdr-app check mods/global-search
  mkdir -p "$(dirname "$dest")"
  cp -R mods/global-search "$dest"
  herdr-app check "$dest"
)
```

Merge `"alt-shift-f": "mod.open:global-search"` into the `global` object of the app home's `keys.json`. The included snippet is not a replacement keymap. Use another free key if needed. Open via `herdr-app do mod.open --name global-search` or your shortcut. No layout edit is needed.

## Configure and update

Edit `mods/global-search/config.js` inside the app home. Keep the JavaScript syntax intact. Reopen the popup after saving. If the app has cached the module, restart Desktop.

- `historyRows`: 64–4096 rows per terminal, default 1024. Larger values increase work per search and jump.
- `revealMs`: 0 for no blinking, or 2000–6000 milliseconds for two bursts. Default 2000. Choose 0 if sensitive to flashing.

Use whole numbers. Out-of-range values fall back to defaults. Before upgrading, move the installed folder outside `mods/`, install the new copy, then reapply your preferences. Keep the backup until you verify a search.

## Uninstall

Close the popup, remove only its binding from the app keymap and move the installed `mods/global-search` folder outside `mods/`. Keep the folder to restore your settings. Nothing else needs removal.

## Use

Press Alt+Shift+F, type a phrase and use ↑/↓ then Enter, or click a result. Escape dismisses the popup. Ctrl+Shift+F remains the focused terminal’s native search if configured.

The focused terminal is searched first, followed by the other local panes. Search matches consecutive characters, ignoring case, newest line first within each pane. Results include the first matching span per line (up to 12 lines per terminal) plus a location match. The accent marks just the matching text. Location matches focus a pane without changing its selection.

## Boundaries

- Queries start after 220 ms of idle typing. No background index. Matching text may contain sensitive output from other local workspaces. The mod stores no results on disk and skips remote spaces. It does not submit terminal input.
- Attached grids use up to 1,024 recent rows by default. Detached panes use `hc read` and can have shorter history or different wrapping. Full-screen tools may expose only their screen. An in-flight read may finish after dismissal.
- Jumping rechecks the current grid, replaces the selection and follows its end. If text moved out of history or cannot be located confidently, the mod opens the pane without guessing a row. Identical repeated lines cannot always be distinguished. No regex or persistent index.

## Development

Run `node --test` and `herdr-app check mods/global-search`. Test with known output in a disposable tab: print a unique marker followed by more than a screen of lines, switch tabs, search for the marker, then verify the original text is selected. Keep `place` set to `none` to avoid docking the popup.

## Browsing and jumping

Each heading groups a pane’s returned matches, not every occurrence in its history. Arrow keys skip headings. Clicking or pressing Enter on a text match centers it where the available history permits, highlights the row in two bursts of three over two seconds by default (258–259 ms highlights, 50 ms gaps, 250 ms between bursts), then leaves the exact text selected. The cue uses native selection, not a custom fade. Changing focus, scrolling or making a new selection can interrupt it and leave the line selected. Location results focus the destination without highlighting.