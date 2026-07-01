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

import { HumanDuration } from '@backstage/types';

export interface Config {
  apiKeys?: {
    /**
     * Maximum number of active keys a single user may hold at once.
     * @default 3
     */
    maxKeysPerUser?: number;
    token?: {
      /**
       * Secret used to sign exchanged tokens (HMAC). Treat as sensitive.
       * @visibility secret
       */
      signingSecret: string;
      /**
       * Lifetime of an exchanged token.
       * @default { hours: 1 }
       */
      expiration?: HumanDuration | string;
    };
    access?: {
      /**
       * Group entity refs allowed to access the API keys page. When empty or
       * omitted the page is available to everyone.
       */
      groups?: string[];
    };
  };
}
