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

import { ApiKeyUsageRecord } from '@internal/plugin-api-keys-common';

/** Data needed to persist a usage record. */
export interface RecordUsageInput {
  id: string;
  apiKeyId: string;
  userEntityRef: string;
  path: string;
  method: string;
  body?: string;
  timestamp: Date;
}

/** Per-user last-usage info derived from the usage table. */
export interface UsageUserAggregate {
  userEntityRef: string;
  lastUsedAt?: string;
  lastUsedEndpoint?: string;
}

/** Storage abstraction for API-key usage records. */
export interface UsageStore {
  record(input: RecordUsageInput): Promise<void>;
  listOrderedByDate(options: {
    limit: number;
    offset: number;
  }): Promise<ApiKeyUsageRecord[]>;
  usersAggregate(): Promise<UsageUserAggregate[]>;
  deleteOlderThan(cutoff: Date): Promise<number>;
}
