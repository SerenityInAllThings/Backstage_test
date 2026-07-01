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
  ListUsageResponse,
  ListUsersResponse,
} from '@internal/plugin-api-keys-common';

/** The `fetch` exposed by the frontend `fetchApiRef`. */
export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const BASE = 'plugin://api-keys-admin';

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

export async function listUsage(
  fetch: FetchLike,
  options: { limit: number; offset: number },
): Promise<ListUsageResponse> {
  const params = new URLSearchParams({
    limit: String(options.limit),
    offset: String(options.offset),
  });
  return unwrap(await fetch(`${BASE}/v1/usage?${params.toString()}`));
}

export async function listUsers(fetch: FetchLike): Promise<ListUsersResponse> {
  return unwrap(await fetch(`${BASE}/v1/users`));
}

export async function checkAccess(fetch: FetchLike): Promise<boolean> {
  const data = await unwrap<AccessCheckResponse>(
    await fetch(`${BASE}/v1/access`),
  );
  return data.hasAccess;
}
