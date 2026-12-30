import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { execSync } from 'node:child_process';

// Versão mostrada no menu: data e hora do último commit (ajuda a saber se o aparelho está atualizado).
let versao = new Date().toISOString().slice(0, 16).replace('T', ' ');
try { versao = execSync('git log -1 --format=%cd --date=format:"%d/%m/%Y %H:%M"', { encoding: 'utf8' }).trim(); } catch { /* sem git */ }

// base relativa: o mesmo build abre no navegador e, depois, dentro do Electron.
export default defineConfig({ base: './', plugins: [vue()], define: { __VERSAO__: JSON.stringify(versao) } });
