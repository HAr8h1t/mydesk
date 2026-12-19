import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const relaxCspInDev = {
  name: 'relax-csp-in-dev',
  apply: 'serve',
  transformIndexHtml: html => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\s*/i, ''),
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    relaxCspInDev,
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  }
})