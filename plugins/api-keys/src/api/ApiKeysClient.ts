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

import { DiscoveryApi, FetchApi } from '@backstage/core-plugin-api';
import { ResponseError } from '@backstage/errors';
import { ApiKey, ApiKeysApi, CreatedApiKey } from './ApiKeysApi';

export class ApiKeysClient implements ApiKeysApi {
  private readonly discoveryApi: DiscoveryApi;
  private readonly fetchApi: FetchApi;

  constructor(options: { discoveryApi: DiscoveryApi; fetchApi: FetchApi }) {
    this.discoveryApi = options.discoveryApi;
    this.fetchApi = options.fetchApi;
  }

  async listKeys(): Promise<ApiKey[]> {
    const res = await this.fetch('/keys');
    const body = (await res.json()) as { items: ApiKey[] };
    return body.items;
  }

  async createKey(name: string): Promise<CreatedApiKey> {
    const res = await this.fetch('/keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    return (await res.json()) as CreatedApiKey;
  }

  async revokeKey(id: string): Promise<void> {
    await this.fetch(`/keys/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    });
  }

  async getAccess(): Promise<boolean> {
    const res = await this.fetch('/access');
    const body = (await res.json()) as { allowed: boolean };
    return body.allowed;
  }

  private async fetch(path: string, init?: RequestInit): Promise<Response> {
    const baseUrl = await this.discoveryApi.getBaseUrl('api-keys');
    const res = await this.fetchApi.fetch(`${baseUrl}${path}`, init);
    if (!res.ok) {
      throw await ResponseError.fromResponse(res);
    }
    return res;
  }
}
