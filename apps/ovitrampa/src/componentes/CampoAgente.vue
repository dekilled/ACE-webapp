<script setup lang="ts">
/** Escolhe um agente da lista da equipe; se a lista estiver vazia, deixa digitar. */
import { computed, ref } from 'vue';
import { agentesAtivos } from '../dados/loja';

const props = defineProps<{ modelValue: string; rotulo?: string }>();
const emit = defineEmits<{ 'update:modelValue': [v: string] }>();
const lista = computed(() => agentesAtivos().map((a) => a.nome));
const outro = ref(!!props.modelValue && !lista.value.includes(props.modelValue) && lista.value.length > 0);
function escolher(v: string) { if (v === '__outro__') { outro.value = true; emit('update:modelValue', ''); } else emit('update:modelValue', v); }
</script>

<template>
  <label>{{ rotulo || 'Agente' }}
    <select v-if="lista.length && !outro" :value="modelValue" @change="escolher(($event.target as HTMLSelectElement).value)">
      <option value="" disabled>Escolha…</option>
      <option v-for="n in lista" :key="n" :value="n">{{ n }}</option>
      <option value="__outro__">Outra pessoa…</option>
    </select>
    <input v-else :value="modelValue" autocomplete="off" :placeholder="lista.length ? 'Nome' : 'Nome (cadastre a equipe em Ajustes)'" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)">
  </label>
</template>
