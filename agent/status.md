# Status: graywhitecat-3d (2026-12-06)

- Session: 09:22 to 11:22 PST, Claude Opus 5.5 in Claude Code. Reference: `ref/graywhitecat.png` only.
- Iterations: 15 (stills in `agent/iterations/`, elapsed minutes in `iterNN.txt`). Self-score: **90/100**, short of the 98 goal.

## Done
- Procedural SDF cat mesh (146k verts) with skinning, plus 32-shell instanced fur on an opaque base.
- Coat:
  - warm brown/gray mackerel tabby;
  - forehead M;
  - large white bib with a brown V belly patch;
  - white paws and muzzle.
- Face: big amber eyes with a glossy iris, a small pink nose, whiskers.
- Fat egg silhouette sitting upright; thick dark-ringed tail curled on the ground at the front-left, as in the reference.
- Motion:
  - smooth lateral-sequence walk on a circle, with IK feet, body bob and an arched tail;
  - sit and walk transitions are blended.
- Label "Claude Opus 5.5" above the head; light-blue backdrop; soft shadow.
- Showcase:
  - final four-view renders;
  - two 60 s videos (1000x1200, 1600x1000);
  - captioned showcase copies in `dist/`.

## Known gaps (why it is not 98)
1. Cheeks: grayish smudges beside the muzzle. The reference has warm tan cheeks that fade cleanly into the white muzzle.
2. Body stripes are a little too regular and "tiger" in places. The reference has softer, broken mackerel bands with more gray ticking.
3. Side profile:
   - the muzzle and face read flat from 90°;
   - the ears could be slightly larger and more rounded at the tip.
4. Walk: the legs look short under the fat body (true to a fat cat, but the stride shows little leg). The paw lift could be higher.
5. The fur shells are a little uniform at the silhouette. A stray-hair or clump-variation pass would add realism.

## Deploy
- Live: https://ecooxai.github.io/graywhitecat3d-claude-opus-5.5/ (gh-pages = dist/)
- Source: https://github.com/ecooxai/graywhitecat3d-claude-opus-5.5 (main = subtree of graywhitecat-3d/; local branch opus-5.5_claude-code_graywhitecat-3d)
- Redeploy: copy dist/ to a temp dir, `git init -b gh-pages`, commit, force-push to the repo's gh-pages. Update main with `git subtree split --prefix=graywhitecat-3d -b gwc-split && git push gwc gwc-split:main`.
