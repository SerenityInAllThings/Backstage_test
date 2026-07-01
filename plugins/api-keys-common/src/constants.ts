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
 * The JWT claim that carries the id of the API key that a token was exchanged
 * from. Used by the admin plugin to attribute usage back to a specific key.
 *
 * @public
 */
export const API_KEY_ID_CLAIM = 'apiKeyId';

/**
 * The `type` used both for the issued token's `typ` header and for the
 * `backend.auth.externalAccess` handler that validates exchanged tokens.
 *
 * @public
 */
export const API_KEY_TOKEN_TYPE = 'api-key';

/**
 * Default maximum number of active (non-revoked) keys a single user may hold.
 *
 * @public
 */
export const DEFAULT_MAX_KEYS_PER_USER = 3;
