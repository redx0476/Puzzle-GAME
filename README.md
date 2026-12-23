# Overprint

A puzzle game about printing in layers. Place translucent blue, pink and yellow
plates on the paper so that their overlaps mix to match the proof.

- 30 levels in four chapters, plus a daily puzzle
- Every puzzle has exactly one solution, checked by a solver
- Mouse, touch and keyboard controls, and optional ink marks for colour-blind players

## Play

Open `index.html` in a browser. There is nothing to install or build.

## Develop

- `js/logic.js`: rules, solver, level list and generator (no DOM)
- `js/app.js`: drawing, input, progress and sound
- `npm test`: checks the rules, all 30 levels and a year of dailies (Node 20+)

Levels are generated from fixed seeds. Changing `SHAPES`, `CHAPTERS` or
`generate` changes the levels that players already have.

The Gabarito font is under the SIL Open Font License (`fonts/OFL.txt`).
