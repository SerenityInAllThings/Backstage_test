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
  ApiBlueprint,
  PageBlueprint,
  createFrontendPlugin,
  discoveryApiRef,
  fetchApiRef,
} from '@backstage/frontend-plugin-api';
import VpnKeyIcon from '@material-ui/icons/VpnKey';
import { apiKeysApiRef, ApiKeysClient } from './api';
import { rootRouteRef } from './routes';

const apiKeysApi = ApiBlueprint.make({
  params: defineParams =>
    defineParams({
      api: apiKeysApiRef,
      deps: {
        discoveryApi: discoveryApiRef,
        fetchApi: fetchApiRef,
      },
      factory: ({ discoveryApi, fetchApi }) =>
        new ApiKeysClient({ discoveryApi, fetchApi }),
    }),
});

const apiKeysPage = PageBlueprint.make({
  params: {
    path: '/api-keys',
    routeRef: rootRouteRef,
    title: 'API Keys',
    icon: <VpnKeyIcon fontSize="inherit" />,
    loader: () =>
      import('./components/ApiKeysPage/ApiKeysPage').then(m => (
        <m.ApiKeysPage />
      )),
  },
});

/**
 * Frontend plugin that lets users manage their personal API keys.
 *
 * @public
 */
export default createFrontendPlugin({
  pluginId: 'api-keys',
  info: { packageJson: () => import('../package.json') },
  routes: {
    root: rootRouteRef,
  },
  extensions: [apiKeysApi, apiKeysPage],
});
