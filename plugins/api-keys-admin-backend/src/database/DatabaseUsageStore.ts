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
  DatabaseService,
  resolvePackagePath,
} from '@backstage/backend-plugin-api';
import { Knex } from 'knex';
import { ApiKeyUsageRecord } from '@internal/plugin-api-keys-common';
import { RecordUsageInput, UsageStore, UsageUserAggregate } from './UsageStore';

const migrationsDir = resolvePackagePath(
  '@internal/plugin-api-keys-admin-backend',
  'migrations',
);

const TABLE = 'api_key_usage';

type Row = {
  id: string;
  api_key_id: string;
  user_entity_ref: string;
  path: string;
  method: string;
  body: string | null;
  timestamp: Date | string;
};

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toRecord(row: Row): ApiKeyUsageRecord {
  return {
    id: row.id,
    apiKeyId: row.api_key_id,
    userEntityRef: row.user_entity_ref,
    path: row.path,
    method: row.method,
    body: row.body ?? undefined,
    timestamp: toIso(row.timestamp),
  };
}

/** Knex-backed implementation of {@link UsageStore}. */
export class DatabaseUsageStore implements UsageStore {
  private constructor(private readonly db: Knex) {}

  static async create(options: {
    database: DatabaseService;
    skipMigrations?: boolean;
  }): Promise<DatabaseUsageStore> {
    const { database, skipMigrations } = options;
    const client = await database.getClient();
    if (!database.migrations?.skip && !skipMigrations) {
      await client.migrate.latest({ directory: migrationsDir });
    }
    return new DatabaseUsageStore(client);
  }

  async record(input: RecordUsageInput): Promise<void> {
    await this.db<Row>(TABLE).insert({
      id: input.id,
      api_key_id: input.apiKeyId,
      user_entity_ref: input.userEntityRef,
      path: input.path,
      method: input.method,
      body: input.body ?? null,
      timestamp: input.timestamp,
    });
  }

  async listOrderedByDate(options: {
    limit: number;
    offset: number;
  }): Promise<ApiKeyUsageRecord[]> {
    const rows = await this.db<Row>(TABLE)
      .orderBy('timestamp', 'desc')
      .limit(options.limit)
      .offset(options.offset);
    return rows.map(toRecord);
  }

  async usersAggregate(): Promise<UsageUserAggregate[]> {
    const users = await this.db<Row>(TABLE).distinct('user_entity_ref');

    const result: UsageUserAggregate[] = [];
    for (const { user_entity_ref: userEntityRef } of users) {
      // The most recent record for this user gives last-used time + endpoint.
      const row = await this.db<Row>(TABLE)
        .where('user_entity_ref', userEntityRef)
        .orderBy('timestamp', 'desc')
        .first();
      result.push({
        userEntityRef,
        lastUsedAt: row ? toIso(row.timestamp) : undefined,
        lastUsedEndpoint: row?.path,
      });
    }
    return result;
  }

  async deleteOlderThan(cutoff: Date): Promise<number> {
    return this.db<Row>(TABLE).where('timestamp', '<', cutoff).delete();
  }
}
