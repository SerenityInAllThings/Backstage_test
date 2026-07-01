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
import { NotAllowedError } from '@backstage/errors';
import { ApiKeyUserSummary } from '@internal/plugin-api-keys-common';
import { CatalogService } from '@backstage/plugin-catalog-node';
import express from 'express';
import Router from 'express-promise-router';
import { UsageStore } from '../database/UsageStore';
import { KeySummaryClient } from './keySummaryClient';
import { checkGroupAccess } from './access';

export interface RouterOptions {
  logger: LoggerService;
  httpAuth: HttpAuthService;
  userInfo: UserInfoService;
  catalog: CatalogService;
  auth: AuthService;
  store: UsageStore;
  keySummaryClient: KeySummaryClient;
  accessGroups: string[];
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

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
    keySummaryClient,
    accessGroups,
  } = options;

  const router = Router();
  router.use(express.json());

  async function requireAccess(req: express.Request): Promise<void> {
    const credentials = await httpAuth.credentials(req, { allow: ['user'] });
    const allowed = await checkGroupAccess({
      credentials,
      userInfo,
      catalog,
      auth,
      accessGroups,
    });
    if (!allowed) {
      throw new NotAllowedError(
        'You are not a member of a group allowed to access API key administration',
      );
    }
  }

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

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

  // Usage records ordered by date, most recent first.
  router.get('/v1/usage', async (req, res) => {
    await requireAccess(req);

    const limit = Math.min(Number(req.query.limit) || DEFAULT_LIMIT, MAX_LIMIT);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const items = await store.listOrderedByDate({ limit, offset });
    res.json({ items, limit, offset });
  });

  // Per-user summary: active key counts joined with last-usage info.
  router.get('/v1/users', async (req, res) => {
    await requireAccess(req);

    const aggregates = await store.usersAggregate();

    let summary: { userEntityRef: string; activeKeyCount: number }[] = [];
    try {
      summary = await keySummaryClient.getSummary();
    } catch (error) {
      // The page is still useful from usage data alone if the api-keys backend
      // is unreachable.
      logger.warn(
        `Could not fetch key summary from api-keys backend: ${error}`,
      );
    }

    const byUser = new Map<string, ApiKeyUserSummary>();
    for (const entry of summary) {
      byUser.set(entry.userEntityRef, {
        userEntityRef: entry.userEntityRef,
        activeKeyCount: entry.activeKeyCount,
      });
    }
    for (const aggregate of aggregates) {
      const existing = byUser.get(aggregate.userEntityRef) ?? {
        userEntityRef: aggregate.userEntityRef,
        activeKeyCount: 0,
      };
      existing.lastUsedAt = aggregate.lastUsedAt;
      existing.lastUsedEndpoint = aggregate.lastUsedEndpoint;
      byUser.set(aggregate.userEntityRef, existing);
    }

    res.json({ items: Array.from(byUser.values()) });
  });

  return router;
}
