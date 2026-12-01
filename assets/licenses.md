# Asset licences

Every audio file the game ships under `public/assets/audio/`, with its source and licence ("Licensing"), and every font under `public/assets/fonts/` ([Fonts](#fonts)), plus the data sources ([Data sources](#data-sources)), the code and artwork the site serves ([Code and artwork served](#code-and-artwork-served)), and the third-party code kept in the repository for development only ([Development tools](#development-tools)). Audio paths are relative to `public/assets/audio/`. The audio evidence screenshots are in [`licences/sound/`](../licences/sound/). Which cue plays each file: `src/audio/cues.js`.

This log is not shown in the game. What the game shows is the **Credits section of the Settings dialog**: its text is in `src/settings/credits-text.js`, rendered by `src/settings/credits.js`. Audio terms checked 2026-11-03; font licences and TMDB terms checked 2026-11-04; audit of this whole log against `public/assets/`, `vendor/`, `data/` and the Credits text on 2026-11-19. Owner decision, 2026-11-19: the ElevenLabs free-plan sounds and TMDB stay, the public site stays free and ad-free, and the credits stay as they are.

Required credits, and where the game gives them:
- ElevenLabs (free plan, sound effects and two voice lines, `OP_DIAL_01` and `OP_CALL_01`; its other voice lines were removed on 2026-11-17, see [Voices](#voices-gemini-tts)): attribution to `elevenlabs.io` is required wherever the content is published. The game shows it once, in Credits (no other screen names ElevenLabs, owner decision 2026-11-19): Credits says `Sound effects and two Operator lines: generated with ElevenLabs.` with an `elevenlabs.io` link, under `Voices: generated with Gemini text-to-speech on Google Cloud.`. Free-plan output is non-commercial only, and a credit does not change that (see the ElevenLabs section).
- TMDB (film data): the notice and logo in [Film data (TMDB)](#film-data-tmdb), in Credits.
- The Economist's Big Mac index (CC BY 4.0): an attribution line with the source and licence links, in Credits.
- Per-photo credits (images in `media/{year}/manifest.json` whose licence asks for attribution): author linked to the image's file page, licence name and a link to the licence terms, beside the image on the artifact's back (`src/artifacts/render.js`, URLs allowlisted in `src/artifacts/licences.js`). See [Photos](#photos).
- three.js (MIT): the notice ships as `vendor/three/LICENSE`; Credits links to it.
- Fonts (SIL OFL 1.1 and Apache 2.0): no on-screen credit; each licence text ships next to its font files (see [Fonts](#fonts)). Credits names each family and links its licence text voluntarily.
- Gemini TTS (voice lines): the evidence states no credit duty; Credits names it voluntarily (`Voices: generated with Gemini text-to-speech on Google Cloud.`, see [Voices](#voices-gemini-tts)).
- CC0 files (Freesound, Kenney) and Suno (paid plan): none. Credits names Kenney, Freesound and Suno voluntarily.

## Photos

Card pictures are Wikimedia files mirrored to `media/{year}/` (`tools/mirror-media.mjs`). Only these licences are mirrored: public domain, CC0, CC BY and CC BY-SA (ported versions too), and the licences and reviewed files below (checked 2026-11-06).

- **Cleared by label:** GODL-India, OGL v1.0, OGL 3, OGL-om 1.0, KOGL Type 1, CC SA 1.0. Each needs the source and a licence link, which the card shows; OGL 3 also gets its default statement in the credit.
- **Cleared file by file:** files under a generic Commons label ("Attribution", "No restrictions", "Copyrighted free use", "PD-US", "PDM-owner", "PD-India") whose template was read and whose required attribution is the credit (`REVIEWED_FILES` in `tools/media-licences.mjs`).
- **Not mirrored:** GFDL (the full licence text would have to travel with each copy), European Parliament (crops need the complete item's URL), PD-LosAlamos (its notice must be on every copy), FOCR (the archive quota is unknown), OGDL-Taiwan (the provider and year notice is unknown), PD-Sweden, and PD-US works that are public domain only in the US.

## Film data (TMDB)

Film cards come from the TMDB API (`backend/sources/tmdb.js`, `data/{year}/movies.json`). Posters are not mirrored: the browser loads each from TMDB's image server (`https://image.tmdb.org/t/p/w500/<file>`, CSP `img-src`), only when the URL matches `tmdbPosterUrl()` in `src/year-data/trusted-url.js`; the card's back says `Poster: its studio or rights holder, via TMDB`. No TMDB key is used in the browser. Owner decision 2026-11-19, valid while the game stays free. TMDB API Terms of Use, https://www.themoviedb.org/api-terms-of-use (last updated 2023-10-20, checked 2026-11-04), §3 requires:
- **The notice, placed prominently:** "This [website, program, service, application, product] uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB." Credits shows `This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.`
- **The TMDB logo**, less prominent than the game's own marks, without implying endorsement. Credits shows TMDB's "Alt short" blue logo from https://www.themoviedb.org/about/logos-attribution (checked 2026-11-04), shipped unchanged as `public/assets/credits/tmdb-logo.svg`, 120 px wide, beside the notice.
- **Non-commercial use only** without a separate written agreement with TMDB, the same limit as the ElevenLabs free plan.

The data build writes the same notice into each film card's source (`NOTICE` in `backend/sources/tmdb.js`), and every committed `data/{year}/movies.json` carries it. The Credits notice does not depend on it.

## Spotify cover art

Music cards show the release's cover art from Spotify. No Spotify developer key or Web API is used, and no Spotify web page or embed is read for track lists: the data build finds the Spotify track or album id through MusicBrainz, Wikidata and ListenBrainz labs, then asks Spotify's public oEmbed endpoint (`https://open.spotify.com/oembed`, no key) once per id for the cover's address and the title the build checks the id against (`backend/sources/spotify-cover.js`). The card stores that address on Spotify's image server (`https://i.scdn.co/image/<id>`); the image is not downloaded, mirrored or shipped. The browser loads it from Spotify, as served, and never calls oEmbed. Song previews are Spotify's official embed player: the track player, or for an album card the album player (`/embed/album/<id>`).

Checked 2026-11-06:
- **Spotify Design Guidelines**, https://developer.spotify.com/documentation/design (no date on the page): content from Spotify must be attributed with the full Spotify logo (icon and wordmark), at least 70 px wide, monochrome black on a light ground and white on a dark one, with half the icon's height clear around it, and never on top of the artwork. The artwork may not be cropped, animated, distorted, blurred or covered by text, images, overlays or controls, and is kept in its original form; its corners are rounded (4 px on small and medium screens). Metadata from Spotify must link back to the Spotify service. Where space is short, leaving the artwork out is allowed.
- **Spotify Developer Terms**, https://developer.spotify.com/terms (version 10, effective 15 May 2025): cover art is Spotify Content. It may be resized as needed but not modified or altered (IV.2.2); it may not be stored indefinitely, compiled into a database or cached locally beyond what performance needs (IV.3); it may not be sold (V.5). The terms set no attribution or link-back duty of their own; the Design Guidelines do.
- **Spotify Widget Terms of Use** (version 2.0, effective 27 May 2014), https://developer.spotify.com/documentation/embeds/terms, linked from the oEmbed reference (https://developer.spotify.com/documentation/embeds/reference/oembed): widgets are shown as Spotify makes them available, not altered or obscured; users may not be enabled to download Spotify Content, cover art included; the Play Button may not be used for commercial purposes (embedding it on a page that carries ads is allowed). The oEmbed reference itself sets no terms on `thumbnail_url`.
- **ListenBrainz labs** (MetaBrainz), `https://labs.api.listenbrainz.org/spotify-id-from-metadata`, the track-id lookup (`backend/sources/listenbrainz-spotify.js`): the endpoint is public and asks for no key or token; its page states no licence or limit. The ListenBrainz API docs (https://listenbrainz.readthedocs.io/en/latest/users/api/index.html, "Rate limiting") ask that a client "never make more than ONE call per second", send `X-RateLimit-*` headers and answer `429` over the limit, and may block requests without a valid User-Agent; the build keeps to 1 a second, honours `Retry-After` and sends its User-Agent. The ListenBrainz README (https://github.com/metabrainz/listenbrainz-server, "Commercial use"): "All of our data is available for commercial use." The MetaBrainz social contract (https://metabrainz.org/social-contract): "The factual database content will be in the public domain"; a Spotify id for a named recording is a fact. MetaBrainz's supporter page (https://metabrainz.org/supporters/account-type) asks open-source developers who access its datasets or Live Data Feed to sign up on the free non-profit tier; the build uses neither (no dump, no feed, no token), only the public endpoint. Only the 22-character Spotify id is stored, no ListenBrainz text.

How the game follows them:
- **Not stored as an image.** Only the cover's address is in `data/{year}/music.json`; the image stays on Spotify's server (CSP `img-src` allows `https://i.scdn.co` for it). Nothing offers a download.
- **Unaltered.** Each cover is shown whole and square (`object-fit: contain`), with no filter, overlay, glare, sticker, pin or text on it, corners rounded 4 px, and the object holding it is not tilted. When the board crumbles (Dial Another Year), covers fade out whole first, so the dust filter never touches them (`src/board/dust.js`).
- **Attributed in Credits and by the player, not beside each cover.** Owner decision, 2026-11-19: the Spotify logo belongs only to Spotify's own embedded player, so no card, pin or stand-in shows the logo (the files `public/assets/credits/spotify-logo-black.svg` and `spotify-logo-white.svg` are no longer used on the board or panel). The Design Guidelines above ask for the full logo with Spotify content; this is a known departure from them, taken by the owner. Credits says `Album covers on music cards: Spotify, shown from Spotify’s image server and linked to Spotify.`
- **Linked back.** A cover on the board and on the panel's hero links to the page it came from on open.spotify.com (the card's album, or its track when Spotify's album is not known), in a new tab. A cover in the panel's collage is part of a button, so it is a plain picture until chosen.
- **Non-commercial.** As with ElevenLabs' free plan and TMDB, the game is non-commercial; a commercial release needs these terms read again.
- **No lamp light on covers** (owner decision, 2026-11-06, strict reading of "no overlays"): the board's lamp, a soft-light layer over the cork, has a hole in its mask at each cover (`src/board/lamp-holes.js`), re-cut as pins land, lift on hover or the layout changes; the rest of each card stays lit. In the panel an object with a cover sits above the panel's lamp (`artifact-objects.css`).

## Sources and terms

| Source | Licence | Credit required | Evidence |
|---|---|---|---|
| Freesound | CC0 1.0 Universal (public domain dedication) | No | [`cc0/creativecommons_cc0_1_0_permissions_highlighted.png`](../licences/sound/cc0/creativecommons_cc0_1_0_permissions_highlighted.png), plus one page per sound: `cc0/freesound_rain_loop_cc0_highlighted.png`, `cc0/freesound_rotary_phone_dialing_cc0_highlighted.png`, `cc0/freesound_page_turn_cc0_highlighted.png` |
| Kenney | CC0 1.0 Universal | No | [`cc0/kenney_asset_usage_and_attribution_highlighted.png`](../licences/sound/cc0/kenney_asset_usage_and_attribution_highlighted.png), `cc0/kenney_impact_sounds_cc0_highlighted.png`, `cc0/kenney_interface_sounds_cc0_highlighted.png`, `cc0/kenney_rpg_audio_cc0_highlighted.png`, and the CC0 1.0 deed above |
| ElevenLabs (generated sound effects) | Free plan: ElevenLabs Terms of Service, non-commercial use only | Yes: `elevenlabs.io` | [`elevenlabs/elevenlabs_publication_commercial_license_highlighted.png`](../licences/sound/elevenlabs/elevenlabs_publication_commercial_license_highlighted.png) (help-centre page "Can I publish the content I generate on the platform?"; its first paragraph covers the free plan) |
| Suno (generated music and stingers) | Paid plan (Pro or Premier): commercial use of permitted downloads under the terms; rights continue after the subscription ends | No | [Highlighted Suno terms](../licences/sound/suno/suno_terms_output_commercial_use_highlighted.png), captured 2026-11-05; paid-plan generation remains the owner's statement of 2026-11-03 |
| Gemini TTS on Google Cloud (Operator voice) | Google Cloud Service Specific Terms, §20 Generative AI Services: Generated Output is Customer Data, and Google asserts no ownership in it (quoted in [Voices](#voices-gemini-tts)) | Not stated in the evidence | [`gemini/gemini_tts_google_cloud_generated_output_highlighted.png`](../licences/sound/gemini/gemini_tts_google_cloud_generated_output_highlighted.png), source line `cloud.google.com/terms/service-terms?hl=en`, added by the owner 2026-11-17. Source on record from the owner's `gemini_` file names and the evidence file name |

## Files

### Freesound (CC0 1.0)

| File | Evidence |
|---|---|
| `ambience/freesound_window-rain-loop.ogg` | `cc0/freesound_rain_loop_cc0_highlighted.png` |
| `ambience/freesound_rain_loop_unfiltered.ogg` | `cc0/freesound_rain_loop_cc0_highlighted.png` |
| `sfx/freesound_dial-release-spring.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_dial-return-click-01.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_dial-return-click-02.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_dial-return-click-03.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_dial-return-click-04.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_dial-return-stop.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_dial-rotate-drag.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_rotary_phone_dialing.ogg` | `cc0/freesound_rotary_phone_dialing_cc0_highlighted.png` |
| `sfx/freesound_paper-page-turn.ogg` | Freesound CC0 (`licences/sound/cc0/`) |
| `sfx/freesound_page_turn.wav` | `cc0/freesound_page_turn_cc0_highlighted.png` |

The owner supplied the dial and paper files as Freesound CC0; the evidence folder holds one page per original recording, not per cut.

### Kenney (CC0 1.0)

All cite `licences/sound/cc0/kenney_*` and the CC0 1.0 deed.

| Files |
|---|
| `sfx/kenney_paper-card-movement.ogg`, `sfx/kenney_paper-land-on-desk.ogg`, `sfx/kenney_paper-page-flip.ogg`, `sfx/kenney_pin-press.ogg` |
| `sfx/kenney_phone-connection-click.ogg`, `sfx/kenney_phone-receiver-hangup-hard.ogg`, `sfx/kenney_phone-receiver-hangup-soft.ogg`, `sfx/kenney_phone-receiver-lift.ogg` |
| `sfx/kenney_bookclose.ogg`, `sfx/kenney_bookflip1.ogg`, `sfx/kenney_bookflip2.ogg`, `sfx/kenney_bookflip3.ogg`, `sfx/kenney_bookopen.ogg`, `sfx/kenney_bookplace1.ogg` |
| `sfx/kenney_click_001.ogg`, `sfx/kenney_switch_001.ogg`, `sfx/kenney_tick_001.ogg`, `sfx/kenney_tick_002.ogg`, `sfx/kenney_tick_004.ogg` |
| `sfx/kenney_creak1.ogg`, `sfx/kenney_creak2.ogg`, `sfx/kenney_creak3.ogg`, `sfx/kenney_metalclick.ogg`, `sfx/kenney_metallatch.ogg` |
| `sfx/kenney_footstep_wood_000.ogg`, `sfx/kenney_footstep_wood_001.ogg`, `sfx/kenney_footstep_wood_002.ogg` |
| `sfx/kenney_impactbell_heavy_004.ogg`, `sfx/kenney_impactmetal_medium_000.ogg`, `sfx/kenney_impactwood_heavy_000.ogg`, `sfx/kenney_impactwood_light_000.ogg` |

### ElevenLabs (free plan)

All cite `licences/sound/elevenlabs/elevenlabs_publication_commercial_license_highlighted.png`. The owner generated them on the free plan (owner's statement, 2026-11-03). The screenshot's highlights mark the paid-plan sentences, which do not apply here. The free-plan rule is in its first paragraph:

> The free plan does **not** include a commercial license and cannot be used for any commercial purpose. If you publish content generated using our Services on a free plan […], you must attribute it to ElevenLabs by including "elevenlabs.io" or "11.ai" in the title.

What follows for this game:
- **Attribution:** the game must show `elevenlabs.io` when it plays these files. It shows, once, `Sound effects and two Operator lines: generated with ElevenLabs.` with an `elevenlabs.io` link, under `Voices: generated with Gemini text-to-speech on Google Cloud.` in the Credits section of the Settings dialog, which every scene can open.
- **Non-commercial only:** the files may ship only while the game is free, with no ads, purchases or sponsorship.
- **Upgrading later does not relicense these files.** Content made outside a paid subscription stays non-commercial. For commercial use, regenerate the sounds on a paid plan or replace them with CC0 sounds.

| Files |
|---|
| `ambience/elevenlabs_phone-line-distant-buzz.ogg`, `ambience/elevenlabs_phone-line-hiss-loop.ogg`, `ambience/elevenlabs_room-electrical-hum.ogg` |
| `horror/elevenlabs_mocking-laugh.ogg`, `horror/elevenlabs_operator-chuckle.ogg`, `horror/elevenlabs_phone-line-hiss.ogg`, `horror/elevenlabs_phone-rattle.ogg`, `horror/elevenlabs_receiver-screech.ogg`, `horror/elevenlabs_thunder-burst.ogg`, `horror/elevenlabs_warning-heartbeat.ogg` |
| `sfx/elevenlabs_lamp-electrical-crackle.ogg`, `sfx/elevenlabs_paper-tear.ogg`, `sfx/elevenlabs_phone-cord-tension.ogg`, `sfx/elevenlabs_phone-dial-tone.ogg`, `sfx/elevenlabs_phone-final-ring.ogg`, `sfx/elevenlabs_phone-ringback.ogg` |

### Suno (paid plan)

The owner generated these on a paid Suno plan (owner's statement, 2026-11-03). The [official terms screenshot](../licences/sound/suno/suno_terms_output_commercial_use_highlighted.png), captured 2026-11-05, shows the paid-tier output assignment, permitted-download condition and continuing commercial rights. The image records published terms; it is not account-specific proof of the subscription or individual downloads. Suno's [distribution guidance](https://help.suno.com/en/articles/2410177) says attribution is not required.

| Files |
|---|
| `horror/suno_low-horror-impact.ogg`, `horror/suno_supernatural-whoosh.ogg`, `horror/suno_low_horror_impact_b.mp3`, `horror/suno_supernatural_whoosh_a.mp3` |
| `music/suno_corkboard-ambient.mp3`, `music/suno_entering-the-room.ogg`, `music/suno_retro-cosmic-tunnel.ogg`, `music/suno_reversed-caller-motif.ogg`, `music/suno_warning-tension.ogg` |

### Voices (Gemini TTS)

The Operator lines, added by the owner on 2026-11-17. The Whisper takes were removed on 2026-11-23 at the owner's request: the whispers are now text only, so no whisper recording ships. They replace the ElevenLabs free-plan voices, which the owner removed the same day, except the two lines with no Gemini take, which still ship (below). The evidence, [`licences/sound/gemini/gemini_tts_google_cloud_generated_output_highlighted.png`](../licences/sound/gemini/gemini_tts_google_cloud_generated_output_highlighted.png), shows Google Cloud's Service Specific Terms (source line on the image: `cloud.google.com/terms/service-terms?hl=en`), section 20 "Generative AI Services", item a. "Definition". Its highlighted sentence, with the one before it:

> Generated Output is Customer Data. As between Customer and Google, Google does not assert any ownership rights in any new intellectual property created in the Generated Output.

That is all the folder says. It does not say which account, plan or product page the lines were made with, whether a credit is required, or what use is allowed; this log claims nothing beyond the quote. The spec forbids cloning real people's voices.

| Files |
|---|
| `voice/operator/gemini_A year has four numbers. Try again.mp3`, `voice/operator/gemini_Again The line is not a toy.mp3`, `voice/operator/gemini_Another one You are hungry.mp3`, `voice/operator/gemini_Back again. How brave of you.mp3`, `voice/operator/gemini_Careful. The past is not empty.mp3` |
| `voice/operator/gemini_Coward.mp3`, `voice/operator/gemini_Dial it. Then live with it.mp3`, `voice/operator/gemini_Do not trust what you see.mp3`, `voice/operator/gemini_Foolish. You'll be heard.mp3`, `voice/operator/gemini_Four digits. Count them again.mp3` |
| `voice/operator/gemini_Go. I'll keep your number.mp3`, `voice/operator/gemini_Hold on. It is coming.mp3`, `voice/operator/gemini_I've lost count of your calls.mp3`, `voice/operator/gemini_Leave then. We are not done.mp3`, `voice/operator/gemini_Look closer. It is all still here.mp3` |
| `voice/operator/gemini_Nobody dials by accident.mp3`, `voice/operator/gemini_Not yet. It is still alive.mp3`, `voice/operator/gemini_Nothing answers from that deep.mp3`, `voice/operator/gemini_One year was not enough.mp3`, `voice/operator/gemini_Quiet now. Listen.mp3` |
| `voice/operator/gemini_Run then. The past will wait.mp3`, `voice/operator/gemini_Stay. There is more to see.mp3`, `voice/operator/gemini_Still here. Of course you are.mp3`, `voice/operator/gemini_That year hasn't happened. Don't rush it.mp3`, `voice/operator/gemini_That year isn't finished. Wait.mp3` |
| `voice/operator/gemini_The chosen one. Again.mp3`, `voice/operator/gemini_The future doesn't pick up.mp3`, `voice/operator/gemini_The line remembers you.mp3`, `voice/operator/gemini_Too far back. The line ends there.mp3`, `voice/operator/gemini_Wise. But I saw you reach for it.mp3` |
| `voice/operator/gemini_Wrong number No such thing.mp3`, `voice/operator/gemini_You again. I am busy.mp3`, `voice/operator/gemini_You can't un-dial a year.mp3`, `voice/operator/gemini_You chose. Now you pay for it.mp3`, `voice/operator/gemini_Your year is picking up.mp3` |

### Voices kept from ElevenLabs

The two lines with no Gemini take yet keep their ElevenLabs free-plan recordings, under the ElevenLabs rules above (non-commercial, `elevenlabs.io` credit):

| Files |
|---|
| `voice/operator/elevenlabs_Dial a year of the past, if you dare.mp3`, `voice/operator/elevenlabs_Who is this Only the chosen one can call the past.mp3` |

## Fonts

The site serves its own fonts: the latin-subset WOFF2 files Google Fonts serves, unchanged, for the faces and weights the game uses. `public/assets/fonts/fonts.css` declares them. Each licence was read from the family's folder in the official Google Fonts repository (`METADATA.pb` and the licence file) on 2026-11-04, and that licence file ships in the same folder as the font.

- **SIL OFL 1.1:** the copyright notice and licence must travel with the font files; the fonts may not be sold on their own. No on-screen credit is required.
- **Apache 2.0:** a copy of the licence must travel with the files. Neither Apache family has a NOTICE file upstream, so there is none to ship. No on-screen credit is required.

| Family | Weights | Licence | Copyright | Source (checked 2026-11-04) | Licence text ships at |
|---|---|---|---|---|---|
| IM Fell English SC | 400 | SIL OFL 1.1 | © Igino Marini | https://github.com/google/fonts/tree/main/ofl/imfellenglishsc | `public/assets/fonts/im-fell-english-sc/OFL.txt` |
| Rock Salt | 400 | Apache 2.0 | © 2010 Font Diner, Inc DBA Sideshow | https://github.com/google/fonts/tree/main/apache/rocksalt | `public/assets/fonts/rock-salt/LICENSE.txt` |
| Special Elite | 400 | Apache 2.0 | © 2010 Brian J. Bonislawsky DBA Astigmatic (AOETI) | https://github.com/google/fonts/tree/main/apache/specialelite | `public/assets/fonts/special-elite/LICENSE.txt` |
| Atkinson Hyperlegible | 400 | SIL OFL 1.1 | © 2020 Braille Institute of America, Inc. | https://github.com/google/fonts/tree/main/ofl/atkinsonhyperlegible | `public/assets/fonts/atkinson-hyperlegible/OFL.txt` |
| Cormorant Garamond | 600 | SIL OFL 1.1 | © 2015 The Cormorant Project Authors | https://github.com/google/fonts/tree/main/ofl/cormorantgaramond | `public/assets/fonts/cormorant-garamond/OFL.txt` |
| Cormorant Infant | 600 | SIL OFL 1.1 | © 2015 The Cormorant Project Authors | https://github.com/google/fonts/tree/main/ofl/cormorantinfant | `public/assets/fonts/cormorant-infant/OFL.txt` |
| Courier Prime | 400, 700 | SIL OFL 1.1 | © 2015 The Courier Prime Project Authors | https://github.com/google/fonts/tree/main/ofl/courierprime | `public/assets/fonts/courier-prime/OFL.txt` |

"Atkinson Hyperlegible Next", named first in the reading-face stacks, is not bundled or loaded anywhere; it only applies where a player has it installed. Characters outside the latin subset fall back to the next face in each stack.

## Data sources

What `data/{year}/*.json` is built from, one row per source, with the Credits line that matches. Terms are copied from the project's own records (the cited docs and the licence fields the build writes); nothing here is a new reading of a source's terms. Checked against the committed data on 2026-11-19: the only hosts the data names as sources are Wikipedia, Wikidata, Wikimedia Commons, MusicBrainz, Spotify's image server, TMDB, BLS and the Economist's GitHub.

| Source | What the game uses | Terms on record | Credits shows |
|---|---|---|---|
| Wikipedia | Events, news headlines, people and mystery text | CC BY-SA 4.0, written into each card's source (`backend/sources/wikipedia.js`, `wikidata.js`, `mystery.js`) | `Wikipedia contributors (CC BY-SA 4.0)` with a link |
| Wikidata | Dates, people, ids | CC0 | `Wikidata (CC0)` with a link |
| Wikimedia Commons | Card pictures | Per file, see [Photos](#photos) | `Images from Wikimedia Commons and Wikipedia`, author and licence beside each image |
| MusicBrainz | Release and track metadata | Quoted in [Spotify cover art](#spotify-cover-art): "The factual database content will be in the public domain" (MetaBrainz social contract). The spec notes commercial use of the API needs a plan or permission | `Music releases: MusicBrainz.` with a link |
| BLS | CPI series `CUUR0000SA0` | Public domain, U.S. government work | `Prices: U.S. Bureau of Labor Statistics.` with a link |
| The Economist Big Mac index | Big Mac prices, 2000 and later | CC BY 4.0 (the data repository's README) | The attribution line with source and licence links |
| TMDB | Film data and poster addresses | See [Film data (TMDB)](#film-data-tmdb) | The notice and logo |
| Spotify | Cover addresses and the embed player | See [Spotify cover art](#spotify-cover-art) | The covers and previews lines |
| ListenBrainz labs | Spotify ids only | See [Spotify cover art](#spotify-cover-art) | Not named in Credits |
| Library of Congress (Chronicling America) | News cards for 1940 to 1963: newspaper name, place and issue date from LoC's static bulk files (`backend/sources/loc-index.json`, built by `tools/loc-index.mjs`), and a link to the front page on loc.gov. No scan, no OCR text and no headline is copied or shown | LoC's Chronicling America rights note (loc.gov "Rights and Access", as checked on 2026-11-01): pages are believed public domain, but pages under 95 years old may hold copyrighted third-party material. Only facts (title, place, date) and a link ship, so nothing under copyright is reproduced. The files are public static data on `chroniclingamerica.loc.gov/data/` and `tile.loc.gov`, read with a User-Agent naming the project at one request per 1.5 s | The card's source line: `Library of Congress, Chronicling America`, with the link and the rights note |

## Code and artwork served

Everything the build copies into the site (`SERVED` in `tools/build-site.mjs`) that is not audio, a font, data or a picture from the tables above.

| Item | Licence | Where the notice is | Credits shows |
|---|---|---|---|
| three.js r170 (`vendor/three/build/three.module.js`, plus the `examples/jsm` files `RoomEnvironment`, `RoundedBoxGeometry`, the postprocessing passes and their shaders) | MIT, © 2010-2024 three.js authors | `vendor/three/LICENSE`, served with the site | `three.js, © 2010–2024 three.js authors.` with an MIT link |
| Icons and drawings in the game's own folders: `public/assets/icons/icon.svg`, `public/assets/icons/apple-touch-icon.png`, `app/main/title/grain.png`, `app/main/exit/door-icon.svg`, `app/main/share/*.svg` | Made for this project and committed by its authors; the repository records no outside source or licence for them | None | None |
| The Spotify and TMDB logos in `public/assets/credits/` | See [Spotify cover art](#spotify-cover-art) and [Film data (TMDB)](#film-data-tmdb) | Each section | Shown beside the credit |
| The view through the room window, `app/main/room/mansion.webp` (a haunted mansion at night, resized to 768×1152) | Supplied by the owner for this project, 2026-11-27 | None | None |
| The handprint haunt's picture, `app/main/room/handprint-haunt.webp` (the hooded figure and the hand on the window, cut from the owner's reference picture, with the glazing bars painted out; 672×660) | Supplied by the owner for this project, 2026-11-27 | None | `The hooded figure and the hand at the window: artwork supplied for this game by its creator.` (Images; owner decision 2026-11-27: credited once, in Credits only) |
| The lava lamp's face frames, `app/main/room/lava-face.webp` (640×256, 27 KB) | Cut from the sprite sheet the owner supplied for this project (not in this repository), 2026-11-27 | None | `The screaming face in the lava lamp: artwork supplied for this game by its creator.` (Images; owner decision 2026-11-27: credited once, in Credits only) |
| The creature in the TV haunt, `app/main/room/tv-creature.webp` (cut out of the owner's reference image: one 1200×320 gray atlas of body, head and hand, the hand traced as clean shapes, 8 KB) | Supplied by the owner for this project, 2026-11-27 | None | `The creature in the TV: artwork supplied for this game by its creator.` (Images; credited once, in Credits only) |
| Textures in the 3D scenes | Drawn in code at run time; the only image files a scene loads are the four pictures above | None | None |

The site's own code, in `src/` and `app/main/`, is the project's. esbuild bundles it but is not served (see [Development tools](#development-tools)).

## Terms not known

Listed so the owner can decide; this log claims nothing about them.
- The origin of `public/assets/icons/apple-touch-icon.png`, `app/main/title/grain.png` and the drawn SVGs above is not recorded in the repository. Git history names only the commit that added each.
- MusicBrainz: the log has the social-contract sentence and the spec's note. MusicBrainz's page for non-core data was not read, and the build takes no annotations or other supplementary text from it.
- Wikipedia text: the licence is the one the build writes on every card. Each article's own page was not read.
- BLS and Economist terms are the ones the project's docs state; their pages were not re-read on 2026-11-19.
- ListenBrainz labs: its page states no licence or limit (see [Spotify cover art](#spotify-cover-art)).

## Development tools

Third-party code the repository uses for its own checks and build. None of it is served: `tools/` is outside `SERVED` in `tools/build-site.mjs`, so it never reaches the site or the player, and the game shows no credit for it.

| Package | Version | Licence | Use | Files | Checked |
|---|---|---|---|---|---|
| axe-core (Deque Systems) | 4.14.0 | MPL-2.0; its bundled dependencies are MIT (`LICENSE-3RD-PARTY.txt`) | The accessibility audit in the browser suite (`tools/browser/axe.mjs`) | `tools/vendor/axe-core/axe.min.js`, unmodified from the npm package (its SHA-256 matches the package's `sri-history.json`), with `LICENSE` and `LICENSE-3RD-PARTY.txt` beside it | 2026-11-06, from the npm package's `package.json`, `LICENSE` and the file header |
| esbuild (Evan Wallace and contributors) | 0.28.2 | MIT, as `package-lock.json` records for `esbuild` and each `@esbuild/*` platform binary | Bundles and minifies the game's own code at build time (`tools/bundle.mjs`, `tools/build-site.mjs`); the only entry in `devDependencies` | Installed with `npm ci`, not committed. The site serves only its output | 2026-11-19, from `package.json` and `package-lock.json`; the package's own `LICENSE` file was not read |

MPL-2.0 is file-level copyleft: the vendored file keeps its header and licence, and any change to it would have to stay under MPL-2.0 and be shared in source form if distributed. The repository uses it unchanged and does not distribute it in the game, so it adds no obligation to the game's own code.
