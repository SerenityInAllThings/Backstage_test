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
import { DEFAULT_MAX_KEYS_PER_USER } from '@internal/plugin-api-keys-common';

/** Resolved configuration for the api-keys backend. */
export interface ApiKeysConfig {
  maxKeysPerUser: number;
  signingSecret: string;
  expiration: HumanDuration;
  accessGroups: string[];
}

/** Reads and validates the `apiKeys` config section. */
export function readApiKeysConfig(config: Config): ApiKeysConfig {
  const root = config.getOptionalConfig('apiKeys');

  const maxKeysPerUser =
    root?.getOptionalNumber('maxKeysPerUser') ?? DEFAULT_MAX_KEYS_PER_USER;

  const signingSecret = root?.getString('token.signingSecret') ?? '';
  if (!signingSecret) {
    throw new Error(
      'Missing required config: apiKeys.token.signingSecret must be set',
    );
  }

  const expiration =
    root && root.has('token.expiration')
      ? readDurationFromConfig(root, { key: 'token.expiration' })
      : { hours: 1 };

  const accessGroups = root?.getOptionalStringArray('access.groups') ?? [];

  return { maxKeysPerUser, signingSecret, expiration, accessGroups };
}
