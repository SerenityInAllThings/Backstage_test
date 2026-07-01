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
  AuthService,
  HttpAuthService,
  LoggerService,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import {
  AuthenticationError,
  InputError,
  NotFoundError,
} from '@backstage/errors';
import { CatalogService } from '@backstage/plugin-catalog-node';
import express from 'express';
import Router from 'express-promise-router';
import { randomUUID } from 'node:crypto';
import { ApiKeyStore } from '../database/ApiKeyStore';
import { TokenIssuer } from './TokenIssuer';
import { checkGroupAccess } from './access';
import { generateKeyMaterial, hashSecret, verifySecret } from './secrets';

export interface RouterOptions {
  logger: LoggerService;
  httpAuth: HttpAuthService;
  userInfo: UserInfoService;
  catalog: CatalogService;
  auth: AuthService;
  store: ApiKeyStore;
  tokenIssuer: TokenIssuer;
  maxKeysPerUser: number;
  accessGroups: string[];
}

export async function createRouter(
  options: RouterOptions,
): Promise<express.Router> {
  const {
    logger,
    httpAuth,
    userInfo,
    catalog,
    auth,
    store,
    tokenIssuer,
    maxKeysPerUser,
    accessGroups,
  } = options;

  const router = Router();
  // Keep request bodies small; exchange and create payloads are tiny.
  router.use(express.json({ limit: '16kb' }));

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Whether the caller may see the API keys UI page. Accepts both signed-in
  // users and exchanged api-key tokens (service principals).
  router.get('/v1/access', async (req, res) => {
    const credentials = await httpAuth.credentials(req, {
      allow: ['user', 'service'],
    });
    const hasAccess = await checkGroupAccess({
      credentials,
      userInfo,
      catalog,
      auth,
      accessGroups,
    });
    res.json({ hasAccess });
  });

  // List the caller's keys. Pass ?includeRevoked=true to also include revoked
  // keys (for history).
  router.get('/v1/keys', async (req, res) => {
    const credentials = await httpAuth.credentials(req, { allow: ['user'] });
    const userEntityRef = credentials.principal.userEntityRef;
    const includeRevoked = String(req.query.includeRevoked) === 'true';
    const items = includeRevoked
      ? await store.listAllForUser(userEntityRef)
      : await store.listActiveForUser(userEntityRef);
    res.json({ items });
  });

  // Create a new key. The secret is returned exactly once, separately from the
  // public api key (the prefix).
  router.post('/v1/keys', async (req, res) => {
    const credentials = await httpAuth.credentials(req, { allow: ['user'] });
    const userEntityRef = credentials.principal.userEntityRef;

    const name = req.body?.name;
    if (typeof name !== 'string' || name.trim().length === 0) {
      throw new InputError('A non-empty "name" is required');
    }

    const activeCount = await store.countActiveForUser(userEntityRef);
    if (activeCount >= maxKeysPerUser) {
      throw new InputError(
        `Maximum of ${maxKeysPerUser} active API keys reached; revoke one first`,
      );
    }

    const { prefix, secret } = generateKeyMaterial();
    const apiKey = await store.create({
      id: randomUUID(),
      name: name.trim(),
      userEntityRef,
      prefix,
      secretHash: await hashSecret(secret),
    });

    logger.info(`Created API key ${apiKey.id} for ${userEntityRef}`);
    // `apiKey.prefix` is the public identifier; `secret` is the secret half.
    res.status(201).json({ apiKey, secret });
  });

  // Soft-revoke a key the caller owns.
  router.delete('/v1/keys/:id', async (req, res) => {
    const credentials = await httpAuth.credentials(req, { allow: ['user'] });
    const userEntityRef = credentials.principal.userEntityRef;

    const removed = await store.softDelete(req.params.id, userEntityRef);
    if (!removed) {
      throw new NotFoundError(
        `No active API key '${req.params.id}' owned by the caller`,
      );
    }
    logger.info(`Revoked API key ${req.params.id} for ${userEntityRef}`);
    res.status(204).end();
  });

  // Exchange a long-lived api key + secret pair for a short-lived token.
  // This route is unauthenticated; the api key/secret IS the credential.
  router.post('/v1/tokens', async (req, res) => {
    const apiKey = req.body?.apiKey;
    const secret = req.body?.secret;
    if (
      typeof apiKey !== 'string' ||
      apiKey.length === 0 ||
      typeof secret !== 'string' ||
      secret.length === 0
    ) {
      throw new InputError('Both "apiKey" and "secret" are required');
    }

    const record = await store.findActiveByPrefix(apiKey);
    const valid = record
      ? await verifySecret(secret, record.secretHash)
      : false;

    if (!record || !valid) {
      throw new AuthenticationError('Invalid or revoked API key');
    }

    const { token, expiresAt } = await tokenIssuer.issue({
      userEntityRef: record.userEntityRef,
      apiKeyId: record.id,
    });
    await store.touchLastUsed(record.id);

    res.json({ token, expiresAt: expiresAt.toISOString() });
  });

  // Internal: per-user active key counts, consumed by the admin plugin.
  router.get('/v1/keys/summary', async (req, res) => {
    await httpAuth.credentials(req, { allow: ['service'] });
    const items = await store.summaryByUser();
    res.json({ items });
  });

  return router;
}
