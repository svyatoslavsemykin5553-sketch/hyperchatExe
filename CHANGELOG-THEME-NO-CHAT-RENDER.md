# Theme rendering hotfix

- Appearance updates no longer call `renderIfLoggedIn()` from `applySettings()`.
- Active chat DOM is therefore not rebuilt when changing theme, accent, wallpaper, font, or message appearance settings.
- Sidebar chat rows are refreshed independently so settings that affect chat-list visibility still apply.
- Existing message nodes, scroll position, media elements, and in-progress UI state remain mounted during appearance changes.

Validation: JavaScript syntax checked with `node --check`. Electron runtime interaction test not available in this build environment.
