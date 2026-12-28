#!/usr/bin/env bash
set -euo pipefail

# Deploy Murmuration to an existing Fly Sprite.
# Required: SPRITE, GOOGLE_AI_API_KEY, PINECONE_GATEWAY_URL
# Optional: GEMINI_MODEL (default gemini-3.5-flash), PINECONE_INDEX, PINECONE_NAMESPACE

export MSYS_NO_PATHCONV=1
SPRITE="${SPRITE:-murmuration}"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.5-flash}"
PINECONE_INDEX="${PINECONE_INDEX:-murmuration}"
PINECONE_NAMESPACE="${PINECONE_NAMESPACE:-personal}"

: "${GOOGLE_AI_API_KEY:?Set GOOGLE_AI_API_KEY}"
: "${PINECONE_GATEWAY_URL:?Set PINECONE_GATEWAY_URL from the Sprite Pinecone connector}"
command -v flyctl >/dev/null || { echo "flyctl is required"; exit 1; }

cd "$(dirname "$0")/.."
npm run build

flyctl sprites file push -s "$SPRITE" -r -p \
  src dist package.json package-lock.json tsconfig.json /app/

flyctl sprites api "/v1/sprites/$SPRITE/exec" -X POST \
  -H 'Content-Type: application/json' \
  -d '{"command":"sudo chown -R sprite:sprite /app && cd /app && npm ci --no-audit --no-fund"}' \
  >/tmp/murmuration-npm-ci.log

flyctl sprites services register -s "$SPRITE" http \
  --port 8080 \
  --cwd /app \
  --restart always \
  -e PORT=8080 \
  -e NODE_ENV=production \
  -e DATA_DIR=/app/data \
  -e SPRITE_NAME="$SPRITE" \
  -e PINECONE_INDEX="$PINECONE_INDEX" \
  -e PINECONE_NAMESPACE="$PINECONE_NAMESPACE" \
  -e PINECONE_GATEWAY_URL="$PINECONE_GATEWAY_URL" \
  -e GEMINI_MODEL="$GEMINI_MODEL" \
  -e GOOGLE_AI_API_KEY="$GOOGLE_AI_API_KEY" \
  -- /usr/local/share/mise/shims/node --import tsx src/server/index.ts

flyctl sprites config update "$SPRITE" --url-auth public --no-auto-idle
flyctl sprites url -s "$SPRITE"