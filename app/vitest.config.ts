import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@/assets': resolve(__dirname, 'assets'),
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
  },
})
