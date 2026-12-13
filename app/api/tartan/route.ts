import { recordAppEvent } from '@/lib/app-event-log';
import { giftCreationInput } from '@/lib/gift-input-fields';
import { resolveGiftType } from '@/lib/gift-types';
import { assertCreationAccess } from '@/lib/creation-access';
import {
  body,
  validateInput,
  cleanDesign,
  APIError,
  failure,
} from '@/lib/server-ai';
import { reserveGeneration, finishGeneration } from '@/lib/app-usage';
import { tartanSVG } from '@/lib/tartan';
export async function POST(request: Request) {
  const eventStarted = Date.now();
  let reservation: string | undefined;
  try {
    const data = await body(request, 20000);
    const input = giftCreationInput(validateInput(data.input));
    await assertCreationAccess(request, input.country);
    if (
      input.country !== 'scotland' ||
      resolveGiftType(input.country, input.giftType) !== 'tartan'
    )
      throw new APIError('Invalid culture.');
    const design = cleanDesign(data.design, input.country, input.giftType);
    if (design.colors.length < 3)
      throw new APIError('Please create a valid palette.');
    reservation = await reserveGeneration(request, input.country);
    const artwork = tartanSVG({
      ...input,
      colorA: design.colors[0],
      colorB: design.colors[1],
      colorC: design.colors[2],
    });
    await finishGeneration(reservation, true);
    reservation = undefined;
    return new Response(artwork, {
      headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (reservation) await finishGeneration(reservation, false).catch(() => {});
    await recordAppEvent(request, 'generation_tartan_failed', {
      status: error instanceof APIError ? error.status : 500,
      code: error instanceof APIError ? error.code : 'generation',
      durationMs: Date.now() - eventStarted,
    });
    return failure(error);
  }
}
