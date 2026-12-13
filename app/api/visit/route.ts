import { body, failure, json } from '@/lib/server-ai';
import { registerVisit } from '@/lib/app-usage';
import { isAdministrator } from '@/lib/admin-access';
export async function POST(request: Request) {
  try {
    const data = await body(request, 1000);
    const visit = await registerVisit(request, data?.browserId);
    const response = json({
      ...visit.allowance,
      isAdmin: isAdministrator(
        request.headers.get('oai-authenticated-user-email'),
        request.headers.get('oai-authenticated-user-id'),
      ),
    });
    response.headers.set('Set-Cookie', visit.cookie);
    return response;
  } catch (error) {
    return failure(error);
  }
}
