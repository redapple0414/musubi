import { body, failure, json } from '@/lib/server-ai';
import { validateFeedback, saveFeedback } from '@/lib/feedback';

export async function POST(request: Request) {
  try {
    const item = validateFeedback(await body(request, 12000));
    await saveFeedback(request, item);
    return json({ saved: true }, 201);
  } catch (error) {
    return failure(error);
  }
}
