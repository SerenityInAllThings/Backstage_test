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

import { jwtVerify } from 'jose';
import {
  API_KEY_ID_CLAIM,
  API_KEY_TOKEN_TYPE,
} from '@internal/plugin-api-keys-common';

/**
 * Verifies an exchanged api-key token using the shared signing secret and
 * returns its subject (user ref) and originating key id, or undefined if the
 * token is not a valid api-key token.
 *
 * This mirrors the verification done by the api-keys backend's TokenIssuer but
 * is kept local so the admin plugin does not import backend internals from
 * another plugin.
 */
export class ApiKeyTokenVerifier {
  private readonly key: Uint8Array;

  constructor(signingSecret: string) {
    this.key = new TextEncoder().encode(signingSecret);
  }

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
