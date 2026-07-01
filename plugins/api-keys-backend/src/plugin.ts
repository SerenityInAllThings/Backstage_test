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
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import { DatabaseApiKeyStore } from './database/DatabaseApiKeyStore';
import { createRouter } from './service/router';
import { TokenIssuer } from './service/TokenIssuer';
import { readApiKeysConfig } from './service/config';

/**
 * The api-keys backend plugin.
 *
 * @public
 */
export const apiKeysPlugin = createBackendPlugin({
  pluginId: 'api-keys',
  register(env) {
    env.registerInit({
      deps: {
        logger: coreServices.logger,
        httpRouter: coreServices.httpRouter,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        auth: coreServices.auth,
        catalog: catalogServiceRef,
        database: coreServices.database,
        config: coreServices.rootConfig,
      },
      async init({
        logger,
        httpRouter,
        httpAuth,
        userInfo,
        auth,
        catalog,
        database,
        config,
      }) {
        const apiKeysConfig = readApiKeysConfig(config);
        const store = await DatabaseApiKeyStore.create({ database });
        const tokenIssuer = new TokenIssuer(
          apiKeysConfig.signingSecret,
          apiKeysConfig.expiration,
        );

        httpRouter.use(
          await createRouter({
            logger,
            httpAuth,
            userInfo,
            catalog,
            auth,
            store,
            tokenIssuer,
            maxKeysPerUser: apiKeysConfig.maxKeysPerUser,
            accessGroups: apiKeysConfig.accessGroups,
          }),
        );

        // The exchange endpoint and health check are reachable without a
        // Backstage credential; the key/secret pair is the credential.
        httpRouter.addAuthPolicy({
          path: '/v1/tokens',
          allow: 'unauthenticated',
        });
        httpRouter.addAuthPolicy({ path: '/health', allow: 'unauthenticated' });
      },
    });
  },
});
