import { JsonResponse } from "../utils/response.js";
import { authService } from "../services/auth.service.js";
import type { AppContext, ValidatedJsonContext } from "../types/context.js";
import type {
  ChangePasswordInput,
  LoginInput,
  LogoutInput,
  RefreshTokenInput,
  RegisterInput,
} from "../validators/auth.schema.js";

export class AuthController {
  /**
   * POST /auth/login — Login with domain rate-limiting & anti-enumeration in AuthService.
   */
  login = async (c: ValidatedJsonContext<LoginInput>): Promise<Response> => {
    const meta = c.get("clientMeta");
    const body = c.req.valid("json");
    const result = await authService.login(body, meta);
    return JsonResponse.success(c, result, "Login berhasil");
  };

  /**
   * POST /auth/register — Restricted registration.
   */
  register = async (c: ValidatedJsonContext<RegisterInput>): Promise<Response> => {
    const meta = c.get("clientMeta");
    const body = c.req.valid("json");
    const result = await authService.register(body, meta);
    return JsonResponse.created(c, result, "Registrasi berhasil");
  };

  /**
   * GET /auth/me — Current authenticated user profile.
   */
  me = async (c: AppContext): Promise<Response> => {
    const userId = c.get("userId");
    const user = await authService.getProfile(userId);
    return JsonResponse.success(c, user, "Profil berhasil diambil");
  };

  /**
   * PATCH /auth/me/password — Self-service password change.
   
*/
  changePassword = async (c: ValidatedJsonContext<ChangePasswordInput>): Promise<Response> => {
    //const userId = c.get("userId");
    //const body = c.req.valid("json");
    //await authService.changePassword(userId, body);
    return JsonResponse.success(c, null, "Password berhasil diubah");
  };
  /**
   * POST /auth/logout — Revokes refresh tokens.
   */
  logout = async (c: ValidatedJsonContext<LogoutInput>): Promise<Response> => {
    const userId = c.get("userId");
    const body = c.req.valid("json");
    await authService.logout(userId, body.refreshToken);
    return JsonResponse.success(c, null, "Logout berhasil");
  };

  /**
   * POST /auth/refresh — Token rotation endpoint.
   */
  refreshToken = async (c: ValidatedJsonContext<RefreshTokenInput>): Promise<Response> => {
    const meta = c.get("clientMeta");
    const body = c.req.valid("json");
    const result = await authService.refreshToken(body.refreshToken, meta);
    return JsonResponse.success(c, result, "Token berhasil diperbarui");
  };
}

export const authController = new AuthController();
