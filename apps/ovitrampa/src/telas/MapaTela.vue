<script setup lang="ts">
import { ref } from 'vue';
import { COR_SEM_DADO, FAIXAS_PADRAO, ROTULO_SEM_DADO } from '@ovitrampa/core';
import { loja, importarMapa } from '../dados/loja';
import MapaSvg from '../componentes/MapaSvg.vue';

const emit = defineEmits<{ abrir: [id: string] }>();
const entrada = ref<HTMLInputElement | null>(null);
const erro = ref(''), avisos = ref<string[]>([]), ok = ref('');
const areas = ref(true);

async function escolherArquivo(e: Event) {
  const arq = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!arq) return;
  erro.value = ''; ok.value = ''; avisos.value = [];
  try {
    const m = await importarMapa(await arq.text());
    ok.value = `Mapa importado: ${m.quarteiroes.length} quarteirões, ${m.bairros.length} bairro(s), ${m.ruas.length} ruas.`;
    avisos.value = m.avisos;
  } catch (er) { erro.value = (er as Error).message; }
}
</script>

<template>
  <section>
    <div class="barra">
      <button class="principal" @click="entrada?.click()">🗺️ {{ loja.mapa ? 'Trocar o mapa' : 'Importar o mapa (SVG)' }}</button>
      <label v-if="loja.mapa" class="marcar"><input v-model="areas" type="checkbox"> Mostrar a área de 200 m de cada armadilha</label>
      <input ref="entrada" type="file" accept=".svg,image/svg+xml" hidden @change="escolherArquivo">
    </div>
    <p class="dica">O mapa vem do <b>Editor cartográfico</b>: no editor, abra o Menu e toque em <b>SVG (para o app das ovitrampas)</b>.</p>
    <p v-if="ok" class="ok-msg">{{ ok }}</p>
    <p v-if="erro" class="erros" role="alert">{{ erro }}</p>
    <ul v-if="avisos.length" class="alerta"><li v-for="a in avisos" :key="a">{{ a }}</li></ul>
    <MapaSvg :mostrar-areas="areas" altura="68vh" @abrir="(id) => emit('abrir', id)" />
    <div v-if="loja.mapa" class="legenda">
      <b>Ovos no ciclo atual:</b>
      <span v-for="fx in FAIXAS_PADRAO" :key="fx.rotulo"><span class="bola" :style="{ background: fx.cor }" />{{ fx.rotulo }}</span>
      <span><span class="bola" :style="{ background: COR_SEM_DADO }" />{{ ROTULO_SEM_DADO }}</span>
    </div>
  </section>
</template>
