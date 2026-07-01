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

// @ts-check

/**
 * @param {import('knex').Knex} knex
 */
exports.up = async function up(knex) {
  await knex.schema.createTable('api_keys', table => {
    table.uuid('id').primary().comment('Public key id, embedded in the key');
    table
      .string('owner', 255)
      .notNullable()
      .comment('Entity ref of the owning user, e.g. user:default/jane');
    table.string('name', 255).notNullable().comment('User supplied label');
    table.string('secret_hash').notNullable().comment('scrypt hash (hex)');
    table.string('salt', 64).notNullable().comment('Per-key salt (hex)');
    table.datetime('created_at').defaultTo(knex.fn.now()).notNullable();
    table.datetime('last_used_at').nullable();
    table
      .datetime('revoked_at')
      .nullable()
      .comment('Null = active; set on virtual delete (kept for history)');

    table.index(['owner'], 'api_keys_owner_idx');
    table.index(['owner', 'revoked_at'], 'api_keys_owner_active_idx');
  });
};

/**
 * @param {import('knex').Knex} knex
 */
exports.down = async function down(knex) {
  await knex.schema.dropTable('api_keys');
};
