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
  apiKeysAdmin?: {
    access?: {
      /**
       * Group entity refs allowed to access the admin page. When empty or
       * omitted the page is available to everyone.
       */
      groups?: string[];
    };
    usage?: {
      /**
       * How long usage records are retained before the cleanup job deletes
       * them.
       * @default { days: 30 }
       */
      ttl?: HumanDuration | string;
      /**
       * How often the cleanup job runs.
       * @default { hours: 24 }
       */
      cleanupFrequency?: HumanDuration | string;
      /**
       * Maximum number of bytes of a request body to capture per usage record.
       * @default 4096
       */
      maxBodyBytes?: number;
    };
  };
}
