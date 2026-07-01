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

import { AuthService, DiscoveryService } from '@backstage/backend-plugin-api';

/** Per-user active key count returned by the api-keys backend. */
export interface KeySummaryEntry {
  userEntityRef: string;
  activeKeyCount: number;
}

/**
 * Reads per-user active key counts from the api-keys backend over a
 * service-to-service call.
 */
export class KeySummaryClient {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly auth: AuthService,
  ) {}

  async getSummary(): Promise<KeySummaryEntry[]> {
    const baseUrl = await this.discovery.getBaseUrl('api-keys');
    const { token } = await this.auth.getPluginRequestToken({
      onBehalfOf: await this.auth.getOwnServiceCredentials(),
      targetPluginId: 'api-keys',
    });

    const response = await fetch(`${baseUrl}/v1/keys/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      throw new Error(
        `Failed to fetch key summary: ${response.status} ${response.statusText}`,
      );
    }
    const data = (await response.json()) as { items?: KeySummaryEntry[] };
    return data.items ?? [];
  }
}
