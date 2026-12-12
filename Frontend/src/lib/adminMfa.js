// Platform-admin two-factor sign-in (see Backend/superAdmin/mfa.js).
// The backend checks the authenticator code and returns a custom token whose
// adminMfa / adminMfaAt claims firestore.rules require for any admin access.
import { authJsonHeaders } from "./authHeaders";
import { backendUrl } from "./backend";

export const ADMIN_MFA_SESSION_MS = 12 * 60 * 60 * 1000; // same as the backend and firestore.rules

export class AdminMfaError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function adminMfaRequest(action, body = {}) {
  const res = await fetch(backendUrl(`/api/super-admin/2fa/${action}`), {
    method: "POST",
    headers: await authJsonHeaders(),
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AdminMfaError(data.error || "Two-factor request failed.", res.status);
  return data;
}

// True when this Firebase session passed admin 2FA recently enough.
export async function hasFreshAdminMfa(user) {
  if (!user) return false;
  const { claims } = await user.getIdTokenResult();
  const at = Number(claims.adminMfaAt || 0) * 1000;
  return claims.adminMfa === true && at > 0 && Date.now() < at + ADMIN_MFA_SESSION_MS;
}
