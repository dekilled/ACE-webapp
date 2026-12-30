<script setup lang="ts">
/** Mini-gráfico de linha (sparkline): buracos onde não há valor; o último ponto com a cor da faixa. */
import { computed } from 'vue';
import { corDe, COR_SEM_DADO } from '@ovitrampa/core';
const props = withDefaults(defineProps<{ valores: (number | null)[]; largura?: number; altura?: number }>(), { largura: 72, altura: 22 });
const max = computed(() => Math.max(1, ...props.valores.filter((v): v is number => v !== null)));
const x = (i: number) => 2 + (props.valores.length <= 1 ? (props.largura - 4) / 2 : (i * (props.largura - 4)) / (props.valores.length - 1));
const y = (v: number) => props.altura - 3 - (v / max.value) * (props.altura - 6);
const d = computed(() => { let s = '', aberto = false; props.valores.forEach((v, i) => { if (v === null) { aberto = false; return; } s += `${aberto ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; aberto = true; }); return s; });
const ultimo = computed(() => { for (let i = props.valores.length - 1; i >= 0; i--) if (props.valores[i] !== null) return { i, v: props.valores[i]! }; return null; });
</script>
<template>
  <svg :width="largura" :height="altura" :viewBox="`0 0 ${largura} ${altura}`" aria-hidden="true" class="mini">
    <line x1="2" :x2="largura - 2" :y1="altura - 3" :y2="altura - 3" stroke="#334155" />
    <path :d="d" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-linejoin="round" />
    <circle v-if="ultimo" :cx="x(ultimo.i)" :cy="y(ultimo.v)" r="2.8" :fill="corDe(ultimo.v) ?? COR_SEM_DADO" />
  </svg>
</template>
<style scoped>.mini{display:block}</style>
