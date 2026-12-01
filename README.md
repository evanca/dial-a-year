# Dial a Year

**Wish a friend happy birthday with the year they were born.**

Dial a year on a haunted rotary phone, and a fictional Operator connects you to that year's corkboard: its music, films, news, prices and mysteries, each with a source. Then send one link. Your friend opens a card of what happened around their birthday, then explores their whole year.

**Live:** https://rewindthe.pages.dev/ (free, no sign-up)

## Run it locally

There is nothing to install to play. Serve the repository root:

```sh
python3 -m http.server 8742 --bind 127.0.0.1
```

Open http://127.0.0.1:8742/app/main/. The year data for 1940 to 2025 is already in `data/`, so no keys are needed to play.

## Test

You need Node 22 or later.

```sh
npm install            # esbuild, the only dependency
npm test               # unit and property tests (Node's built-in runner)
npm run test:browser   # the full game in headless Chrome; slow, takes several minutes
```

## Build

```sh
npm install
node tools/build-site.mjs
```

This writes the deployable site to `dist/`. The build ends with a key scan of `dist/` and fails if it finds a key.

## Rebuild the year data (optional)

The data in `data/` is built from public sources: Wikidata, Wikipedia, MusicBrainz, TMDB, the Library of Congress, BLS and others. To rebuild it, copy `.env.example` to `.env.local` and fill in:

| Key | Needed for |
|---|---|
| `TMDB_READ_ACCESS_TOKEN` (or `TMDB_API_KEY`) | films, from a free [TMDB](https://www.themoviedb.org/settings/api) account |
| `BLS_API_KEY` | prices; optional, without it the build uses the BLS v1 API |

Then run, for example:

```sh
npm run data -- --years 1985,1990-1999
```

`.env.local` is git-ignored, and keys never reach the browser.

## How it was built with Kiro

`.kiro/` holds the specs, steering, hooks and agents the app was built with:

- `.kiro/specs/`: the call controls (`call-script`) and the birthday wish (`birthday-gift`), each with requirements, design and tasks.
- `.kiro/steering/`: the quality bar every change meets, plus the rules for the room's scares.
- `.kiro/hooks/`: a Stop hook that runs the sharing tests before an agent can finish.
- `.kiro/agents/`: the Designer agent that reviews every UI change with screenshots.

## Repository

| Path | What |
|---|---|
| `app/main/` | The app's page: the 3D room, the phone and every scene |
| `src/` | The app's code, one folder per part (dial, call, tunnel, board, share and more) |
| `vendor/three/` | Three.js |
| `data/`, `media/` | Year data for 1940 to 2025, and the freely licensed images it uses |
| `public/assets/` | Audio, fonts and icons |
| `backend/`, `tools/` | The year-data build, the site build and the test tools |
| `tests/` | Unit, property and browser tests |

## License

The code is under the [MIT License](LICENSE). Third-party material keeps its own terms: see the in-app Credits, `licences/` and `assets/licenses.md`.
