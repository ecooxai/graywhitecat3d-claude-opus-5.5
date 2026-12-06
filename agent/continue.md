# Continuation prompt (goal: 98/100)

You are continuing **graywhitecat-3d** in `/mnt/p3/project/demo3d/opus5.5/graywhitecat-3d`. Read `../AGENTS.md` and `agent/status.md` first.
The reference is `ref/graywhitecat.png` (file 2 only). Compare by vision only, with no code analysis of the image. Do not use subagents.
The current state is iteration 15, self-scored 90/100.

Start-up:
- `node tools/server.mjs &` serves on :8971.
- Use the headless recipe in AGENTS.md.
- Capture with `node tools/shot.mjs it16 front,left,back,right sit 0 1000 1000 "&shells=32"`, then view the contact sheet next to the reference.

Work items, highest impact first:
1. **Cheeks/muzzle** (`src/js/fur.js` `bakeCoat`: `cheekZone`, `sc`, `warm`). Remove the gray smudges beside the muzzle. Cheeks should be warm tan (≈ 0.66,0.5,0.34) with soft cheek stripes, fading cleanly into the white muzzle and chin. Check with a close-up: `cam:0,0.37,0.75,0,0.35,0.3`.
2. **Mackerel stripes** (`ub`/`sb` in bakeCoat).
   - Break the regularity: vary the width along each band, add more fbm breakup and gray ticking between bands.
   - Keep the dark spine line and the dark tail rings, as in the reference.
3. **Profile** (`tools/build-cat.mjs`).
   - Add a slightly more protruding muzzle pad and chin.
   - Use slightly larger, rounder-tipped ears (EAR_W 0.036 → 0.039, EAR_H 0.056 → 0.06).
   - Rebuild with `CELL=0.003 node tools/build-cat.mjs`.
4. **Walk** (`src/js/anim.js`).
   - Raise paw lift and stride.
   - Add a slight belly sway.
   - Verify side views at walk times 0.3, 0.6 and 0.9 s.
5. **Fur realism**: add per-strand length jitter and sparse longer guard hairs at the silhouette in the shell shader.

After each iteration:
- Bump `src/js/build.js`.
- Copy the contact sheet to `agent/iterations/iterNN.png` with the elapsed minutes in `iterNN.txt`.

At the end, re-render:
- the finals with `shot.mjs`;
- the clips with `clip.mjs` (30 s at 30 fps, 24 shells, for both sizes);
- the videos with `video.py`.

Then copy `src/` into `dist/` and deploy dist to the `gh-pages` branch.
