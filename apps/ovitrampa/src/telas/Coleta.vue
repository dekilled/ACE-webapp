<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type { SituacaoVisita } from '@ovitrampa/core';
import {
  loja, nomeBairro, instalacaoAtual, coletasNoCiclo, cicloAtual, vencimentoDaPalheta, registrarColeta, coletaRapida, ovitrampa, nomeAgenteAtual,
} from '../dados/loja';
import { agoraISO, dataBR, deCampoDataHora, hojeISO, paraCampoDataHora } from '../util';
import LeitorQR from '../componentes/LeitorQR.vue';
import CampoAgente from '../componentes/CampoAgente.vue';

const props = defineProps<{ abrir?: string | null; rapido?: boolean }>();
const ciclo = computed(() => cicloAtual());
const selecionada = ref<string | null>(null);
const aviso = ref(''), erroLista = ref('');

const lista = computed(() => loja.ovitrampas.filter((o) => o.ativa && instalacaoAtual(o.id)).map((o) => {
  const feitas = coletasNoCiclo(o.id, ciclo.value), venc = vencimentoDaPalheta(o.id);
  return { o, feitas: feitas.length, venc, atrasada: !!venc && venc < hojeISO(), inst: instalacaoAtual(o.id)! };
}).sort((a, b) => Number(a.feitas > 0) - Number(b.feitas > 0) || (a.venc ?? '').localeCompare(b.venc ?? '') || a.o.codigo.localeCompare(b.o.codigo, 'pt-BR', { numeric: true })));
const faltam = computed(() => lista.value.filter((x) => !x.feitas).length);

// ---- coleta rápida: um toque + ler o QR ----
const lendo = ref<{ id: string; paraForm?: boolean } | null>(null);
async function aoLer(codigo: string) {
  const alvo = lendo.value; lendo.value = null;
  if (!alvo) return;
  if (alvo.paraForm) { f.codigoPalheta = codigo; return; }
  erroLista.value = ''; aviso.value = '';
  try { await coletaRapida(alvo.id, codigo); aviso.value = `${ovitrampa(alvo.id)?.codigo}: palheta ${codigo} recolhida ✓`; }
  catch (e) { erroLista.value = (e as Error).message; }
}

// ---- formulário completo (situações diferentes, correções) ----
const f = reactive({ dataHora: paraCampoDataHora(agoraISO()), agente: nomeAgenteAtual(), situacao: 'ok' as SituacaoVisita, codigoPalheta: '', observacao: '' });
const erro = ref('');
const OPCOES: { v: SituacaoVisita; t: string; d: string }[] = [
  { v: 'ok', t: '✅ Palheta recolhida', d: 'Vai para a contagem.' },
  { v: 'sem_agua', t: '💧 Estava seca', d: 'Conta como sem dado.' },
  { v: 'quebrada', t: '🔨 Quebrada', d: 'Conta como sem dado.' },
  { v: 'perdida', t: '❓ Perdida', d: 'Conta como sem dado.' },
];
function abrir(id: string) {
  selecionada.value = id; erro.value = ''; aviso.value = ''; erroLista.value = '';
  Object.assign(f, { dataHora: paraCampoDataHora(agoraISO()), agente: nomeAgenteAtual(), situacao: 'ok', codigoPalheta: '', observacao: '' });
}
function iniciar(id?: string | null) {
  if (!id) return;
  if (props.rapido) lendo.value = { id }; else abrir(id);
}
iniciar(props.abrir);
watch(() => props.abrir, (v) => iniciar(v));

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
    <LeitorQR v-if="lendo" :dica="lendo.paraForm ? undefined : `${ovitrampa(lendo.id)?.codigo} · aponte para o QR da palheta recolhida. A coleta é salva na hora.`"
              @lido="aoLer" @fechar="lendo = null" />

    <form v-if="selecionada && ovitrampa(selecionada)" class="cartao form" @submit.prevent="salvar">
      <h2>Coleta · {{ ovitrampa(selecionada)!.codigo }}</h2>
      <p class="dica">{{ nomeBairro(ovitrampa(selecionada)!.bairroId) }}, quarteirão {{ ovitrampa(selecionada)!.quarteirao }} · {{ instalacaoAtual(selecionada)?.endereco }} ({{ instalacaoAtual(selecionada)?.moradorNome }})</p>
      <div class="opcoes">
        <label v-for="op in OPCOES" :key="op.v" class="opcao" :class="{ on: f.situacao === op.v }">
          <input v-model="f.situacao" type="radio" name="situacao" :value="op.v"><b>{{ op.t }}</b><span class="dica">{{ op.d }}</span>
        </label>
      </div>
      <div v-if="f.situacao === 'ok'" class="linha">
        <label>Código da palheta<input v-model="f.codigoPalheta" autocomplete="off"></label>
        <button type="button" class="secundario" @click="lendo = { id: selecionada!, paraForm: true }">📷 Ler QR</button>
      </div>
      <div class="linha">
        <label>Data e hora<input v-model="f.dataHora" type="datetime-local"></label>
        <CampoAgente v-model="f.agente" />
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
      <p v-if="erroLista" class="erros" role="alert">{{ erroLista }}</p>
      <div class="cartao resumo-ciclo">
        <b>Ciclo de {{ dataBR(ciclo.inicio) }} a {{ dataBR(ciclo.fim) }}</b>
        <span>{{ faltam ? `Faltam ${faltam} de ${lista.length}` : lista.length ? 'Todas coletadas neste ciclo 🎉' : '' }}</span>
      </div>
      <p v-if="lista.length" class="dica">Toque em <b>✅ Recolhida</b> e aponte a câmera para o QR da palheta: a coleta é salva na hora. Para palheta seca, quebrada ou perdida, toque no nome da armadilha.</p>
      <p v-if="!lista.length" class="vazio">Nenhuma armadilha instalada. Cadastre em <b>Armadilhas</b>.</p>
      <ul class="lista">
        <li v-for="x in lista" :key="x.o.id" class="item-col">
          <button class="item" @click="abrir(x.o.id)">
            <b>{{ x.o.codigo }}</b>
            <span>{{ nomeBairro(x.o.bairroId) }} · quart. {{ x.o.quarteirao }}</span>
            <span class="dica">{{ x.inst.endereco }}</span>
            <span v-if="x.feitas" class="etiqueta verde">coletada ✓</span>
            <span v-else-if="x.atrasada" class="etiqueta vermelha">venceu {{ dataBR(x.venc) }}</span>
            <span v-else-if="x.venc" class="etiqueta">até {{ dataBR(x.venc) }}</span>
          </button>
          <button v-if="!x.feitas" class="rapido" :aria-label="`Palheta de ${x.o.codigo} recolhida: ler o QR`" @click="lendo = { id: x.o.id }"><span>✅</span>Recolhida</button>
        </li>
      </ul>
    </template>
  </section>
</template>
