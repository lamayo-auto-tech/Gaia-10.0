// Update with your config settings.
/**
 * @type { Object.<string, import("knex").Knex.Config> }
 */
const config = {
  development: {
    client: 'pg',
    connection: {
      host: 'localhost', // Será resolvido pelo docker-compose para 'db'
      port: 5432,
      user: 'gaia_user',
      password: 'gaia_password',
      database: 'gaia_db'
    },
    migrations: {
      directory: './db/migrations'
    },
    seeds: {
      directory: './db/seeds'
    }
  },

  // Configuração para Vercel/Produção usando DATABASE_URL
  production: {
    client: 'pg',
    connection: process.env.DATABASE_URL, // Usa a variável de ambiente DATABASE_URL
    pool: {
      min: 2,
      max: 10
    },
    migrations: {
      directory: './db/migrations'
    },
    seeds: {
      directory: './db/seeds'
    }
  }
};

module.exports = config;
