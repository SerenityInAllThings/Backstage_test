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

export interface Config {
  /**
   * Configuration options for the api-keys plugin.
   */
  apiKeys?: {
    /**
     * Group entity refs whose members are allowed to manage API keys, e.g.
     * `['group:default/platform']`. If omitted or empty, every signed-in user
     * is allowed.
     */
    allowedGroups?: string[];

    /**
     * The maximum number of active API keys a single user may hold at once.
     * Defaults to 3.
     */
    maxKeysPerUser?: number;

    /**
     * Settings controlling the temporary tokens minted by the exchange
     * endpoint.
     */
    tokenSigning?: {
      /**
       * The HMAC secret used to sign and verify exchanged tokens. It is shared
       * between the api-keys plugin (which mints tokens) and the auth token
       * handler decorator (which verifies them). Must be set for the exchange
       * endpoint to work.
       *
       * @visibility secret
       */
      secret?: string;

      /**
       * The lifetime of a minted exchange token, expressed as a duration string
       * accepted by `jose` (e.g. `30m`, `1h`, `2h`). Defaults to `1h`.
       */
      expiry?: string;
    };
  };
}
