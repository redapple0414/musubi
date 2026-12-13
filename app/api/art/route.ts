import { recordAppEvent } from '@/lib/app-event-log';
import { giftCreationInput } from '@/lib/gift-input-fields';
import { assertCreationAccess } from '@/lib/creation-access';
import { generationBudget } from '@/lib/generation-budget';
import {
  APIError,
  body,
  key,
  providerFetch,
  failure,
  validateInput,
  cleanDesign,
  artPrompt,
} from '@/lib/server-ai';
import { giftPhotoDirection } from '@/lib/gift-generation';
import { photoInput } from '@/lib/photo-input';
import {
  resolveGiftType,
  isCreationGiftType,
  usesGiftPhoto,
  giftArtSize,
} from '@/lib/gift-types';
import { generationSettings } from '@/lib/generation-settings';
import { darumaStyleReference } from '@/lib/daruma-style-reference';
import {
  darumaObservedDirection,
  darumaStyleReferenceDirection,
} from '@/lib/japan-personal-gifts';
import { reserveGeneration, finishGeneration } from '@/lib/app-usage';
export async function POST(request: Request) {
  const eventStarted = Date.now();
  let reservation: string | undefined;
  try {
    const data = await body(request, 900000);
    const input = giftCreationInput(validateInput(data.input));
    await assertCreationAccess(request, input.country);
    const kind = resolveGiftType(input.country, input.giftType);
    if (!isCreationGiftType(input.country, kind))
      throw new APIError('This gift is no longer available to create.');
    const photo = usesGiftPhoto(kind) ? photoInput(data) : null;
    if (kind === 'tartan')
      throw new APIError('This culture does not use the image studio.');
    const design = cleanDesign(data.design, input.country, input.giftType);
    const styleReference = kind === 'daruma' ? darumaStyleReference() : null;
    const secret = key(request, 'openai');
    reservation = await reserveGeneration(request, input.country);
    await generationBudget(request, 'art');
    const { imageModel: model, imageQuality } = generationSettings();
    let response: Response | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = {
        model,
        prompt:
          artPrompt(input, design, !!photo) +
          (photo ? '\n' + giftPhotoDirection(kind) : '') +
          (styleReference
            ? '\n' +
              darumaStyleReferenceDirection(!!photo) +
              darumaObservedDirection(design, !!photo)
            : ''),
        size: giftArtSize(kind),
        quality: imageQuality,
        output_format: 'png',
        n: 1,
      };
      const reference = !!photo || !!styleReference;
      let upload: FormData | undefined;
      if (reference) {
        upload = new FormData();
        for (const [name, value] of Object.entries(payload))
          upload.set(name, String(value));
        if (styleReference) {
          // The construction example is first; only the second image is a recipient.
          upload.append('image[]', styleReference, 'daruma-style.webp');
          if (photo)
            upload.append('image[]', photo.blob, 'recipient-reference.jpg');
        } else if (photo) upload.set('image', photo.blob, 'reference.jpg');
      }
      try {
        response = await providerFetch(
          'https://api.openai.com/v1/images/' +
            (reference ? 'edits' : 'generations'),
          secret,
          upload || payload,
        );
        break;
      } catch (e) {
        // Never retry authorization, billing or safety refusals. One bounded retry for upstream faults.
        if (attempt === 0 && e instanceof APIError && e.code === 'transient')
          continue;
        throw e;
      }
    }
    if (!response)
      throw new APIError(
        'The artwork could not be completed.',
        502,
        'generation',
      );
    const raw = (await response.json()) as { data?: { b64_json?: string }[] };
    const b64 = raw.data?.[0]?.b64_json;
    if (!b64) throw new Error('No artwork returned');
    const bytes = Uint8Array.from(atob(b64), (char) => char.charCodeAt(0));
    if (
      bytes.length < 33 ||
      ![137, 80, 78, 71, 13, 10, 26, 10].every(
        (value, index) => bytes[index] === value,
      )
    )
      throw new Error('Invalid artwork returned');
    await finishGeneration(reservation, true);
    reservation = undefined;
    return new Response(bytes, {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    if (reservation) await finishGeneration(reservation, false).catch(() => {});
    await recordAppEvent(request, 'generation_art_failed', {
      status: e instanceof APIError ? e.status : 500,
      code: e instanceof APIError ? e.code : 'generation',
      durationMs: Date.now() - eventStarted,
    });
    return failure(e);
  }
}
