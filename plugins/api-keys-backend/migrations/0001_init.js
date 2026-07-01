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
    table.uuid('id').primary().notNullable().comment('Unique key id');
    table.string('name').notNullable().comment('User chosen name');
    table
      .string('user_entity_ref')
      .notNullable()
      .comment('Owning user entity ref');
    table.string('secret_hash').notNullable().comment('Salted secret hash');
    table
      .string('prefix')
      .notNullable()
      .unique()
      .comment('Public lookup prefix');
    table
      .dateTime('created_at')
      .defaultTo(knex.fn.now())
      .notNullable()
      .comment('Creation time');
    table.dateTime('last_used_at').nullable().comment('Last exchange time');
    table
      .dateTime('revoked_at')
      .nullable()
      .comment('Soft-delete marker; null means active');

    table.index(['user_entity_ref'], 'api_keys_user_idx');
    table.index(['user_entity_ref', 'revoked_at'], 'api_keys_user_active_idx');
  });
};

/**
 * @param {import('knex').Knex} knex
 */
exports.down = async function down(knex) {
  await knex.schema.dropTable('api_keys');
};
