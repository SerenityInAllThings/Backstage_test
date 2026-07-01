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
 * A stored API key, without any secret material.
 *
 * @public
 */
export interface ApiKeyRecord {
  /** Public key id, embedded in the presented key string. */
  id: string;
  /** Entity ref of the owning user, e.g. `user:default/jane`. */
  owner: string;
  /** User-supplied label. */
  name: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  /** Null while the key is active; set when the key is revoked. */
  revokedAt: Date | null;
}

/**
 * An {@link ApiKeyRecord} together with the secret material needed to verify a
 * presented secret. Only used internally during token exchange.
 *
 * @public
 */
export interface ApiKeySecret extends ApiKeyRecord {
  secretHash: string;
  salt: string;
}

/**
 * Persistence abstraction for API keys.
 *
 * @public
 */
export interface ApiKeysStore {
  /** Inserts a new active key and returns the safe record. */
  create(opts: {
    owner: string;
    name: string;
    keyId: string;
    secretHash: string;
    salt: string;
  }): Promise<ApiKeyRecord>;

  /** Returns all non-revoked keys for the given owner, newest first. */
  listActiveForUser(owner: string): Promise<ApiKeyRecord[]>;

  /** Counts the non-revoked keys for the given owner. */
  countActiveForUser(owner: string): Promise<number>;

  /**
   * Looks up a key by its public id, including the secret material. Returns
   * `undefined` when no key with that id exists (revoked keys are still
   * returned so the caller can reject them explicitly).
   */
  findByKeyId(keyId: string): Promise<ApiKeySecret | undefined>;

  /** Records that a key was just used to mint a token. */
  markUsed(keyId: string): Promise<void>;

  /**
   * Soft-deletes (revokes) a key, scoped to its owner so a user can never
   * revoke someone else's key. Returns `true` when an active key was revoked,
   * `false` when there was nothing to revoke.
   */
  revoke(opts: { id: string; owner: string }): Promise<boolean>;
}
