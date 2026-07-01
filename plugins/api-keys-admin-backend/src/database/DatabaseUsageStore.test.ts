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

import { mockServices, TestDatabases } from '@backstage/backend-test-utils';
import { DatabaseUsageStore } from './DatabaseUsageStore';

jest.setTimeout(60_000);

const databases = TestDatabases.create();

async function makeStore() {
  const knex = await databases.init('SQLITE_3');
  return DatabaseUsageStore.create({
    database: mockServices.database({ knex }),
  });
}

const base = {
  apiKeyId: 'k1',
  userEntityRef: 'user:default/alice',
  method: 'GET',
};

describe('DatabaseUsageStore', () => {
  it('records and lists usage ordered by most recent first', async () => {
    const store = await makeStore();
    await store.record({
      ...base,
      id: '1',
      path: '/api/x',
      timestamp: new Date('2020-01-01T00:00:00Z'),
    });
    await store.record({
      ...base,
      id: '2',
      path: '/api/y',
      method: 'POST',
      body: '{"a":1}',
      timestamp: new Date('2020-01-02T00:00:00Z'),
    });

    const items = await store.listOrderedByDate({ limit: 10, offset: 0 });
    expect(items.map(i => i.id)).toEqual(['2', '1']);
    expect(items[0].body).toBe('{"a":1}');
  });

  it('aggregates per-user last usage', async () => {
    const store = await makeStore();
    await store.record({
      ...base,
      id: '1',
      path: '/api/old',
      timestamp: new Date('2020-01-01T00:00:00Z'),
    });
    await store.record({
      ...base,
      id: '2',
      path: '/api/latest',
      timestamp: new Date('2020-02-01T00:00:00Z'),
    });
    await store.record({
      ...base,
      id: '3',
      userEntityRef: 'user:default/bob',
      path: '/api/z',
      timestamp: new Date('2020-01-15T00:00:00Z'),
    });

    const aggregate = await store.usersAggregate();
    expect(aggregate).toHaveLength(2);
    const alice = aggregate.find(a => a.userEntityRef === 'user:default/alice');
    expect(alice?.lastUsedEndpoint).toBe('/api/latest');
  });

  it('deletes records older than the cutoff', async () => {
    const store = await makeStore();
    await store.record({
      ...base,
      id: 'old',
      path: '/api/old',
      timestamp: new Date('2020-01-01T00:00:00Z'),
    });
    await store.record({
      ...base,
      id: 'new',
      path: '/api/new',
      timestamp: new Date('2020-06-01T00:00:00Z'),
    });

    const deleted = await store.deleteOlderThan(
      new Date('2020-03-01T00:00:00Z'),
    );
    expect(deleted).toBe(1);

    const items = await store.listOrderedByDate({ limit: 10, offset: 0 });
    expect(items.map(i => i.id)).toEqual(['new']);
  });
});
