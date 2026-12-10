import { defineConfig } from 'vite'

// GitHub Pages のサブパス（/trpg-map-maker/）でも動くよう相対パスで出力
export default defineConfig({
  base: './',
})
