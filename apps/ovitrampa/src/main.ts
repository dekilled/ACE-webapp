import { createApp } from 'vue';
import App from './App.vue';
import './estilo.css';
import { carregar } from './dados/loja';

void carregar();
createApp(App).mount('#app');
