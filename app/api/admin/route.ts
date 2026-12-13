import { body, failure, json } from '@/lib/server-ai';
import { requireAdministrator } from '@/lib/admin-access';
import { adminSnapshot, updateSettings } from '@/lib/app-usage';
export async function GET(request: Request) {
  try {
    requireAdministrator(request);
    return json(await adminSnapshot());
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    requireAdministrator(request);
    await updateSettings(await body(request, 2000));
    return json(await adminSnapshot());
  } catch (error) {
    return failure(error);
  }
}
