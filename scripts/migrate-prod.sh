#!/bin/bash

# Script de inicialização para ambiente de produção (Vercel)
# Roda apenas as migrations, pois o banco de dados é externo

set -e

echo "Executando as migrations do Knex no ambiente de produção..."

# O Knex usará a variável de ambiente DATABASE_URL
knex --knexfile knexfile.cjs migrate:latest --env production

echo "Migrations concluídas com sucesso."
