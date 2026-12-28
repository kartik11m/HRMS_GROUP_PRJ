import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({mode}) => {
  const target = process.env.VITE_API_PROXY_TARGET || 'http://localhost:3001';
  return {
    define:process.env.DAYFLOW_SAME_ORIGIN==='true'?{'import.meta.env.VITE_API_BASE':'window.location.origin'}:{},
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          secure: false,
        }
      }
    }
  };
})
