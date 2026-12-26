<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { loja } from './dados/loja';
import Inicio from './telas/Inicio.vue';
import Armadilhas from './telas/Armadilhas.vue';
import Coleta from './telas/Coleta.vue';
import Laboratorio from './telas/Laboratorio.vue';
import MapaTela from './telas/MapaTela.vue';
import Ajustes from './telas/Ajustes.vue';

const ABAS = [
  { id: 'inicio', ic: '📊', t: 'Resumo' },
  { id: 'armadilhas', ic: '🪤', t: 'Armadilhas' },
  { id: 'coleta', ic: '📋', t: 'Coleta' },
  { id: 'laboratorio', ic: '🔬', t: 'Laboratório' },
  { id: 'mapa', ic: '🗺️', t: 'Mapa' },
  { id: 'ajustes', ic: '⚙️', t: 'Ajustes' },
] as const;
type Aba = (typeof ABAS)[number]['id'];

const lerHash = (): Aba => (ABAS.find((a) => location.hash === '#' + a.id)?.id ?? 'inicio');
const aba = ref<Aba>(lerHash());
const abrirId = ref<string | null>(null);
const rapido = ref(false);
const chave = ref(0); // força a tela a recomeçar quando muda de aba pelo atalho

function ir(a: string, id: string | null = null, coletaRapida = false) {
  abrirId.value = id; rapido.value = coletaRapida; aba.value = a as Aba; chave.value++;
  if (location.hash !== '#' + a) history.pushState(null, '', '#' + a);
  window.scrollTo({ top: 0 });
}
const aoVoltar = () => { aba.value = lerHash(); abrirId.value = null; chave.value++; };
onMounted(() => addEventListener('popstate', aoVoltar));
onBeforeUnmount(() => removeEventListener('popstate', aoVoltar));
</script>

<template>
  <header class="topo">
    <h1>Ovitrampas <small>Botumirim</small></h1>
    <nav class="abas" aria-label="Telas">
      <button v-for="a in ABAS" :key="a.id" :class="{ on: aba === a.id }" :aria-current="aba === a.id ? 'page' : undefined" @click="ir(a.id)">
        <span aria-hidden="true">{{ a.ic }}</span>{{ a.t }}
      </button>
    </nav>
  </header>
  <main class="conteudo">
    <p v-if="loja.erroCarregar" class="erros">Não foi possível abrir os dados do aparelho: {{ loja.erroCarregar }}</p>
    <p v-else-if="!loja.pronto" class="vazio">Carregando…</p>
    <template v-else>
      <Inicio v-if="aba === 'inicio'" :key="chave" @ir="(a) => ir(a)" />
      <Armadilhas v-else-if="aba === 'armadilhas'" :key="chave" :abrir="abrirId" @coletar="(id) => ir('coleta', id)" />
      <Coleta v-else-if="aba === 'coleta'" :key="chave" :abrir="abrirId" :rapido="rapido" />
      <Laboratorio v-else-if="aba === 'laboratorio'" :key="chave" />
      <MapaTela v-else-if="aba === 'mapa'" :key="chave" @abrir="(id) => ir('armadilhas', id)" @coletar="(id) => ir('coleta', id, true)" />
      <Ajustes v-else :key="chave" />
    </template>
  </main>
</template>
