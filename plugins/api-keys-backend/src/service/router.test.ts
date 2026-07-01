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
  HttpAuthService,
  UserInfoService,
} from '@backstage/backend-plugin-api';
import { mockServices, TestDatabases } from '@backstage/backend-test-utils';
import { MiddlewareFactory } from '@backstage/backend-defaults/rootHttpRouter';
import { RELATION_MEMBER_OF } from '@backstage/catalog-model';
import { catalogServiceMock } from '@backstage/plugin-catalog-node/testUtils';
import type { CatalogService } from '@backstage/plugin-catalog-node';
import express from 'express';
import request from 'supertest';
import { DatabaseApiKeyStore } from '../database/DatabaseApiKeyStore';
import { TokenIssuer } from './TokenIssuer';
import { createRouter } from './router';

jest.setTimeout(60_000);

const SIGNING_SECRET = 'router-test-secret';
const databases = TestDatabases.create();

function mockHttpAuth(
  principal:
    | { type: 'user'; userEntityRef: string }
    | { type: 'service'; subject: string } = {
    type: 'user',
    userEntityRef: 'user:default/alice',
  },
): HttpAuthService {
  return {
    credentials: jest.fn().mockResolvedValue({ principal }),
    issueUserCookie: jest.fn(),
  } as unknown as HttpAuthService;
}

function mockUserInfo(ownershipEntityRefs: string[]): UserInfoService {
  return {
    getUserInfo: jest.fn().mockResolvedValue({
      userEntityRef: 'user:default/alice',
      ownershipEntityRefs,
    }),
  } as unknown as UserInfoService;
}

function errorMiddleware() {
  return MiddlewareFactory.create({
    config: mockServices.rootConfig({ data: {} }),
    logger: mockServices.logger.mock(),
  }).error();
}

async function makeApp(options?: {
  maxKeysPerUser?: number;
  accessGroups?: string[];
  ownershipEntityRefs?: string[];
  httpAuth?: HttpAuthService;
  catalog?: CatalogService;
}) {
  const knex = await databases.init('SQLITE_3');
  const store = await DatabaseApiKeyStore.create({
    database: mockServices.database({ knex }),
  });
  const tokenIssuer = new TokenIssuer(SIGNING_SECRET, { hours: 1 });
  const router = await createRouter({
    logger: mockServices.logger.mock(),
    httpAuth: options?.httpAuth ?? mockHttpAuth(),
    userInfo: mockUserInfo(
      options?.ownershipEntityRefs ?? ['user:default/alice'],
    ),
    catalog: options?.catalog ?? catalogServiceMock({ entities: [] }),
    auth: mockServices.auth(),
    store,
    tokenIssuer,
    maxKeysPerUser: options?.maxKeysPerUser ?? 3,
    accessGroups: options?.accessGroups ?? [],
  });
  const app = express().use(router).use(errorMiddleware());
  return { app, store, tokenIssuer };
}

describe('api-keys router', () => {
  it('creates with a separate apiKey and secret, lists and soft-deletes', async () => {
    const { app } = await makeApp();

    const created = await request(app).post('/v1/keys').send({ name: 'ci' });
    expect(created.status).toBe(201);
    expect(created.body.apiKey.prefix).toEqual(expect.any(String));
    expect(created.body.secret).toEqual(expect.any(String));
    // The secret is returned on its own, not combined with the prefix.
    expect(created.body.secret).not.toContain(created.body.apiKey.prefix);

    const list = await request(app).get('/v1/keys');
    expect(list.body.items).toHaveLength(1);

    const id = created.body.apiKey.id;
    await request(app).delete(`/v1/keys/${id}`).expect(204);
    const listAfter = await request(app).get('/v1/keys');
    expect(listAfter.body.items).toHaveLength(0);
  });

  it('can include revoked keys', async () => {
    const { app } = await makeApp();
    const created = await request(app).post('/v1/keys').send({ name: 'k' });
    await request(app).delete(`/v1/keys/${created.body.apiKey.id}`).expect(204);

    const active = await request(app).get('/v1/keys');
    expect(active.body.items).toHaveLength(0);

    const all = await request(app).get('/v1/keys?includeRevoked=true');
    expect(all.body.items).toHaveLength(1);
    expect(all.body.items[0].revokedAt).toEqual(expect.any(String));
  });

  it('enforces the maximum number of active keys', async () => {
    const { app } = await makeApp({ maxKeysPerUser: 2 });
    await request(app).post('/v1/keys').send({ name: 'one' }).expect(201);
    await request(app).post('/v1/keys').send({ name: 'two' }).expect(201);
    const third = await request(app).post('/v1/keys').send({ name: 'three' });
    expect(third.status).toBe(400);
  });

  it('exchanges a valid apiKey + secret for a token', async () => {
    const { app, tokenIssuer } = await makeApp();
    const created = await request(app).post('/v1/keys').send({ name: 'ci' });
    const apiKey = created.body.apiKey.prefix as string;
    const secret = created.body.secret as string;

    const exchanged = await request(app)
      .post('/v1/tokens')
      .send({ apiKey, secret });
    expect(exchanged.status).toBe(200);

    const verified = await tokenIssuer.verify(exchanged.body.token);
    expect(verified?.subject).toBe('user:default/alice');
    expect(verified?.apiKeyId).toBe(created.body.apiKey.id);
  });

  it('rejects exchange with a wrong secret', async () => {
    const { app } = await makeApp();
    const created = await request(app).post('/v1/keys').send({ name: 'ci' });
    const res = await request(app)
      .post('/v1/tokens')
      .send({ apiKey: created.body.apiKey.prefix, secret: 'wrong-secret' });
    expect(res.status).toBe(401);
  });

  it('rejects exchange missing the secret', async () => {
    const { app } = await makeApp();
    const created = await request(app).post('/v1/keys').send({ name: 'ci' });
    const res = await request(app)
      .post('/v1/tokens')
      .send({ apiKey: created.body.apiKey.prefix });
    expect(res.status).toBe(400);
  });

  it('does not exchange a revoked key', async () => {
    const { app } = await makeApp();
    const created = await request(app).post('/v1/keys').send({ name: 'ci' });
    const apiKey = created.body.apiKey.prefix as string;
    const secret = created.body.secret as string;
    await request(app).delete(`/v1/keys/${created.body.apiKey.id}`).expect(204);

    const res = await request(app).post('/v1/tokens').send({ apiKey, secret });
    expect(res.status).toBe(401);
  });

  describe('GET /v1/access', () => {
    it('is open to everyone when no groups configured', async () => {
      const { app } = await makeApp({ accessGroups: [] });
      const res = await request(app).get('/v1/access');
      expect(res.body).toEqual({ hasAccess: true });
    });

    it('allows a user in the configured groups', async () => {
      const { app } = await makeApp({
        accessGroups: ['admins'],
        ownershipEntityRefs: ['group:default/admins'],
      });
      const res = await request(app).get('/v1/access');
      expect(res.body).toEqual({ hasAccess: true });
    });

    it('denies a user outside the configured groups', async () => {
      const { app } = await makeApp({
        accessGroups: ['group:default/admins'],
        ownershipEntityRefs: ['user:default/alice'],
      });
      const res = await request(app).get('/v1/access');
      expect(res.body).toEqual({ hasAccess: false });
    });

    it('allows an exchanged token (service principal) whose user is in the group', async () => {
      const catalog = catalogServiceMock({
        entities: [
          {
            apiVersion: 'backstage.io/v1alpha1',
            kind: 'User',
            metadata: { name: 'alice', namespace: 'default' },
            spec: {},
            relations: [
              {
                type: RELATION_MEMBER_OF,
                targetRef: 'group:default/admins',
              },
            ],
          },
        ],
      });
      const { app } = await makeApp({
        accessGroups: ['group:default/admins'],
        httpAuth: mockHttpAuth({
          type: 'service',
          subject: 'user:default/alice',
        }),
        catalog,
      });
      const res = await request(app).get('/v1/access');
      expect(res.body).toEqual({ hasAccess: true });
    });
  });
});
