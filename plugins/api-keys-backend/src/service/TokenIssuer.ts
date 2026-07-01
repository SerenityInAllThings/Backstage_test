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

import { SignJWT, jwtVerify } from 'jose';
import { HumanDuration, durationToMilliseconds } from '@backstage/types';
import {
  API_KEY_ID_CLAIM,
  API_KEY_TOKEN_TYPE,
} from '@internal/plugin-api-keys-common';

const ALG = 'HS256';

/**
 * Signs and verifies the short-lived tokens that key/secret pairs are exchanged
 * for. Tokens are HMAC-signed JWTs whose `sub` is the owning user's entity ref
 * and which carry the originating key id in the {@link API_KEY_ID_CLAIM} claim.
 */
export class TokenIssuer {
  private readonly key: Uint8Array;
  private readonly expirationMs: number;

  constructor(signingSecret: string, expiration: HumanDuration = { hours: 1 }) {
    if (!signingSecret) {
      throw new Error('TokenIssuer requires a non-empty signing secret');
    }
    this.key = new TextEncoder().encode(signingSecret);
    this.expirationMs = durationToMilliseconds(expiration);
  }

  async issue(input: {
    userEntityRef: string;
    apiKeyId: string;
  }): Promise<{ token: string; expiresAt: Date }> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const expSeconds = nowSeconds + Math.floor(this.expirationMs / 1000);

    const token = await new SignJWT({ [API_KEY_ID_CLAIM]: input.apiKeyId })
      .setProtectedHeader({ alg: ALG, typ: API_KEY_TOKEN_TYPE })
      .setSubject(input.userEntityRef)
      .setIssuedAt(nowSeconds)
      .setExpirationTime(expSeconds)
      .sign(this.key);

    return { token, expiresAt: new Date(expSeconds * 1000) };
  }

  /**
   * Verifies an exchanged token. Returns the subject (user ref) and api key id,
   * or undefined if the token is not a valid, unexpired api-key token.
   */
  async verify(
    token: string,
  ): Promise<{ subject: string; apiKeyId: string } | undefined> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        typ: API_KEY_TOKEN_TYPE,
      });
      const apiKeyId = payload[API_KEY_ID_CLAIM];
      if (!payload.sub || typeof apiKeyId !== 'string') {
        return undefined;
      }
      return { subject: payload.sub, apiKeyId };
    } catch {
      return undefined;
    }
  }
}
