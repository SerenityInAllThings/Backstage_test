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

import express from 'express';
import request from 'supertest';
import {
  mockCredentials,
  mockErrorHandler,
  mockServices,
} from '@backstage/backend-test-utils';
import { BackstageCredentials } from '@backstage/backend-plugin-api';
import { catalogServiceMock } from '@backstage/plugin-catalog-node/testUtils';
import { createRouter } from './router';
import { ApiKeyRecord, ApiKeySecret, ApiKeysStore } from '../database';

class InMemoryApiKeysStore implements ApiKeysStore {
  private readonly rows = new Map<string, ApiKeySecret>();

  async create(opts: {
    owner: string;
    name: string;
    keyId: string;
    secretHash: string;
    salt: string;
  }): Promise<ApiKeyRecord> {
    const row: ApiKeySecret = {
      id: opts.keyId,
      owner: opts.owner,
      name: opts.name,
      createdAt: new Date(),
      lastUsedAt: null,
      revokedAt: null,
      secretHash: opts.secretHash,
      salt: opts.salt,
    };
    this.rows.set(opts.keyId, row);
    return strip(row);
  }

  async listActiveForUser(owner: string): Promise<ApiKeyRecord[]> {
    return [...this.rows.values()]
      .filter(r => r.owner === owner && r.revokedAt === null)
      .map(strip);
  }

  async countActiveForUser(owner: string): Promise<number> {
    return (await this.listActiveForUser(owner)).length;
  }

  async findByKeyId(keyId: string): Promise<ApiKeySecret | undefined> {
    return this.rows.get(keyId);
  }

  async markUsed(keyId: string): Promise<void> {
    const row = this.rows.get(keyId);
    if (row) row.lastUsedAt = new Date();
  }

  async revoke(opts: { id: string; owner: string }): Promise<boolean> {
    const row = this.rows.get(opts.id);
    if (row && row.owner === opts.owner && row.revokedAt === null) {
      row.revokedAt = new Date();
      return true;
    }
    return false;
  }
}

function strip(row: ApiKeySecret): ApiKeyRecord {
  const { secretHash, salt, ...rest } = row;
  return rest;
}

const SECRET = 'test-signing-secret-which-is-long-enough';

async function buildApp(options?: {
  config?: Record<string, unknown>;
  credentials?: BackstageCredentials;
  ownershipEntityRefs?: string[];
  catalog?: ReturnType<typeof catalogServiceMock>;
}) {
  const store = new InMemoryApiKeysStore();
  const router = await createRouter({
    logger: mockServices.logger.mock(),
    config: mockServices.rootConfig({
      data: {
        apiKeys: { tokenSigning: { secret: SECRET }, ...options?.config },
      },
    }),
    httpAuth: mockServices.httpAuth({
      defaultCredentials: options?.credentials ?? mockCredentials.user(),
    }),
    userInfo: mockServices.userInfo(
      options?.ownershipEntityRefs
        ? { ownershipEntityRefs: options.ownershipEntityRefs }
        : undefined,
    ),
    auth: mockServices.auth(),
    catalog: options?.catalog ?? catalogServiceMock(),
    store,
  });
  const app = express().use(router).use(mockErrorHandler());
  return { app, store };
}

describe('createRouter', () => {
  describe('key lifecycle', () => {
    it('creates a key and returns the key id and secret as separate fields', async () => {
      const { app } = await buildApp();
      const res = await request(app).post('/keys').send({ name: 'ci' });

      expect(res.status).toBe(201);
      expect(res.body.name).toBe('ci');
      expect(res.body.keyId).toBe(res.body.id);
      expect(typeof res.body.secret).toBe('string');

      const list = await request(app).get('/keys');
      expect(list.body.items).toHaveLength(1);
      // The stored/listed representation never contains the secret.
      expect(list.body.items[0]).not.toHaveProperty('secret');
      expect(list.body.items[0]).not.toHaveProperty('secretHash');
    });

    it('rejects an empty name', async () => {
      const { app } = await buildApp();
      const res = await request(app).post('/keys').send({ name: '   ' });
      expect(res.status).toBe(400);
    });

    it('enforces the maximum number of active keys with a clear message', async () => {
      const { app } = await buildApp();
      for (let i = 0; i < 3; i++) {
        const ok = await request(app)
          .post('/keys')
          .send({ name: `k${i}` });
        expect(ok.status).toBe(201);
      }
      const fourth = await request(app).post('/keys').send({ name: 'k4' });
      expect(fourth.status).toBe(409);
      expect(fourth.body.error.message).toMatch(/maximum of 3 active API keys/);
    });

    it('frees a slot when a key is revoked', async () => {
      const { app } = await buildApp({ config: { maxKeysPerUser: 1 } });
      const created = await request(app).post('/keys').send({ name: 'a' });
      const id = created.body.id;

      expect(
        (await request(app).post('/keys').send({ name: 'b' })).status,
      ).toBe(409);

      const revoke = await request(app).post(`/keys/${id}/revoke`);
      expect(revoke.status).toBe(204);

      expect(
        (await request(app).post('/keys').send({ name: 'b' })).status,
      ).toBe(201);
    });

    it('returns 404 when revoking an unknown key', async () => {
      const { app } = await buildApp();
      const res = await request(app).post('/keys/does-not-exist/revoke');
      expect(res.status).toBe(404);
    });
  });

  describe('POST /token', () => {
    it('exchanges a valid key id and secret for a token', async () => {
      const { app } = await buildApp();
      const created = await request(app).post('/keys').send({ name: 'ci' });

      const res = await request(app)
        .post('/token')
        .send({ keyId: created.body.keyId, secret: created.body.secret });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe('string');
      expect(typeof res.body.expiresAt).toBe('string');
    });

    it('rejects a revoked key', async () => {
      const { app } = await buildApp();
      const created = await request(app).post('/keys').send({ name: 'ci' });
      await request(app).post(`/keys/${created.body.id}/revoke`);

      const res = await request(app)
        .post('/token')
        .send({ keyId: created.body.keyId, secret: created.body.secret });
      expect(res.status).toBe(401);
    });

    it('rejects a wrong secret', async () => {
      const { app } = await buildApp();
      const created = await request(app).post('/keys').send({ name: 'ci' });

      const res = await request(app)
        .post('/token')
        .send({ keyId: created.body.keyId, secret: 'wrong' });
      expect(res.status).toBe(401);
    });

    it('rejects a malformed request', async () => {
      const { app } = await buildApp();
      const res = await request(app).post('/token').send({ keyId: 'only-id' });
      expect(res.status).toBe(401);
    });

    it('is unavailable when no signing secret is configured', async () => {
      const store = new InMemoryApiKeysStore();
      const router = await createRouter({
        logger: mockServices.logger.mock(),
        config: mockServices.rootConfig({ data: {} }),
        httpAuth: mockServices.httpAuth({
          defaultCredentials: mockCredentials.user(),
        }),
        userInfo: mockServices.userInfo(),
        auth: mockServices.auth(),
        catalog: catalogServiceMock(),
        store,
      });
      const app = express().use(router).use(mockErrorHandler());
      const res = await request(app)
        .post('/token')
        .send({ keyId: 'a', secret: 'b' });
      expect(res.status).toBe(503);
    });
  });

  describe('GET /access', () => {
    it('allows everyone when no groups are configured', async () => {
      const { app } = await buildApp();
      const res = await request(app).get('/access');
      expect(res.body).toEqual({ allowed: true });
    });

    it('denies users outside the configured groups', async () => {
      const { app } = await buildApp({
        config: { allowedGroups: ['group:default/platform'] },
        ownershipEntityRefs: ['user:default/mock', 'group:default/other'],
      });
      const res = await request(app).get('/access');
      expect(res.body).toEqual({ allowed: false });
    });

    it('allows users inside the configured groups', async () => {
      const { app } = await buildApp({
        config: { allowedGroups: ['group:default/platform'] },
        ownershipEntityRefs: ['user:default/mock', 'group:default/platform'],
      });
      const res = await request(app).get('/access');
      expect(res.body).toEqual({ allowed: true });
    });

    it('resolves the group of an API key (service) caller from the catalog', async () => {
      const catalog = catalogServiceMock({
        entities: [
          {
            apiVersion: 'backstage.io/v1alpha1',
            kind: 'User',
            metadata: { name: 'jane', namespace: 'default' },
            spec: {},
            relations: [
              { type: 'memberOf', targetRef: 'group:default/platform' },
            ],
          },
        ],
      });
      const { app } = await buildApp({
        config: { allowedGroups: ['group:default/platform'] },
        credentials: mockCredentials.service('api-key:user:default/jane'),
        catalog,
      });
      const res = await request(app).get('/access');
      expect(res.body).toEqual({ allowed: true });
    });
  });
});
