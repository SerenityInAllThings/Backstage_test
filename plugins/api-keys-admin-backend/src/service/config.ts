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

import { Config, readDurationFromConfig } from '@backstage/config';
import { HumanDuration } from '@backstage/types';

/** Resolved configuration for the api-keys admin backend. */
export interface AdminConfig {
  accessGroups: string[];
  ttl: HumanDuration;
  cleanupFrequency: HumanDuration;
  maxBodyBytes: number;
}

/** Reads the `apiKeysAdmin` config section, applying defaults. */
export function readAdminConfig(config: Config): AdminConfig {
  const root = config.getOptionalConfig('apiKeysAdmin');

  const accessGroups = root?.getOptionalStringArray('access.groups') ?? [];

  const ttl =
    root && root.has('usage.ttl')
      ? readDurationFromConfig(root, { key: 'usage.ttl' })
      : { days: 30 };

  const cleanupFrequency =
    root && root.has('usage.cleanupFrequency')
      ? readDurationFromConfig(root, { key: 'usage.cleanupFrequency' })
      : { hours: 24 };

  const maxBodyBytes = root?.getOptionalNumber('usage.maxBodyBytes') ?? 4096;

  return { accessGroups, ttl, cleanupFrequency, maxBodyBytes };
}
