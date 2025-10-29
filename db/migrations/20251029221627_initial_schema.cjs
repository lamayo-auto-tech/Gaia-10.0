// Habilitar a extensão pgcrypto para gen_random_uuid()
const PG_CRYPTO = 'CREATE EXTENSION IF NOT EXISTS "pgcrypto";';

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function(knex) {
  return knex.raw(PG_CRYPTO).then(() => 
    knex.schema
      .createTable('users', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.string('email').unique().notNullable();
        table.string('password').notNullable(); // Armazenará o hash bcrypt
        table.text('api_keys').comment('Chaves de API criptografadas com AES-256'); // Usar TEXT para o resultado da criptografia
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.timestamp('updated_at').defaultTo(knex.fn.now());
      })
      .createTable('campanhas', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE').notNullable();
        table.string('titulo').notNullable();
        table.string('publico');
        table.decimal('orcamento', 10, 2).notNullable().defaultTo(0.00);
        table.timestamp('data_disparo');
        table.string('status').notNullable().defaultTo('draft'); // draft, active, completed
        table.jsonb('relatorio').comment('Relatório da campanha em formato JSON').defaultTo(knex.raw('\'{}\'::jsonb'));
        table.timestamp('created_at').defaultTo(knex.fn.now());
        table.timestamp('updated_at').defaultTo(knex.fn.now());
      })
      .createTable('logs', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
        table.string('action').notNullable();
        table.timestamp('timestamp').defaultTo(knex.fn.now());
        table.string('ip');
        table.uuid('user_id').references('id').inTable('users').onDelete('SET NULL').nullable();
      })
  );
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function(knex) {
  return knex.schema
    .dropTableIfExists('logs')
    .dropTableIfExists('campanhas')
    .dropTableIfExists('users');
};
