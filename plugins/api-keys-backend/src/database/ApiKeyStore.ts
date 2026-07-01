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

import { ApiKeyMetadata } from '@internal/plugin-api-keys-common';

/** Data needed to persist a new key. */
export interface CreateApiKeyInput {
  id: string;
  name: string;
  userEntityRef: string;
  prefix: string;
  secretHash: string;
}

/** A key row including the secret hash, for internal validation only. */
export interface ApiKeySecretRecord {
  id: string;
  userEntityRef: string;
  secretHash: string;
  revokedAt?: string;
}

/** Storage abstraction for API keys. */
export interface ApiKeyStore {
  create(input: CreateApiKeyInput): Promise<ApiKeyMetadata>;
  listActiveForUser(userEntityRef: string): Promise<ApiKeyMetadata[]>;
  /** Lists all keys for the user including revoked ones. */
  listAllForUser(userEntityRef: string): Promise<ApiKeyMetadata[]>;
  getById(id: string): Promise<ApiKeyMetadata | undefined>;
  countActiveForUser(userEntityRef: string): Promise<number>;
  softDelete(id: string, userEntityRef: string): Promise<boolean>;
  findActiveByPrefix(prefix: string): Promise<ApiKeySecretRecord | undefined>;
  isActive(id: string): Promise<boolean>;
  touchLastUsed(id: string): Promise<void>;
  summaryByUser(): Promise<{ userEntityRef: string; activeKeyCount: number }[]>;
}
