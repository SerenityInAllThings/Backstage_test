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
  PluginTokenHandler,
  pluginTokenHandlerDecoratorServiceRef,
} from '@backstage/backend-defaults/auth';
import {
  coreServices,
  createServiceFactory,
} from '@backstage/backend-plugin-api';
import { isApiKeyToken, verifyExchangeToken } from '../token/tokenSigning';

/**
 * A `pluginTokenHandlerDecorator` service factory that teaches every plugin's
 * auth service to recognize the temporary tokens minted by the api-keys
 * exchange endpoint.
 *
 * Add it once, globally, in your backend (`backend.add(apiKeysTokenHandlerDecorator)`).
 * Because it only ever returns a `subject` (no `limitedUserToken`), an
 * exchanged token authenticates downstream as a service principal whose subject
 * is `api-key:<owner user ref>` — see {@link parseApiKeySubject}.
 *
 * @public
 */
export const apiKeysTokenHandlerDecorator = createServiceFactory({
  service: pluginTokenHandlerDecoratorServiceRef,
  deps: {
    config: coreServices.rootConfig,
    logger: coreServices.logger,
  },
  async factory({ config, logger }) {
    const secret = config.getOptionalString('apiKeys.tokenSigning.secret');
    if (!secret) {
      logger.warn(
        'apiKeys.tokenSigning.secret is not configured; exchanged API key tokens will not be accepted',
      );
    }

    return (inner: PluginTokenHandler): PluginTokenHandler => ({
      issueToken: options => inner.issueToken(options),
      async verifyToken(token: string) {
        if (!secret || !isApiKeyToken(token)) {
          return inner.verifyToken(token);
        }
        try {
          return await verifyExchangeToken(token, secret);
        } catch (error) {
          logger.warn(
            'Rejected an invalid API key exchange token',
            error as Error,
          );
          return undefined;
        }
      },
    });
  },
});
