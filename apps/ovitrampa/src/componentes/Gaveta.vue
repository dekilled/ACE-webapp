<script setup lang="ts">
/** Painel que sobe de baixo (celular) ou abre na lateral (computador), por cima do mapa. */
import { onMounted, ref } from 'vue';
defineProps<{ titulo: string; baixa?: boolean }>();
const emit = defineEmits<{ fechar: [] }>();
// O toque que abriu a gaveta gera um "clique fantasma" logo depois; se ele cair na gaveta recém-aberta,
// fecharia o painel ou apertaria um botão. Por isso a gaveta só aceita toques depois de um instante.
const entrando = ref(true);
onMounted(() => setTimeout(() => (entrando.value = false), 400));
</script>
<template>
  <section class="gaveta" :class="{ baixa, entrando }" role="dialog" :aria-label="titulo">
    <button class="alca" aria-label="Fechar painel" @click="emit('fechar')"><span /></button>
    <div class="gaveta-topo"><h2>{{ titulo }}</h2><button class="x" aria-label="Fechar" @click="emit('fechar')">✕</button></div>
    <div class="gaveta-corpo"><slot /></div>
  </section>
</template>
<style scoped>
.gaveta.entrando{pointer-events:none}
</style>
