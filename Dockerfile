FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_ENABLE_SMART_ENTRY=true
RUN test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_PUBLISHABLE_KEY" \
    && npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 \
    VOICE_WHISPER_PYTHON=/opt/voice/bin/python HF_HOME=/opt/voice-model
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates python3-venv libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/voice \
    && /opt/voice/bin/pip install --no-cache-dir faster-whisper==1.2.1 \
    && HF_HUB_DISABLE_XET=1 /opt/voice/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')" \
    && chown -R node:node /opt/voice-model
COPY --from=build --chown=node:node /app/package.json /app/serve.mjs ./
COPY --from=build --chown=node:node /app/scripts/transcribe-voice.py ./scripts/
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["npm", "start"]
