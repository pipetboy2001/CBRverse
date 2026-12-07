import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { configDefaults } from 'vitest/config'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // app/ and backend/ are separate sub-projects with their own test runners (node --test)
    exclude: [...configDefaults.exclude, 'app/**', 'backend/**'],
  },
})
