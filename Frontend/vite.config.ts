import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  // Custom JSX runtime translates UI text while rendering (see src/i18n/autoTranslate.ts)
  plugins: [react({ jsxImportSource: '@/i18n/jsx' })],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
