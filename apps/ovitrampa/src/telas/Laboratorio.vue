<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue';
import type { SituacaoAnalise } from '@ovitrampa/core';
import {
  loja, coletasAguardandoContagem, leiturasAguardandoIdentificacao, registrarLeitura, registrarAnalise, ovitrampa, nomeBairro, coletaPorPalheta, nomeAgenteAtual,
} from '../dados/loja';
import { dataBR, hojeISO } from '../util';
import LeitorQR from '../componentes/LeitorQR.vue';
import CampoAgente from '../componentes/CampoAgente.vue';

const aba = ref<'contagem' | 'especie'>('contagem');
const contar = computed(() => coletasAguardandoContagem());
const identificar = computed(() => leiturasAguardandoIdentificacao());
const visita = (id: string) => loja.visitas.find((v) => v.id === id);
const desc = (visitaId: string) => {
  const v = visita(visitaId), o = v && ovitrampa(v.ovitrampaId);
  return o ? `${o.codigo} · ${nomeBairro(o.bairroId)}, quart. ${o.quarteirao} · coletada ${dataBR(v!.dataHora)}` : '';
};
const aviso = ref(''), erroGeral = ref('');

// ---------- contagem de ovos ----------
const ovos = reactive<Record<string, string>>({});
const cont = reactive({ data: hojeISO(), analista: loja.config.analistaPadrao || nomeAgenteAtual() });
const erroCont = reactive<Record<string, string>>({});
const destaque = ref<string | null>(null);
const lendo = ref(false);

async function focar(visitaId?: string) {
  await nextTick();
  const alvo = visitaId ? document.getElementById('ovos-' + visitaId) : document.querySelector<HTMLInputElement>('.contagem input');
  if (alvo) { alvo.scrollIntoView({ behavior: 'smooth', block: 'center' }); (alvo as HTMLInputElement).focus(); }
}
function aoLer(codigo: string) {
  lendo.value = false; erroGeral.value = '';
  const v = coletaPorPalheta(codigo);
  if (!v) { erroGeral.value = `Nenhuma palheta com o código ${codigo} está esperando contagem. Confira se a coleta foi registrada.`; return; }
  destaque.value = v.id; void focar(v.id);
}
async function salvarContagem(visitaId: string) {
  erroCont[visitaId] = '';
  const txt = (ovos[visitaId] ?? '').trim();
  if (!/^\d+$/.test(txt)) { erroCont[visitaId] = 'Digite o número de ovos (0 se não tiver nenhum).'; return; }
  try {
    await registrarLeitura(visitaId, Number(txt), cont.data, cont.analista);
    aviso.value = `${desc(visitaId).split(' · ')[0]}: ${txt} ovos ✓`; delete ovos[visitaId]; destaque.value = null;
    void focar(); // já vai para a próxima palheta
  } catch (e) { erroCont[visitaId] = (e as Error).message; }
}

// ---------- identificação de espécie (uma linha por palheta) ----------
const esp = reactive<Record<string, { aegypti: string; albopictus: string; outras: string; larvas: string }>>({});
const linha = (id: string) => (esp[id] ??= { aegypti: '', albopictus: '', outras: '', larvas: '' });
const erroEsp = reactive<Record<string, string>>({});
const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
async function salvarEspecie(leituraId: string, situacao: SituacaoAnalise) {
  erroEsp[leituraId] = '';
  const l = linha(leituraId);
  try {
    if (situacao === 'identificada') {
      const a = num(l.aegypti) ?? 0, b = num(l.albopictus) ?? 0, o = num(l.outras) ?? 0;
      await registrarAnalise(leituraId, { situacao, aegypti: a, albopictus: b, outras: o, larvasExaminadas: num(l.larvas) ?? a + b + o, dataIdentificacao: cont.data, analista: cont.analista });
    } else await registrarAnalise(leituraId, { situacao, dataIdentificacao: cont.data, analista: cont.analista });
    aviso.value = 'Identificação salva ✓'; delete esp[leituraId];
  } catch (e) { erroEsp[leituraId] = (e as Error).message.split('\n').join(' '); }
}
</script>

<template>
  <section>
    <LeitorQR v-if="lendo" dica="Aponte para o QR da palheta: o app acha de qual armadilha ela é." @lido="aoLer" @fechar="lendo = false" />
    <div class="abas-int">
      <button :class="{ on: aba === 'contagem' }" @click="aba = 'contagem'">🥚 Contar ovos <span class="contador">{{ contar.length }}</span></button>
      <button :class="{ on: aba === 'especie' }" @click="aba = 'especie'">🔬 Espécie <span class="contador">{{ identificar.length }}</span></button>
    </div>
    <div class="cartao linha">
      <label>Data<input v-model="cont.data" type="date"></label>
      <CampoAgente v-model="cont.analista" rotulo="Quem está contando" />
    </div>
    <p v-if="aviso" class="ok-msg">{{ aviso }}</p>
    <p v-if="erroGeral" class="erros" role="alert">{{ erroGeral }}</p>

    <template v-if="aba === 'contagem'">
      <button v-if="contar.length" class="principal" style="width:100%;margin-bottom:12px" @click="lendo = true">📷 Ler o QR da palheta</button>
      <p v-if="contar.length" class="dica">Ou digite direto na palheta da lista. Depois de digitar os ovos, aperte <b>Enter</b> (ou "Ir" no teclado) e o app pula para a próxima.</p>
      <p v-if="!contar.length" class="vazio">Nenhuma palheta esperando contagem. 👍</p>
      <div v-for="v in contar" :key="v.id" class="cartao contagem" :class="{ destaque: destaque === v.id }">
        <form class="linha" @submit.prevent="salvarContagem(v.id)">
          <p style="flex:2;min-width:180px;margin:0"><b>Palheta {{ v.codigoPalheta || 'sem código' }}</b><br><span class="dica">{{ desc(v.id) }}</span></p>
          <label style="flex:0 0 120px">Ovos<input :id="'ovos-' + v.id" v-model="ovos[v.id]" inputmode="numeric" enterkeyhint="next" pattern="\d*" placeholder="0" :aria-label="`Ovos da palheta ${v.codigoPalheta}`"></label>
          <button type="submit" class="principal">Salvar</button>
        </form>
        <p v-if="erroCont[v.id]" class="erros">{{ erroCont[v.id] }}</p>
      </div>
    </template>

    <template v-else>
      <p class="dica">Só aparecem palhetas com ovos. Preencha as larvas de cada espécie; o total examinado é a soma, se você não mudar.</p>
      <p v-if="!identificar.length" class="vazio">Nenhuma palheta esperando identificação.</p>
      <div v-for="l in identificar" :key="l.id" class="cartao">
        <p style="margin:0 0 8px"><b>{{ l.ovos }} ovos</b> · <span class="dica">{{ desc(l.visitaId) }}</span></p>
        <form class="linha" @submit.prevent="salvarEspecie(l.id, 'identificada')">
          <label><i>Ae. aegypti</i><input v-model="linha(l.id).aegypti" inputmode="numeric" placeholder="0"></label>
          <label><i>Ae. albopictus</i><input v-model="linha(l.id).albopictus" inputmode="numeric" placeholder="0"></label>
          <label>Outras<input v-model="linha(l.id).outras" inputmode="numeric" placeholder="0"></label>
          <label>Total examinado<input v-model="linha(l.id).larvas" inputmode="numeric" :placeholder="String((num(linha(l.id).aegypti) ?? 0) + (num(linha(l.id).albopictus) ?? 0) + (num(linha(l.id).outras) ?? 0))"></label>
          <div class="acoes" style="flex-basis:100%">
            <button type="button" class="secundario" title="Os ovos não eclodiram: fica sem dado de espécie (não é zero)" @click="salvarEspecie(l.id, 'sem_eclosao')">Não eclodiu</button>
            <button type="submit" class="principal">Salvar</button>
          </div>
        </form>
        <p v-if="erroEsp[l.id]" class="erros">{{ erroEsp[l.id] }}</p>
      </div>
    </template>
  </section>
</template>
