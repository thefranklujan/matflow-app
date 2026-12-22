import { jwtVerify } from "jose/jwt/verify";
import { SignJWT } from "jose/jwt/sign";

export const INVITE_PATH = "/api/auth/testflight";
export const DEVICE_COOKIE = "__Host-matflow-testflight";
export const TESTFLIGHT_HOST = "matflow-iphone-craftedkitchens.vercel.app";
const audience = "matflow:testflight:device";

export function betaKey() {
  const key = process.env.MATFLOW_BETA_KEY;
  if (process.env.NEXT_PUBLIC_MATFLOW_BETA !== "1" ||
      process.env.VERCEL_ENV === "production" || !key || key.length < 32) return null;
  return new TextEncoder().encode(key);
}

export async function hasDevicePass(value: string | undefined, key: Uint8Array) {
  if (!value) return false;
  try {
    await jwtVerify(value, key, {
      algorithms: ["HS256"], audience, requiredClaims: ["exp"],
    });
    return true;
  } catch {
    return false;
  }
}

export function devicePass(expiresAt: Date, key: Uint8Array) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(key);
}
