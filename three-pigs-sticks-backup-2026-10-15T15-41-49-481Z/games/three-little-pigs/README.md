# Three Little Pigs — Chapter 1: Straw

A first playable chapter for classroom testing, with three levels:

1. Build the three wall sections with visible guidance.
2. Add the two roof halves and door, then invite Pig inside.
3. Build the whole house independently, shelter Pig, invite the wolf, and open the escape gate after the house falls.

Straw always blows down in the story. Escaping is a successful action, not a timed penalty. Sticks and bricks are future chapters; they are not included in this first build.

Default input: slide onto a supply to carry it; move into a matching house space to place it. Move outside the canvas or press Escape to return a carried piece. Roof halves match their orientation. Required click-and-drag is an independent teacher setting; ordinary clicks still operate the gate. Arrow keys select supplies when the canvas is focused, Enter picks up, arrows move, Enter places, Escape returns. Tab leaves the canvas normally. The bottom action button can also open the gate.

Retry keeps the layout. New build changes the supply arrangement. Session progress remembers the current level in the same tab. Start over returns to Level 1. Show me demonstrates one piece without changing the student's building progress.

Teacher settings: threeLittlePigsGameActive (true), threeLittlePigsVoiceInstructions (true), threeLittlePigsRequireClickAndDrag (false). Existing trackpadGuideEnabled and soundEnabled settings are respected. Students cannot re-enable teacher-disabled narration. Sound effects are synthesized; no new MP3s are required.

The shared Freeze Screen capture listeners run before game pointer handlers. A frozen or hidden page stops game time, narration and sound, releases carried pieces and hand presses. The shared trackpad guide's appearance and API are reused unchanged.

Installation modifies only index.html, admin-settings.html, admin-settings.js, server.js, and this new game directory. No data/settings.json changes. Restart the server and Ctrl+F5 after installation. Commit and push only when requested; exclude installer backups and local settings data.

Validation: JavaScript syntax and pure state rules; simulated pointer playthroughs in both input modes with the actual game script and canvas renderer; teacher narration lock; frozen/hidden game time; unsupported roof placement; demo, retry, replay and new build; installer hash guards, backups and repeat install. Original canvas artwork rendered and visually inspected. A full browser layout test could not run because Chromium is unavailable and its download is blocked. Test the page fit, shared image assets, audio and real trackpad locally before classroom use.
