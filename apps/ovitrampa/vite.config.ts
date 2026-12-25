import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// base relativa: o mesmo build abre no navegador e, depois, dentro do Electron.
export default defineConfig({ base: './', plugins: [vue()] });
