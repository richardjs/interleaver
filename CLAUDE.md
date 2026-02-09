# Interleaved Practice - Project Context

A mobile-first web app for interleaved music practice. Pure vanilla JS/CSS, no build step.

## Architecture

- `index.html` - Single page with 4 screens (home, editor, session-start, practice), toggled via `.hidden` class
- `style.css` - Mobile-first styles with dark mode via `@media (prefers-color-scheme: dark)`
- `app.js` - All logic in an IIFE, organized into sections: Data Layer, Navigation, Home Screen, Editor Screen, Session Logic, etc.
- `manifest.json` + `icon.svg` - PWA support

## Data Model

Lists stored in localStorage under key `interleaved-practice-lists`:
```json
[{ "id": "...", "name": "Piece Name", "entries": ["Section A", "Section B", ...] }]
```

Session state is in-memory only (not persisted between sessions).

## Key Behaviors

- Lists require minimum 5 entries
- Practice: random selection without repeats until all shown, then new round
- Good run: increment counter; Bad run: reset counter to 0
- When counter hits threshold (default 5), section moves to "mastered"
- When active sections < 5, random mastered section returns (keeps its counter)
- Returning section with counter at threshold-1 gets removed again on next good run

## Testing

No test framework. Open `index.html` in browser or `python3 -m http.server`.

## Style Notes

- Purple accent: `#6200ee` (light) / `#7c4dff` (dark)
- Touch targets: minimum 44-48px height
- Uses system font stack
