# Global Search — Terminal Scrollback Search

Use global terminal search in Herdr Desktop to find an error, command or agent output in recent local history. Press Alt+Shift+F to search across tabs, panes and spaces. Jump to a matching line or find a pane by title or working directory.

![Global Search — Terminal Scrollback Search](preview.png)

## What you see

A top popup, 760 × 560 logical pixels with a 48 px offset, inherits Herdr’s theme. The 18 px title and Esc control sit over a 38 px accent-bordered input. Pane headings (30 px) show space, tab, terminal and returned match count. Single-line 32 px rows emphasize the matching span with the accent color. An outline and chevron mark the active row. A footer reports progress, unavailable panes and controls. Use the host typeface at 13 px for previews and 12 px for headings.

## How it behaves

Alt+Shift+F toggles the popup. Typing starts a search after 220 ms. Ignore stale responses. Search the current terminal first and append batches without moving the active index. Working, blocked, done and idle agents all use the same presentation. Hover changes the row background. Up and Down wrap across selectable rows, skipping headings. Click or Enter opens the destination. Escape closes the popup. Location hits focus only. Text hits center when possible, briefly select the line in two bursts of three, then leave the matching text selected. Interrupt the cue if focus, selection or viewport changes.

## Built from

No layout, panel, shipped mod dependency or special props. Set `place` to `none` in `mods/global-search/mod.json`. `main.js` uses GPUI Kit and Base, `props().overlay`, `closeOverlay`, `theme`, `notify`, `spaces`, `panes` and `focused`. Fetch attached views in chunks of up to 128 via `terminalRows`. Otherwise invoke `hc read` with an argument array, never shell input. Use `run` for `space.select`, `tab.select`, `pane.focus`, `terminal.scroll` and `terminal.select`. `search.js` handles grouping, literal matching, wide cells and wrapped rows. `config.js` sets depth and duration. No external art or network service.

## Watch out

Search only local workspace panes. Terminal content can be sensitive. Do not log it or persist an index. Cap recent history at 1024 rows by default. Show up to 12 lines and one metadata match per terminal. Search case-insensitive contiguous substrings, not subsequences. Recheck the grid after focus. Terminal reflow, alternate screens and identical lines can make exact relocation impossible. Never send text to a terminal to simulate navigation.

## Done when

- The popup opens without adding a permanent panel. The original layout and unrelated shortcuts stay intact.
- A unique phrase above the visible screen in another local tab can be found, focused and selected. A noncontiguous spelling does not match.
- A zero duration leaves only the word selected. Switching panes during a pulse cancels further selection.
- The automated tests and native mod check pass. Removing the key and moving the folder out of the mod directory uninstalls it.
