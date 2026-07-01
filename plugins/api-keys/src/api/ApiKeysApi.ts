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

import { createApiRef } from '@backstage/core-plugin-api';

/** A single API key, without any secret material. */
export interface ApiKey {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** The result of creating a key — the only time the secret is returned. */
export interface CreatedApiKey extends ApiKey {
  /** The public key identifier, used together with the secret. */
  keyId: string;
  /** The secret. Shown to the user exactly once. */
  secret: string;
}

export interface ApiKeysApi {
  listKeys(): Promise<ApiKey[]>;
  createKey(name: string): Promise<CreatedApiKey>;
  revokeKey(id: string): Promise<void>;
  getAccess(): Promise<boolean>;
}

export const apiKeysApiRef = createApiRef<ApiKeysApi>({
  id: 'plugin.api-keys.service',
});
