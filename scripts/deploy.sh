#!/usr/bin/env bash
set -euo pipefail

# Deploy Murmuration to an existing Fly Sprite.
# All model/search providers are reached through Sprites connectors — no raw keys on the Sprite.
# Required env:
#   SPRITE (default: murmuration)
#   PINECONE_GATEWAY_URL        from the Pinecone connector
#   OPENAI_GATEWAY_URL          from the Custom API connector for the OpenAI-compatible LLM
#   GEMINI_EMBED_GATEWAY_URL    from the Custom API connector for Gemini Embedding 2
#   DEEPGRAM_GATEWAY_URL        from the Deepgram connector
#   BOX_GATEWAY_URL             from the Box connector
#   WORKOS_CLIENT_ID            from the WorkOS dashboard
#   WORKOS_GATEWAY_URL          from the WorkOS Custom API connector
# Optional env: OPENAI_MODEL (default: deepseek/deepseek-v4.1-flash-eco)

export MSYS_NO_PATHCONV=1
SPRITE="${SPRITE:-murmuration}"
OPENAI_MODEL="${OPENAI_MODEL:-deepseek/deepseek-v4.1-flash-eco}"

: "${PINECONE_GATEWAY_URL:?Set PINECONE_GATEWAY_URL from the Sprite Pinecone connector}"
: "${OPENAI_GATEWAY_URL:?Set OPENAI_GATEWAY_URL from the Custom API connector}"
: "${GEMINI_EMBED_GATEWAY_URL:?Set GEMINI_EMBED_GATEWAY_URL from the Gemini embeddings Custom API connector}"
: "${DEEPGRAM_GATEWAY_URL:?Set DEEPGRAM_GATEWAY_URL from the Deepgram connector}"
: "${BOX_GATEWAY_URL:?Set BOX_GATEWAY_URL from the Box connector}"
: "${WORKOS_CLIENT_ID:?Set WORKOS_CLIENT_ID from the WorkOS dashboard}"
: "${WORKOS_GATEWAY_URL:?Set WORKOS_GATEWAY_URL from the WorkOS connector}"
command -v flyctl >/dev/null || { echo "flyctl is required"; exit 1; }

cd "$(dirname "$0")/.."
npm run build

flyctl sprites exec -s "$SPRITE" -- sh -c "mkdir -p /app/data/birds" >/dev/null
flyctl sprites file push -s "$SPRITE" -r -p src /app/src/
flyctl sprites file push -s "$SPRITE" -r -p dist /app/dist/
flyctl sprites file push -s "$SPRITE" -p data/birds/corpus.json /app/data/birds/corpus.json
flyctl sprites file push -s "$SPRITE" -p data/birds/species.json /app/data/birds/species.json

flyctl sprites services register -s "$SPRITE" http \
  --port 8080 \
  --cwd /app \
  --restart always \
  -e PORT=8080 \
  -e NODE_ENV=production \
  -e DATA_DIR=/app/data \
  -e SPRITE_NAME="$SPRITE" \
  -e PINECONE_INDEX=murmuration \
  -e PINECONE_NAMESPACE=yard \
  -e PINECONE_GATEWAY_URL="$PINECONE_GATEWAY_URL" \
  -e OPENAI_GATEWAY_URL="$OPENAI_GATEWAY_URL" \
  -e OPENAI_MODEL="$OPENAI_MODEL" \
  -e GEMINI_EMBED_GATEWAY_URL="$GEMINI_EMBED_GATEWAY_URL" \
  -e DEEPGRAM_GATEWAY_URL="$DEEPGRAM_GATEWAY_URL" \
  -e VOICE_SPRITE_URL="${VOICE_SPRITE_URL:-}" \
  -e BOX_GATEWAY_URL="$BOX_GATEWAY_URL" \
  -e WORKOS_CLIENT_ID="$WORKOS_CLIENT_ID" \
  -e WORKOS_GATEWAY_URL="$WORKOS_GATEWAY_URL" \
  -e PUBLIC_URL="https://${SPRITE}.sprites.app" \
  -- /usr/local/share/mise/shims/node --import tsx src/server/index.ts

flyctl sprites config update "$SPRITE" --url-auth public --no-auto-idle
flyctl sprites url -s "$SPRITE"
