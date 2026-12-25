<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { SituacaoVisita } from '@ovitrampa/core';
import { loja, nomeBairro, instalacaoAtual, coletasNoCiclo, cicloAtual, vencimentoDaPalheta, registrarColeta, ovitrampa } from '../dados/loja';
import { agoraISO, dataBR, deCampoDataHora, hojeISO, paraCampoDataHora } from '../util';

const props = defineProps<{ abrir?: string | null }>();
const ciclo = computed(() => cicloAtual());
const selecionada = ref<string | null>(props.abrir ?? null);
watch(() => props.abrir, (v) => { if (v) selecionada.value = v; });
const aviso = ref('');

const lista = computed(() => loja.ovitrampas.filter((o) => o.ativa && instalacaoAtual(o.id)).map((o) => {
  const feitas = coletasNoCiclo(o.id, ciclo.value), venc = vencimentoDaPalheta(o.id);
  return { o, feitas: feitas.length, venc, atrasada: !!venc && venc < hojeISO(), inst: instalacaoAtual(o.id)! };
}).sort((a, b) => Number(a.feitas > 0) - Number(b.feitas > 0) || (a.venc ?? '').localeCompare(b.venc ?? '') || a.o.codigo.localeCompare(b.o.codigo, 'pt-BR', { numeric: true })));
const faltam = computed(() => lista.value.filter((x) => !x.feitas).length);

const f = reactive({ dataHora: paraCampoDataHora(agoraISO()), agente: loja.config.agentePadrao, situacao: 'ok' as SituacaoVisita, codigoPalheta: '', observacao: '' });
const erro = ref('');
const OPCOES: { v: SituacaoVisita; t: string; d: string }[] = [
  { v: 'ok', t: '✅ Palheta recolhida', d: 'Armadilha em ordem; a palheta vai para a contagem.' },
  { v: 'sem_agua', t: '💧 Estava seca', d: 'Sem água: conta como sem dado.' },
  { v: 'quebrada', t: '🔨 Quebrada', d: 'Conta como sem dado.' },
  { v: 'perdida', t: '❓ Perdida', d: 'Não encontrada: conta como sem dado.' },
];

function abrir(id: string) {
  selecionada.value = id; erro.value = ''; aviso.value = '';
  Object.assign(f, { dataHora: paraCampoDataHora(agoraISO()), agente: loja.config.agentePadrao, situacao: 'ok', codigoPalheta: '', observacao: '' });
}
if (props.abrir) abrir(props.abrir);

async function salvar() {
  erro.value = '';
  try {
    const ov = ovitrampa(selecionada.value!)!;
    await registrarColeta({ ovitrampaId: ov.id, dataHora: deCampoDataHora(f.dataHora), agente: f.agente, situacao: f.situacao, codigoPalheta: f.codigoPalheta, observacao: f.observacao });
    aviso.value = `Coleta de ${ov.codigo} salva ✓`; selecionada.value = null;
  } catch (e) { erro.value = (e as Error).message; }
}
</script>

<template>
  <section>
    <form v-if="selecionada && ovitrampa(selecionada)" class="cartao form" @submit.prevent="salvar">
      <h2>Coleta · {{ ovitrampa(selecionada)!.codigo }}</h2>
      <p class="dica">{{ nomeBairro(ovitrampa(selecionada)!.bairroId) }}, quarteirão {{ ovitrampa(selecionada)!.quarteirao }} · {{ instalacaoAtual(selecionada)?.endereco }} ({{ instalacaoAtual(selecionada)?.moradorNome }})</p>
      <fieldset>
        <legend>Como estava a armadilha?</legend>
        <div class="opcoes">
          <label v-for="op in OPCOES" :key="op.v" class="opcao" :class="{ on: f.situacao === op.v }">
            <input v-model="f.situacao" type="radio" name="situacao" :value="op.v"><b>{{ op.t }}</b><span class="dica">{{ op.d }}</span>
          </label>
        </div>
      </fieldset>
      <label v-if="f.situacao === 'ok'">Código da palheta recolhida<input v-model="f.codigoPalheta" autocomplete="off" required></label>
      <div class="linha">
        <label>Data e hora<input v-model="f.dataHora" type="datetime-local"></label>
        <label>Agente<input v-model="f.agente" autocomplete="off"></label>
      </div>
      <label>Observação (opcional)<input v-model="f.observacao" autocomplete="off" placeholder="Ex.: troquei a água, morador ausente"></label>
      <p v-if="erro" class="erros" role="alert">{{ erro }}</p>
      <div class="acoes">
        <button type="button" class="secundario" @click="selecionada = null">Cancelar</button>
        <button type="submit" class="principal">Salvar coleta</button>
      </div>
    </form>

    <template v-else>
      <p v-if="aviso" class="ok-msg">{{ aviso }}</p>
      <div class="cartao resumo-ciclo">
        <b>Ciclo de {{ dataBR(ciclo.inicio) }} a {{ dataBR(ciclo.fim) }}</b>
        <span>{{ faltam ? `Faltam ${faltam} de ${lista.length} armadilhas` : lista.length ? 'Todas as armadilhas já foram coletadas neste ciclo 🎉' : '' }}</span>
      </div>
      <p v-if="!lista.length" class="vazio">Nenhuma armadilha instalada. Cadastre em <b>Armadilhas</b>.</p>
      <ul class="lista">
        <li v-for="x in lista" :key="x.o.id">
          <button class="item" @click="abrir(x.o.id)">
            <b>{{ x.o.codigo }}</b>
            <span>{{ nomeBairro(x.o.bairroId) }} · quarteirão {{ x.o.quarteirao }}</span>
            <span class="dica">{{ x.inst.endereco }}</span>
            <span v-if="x.feitas" class="etiqueta verde">coletada ✓</span>
            <span v-else-if="x.atrasada" class="etiqueta vermelha">palheta venceu {{ dataBR(x.venc) }}</span>
            <span v-else-if="x.venc" class="etiqueta">recolher até {{ dataBR(x.venc) }}</span>
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
