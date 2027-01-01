import { finishGoogle } from "@/lib/google";
import { login, loginError } from "@/lib/login";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const { email, path } = await finishGoogle(url);
    return await login(email, path, url.origin);
  } catch (error) {
    return loginError(url.origin, error);
  }
}
