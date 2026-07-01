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
import { ApiKeyRecord, ApiKeySecret, ApiKeysStore } from './ApiKeysStore';

const migrationsDir = resolvePackagePath(
  '@internal/plugin-api-keys-backend',
  'migrations',
);

type ApiKeyRow = {
  id: string;
  owner: string;
  name: string;
  secret_hash: string;
  salt: string;
  created_at: Date | string;
  last_used_at: Date | string | null;
  revoked_at: Date | string | null;
};

const SAFE_COLUMNS = [
  'id',
  'owner',
  'name',
  'created_at',
  'last_used_at',
  'revoked_at',
];

/** @internal */
export class DatabaseApiKeysStore implements ApiKeysStore {
  private readonly db: Knex;

  private constructor(db: Knex) {
    this.db = db;
  }

  static async create({
    database,
    skipMigrations,
  }: {
    database: DatabaseService;
    skipMigrations?: boolean;
  }): Promise<DatabaseApiKeysStore> {
    const client = await database.getClient();

    if (!database.migrations?.skip && !skipMigrations) {
      await client.migrate.latest({
        directory: migrationsDir,
      });
    }

    return new DatabaseApiKeysStore(client);
  }

  async create(opts: {
    owner: string;
    name: string;
    keyId: string;
    secretHash: string;
    salt: string;
  }): Promise<ApiKeyRecord> {
    // Insert then read back, which is portable across all supported drivers
    // (SQLite/MySQL have inconsistent `returning` support).
    await this.db<ApiKeyRow>('api_keys').insert({
      id: opts.keyId,
      owner: opts.owner,
      name: opts.name,
      secret_hash: opts.secretHash,
      salt: opts.salt,
    });
    const inserted = await this.db<ApiKeyRow>('api_keys')
      .where({ id: opts.keyId })
      .first();
    return this.toRecord(inserted!);
  }

  async listActiveForUser(owner: string): Promise<ApiKeyRecord[]> {
    const rows = await this.db<ApiKeyRow>('api_keys')
      .where({ owner })
      .whereNull('revoked_at')
      .orderBy('created_at', 'desc')
      .select<ApiKeyRow[]>(SAFE_COLUMNS);
    return rows.map(row => this.toRecord(row));
  }

  async countActiveForUser(owner: string): Promise<number> {
    const result = await this.db<ApiKeyRow>('api_keys')
      .where({ owner })
      .whereNull('revoked_at')
      .count<{ count: string | number }>({ count: '*' })
      .first();
    return this.toInteger(result?.count);
  }

  async findByKeyId(keyId: string): Promise<ApiKeySecret | undefined> {
    const row = await this.db<ApiKeyRow>('api_keys')
      .where({ id: keyId })
      .first();
    if (!row) {
      return undefined;
    }
    return {
      ...this.toRecord(row),
      secretHash: row.secret_hash,
      salt: row.salt,
    };
  }

  async markUsed(keyId: string): Promise<void> {
    await this.db<ApiKeyRow>('api_keys')
      .where({ id: keyId })
      .update({ last_used_at: this.db.fn.now() });
  }

  async revoke(opts: { id: string; owner: string }): Promise<boolean> {
    const affected = await this.db<ApiKeyRow>('api_keys')
      .where({ id: opts.id, owner: opts.owner })
      .whereNull('revoked_at')
      .update({ revoked_at: this.db.fn.now() });
    return affected > 0;
  }

  private toRecord(row: ApiKeyRow): ApiKeyRecord {
    return {
      id: row.id,
      owner: row.owner,
      name: row.name,
      createdAt: new Date(row.created_at),
      lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : null,
      revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
    };
  }

  private toInteger(val: string | number | undefined): number {
    return typeof val === 'string' ? Number.parseInt(val, 10) : val ?? 0;
  }
}
