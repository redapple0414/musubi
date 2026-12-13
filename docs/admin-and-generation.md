# musubi operations

Applies to the five-country app only. The musubi-jp Site is separate.

## Access and usage

- `/admin?lang=ja` uses Sites ChatGPT sign-in. Both trusted user ID/email headers and the server-side `ADMIN_EMAILS` allowlist are required. The allowlist is configured from this Site's owner metadata; it is not a client setting.
- Normal visitors need no login. A random browser ID establishes an HttpOnly same-site visitor cookie. Only a hash and first/last-use timestamps are stored in analytics. This is a browser count, not a count of individual people. Clearing site data or using another browser/device creates another identity.
- Measurement starts after this update. Old saved/shared gifts are not backfilled or treated as historical generation totals.
- Default generation limit: 10 completed gifts per browser per JST day. Admin can set 0–500 and choose daily or cumulative. Zero pauses new admissions. Already admitted jobs can finish.
- Japan, India and Mexico count a validated PNG from `/api/art`; Trinidad counts a buffered valid MP3 from `/api/music`; Scotland counts the generated SVG from `/api/tartan`. The browser converts that SVG to PNG for existing download/sharing compatibility. Display/transport errors after server completion do not undo a completed artifact.
- Atomic reservations count completed gifts and pending jobs with live 15-minute leases. Failure releases a slot. Internal retries share a reservation. Expired reservations cannot finish as success. Saving, sharing, replaying or opening an existing gift does not consume another generation; explicit regeneration does.
- Additional site-wide daily admission guards remain: 150 design requests, 60 image requests, 20 song requests. Internal provider retries can add calls. These are request limits, not monetary budget caps.

## Model settings

Production runtime configuration uses native Sites environment variables, never client-entered API keys:

- `OPENAI_TEXT_MODEL=gpt-6.1-sol`, with `reasoning.effort=low`.
- `OPENAI_IMAGE_MODEL=gpt-image-2`, `OPENAI_IMAGE_QUALITY=medium`.
- `OPENAI_API_KEY` and `ELEVENLABS_API_KEY` remain secret values in Sites.
- Trinidad retains the existing 30-second original sung gift. This still uses the separate ElevenLabs music API. The 2–3 second completion cues run locally and do not call an API.

OpenAI references checked on 2026-10-12: [GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol), [Image settings and cost calculator](https://developers.openai.com/api/docs/guides/image-generation). The owner requested GPT-6.1 Sol for text while retaining medium image quality and the culture-first experience. The Japan-only Site keeps its independent settings. Explicit operator overrides are supported; Luna uses `none`, while Sol uses its supported `low` reasoning effort.

## Culture and original artwork

Gift creation and receipt show curated cultural context first, followed by how the specific gift interprets that culture. The text generator receives the same verified cultural facts and explains concrete craft/performance features rather than prioritising a fictional plot. This is a contemporary digital interpretation of a living cultural tradition.

Named entertainment interests are translated into broad themes; they are not visual templates. Original-character instructions are supplied to both the design and image stages, including image retries for older saved briefs. Kaavad retains Bassi-inspired flat painting and the app's sequential opening of three panels. Prompt rules reduce reproduction risk but do not establish a universal guarantee about every generated image; examine live examples before treating that as validated.

## Feedback and completion sounds

Feedback is available on the home and gift screens. It saves an optional five-point conversation rating, report category, comment, language and gift culture. Submitted recipient names, photos and collection credentials are discarded. Reports are private to the owner dashboard. Latest 30 are shown; older submissions remain in D1.

The completion motifs are original local synthesis inspired by koto, Highland bagpipe, sitar, mariachi strings, and steelpan/Soca timbres. They are not recordings or copied traditional melodies; the Indian cue is not presented as a Kaavad soundtrack. Muting is saved per browser, audio is prepared in the create/retry gesture, and the motif plays only after the complete gift is ready. Trinidad's 30-second song plays separately under user control.

## Validation

97 contract and SSR checks cover language labels, managed key routing, photo references, audio structure, collections/sharing, feedback privacy, owner authorization, atomic quotas, failures/expiry, all five completed asset types, bounded SVG rendering, completion waveforms, model/quality routing, original-character instructions, and culture-first rendering in all 25 country/language combinations. Local mobile QA covers Kaavad doors, visible cultural context before sharing, no horizontal overflow, and the desktop art/culture columns. Local browser design/image responses are fixtures; no live paid provider call is made by those automated or local screen checks. Production provider checks are separate.
