# Migration backlog

- [x] Import and validate one PGN, including alternatives and comments. Navigate the tree and flip the board.
- [x] Match the original study theme, framed board, highlighted last move and navigation bar.
- [x] Use Cburnett board artwork and the original desktop split proportions, with pointer and keyboard resizing.
- [x] Compare study and library with current Flutter widgets. Desktop layout matched board and panel geometry. At 390 × 844 Flutter retains its split and overflows several controls. The browser stacks its panels. Native glyphs, icons and window behavior remain outside widget-capture verification.
- [x] Add the Chessbook repertoire list. Create, import, rename, open and delete named repertoires with versioned browser persistence.
- [x] Add legal moves to the repertoire from the board, edit annotations and remove branches, and export PGN that can be imported again. Stage drafts and save through the last move played by the repertoire side.
- [x] Practice due moves or a saved branch with position-based prompts, alternatives, hints, skips and the Flutter mastery and interval rules. Persist progress in browser storage. Desktop pairing of Chrome and Flutter widget captures verified review geometry in both themes. Native typography, icons and narrow Flutter review still need verification.
- [x] Add keyboard shortcuts for study navigation and run the library, import and study flows and axe checks in Chrome.
- [x] Add repeatable production-browser and axe checks for study, PGN round trips, analysis and review.
- [x] Open the current study line or position on Lichess with the selected board orientation.
- [x] Compare a pasted game against a saved repertoire and practice its first opening deviation. The README describes the manual PGN workflow in place of automatic account sync.
- [x] Add board drawings with PGN round trips, local move suggestions, and frequencies from an imported game sample. The README describes browser differences for Stockfish, the Lichess frequency cache, account sync and clipboard export.
- [x] Publish the clean-install release to GitHub main and verify its remote head.
- [x] Restore the Flutter board's 150 ms piece slides. Verify forward and backward navigation, flipped boards, castling, desktop drag and drop, and reduced motion in Chrome.

Each item can be split into small runnable changes. Check new behavior against the corresponding Flutter feature.
