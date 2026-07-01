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
  createFrontendPlugin,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import { apiKeysRoutePath, rootRouteRef } from './routes';

/**
 * Page extension. Note: no `title`/`icon` is provided, so the new frontend
 * system does not auto-generate a sidebar nav item. Visibility in the sidebar
 * is instead controlled by the access-gated {@link ApiKeysSidebarItem}.
 */
const apiKeysPage = PageBlueprint.make({
  params: {
    path: apiKeysRoutePath,
    routeRef: rootRouteRef,
    loader: () =>
      import('./components/ApiKeysPage').then(m => <m.ApiKeysPage />),
  },
});

/** @public */
export const apiKeysPlugin = createFrontendPlugin({
  pluginId: 'api-keys',
  extensions: [apiKeysPage],
  routes: {
    root: rootRouteRef,
  },
});
