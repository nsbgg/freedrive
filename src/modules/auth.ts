/**
 * Authentication module
 * Handles user registration, login, OAuth, and passkeys
 */

import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";

export interface User {
  id: string;
  email: string;
  displayName: string;
  passwordHash?: string;
  googleId?: string;
  githubId?: string;
  createdAt: number;
  updatedAt: number;
  emailVerified: boolean;
}

export interface PasskeyCredential {
  id: string;
  userId: string;
  credentialId: string;
  credentialPublicKey: Buffer;
  counter: number;
  createdAt: number;
  lastUsedAt?: number;
}

export interface OAuthProvider {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  tokenEndpoint: string;
  userInfoEndpoint: string;
}

export interface AuthToken {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthSession {
  userId: string;
  email: string;
  displayName: string;
  issuedAt: number;
  expiresAt: number;
}

/**
 * Generate a secure random string
 */
export function generateRandomString(length: number = 32): string {
  return crypto.randomBytes(length).toString("hex");
}

/**
 * Generate a JWT token
 */
export async function generateAuthToken(
  userId: string,
  email: string,
  displayName: string,
  secret: string,
  expirationHours: number = 24,
): Promise<AuthToken> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresIn = expirationHours * 60 * 60;
  const expiresAt = issuedAt + expiresIn;

  const accessToken = await new SignJWT({ userId, email, displayName })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAt)
    .sign(new TextEncoder().encode(secret));
  const refreshToken = generateRandomString(64);

  return {
    accessToken,
    refreshToken,
    expiresIn,
  };
}

/**
 * Verify a JWT token
 */
export async function verifyAuthToken(
  token: string,
  secret: string,
): Promise<AuthSession | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.displayName !== "string" ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) return null;

    return {
      userId: payload.userId,
      email: payload.email,
      displayName: payload.displayName,
      issuedAt: payload.iat,
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length <= 254;
}

/**
 * Validate password strength
 */
export function validatePassword(password: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (password.length < 12) {
    errors.push("Password must be at least 12 characters");
  }
  if (!/[A-Z]/.test(password)) {
    errors.push("Password must contain uppercase letters");
  }
  if (!/[a-z]/.test(password)) {
    errors.push("Password must contain lowercase letters");
  }
  if (!/[0-9]/.test(password)) {
    errors.push("Password must contain numbers");
  }
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    errors.push("Password must contain special characters");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Generate WebAuthn challenge
 */
export function generateWebAuthnChallenge(): Buffer {
  return crypto.randomBytes(32);
}

/**
 * Verify WebAuthn signature
 */
export function verifyWebAuthnSignature(
  credentialPublicKey: Buffer,
  challenge: Buffer,
  clientData: Buffer,
  authenticatorData: Buffer,
  signature: Buffer,
): boolean {
  try {
    // Simplified verification - in production, use a WebAuthn library
    // This requires proper CBOR decoding and signature verification
    const publicKey = crypto.createPublicKey({
      key: credentialPublicKey,
      format: "der",
      type: "spki",
    });

    const verifier = crypto.createVerify("SHA256");
    verifier.update(Buffer.concat([authenticatorData, challenge]));
    return verifier.verify(publicKey, signature);
  } catch {
    return false;
  }
}
