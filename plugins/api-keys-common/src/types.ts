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

/**
 * Public metadata describing a single API key. Never contains the secret.
 *
 * @public
 */
export interface ApiKeyMetadata {
  /** Stable unique id of the key (also embedded in exchanged tokens). */
  id: string;
  /** Human readable name chosen by the user at creation time. */
  name: string;
  /** Entity ref of the owning user, e.g. `user:default/jane`. */
  userEntityRef: string;
  /** Public, non-secret prefix used to look the key up on exchange. */
  prefix: string;
  /** ISO timestamp of when the key was created. */
  createdAt: string;
  /** ISO timestamp of the last time the key was exchanged for a token. */
  lastUsedAt?: string;
  /** ISO timestamp of when the key was (soft) revoked, if it has been. */
  revokedAt?: string;
}

/**
 * Request body for creating a new API key.
 *
 * @public
 */
export interface CreateApiKeyRequest {
  name: string;
}

/**
 * Response returned when creating a key. The public identifier is
 * `apiKey.prefix`; the `secret` is the secret half and is only ever returned
 * once, at creation time. The two values are presented separately and are sent
 * separately when exchanging for a token.
 *
 * @public
 */
export interface CreateApiKeyResponse {
  apiKey: ApiKeyMetadata;
  /** The secret half of the credential, shown exactly once. */
  secret: string;
}

/**
 * Response for listing the current user's active keys.
 *
 * @public
 */
export interface ListApiKeysResponse {
  items: ApiKeyMetadata[];
}

/**
 * Request body for exchanging a key for a short-lived token. The `apiKey` is
 * the public identifier (`ApiKeyMetadata.prefix`) and `secret` is the secret
 * half shown once at creation time.
 *
 * @public
 */
export interface ExchangeTokenRequest {
  /** The public API key identifier (the key's prefix). */
  apiKey: string;
  /** The secret half shown once at creation time. */
  secret: string;
}

/**
 * Response containing a short-lived bearer token and its expiry.
 *
 * @public
 */
export interface ExchangeTokenResponse {
  token: string;
  expiresAt: string;
}

/**
 * A single recorded usage of an API-key-derived token against a backend
 * endpoint.
 *
 * @public
 */
export interface ApiKeyUsageRecord {
  id: string;
  apiKeyId: string;
  userEntityRef: string;
  path: string;
  method: string;
  body?: string;
  timestamp: string;
}

/**
 * Paginated list of usage records, ordered by most recent first.
 *
 * @public
 */
export interface ListUsageResponse {
  items: ApiKeyUsageRecord[];
  limit: number;
  offset: number;
}

/**
 * Per-user summary shown on the admin "users" table.
 *
 * @public
 */
export interface ApiKeyUserSummary {
  userEntityRef: string;
  activeKeyCount: number;
  lastUsedAt?: string;
  lastUsedEndpoint?: string;
}

/**
 * Response for listing all users who hold (or held) API keys.
 *
 * @public
 */
export interface ListUsersResponse {
  items: ApiKeyUserSummary[];
}

/**
 * Response for the "may the caller access this page" check.
 *
 * @public
 */
export interface AccessCheckResponse {
  hasAccess: boolean;
}
