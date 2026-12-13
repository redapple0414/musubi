import { giftCreationInput } from '@/lib/gift-input-fields';
import { assertCreationAccess } from '@/lib/creation-access';
import { generationBudget } from '@/lib/generation-budget';
import {
  reserveGeneration,
  finishGeneration,
  assertAllowance,
} from '@/lib/app-usage';
import {
  body,
  validateInput,
  cleanDesign,
  key,
  providerFetch,
  failure,
  APIError,
} from '@/lib/server-ai';
import { resolveGiftType } from '@/lib/gift-types';
import { readMP3 } from '@/lib/audio-output';
export async function POST(request: Request) {
  let reservation: string | undefined;
  try {
    const data = await body(request),
      input = giftCreationInput(validateInput(data.input));
    await assertCreationAccess(request, input.country);
    if (
      input.country !== 'trinidad' ||
      resolveGiftType(input.country, input.giftType) !== 'robber'
    )
      throw new APIError('This gift has no spoken performance.');
    const design = cleanDesign(data.design, input.country, input.giftType);
    if (!design.performance)
      throw new APIError('Please create the speech first.');
    // A fresh spoken gift needs both paid voice and cover before it can be saved.
    await assertAllowance(request, 2);
    const secret = key(request, 'openai');
    reservation = await reserveGeneration(request, input.country);
    await generationBudget(request, 'music');
    const startedAt = Date.now();
    const response = await providerFetch(
      'https://api.openai.com/v1/audio/speech',
      secret,
      {
        model: process.env.OPENAI_SPEECH_MODEL || 'gpt-4o-mini-tts',
        voice: 'coral',
        input: design.performance.text,
        response_format: 'mp3',
        stream_format: 'audio',
        instructions:
          'Perform this original friendly theatrical Robber Talk-inspired boast with lively grandiloquence and playful pride. Clear warm delivery, natural language of supplied text, no caricatured accent, no celebrity imitation. It is AI narration, not a real Carnival performer.',
      },
    );
    const bytes = await readMP3(
      response,
      2,
      60,
      180000 - (Date.now() - startedAt),
    );
    await finishGeneration(reservation, true);
    reservation = undefined;
    return new Response(bytes, {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (reservation) await finishGeneration(reservation, false).catch(() => {});
    return failure(error);
  }
}
