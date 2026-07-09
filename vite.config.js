import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined
          }

          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/')) {
            return 'react-vendor'
          }

          if (id.includes('/@chakra-ui/') || id.includes('/@emotion/')) {
            return 'ui-vendor'
          }

          return 'vendor'
        },
      },
    },
  },
  plugins: [react()],
})
