#!/bin/bash

# Script de inicialização do Banco de Dados com Docker e Knex

set -e

DB_CONTAINER="gaia_postgres_db"
DB_HOST="localhost"
DB_PORT="5432"
DB_USER="gaia_user"
DB_PASSWORD="gaia_password"
DB_NAME="gaia_db"

echo "1. Iniciando o container PostgreSQL com docker-compose..."
docker-compose up -d db

# Função para verificar a saúde do banco de dados
wait_for_db() {
  echo "2. Aguardando o banco de dados estar pronto..."
  for i in {1..30}; do
    # Verifica a saúde do container
    HEALTH_STATUS=$(docker inspect --format='{{.State.Health.Status}}' $DB_CONTAINER 2>/dev/null || true)
    
    if [ "$HEALTH_STATUS" == "healthy" ]; then
      echo "PostgreSQL está pronto e saudável."
      return 0
    fi
    
    echo "Aguardando ($i/30)... Status: $HEALTH_STATUS"
    sleep 2
  done
  echo "Erro: O PostgreSQL não iniciou a tempo."
  exit 1
}

wait_for_db

echo "3. Executando as migrations do Knex..."
# O Knex usa as configurações do knexfile.cjs
# Para que o Knex se conecte ao banco, precisamos do host real (localhost)
# O Knexfile já está configurado para 'localhost' e porta 5432
knex --knexfile knexfile.cjs migrate:latest

echo "4. Inicialização do banco de dados concluída com sucesso."
