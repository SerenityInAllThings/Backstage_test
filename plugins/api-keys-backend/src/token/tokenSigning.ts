/*
 * Copyright 2024 The Backstage Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import crypto from 'node:crypto';
import { SignJWT, decodeJwt, decodeProtectedHeader, jwtVerify } from 'jose';

/**
 * JWT `typ` header used to distinguish exchanged API-key tokens from the
 * regular Backstage plugin/user tokens.
 *
 * @public
 */
export const API_KEY_TOKEN_TYPE = 'vnd.backstage.api-key';

/** Prefix of the principal subject encoded in an exchanged token. */
const SUBJECT_PREFIX = 'api-key:';

const SCRYPT_KEYLEN = 64;

/** The default exchanged-token lifetime when none is configured. */
export const DEFAULT_TOKEN_EXPIRY = '1h';

/** Generates a fresh, opaque secret for a new API key. */
export function generateSecret(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** Generates a random salt (hex) for hashing a secret. */
export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

/** Hashes a secret with the given salt, returning a hex digest. */
export function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, SCRYPT_KEYLEN).toString('hex');
}

/**
 * Constant-time comparison of a presented secret against a stored hash/salt.
 */
export function verifySecret(
  secret: string,
  salt: string,
  expectedHash: string,
): boolean {
  const actual = Buffer.from(hashSecret(secret, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

/** Builds the service-principal subject for a given owner. */
export function subjectForOwner(owner: string): string {
  return `${SUBJECT_PREFIX}${owner}`;
}

/**
 * Extracts the owning user entity ref from an exchanged-token subject, or
 * `undefined` when the subject was not produced by this plugin.
 *
 * @public
 */
export function parseApiKeySubject(subject: string): string | undefined {
  return subject.startsWith(SUBJECT_PREFIX)
    ? subject.slice(SUBJECT_PREFIX.length)
    : undefined;
}

/**
 * Mints a short-lived, self-contained token for the given owner, signed with
 * the shared HMAC secret.
 */
export async function mintExchangeToken(options: {
  owner: string;
  secret: string;
  expiry?: string;
}): Promise<{ token: string; expiresAt: Date }> {
  const key = new TextEncoder().encode(options.secret);
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: API_KEY_TOKEN_TYPE })
    .setSubject(subjectForOwner(options.owner))
    .setIssuedAt()
    .setExpirationTime(options.expiry ?? DEFAULT_TOKEN_EXPIRY)
    .sign(key);

  const { exp } = decodeJwt(token);
  return { token, expiresAt: new Date((exp ?? 0) * 1000) };
}

/** Returns true when the token carries this plugin's `typ` header. */
export function isApiKeyToken(token: string): boolean {
  try {
    return decodeProtectedHeader(token).typ === API_KEY_TOKEN_TYPE;
  } catch {
    return false;
  }
}

/**
 * Verifies an exchanged token against the shared secret and returns the
 * encoded service-principal subject. Throws when verification fails.
 */
export async function verifyExchangeToken(
  token: string,
  secret: string,
): Promise<{ subject: string }> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, key, {
    algorithms: ['HS256'],
    typ: API_KEY_TOKEN_TYPE,
    requiredClaims: ['sub', 'iat', 'exp'],
  });
  return { subject: String(payload.sub) };
}
