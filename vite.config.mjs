import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(async ({ mode, command }) => {
  const env = loadEnv(mode, process.cwd())
  const plugins = [react(), tailwindcss()]
  if (command === 'serve' && !env.VITE_SUPABASE_URL && !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
    const { localServer } = await import('./local/server.mjs')
    plugins.push({
      name: 'tyttam-local',
      configureServer: localServer,
      configurePreviewServer: localServer,
    })
  }
  return {
    plugins,
    optimizeDeps: { exclude: ['@jsquash/webp'] },
    server: {
      watch: { ignored: ['**/.tyttam/**', '**/tmp/**'] },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tyttam/**', '**/tmp/**'] },
    },
  }
})
