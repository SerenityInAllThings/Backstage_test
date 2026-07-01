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

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

/**
 * Generates a fresh public identifier (`prefix`) and a secret for a new key.
 * The prefix is the public "API key" used to look the key up on exchange; the
 * secret is only ever stored as a salted hash.
 */
export function generateKeyMaterial(): { prefix: string; secret: string } {
  return {
    prefix: `ak_${randomBytes(8).toString('hex')}`,
    secret: randomBytes(24).toString('base64url'),
  };
}

/**
 * Produces a salted scrypt hash of the secret. A fresh 16-byte random salt is
 * generated per secret and stored alongside the hash as `salt:hash`, so the
 * raw secret is never persisted.
 */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES).toString('hex');
  const derived = (await scryptAsync(secret, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

/** Constant-time comparison of a secret against a stored `salt:hash` value. */
export async function verifySecret(
  secret: string,
  stored: string,
): Promise<boolean> {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) {
    return false;
  }
  const derived = (await scryptAsync(secret, salt, KEY_LENGTH)) as Buffer;
  const expected = Buffer.from(hash, 'hex');
  return (
    expected.length === derived.length && timingSafeEqual(expected, derived)
  );
}
