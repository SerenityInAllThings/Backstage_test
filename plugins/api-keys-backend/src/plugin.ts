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
import { DatabaseApiKeysStore } from './database';
import { createRouter } from './service/router';

/**
 * The api-keys backend plugin. Manages user-owned API keys and exchanges them
 * for short-lived authentication tokens.
 *
 * @public
 */
export const apiKeysPlugin = createBackendPlugin({
  pluginId: 'api-keys',
  register(env) {
    env.registerInit({
      deps: {
        httpRouter: coreServices.httpRouter,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        auth: coreServices.auth,
        logger: coreServices.logger,
        config: coreServices.rootConfig,
        database: coreServices.database,
        catalog: catalogServiceRef,
      },
      async init({
        httpRouter,
        httpAuth,
        userInfo,
        auth,
        logger,
        config,
        database,
        catalog,
      }) {
        const store = await DatabaseApiKeysStore.create({ database });
        httpRouter.use(
          await createRouter({
            httpAuth,
            userInfo,
            auth,
            logger,
            config,
            catalog,
            store,
          }),
        );
        // The exchange endpoint authenticates the caller via the API key in the
        // request body, so it must allow otherwise-unauthenticated requests.
        httpRouter.addAuthPolicy({
          path: '/token',
          allow: 'unauthenticated',
        });
      },
    });
  },
});
