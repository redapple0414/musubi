import { APIError, failure, guard, json, key } from '@/lib/server-ai';
import { boundedForm, cloud, digest, owner } from '@/lib/cloud-store';
import { isSpokenLanguage } from '@/lib/spoken-language';
import {
  inspectPronunciationAudio,
  PRONUNCIATION_MAX_BYTES,
  PRONUNCIATION_MAX_DURATION_MS,
} from '@/lib/pronunciation-audio';

async function attemptLimit(request: Request, own: string) {
  const { DB } = cloud(),
    now = Date.now(),
    day = Math.floor(now / 86_400_000),
    minute = Math.floor(now / 60_000);
  const ip = await digest(
    (request.headers.get('cf-connecting-ip') || 'local') + ':' + day,
  );
  for (const [scope, maximum, expires] of [
    ['owner-minute:' + own + ':' + minute, 3, now + 120_000],
    ['ip-minute:' + ip + ':' + minute, 6, now + 120_000],
    ['owner-day:' + own + ':' + day, 20, (day + 2) * 86_400_000],
    ['ip-day:' + ip, 50, (day + 2) * 86_400_000],
    ['site-day:' + day, 200, (day + 2) * 86_400_000],
  ] as const) {
    const result = await DB.prepare(
      'INSERT INTO upload_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count < ? RETURNING count',
    )
      .bind('transcribe:' + scope, expires, maximum)
      .first();
    if (!result)
      throw new APIError('Please try voice input again later.', 429, 'limit');
  }
  await DB.prepare('DELETE FROM upload_limits WHERE expires < ?')
    .bind(now)
    .run();
}
export async function POST(request: Request) {
  try {
    guard(request, PRONUNCIATION_MAX_BYTES + 8192);
    const own = await owner(request);
    // Name input is also available while the first profile is being filled in.
    // Owner authentication, origin/audio validation and all rate limits apply.
    const form = await boundedForm(request, PRONUNCIATION_MAX_BYTES + 8192);
    if (
      [...form.keys()].some(
        (name) => !['file', 'language', 'durationMs'].includes(name),
      ) ||
      [...form.keys()].length !== 3
    )
      throw new APIError('Invalid voice input.');
    const file = form.get('file'),
      language = form.get('language'),
      duration = Number(form.get('durationMs'));
    if (file && typeof file !== 'string' && file.size > PRONUNCIATION_MAX_BYTES)
      throw new APIError('That recording is too large.', 413, 'audio');
    if (
      !file ||
      typeof file === 'string' ||
      file.size === 0 ||
      !isSpokenLanguage(language) ||
      !Number.isFinite(duration) ||
      duration < 150 ||
      duration > PRONUNCIATION_MAX_DURATION_MS
    )
      throw new APIError('Please record a short name.', 400, 'audio');
    let audio;
    try {
      audio = inspectPronunciationAudio(
        new Uint8Array(await file.arrayBuffer()),
        file.type,
      );
    } catch {
      throw new APIError('Please record a short name again.', 400, 'audio');
    }
    const secret = key(request, 'openai');
    await attemptLimit(request, own);
    if (request.signal.aborted)
      throw new APIError('Voice input was cancelled.', 499, 'cancelled');
    const upload = new FormData();
    upload.set(
      'file',
      new Blob([file], { type: audio.type }),
      'name.' + audio.extension,
    );
    upload.set('model', 'gpt-4o-mini-transcribe');
    upload.set('response_format', 'json');
    upload.set('language', language.split('-')[0]);
    upload.set(
      'prompt',
      "A short recording of a person's name. Transcribe only the spoken name in its original language and script. Do not translate, add a sentence, or invent a name when there is no audible speech.",
    );
    let response: Response;
    try {
      response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + secret },
        body: upload,
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]),
      });
    } catch {
      throw new APIError(
        'Voice input took too long. Please try again.',
        504,
        'timeout',
      );
    }
    if (!response.ok)
      throw new APIError(
        'Voice input is temporarily unavailable.',
        response.status === 429 ? 429 : 502,
        response.status === 429 ? 'limit' : 'connection',
      );
    const result = (await response.json()) as { text?: unknown };
    const text =
      typeof result.text === 'string'
        ? result.text
            .replace(/\p{Cc}/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        : '';
    if (!text)
      throw new APIError('Please say the name again.', 422, 'no-speech');
    if (text.length > 80)
      throw new APIError('Please say only the name.', 422, 'too-long');
    return json({ text });
  } catch (error) {
    return failure(error);
  }
}
