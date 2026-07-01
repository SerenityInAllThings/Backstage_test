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
import { ApiKeyMetadata } from '@internal/plugin-api-keys-common';
import {
  ApiKeySecretRecord,
  ApiKeyStore,
  CreateApiKeyInput,
} from './ApiKeyStore';

const migrationsDir = resolvePackagePath(
  '@internal/plugin-api-keys-backend',
  'migrations',
);

const TABLE = 'api_keys';

type Row = {
  id: string;
  name: string;
  user_entity_ref: string;
  secret_hash: string;
  prefix: string;
  created_at: Date | string;
  last_used_at: Date | string | null;
  revoked_at: Date | string | null;
};

function toIso(value: Date | string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toMetadata(row: Row): ApiKeyMetadata {
  return {
    id: row.id,
    name: row.name,
    userEntityRef: row.user_entity_ref,
    prefix: row.prefix,
    createdAt: toIso(row.created_at)!,
    lastUsedAt: toIso(row.last_used_at),
    revokedAt: toIso(row.revoked_at),
  };
}

/** Knex-backed implementation of {@link ApiKeyStore}. */
export class DatabaseApiKeyStore implements ApiKeyStore {
  private constructor(private readonly db: Knex) {}

  static async create(options: {
    database: DatabaseService;
    skipMigrations?: boolean;
  }): Promise<DatabaseApiKeyStore> {
    const { database, skipMigrations } = options;
    const client = await database.getClient();
    if (!database.migrations?.skip && !skipMigrations) {
      await client.migrate.latest({ directory: migrationsDir });
    }
    return new DatabaseApiKeyStore(client);
  }

  async create(input: CreateApiKeyInput): Promise<ApiKeyMetadata> {
    const [row] = await this.db<Row>(TABLE)
      .insert({
        id: input.id,
        name: input.name,
        user_entity_ref: input.userEntityRef,
        secret_hash: input.secretHash,
        prefix: input.prefix,
        created_at: new Date(),
      })
      .returning('*');

    // Some drivers (sqlite) do not support returning('*'); read it back.
    if (row) {
      return toMetadata(row);
    }
    const inserted = await this.db<Row>(TABLE).where('id', input.id).first();
    return toMetadata(inserted!);
  }

  async listActiveForUser(userEntityRef: string): Promise<ApiKeyMetadata[]> {
    const rows = await this.db<Row>(TABLE)
      .where('user_entity_ref', userEntityRef)
      .whereNull('revoked_at')
      .orderBy('created_at', 'desc');
    return rows.map(toMetadata);
  }

  async listAllForUser(userEntityRef: string): Promise<ApiKeyMetadata[]> {
    const rows = await this.db<Row>(TABLE)
      .where('user_entity_ref', userEntityRef)
      .orderBy('created_at', 'desc');
    return rows.map(toMetadata);
  }

  async getById(id: string): Promise<ApiKeyMetadata | undefined> {
    const row = await this.db<Row>(TABLE).where('id', id).first();
    return row ? toMetadata(row) : undefined;
  }

  async countActiveForUser(userEntityRef: string): Promise<number> {
    const result = await this.db<Row>(TABLE)
      .where('user_entity_ref', userEntityRef)
      .whereNull('revoked_at')
      .count<{ count: string | number }[]>('id as count');
    const value = result[0]?.count ?? 0;
    return Number(value);
  }

  async softDelete(id: string, userEntityRef: string): Promise<boolean> {
    const updated = await this.db<Row>(TABLE)
      .where('id', id)
      .where('user_entity_ref', userEntityRef)
      .whereNull('revoked_at')
      .update({ revoked_at: new Date() });
    return updated > 0;
  }

  async findActiveByPrefix(
    prefix: string,
  ): Promise<ApiKeySecretRecord | undefined> {
    const row = await this.db<Row>(TABLE)
      .where('prefix', prefix)
      .whereNull('revoked_at')
      .first();
    if (!row) {
      return undefined;
    }
    return {
      id: row.id,
      userEntityRef: row.user_entity_ref,
      secretHash: row.secret_hash,
      revokedAt: toIso(row.revoked_at),
    };
  }

  async isActive(id: string): Promise<boolean> {
    const row = await this.db<Row>(TABLE)
      .where('id', id)
      .whereNull('revoked_at')
      .first();
    return Boolean(row);
  }

  async touchLastUsed(id: string): Promise<void> {
    await this.db<Row>(TABLE)
      .where('id', id)
      .update({ last_used_at: new Date() });
  }

  async summaryByUser(): Promise<
    { userEntityRef: string; activeKeyCount: number }[]
  > {
    const rows = await this.db<Row>(TABLE)
      .whereNull('revoked_at')
      .groupBy('user_entity_ref')
      .select('user_entity_ref')
      .count<{ user_entity_ref: string; count: string | number }[]>(
        'id as count',
      );
    return rows.map(r => ({
      userEntityRef: r.user_entity_ref,
      activeKeyCount: Number(r.count),
    }));
  }
}
