# Opening DB

Study chess opening lines and their variations in the browser. Chessbook is an Angular port of the original Flutter app.

Clément Palfroy created the original Flutter app to improve his chess by building and studying his opening repertoires.

## Run locally

Use the Node version in `.nvmrc`.

```sh
npm ci
npm start
```

Open [Chessbook locally](http://localhost:4200). Use **Create Repertoire** to name an empty white or black repertoire, or **Import PGN** to name a repertoire and paste one game with its variations. Open a card to study and edit its lines. Its options button lets you rename or delete the repertoire, or copy or download the saved PGN. To bring the exported repertoire back, paste that PGN into **Import PGN** and choose a name and side. The empty list links to a read-only demo. Choose `e4` and then `c5` to explore the Sicilian line.

Select a piece to show its legal destinations, then select a destination. The board also supports desktop drag and drop. With focus on the board, the arrow keys move between squares, Enter or Space selects a square, and Escape clears the selection. Choose a piece when a pawn promotes. Playing a known move follows the existing branch. New moves stay in a draft until you select **Save**. Saving commits through the last move played by your repertoire's side. A trailing opponent move stays in the draft until you play a reply. Use the move row controls to edit an annotation or remove a move and all its descendants.

Pieces slide for 150 ms when you play or step through an individual move. Castling moves both pieces. The piece you drop lands immediately, and jumping across several moves shows the resulting position immediately. The board respects your system's reduced-motion setting.

From a saved study, open **Review** to practice 10 due positions or all due positions. **From here** practices the saved branch, including positions scheduled for later. Play any saved reply at the prompt. A hint highlights the first candidate's starting square and shows its comment, when present. **Skip** schedules an earlier review. **Continue** (also Space when focused) advances the session. The browser waits for Continue by default. Enable Auto-advance for the original one-second transition. Use **Repertoire** to reopen the prompt in study.

Review uses the Flutter mastery gains, timing bands, wrong-answer and hint penalties, and the skip interval. The browser stores mastery and due date per repertoire and position in local storage. Transpositions share a schedule and accept the saved replies in scope. The browser keeps the board at the prompt after a wrong answer for an immediate retry. In-progress sessions restart on reload, with answered positions already saved. Progress belongs to the saved repertoire in this browser. PGN downloads carry the chess lines and annotations.

Repertoires are saved on the current browser origin and profile in versioned local storage. Served deployments need HTTPS and an index.html fallback for study URLs. Clearing site data removes the saved library. The import accepts one game up to 75,000 characters, including move comments, numeric annotation glyphs, variations and a custom starting position. Saving an edit rewrites the PGN from the opening tree with normalized notation and an unfinished result. Game metadata such as player names, clocks and the original result is dropped on edit. PGN annotations accept plain text without curly braces. The browser uses native dialogs for repertoire options, move edits and promotion.

## How the code fits together

1. [app.routes.ts](src/app/app.routes.ts) lazy-loads the library, study and review pages. A saved repertoire opens at its own study URL.
2. [repertoire-library.ts](src/app/repertoires/repertoire-library.ts) validates the PGN before writing to browser storage and records the selected side and move count.
3. [repertoire.ts](src/app/study/repertoire.ts) checks PGN and coordinate moves with chess.js. Each position stores its FEN, incoming move, annotations and next positions. Branches begin at the position before the move they replace. The exporter writes the main line, its alternatives and any custom starting position.
4. [study-page.ts](src/app/study/study-page.ts) uses signals to track the saved line, draft moves and board orientation. The breadcrumb returns to an earlier position, and [chessboard.ts](src/app/study/chessboard.ts) renders the resulting FEN and accepts legal board input.

On desktop, drag the study divider or focus it and use the arrow keys to resize the board panel. Home and End set its minimum and maximum widths. When the desktop window has room for both panels, long move lists scroll beside the board. At 700px and below, the study stacks the move panel beneath the board. With focus in the board controls, use Left and Right to step through the line, Home and End to jump, and F to flip. Board artwork uses [Colin M. L. Burnett’s Cburnett pieces](public/pieces/ATTRIBUTION.txt), the same set used by the Flutter board.

The library follows the Flutter surface gradient, cards, side and move badges, opening-mistake banner, and create and import controls. The study toolbar opens the active line and board orientation on Lichess in a new tab. The link includes the moves played on the board. For a long line it opens the current position.

Right-click a square to circle it or drag with the right mouse button to draw an arrow. **Draw on board** provides the same controls for touch and keyboard. Select two squares, or the same square twice for a circle. Repeat a drawing to remove it, or use **Clear drawings** to remove the position's drawings together. Saved drawings stay with the position and travel in PGN diagram annotations.

Open **Position analysis** for two local tools. **Analyze position** searches three half-moves ahead in a browser worker and rates up to three legal suggestions using material, central squares and immediate mates. Use the Lichess link for deeper Stockfish analysis. **Use game sample** counts main-line replies in up to 200 pasted games, using the first 60 half-moves per game and counting each position once per game. Move percentages use only sample games that continued from the current position. The game sample stays in the open study page. Both tools let you play the result on the study board. Flutter uses native Stockfish and a rating-filtered Lichess frequency cache. The browser sample works without signing in to the [Lichess opening explorer](https://lichess.org/changelog). The browser currently has no one-click board-image clipboard export.

**Review opening mistakes** in the library compares a pasted game with a saved repertoire. Choose the repertoire matching the side you played. The result finds the first move outside the repertoire at a known position and lets you practice that exact move or open it in study. The current tab holds the pasted game and comparison. The browser workflow replaces automatic Lichess and Chess.com account sync with a manual PGN check.

## Checks

```sh
npm run format:check
npm run test:ci
npm run build
```

The same checks run on pushes and pull requests. To run the browser journeys and sampled axe checks against the production build, install Playwright Chromium once with `npx playwright-core install chromium`, then run `npm run test:browser`. Set `CHROME_BIN` to an installed Chrome executable to use it instead.

Chrome and the current Flutter widgets used the same synthetic repertoire at 1200 × 900. In Chrome, the study board was 598 × 598 at (31, 138), and the move panel began at (678, 66), matching the Flutter capture. The library banner and first card begin at the same heights. The browser uses its own text labels, focus styles, icons and native dialogs. At 390 × 844 the Flutter study keeps its split and overflows the toolbar, board controls and move rows. The browser stacks the panels and keeps controls within the viewport. Flutter test glyphs, incomplete piece rendering in desktop captures, and native desktop window behavior limit the visual comparison.

Chrome checks covered keyboard move entry, drag and drop with underpromotion, saving and reopening a branch, annotation and deletion, and PGN download and reimport. Axe reported no violations across seven sampled desktop and narrow states. The automated tests cover PGN variations and round trips, drawings, custom starting positions, invalid imports, library persistence, study navigation, staged saves, castling, en passant, underpromotion, sample-game counts and forced mate.

The review comparison used isolated Flutter widget captures and Chrome at 1200 × 900 with the same opening position in both themes. The board occupied the same 598 × 598 area and the split and panel edges aligned. The Flutter test renderer omitted the piece artwork and used test glyphs, which limits this comparison to layout and surfaces. Chrome also checked the narrow review layout, keyboard resizing and Continue, wrong moves, hints, skips, reload persistence and the opening-mistake handoff into review. Axe found zero violations across five sampled review and opening-mistake states.
