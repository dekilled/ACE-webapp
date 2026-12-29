<script setup lang="ts">
/** Painel que sobe de baixo (celular) ou abre na lateral (computador), por cima do mapa. */
defineProps<{ titulo: string; baixa?: boolean }>();
const emit = defineEmits<{ fechar: [] }>();
</script>
<template>
  <section class="gaveta" :class="{ baixa }" role="dialog" :aria-label="titulo">
    <button class="alca" aria-label="Fechar painel" @click="emit('fechar')"><span /></button>
    <div class="gaveta-topo"><h2>{{ titulo }}</h2><button class="x" aria-label="Fechar" @click="emit('fechar')">✕</button></div>
    <div class="gaveta-corpo"><slot /></div>
  </section>
</template>
