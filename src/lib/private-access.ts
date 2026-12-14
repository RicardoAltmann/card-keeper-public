type Bindings = {
  CARDKEEPER_ACCESS_REQUIRED?: string;
  CARDKEEPER_ACCESS_AUDIENCE?: string;
  CARDKEEPER_ACCESS_EMAIL?: string;
  CARDKEEPER_ACCESS_HOST?: string;
};
type AccessContext = {
  aud?: string;
  getIdentity?: () => Promise<{ email?: string | null } | null>;
};

/** Only the Cloudflare runtime context is trusted; never accept an identity header. */
export async function privateRequestAllowed(request: Request, env: Bindings | undefined, access: AccessContext | undefined): Promise<boolean> {
  if (!env) return true;
  const { CARDKEEPER_ACCESS_REQUIRED: required, CARDKEEPER_ACCESS_AUDIENCE: audience,
    CARDKEEPER_ACCESS_EMAIL: owner, CARDKEEPER_ACCESS_HOST: hostname } = env;
  if (!required && !audience && !owner && !hostname) return true;
  if (required !== "true" || !audience || !owner || !hostname) return false;
  if (new URL(request.url).hostname !== hostname.toLowerCase()) return false;
  if (!access || access.aud !== audience || typeof access.getIdentity !== "function") return false;
  try {
    const identity = await access.getIdentity();
    return !!identity?.email && identity.email.toLowerCase() === owner.toLowerCase();
  } catch { return false; }
}
