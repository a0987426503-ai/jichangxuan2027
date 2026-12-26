import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://jichangxuan2027.click',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  security: {
    checkOrigin: true,
  },
});
