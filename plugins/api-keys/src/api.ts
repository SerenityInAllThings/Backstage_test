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

import {
  AccessCheckResponse,
  CreateApiKeyResponse,
  ListApiKeysResponse,
} from '@internal/plugin-api-keys-common';

/** The `fetch` exposed by the frontend `fetchApiRef`. */
export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const BASE = 'plugin://api-keys';

async function unwrap<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `Request failed: ${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      message = body?.error?.message ?? message;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export async function listKeys(
  fetch: FetchLike,
  includeRevoked = false,
): Promise<ListApiKeysResponse> {
  const query = includeRevoked ? '?includeRevoked=true' : '';
  return unwrap(await fetch(`${BASE}/v1/keys${query}`));
}

export async function createKey(
  fetch: FetchLike,
  name: string,
): Promise<CreateApiKeyResponse> {
  return unwrap(
    await fetch(`${BASE}/v1/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  );
}

export async function revokeKey(fetch: FetchLike, id: string): Promise<void> {
  const response = await fetch(`${BASE}/v1/keys/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(
      `Failed to revoke key: ${response.status} ${response.statusText}`,
    );
  }
}

export async function checkAccess(fetch: FetchLike): Promise<boolean> {
  const data = await unwrap<AccessCheckResponse>(
    await fetch(`${BASE}/v1/access`),
  );
  return data.hasAccess;
}
