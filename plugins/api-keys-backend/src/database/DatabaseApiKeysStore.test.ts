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
  mockServices,
  TestDatabaseId,
  TestDatabases,
} from '@backstage/backend-test-utils';
import { randomUUID } from 'node:crypto';
import { DatabaseApiKeysStore } from './DatabaseApiKeysStore';

jest.setTimeout(60_000);

const databases = TestDatabases.create();

async function createStore(databaseId: TestDatabaseId) {
  const knex = await databases.init(databaseId);
  const database = mockServices.database({ knex, migrations: { skip: false } });
  return DatabaseApiKeysStore.create({ database });
}

const owner = 'user:default/jane';
const otherOwner = 'user:default/john';

function newKey(name: string) {
  return {
    name,
    keyId: randomUUID(),
    secretHash: 'hash',
    salt: 'salt',
  };
}

describe.each(databases.eachSupportedId())(
  'DatabaseApiKeysStore (%s)',
  databaseId => {
    let store: DatabaseApiKeysStore;

    beforeAll(async () => {
      store = await createStore(databaseId);
    });

    it('creates and lists active keys for a user', async () => {
      const created = await store.create({ owner, ...newKey('ci') });
      expect(created.name).toBe('ci');
      expect(created.revokedAt).toBeNull();

      const keys = await store.listActiveForUser(owner);
      expect(keys.map(k => k.id)).toContain(created.id);
      // The list never leaks secret material.
      expect(keys[0]).not.toHaveProperty('secretHash');
      expect(keys[0]).not.toHaveProperty('salt');
    });

    it('counts only the active keys of the given user', async () => {
      const isolatedOwner = `user:default/count-${Date.now()}`;
      expect(await store.countActiveForUser(isolatedOwner)).toBe(0);
      await store.create({ owner: isolatedOwner, ...newKey('a') });
      await store.create({ owner: isolatedOwner, ...newKey('b') });
      expect(await store.countActiveForUser(isolatedOwner)).toBe(2);
    });

    it("revokes only the owner's key and excludes it from active results", async () => {
      const isolatedOwner = `user:default/revoke-${Date.now()}`;
      const key = await store.create({
        owner: isolatedOwner,
        ...newKey('temp'),
      });

      // Someone else cannot revoke it.
      expect(await store.revoke({ id: key.id, owner: otherOwner })).toBe(false);
      expect(await store.countActiveForUser(isolatedOwner)).toBe(1);

      // The owner can, and it then disappears from active results.
      expect(await store.revoke({ id: key.id, owner: isolatedOwner })).toBe(
        true,
      );
      expect(await store.countActiveForUser(isolatedOwner)).toBe(0);
      const active = await store.listActiveForUser(isolatedOwner);
      expect(active.map(k => k.id)).not.toContain(key.id);

      // Revoking again is a no-op.
      expect(await store.revoke({ id: key.id, owner: isolatedOwner })).toBe(
        false,
      );
    });

    it('findByKeyId returns the secret material, including for revoked keys', async () => {
      const key = await store.create({
        owner,
        name: 'lookup',
        keyId: randomUUID(),
        secretHash: 'the-hash',
        salt: 'the-salt',
      });

      const found = await store.findByKeyId(key.id);
      expect(found).toMatchObject({
        id: key.id,
        owner,
        secretHash: 'the-hash',
        salt: 'the-salt',
        revokedAt: null,
      });

      await store.revoke({ id: key.id, owner });
      const afterRevoke = await store.findByKeyId(key.id);
      expect(afterRevoke?.revokedAt).not.toBeNull();
    });

    it('returns undefined for an unknown key id', async () => {
      expect(await store.findByKeyId(randomUUID())).toBeUndefined();
    });

    it('records key usage', async () => {
      const key = await store.create({ owner, ...newKey('used') });
      expect((await store.findByKeyId(key.id))?.lastUsedAt).toBeNull();
      await store.markUsed(key.id);
      expect((await store.findByKeyId(key.id))?.lastUsedAt).not.toBeNull();
    });
  },
);
