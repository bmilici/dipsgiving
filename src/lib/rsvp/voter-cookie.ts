import { createHmac, timingSafeEqual } from "node:crypto";

const YEAR_SECONDS = 365 * 24 * 60 * 60;
const NAME = "dipsgiving-voter";

function settings() {
  const secure = process.env.VERCEL_ENV === "production";
  const secret = secure ? process.env.DIPSGIVING_VOTER_COOKIE_SECRET : "dipsgiving-local-emulator-voter-cookie-key";
  return { secure, name: secure ? `__Host-${NAME}` : NAME, secret };
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function readVoterCookie(request: Request) {
  const { name, secret } = settings();
  if (!secret || secret.length < 32) return null;
  const value = request.headers.get("cookie")?.split(";").map(part => part.trim())
    .find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!value || value.length > 768) return null;
  const [payload, mac, extra] = value.split(".");
  if (extra !== undefined || !/^[\w-]{43}$/.test(mac ?? "")) return null;
  const expected = signature(payload, secret);
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const { uid, expires } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof uid !== "string" || !uid || uid.length > 128 || uid.includes("/") ||
        !Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000)) return null;
    return uid as string;
  } catch {
    return null;
  }
}

export function issueVoterCookie(uid: string) {
  const { secure, name, secret } = settings();
  if (!secret || secret.length < 32) throw new Error("Voter cookie signing is unavailable.");
  const expires = Math.floor(Date.now() / 1000) + YEAR_SECONDS;
  const payload = Buffer.from(JSON.stringify({ uid, expires })).toString("base64url");
  return `${name}=${payload}.${signature(payload, secret)}; Path=/; Max-Age=${YEAR_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}
