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
import { randomUUID } from 'node:crypto';
import { DatabaseUsageStore } from './database/DatabaseUsageStore';
import { createRouter } from './service/router';
import { readAdminConfig } from './service/config';
import { KeySummaryClient } from './service/keySummaryClient';
import { UsageCleaner } from './service/UsageCleaner';
import { usageHub } from './service/usageHub';

/**
 * The api-keys admin backend plugin.
 *
 * @public
 */
export const apiKeysAdminPlugin = createBackendPlugin({
  pluginId: 'api-keys-admin',
  register(env) {
    env.registerInit({
      deps: {
        logger: coreServices.logger,
        httpRouter: coreServices.httpRouter,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        catalog: catalogServiceRef,
        database: coreServices.database,
        scheduler: coreServices.scheduler,
        auth: coreServices.auth,
        discovery: coreServices.discovery,
        config: coreServices.rootConfig,
      },
      async init({
        logger,
        httpRouter,
        httpAuth,
        userInfo,
        catalog,
        database,
        scheduler,
        auth,
        discovery,
        config,
      }) {
        const adminConfig = readAdminConfig(config);
        const store = await DatabaseUsageStore.create({ database });

        // Persist usage events emitted by the global middleware.
        usageHub.subscribe(usage => {
          store
            .record({ id: randomUUID(), ...usage })
            .catch(error =>
              logger.warn(`Failed to persist API key usage: ${error}`),
            );
        });

        const keySummaryClient = new KeySummaryClient(discovery, auth);

        httpRouter.use(
          await createRouter({
            logger,
            httpAuth,
            userInfo,
            catalog,
            auth,
            store,
            keySummaryClient,
            accessGroups: adminConfig.accessGroups,
          }),
        );
        httpRouter.addAuthPolicy({ path: '/health', allow: 'unauthenticated' });

        const cleaner = new UsageCleaner(
          scheduler,
          logger,
          store,
          adminConfig.ttl,
          adminConfig.cleanupFrequency,
        );
        await cleaner.schedule();
      },
    });
  },
});
