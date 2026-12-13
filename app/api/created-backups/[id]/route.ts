import { mediaResponse } from '@/lib/cloud-store';
import { failure, json, APIError } from '@/lib/server-ai';
import {
  findPrivateCreated,
  privateBackupOwner,
  privateCreatedProjection,
} from '@/lib/private-created-store';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const own = await privateBackupOwner(request);
    const row = await findPrivateCreated(own, (await params).id);
    if (!row || row.deleted) throw new APIError('Not found.', 404, 'notFound');
    const kind = new URL(request.url).searchParams.get('media');
    if (kind === 'image' || kind === 'audio' || kind === 'darumaOriginalImage')
      return mediaResponse(
        row[kind === 'darumaOriginalImage' ? 'original_image' : kind],
      );
    return json({ gift: privateCreatedProjection(row) });
  } catch (error) {
    return failure(error);
  }
}
