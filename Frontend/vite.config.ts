import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // Keep the SDK's relative WebAssembly URLs intact during development.
  optimizeDeps: {
    exclude: ['@photonengine/fusion-web', '@photonengine/fusion-core', '@photonengine/realtime-core'],
  },
  plugins: [react(), tailwindcss()],
})
