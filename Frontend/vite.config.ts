import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// The React plugin pre-bundles the JSX runtime for the dev server. Ours would then get a second copy of
// autoTranslate that never learns the chosen language, so load it as normal source instead.
const keepJsxRuntimeUnbundled: Plugin = {
  name: 'keep-jsx-runtime-unbundled',
  config(config) {
    const deps = (config.optimizeDeps ??= {})
    deps.include = [
      ...(deps.include ?? []).filter((id) => !id.startsWith('@/i18n/jsx')),
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
    ]
  },
}

// https://vite.dev/config/
export default defineConfig({
  // Custom JSX runtime translates UI text while rendering (see src/i18n/autoTranslate.ts)
  plugins: [react({ jsxImportSource: '@/i18n/jsx' }), keepJsxRuntimeUnbundled],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
