import { defineConfig } from '@lovable.dev/vite-tanstack-config'

export default defineConfig({
  ...(process.env.VERCEL === '1' ? { nitro: { preset: 'vercel' } } : {}),
  server: {
    port: 8081,
    strictPort: false
  }
})
