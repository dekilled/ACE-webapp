<script setup lang="ts">
import { computed, ref } from 'vue';
import { diasEntre, TIPOS_IMOVEL, type PassoAgenda } from '@ovitrampa/core';
import { loja, agendaDe, instalacaoAtual, visitasDe, nomeBairro } from '../dados/loja';
import { dataBR, diaSemana, hojeISO } from '../util';

/** Próximas visitas de cada armadilha: para organizar a semana e dizer ao morador o dia certo. */
const emit = defineEmits<{ abrir: [id: string] }>();
const filtro = ref<'semana' | 'todas'>('semana');
const hoje = hojeISO();

const ACAO: Record<PassoAgenda['acao'], string> = { recolher: 'Recolher palheta', por_palheta: 'Pôr palheta nova', trocar: 'Trocar a palheta' };
const situacao = (d: string) => {
  const n = diasEntre(hoje, d);
  return n < 0 ? { t: `atrasada ${-n} dia${n === -1 ? '' : 's'}`, c: 'vermelha' } : n === 0 ? { t: 'hoje', c: 'amarela' } : n === 1 ? { t: 'amanhã', c: 'azul' } : { t: `em ${n} dias`, c: 'cinza' };
};

const linhas = computed(() => loja.ovitrampas
  .filter((o) => o.ativa)
  .map((o) => {
    const ag = agendaDe(o.id), inst = instalacaoAtual(o.id);
    // no mesmo dia, a coleta vale como a mais recente (a instalação fica registrada às 8h)
    const ultima = [...visitasDe(o.id)].sort((a, b) => b.dataHora.slice(0, 10).localeCompare(a.dataHora.slice(0, 10)) || (a.tipo === 'coleta' ? -1 : 1))[0];
    return { o, ag, inst, ultima };
  })
  .filter((l) => l.ag && (filtro.value === 'todas' || diasEntre(hoje, l.ag[0].data) <= 7))
  .sort((a, b) => a.ag![0].data.localeCompare(b.ag![0].data) || a.o.codigo.localeCompare(b.o.codigo, 'pt-BR', { numeric: true })));

const totalAtivas = computed(() => loja.ovitrampas.filter((o) => o.ativa && instalacaoAtual(o.id)).length);
</script>

<template>
  <section class="tela">
    <p class="dica">A próxima visita de cada armadilha, pelo ciclo e pelo prazo da palheta ({{ loja.config.prazoPalhetaDias }} dias). Use para combinar o dia com o morador.
      Toque numa linha para abrir a ficha e ver o histórico.</p>
    <div class="seg" role="radiogroup" aria-label="Quais visitas mostrar">
      <button role="radio" :aria-checked="filtro === 'semana'" :class="{ on: filtro === 'semana' }" @click="filtro = 'semana'">Próximos 7 dias</button>
      <button role="radio" :aria-checked="filtro === 'todas'" :class="{ on: filtro === 'todas' }" @click="filtro = 'todas'">Todas ({{ totalAtivas }})</button>
    </div>
    <p v-if="!linhas.length" class="dica">{{ totalAtivas ? 'Nenhuma visita nos próximos 7 dias.' : 'Nenhuma armadilha instalada ainda.' }}</p>
    <div v-else class="rolagem"><table class="tabela agenda">
      <thead><tr><th>Armadilha</th><th>Próxima visita</th><th>Depois</th><th>Última</th></tr></thead>
      <tbody>
        <tr v-for="l in linhas" :key="l.o.id" @click="emit('abrir', l.o.id)">
          <td><b>{{ l.o.codigo }}</b><small>{{ l.inst?.endereco || nomeBairro(l.o.bairroId) }}</small>
            <small v-if="l.inst">{{ l.inst.moradorNome }}<template v-if="l.inst.tipoImovel && l.inst.tipoImovel !== 'residencia'"> · {{ TIPOS_IMOVEL[l.inst.tipoImovel].rotulo }}</template></small></td>
          <td><b>{{ diaSemana(l.ag![0].data) }} {{ dataBR(l.ag![0].data).slice(0, 5) }}</b><small>{{ ACAO[l.ag![0].acao] }}</small>
            <span class="etiqueta" :class="situacao(l.ag![0].data).c">{{ situacao(l.ag![0].data).t }}</span></td>
          <td>{{ diaSemana(l.ag![1].data) }} {{ dataBR(l.ag![1].data).slice(0, 5) }}<small>{{ ACAO[l.ag![1].acao] }}</small></td>
          <td><template v-if="l.ultima">{{ dataBR(l.ultima.dataHora).slice(0, 5) }}<small>{{ l.ultima.tipo === 'coleta' ? 'coleta' : 'instalação' }}</small></template><template v-else>—</template></td>
        </tr>
      </tbody>
    </table></div>
  </section>
</template>

<style scoped>
.agenda td{vertical-align:top}
.agenda td small{display:block;color:var(--mudo);font-size:11.5px;line-height:1.3}
.agenda tbody tr{cursor:pointer}
.agenda .etiqueta{display:inline-block;margin:3px 0 0;font-size:10.5px}
</style>
