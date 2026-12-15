import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { assertPublishApi } from './api-origin.mjs'

assertPublishApi(process.env.VITE_API_BASE_URL, process.env.RACEPACE_PUBLISH === '1')

export default defineConfig({ plugins: [react(), tailwindcss()] })
