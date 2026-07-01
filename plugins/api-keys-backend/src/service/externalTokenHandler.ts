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
  createServiceFactory,
} from '@backstage/backend-plugin-api';
import {
  createExternalTokenHandler,
  externalTokenHandlersServiceRef,
} from '@backstage/backend-defaults/auth';
import { API_KEY_TOKEN_TYPE } from '@internal/plugin-api-keys-common';
import { TokenIssuer } from './TokenIssuer';

type HandlerContext = {
  issuer: TokenIssuer;
};

/**
 * Service factory that teaches the backend's auth service to accept tokens
 * issued by the api-keys exchange endpoint. Activated by a
 * `backend.auth.externalAccess` entry of `type: api-key`.
 *
 * The signing secret is read from the handler's `options` block, falling back
 * to the top-level `apiKeys.token.signingSecret` so both the issuer and the
 * verifier share a single source of truth.
 */
export const apiKeyExternalTokenHandler = createServiceFactory({
  service: externalTokenHandlersServiceRef,
  deps: { config: coreServices.rootConfig },
  async factory({ config }) {
    return createExternalTokenHandler<HandlerContext>({
      type: API_KEY_TOKEN_TYPE,
      initialize({ options }) {
        const signingSecret =
          options.getOptionalString('signingSecret') ??
          config.getString('apiKeys.token.signingSecret');
        return { issuer: new TokenIssuer(signingSecret) };
      },
      async verifyToken(token, ctx) {
        const result = await ctx.issuer.verify(token);
        if (!result) {
          return undefined;
        }
        // Subject is the owning user's entity ref, per the agreed token model.
        return { subject: result.subject };
      },
    });
  },
});
