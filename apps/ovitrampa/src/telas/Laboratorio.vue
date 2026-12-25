<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import type { SituacaoAnalise } from '@ovitrampa/core';
import {
  loja, coletasAguardandoContagem, leiturasAguardandoIdentificacao, registrarLeitura, registrarAnalise, ovitrampa, nomeBairro,
} from '../dados/loja';
import { dataBR, hojeISO } from '../util';

const aba = ref<'contagem' | 'especie'>('contagem');
const contar = computed(() => coletasAguardandoContagem());
const identificar = computed(() => leiturasAguardandoIdentificacao());
const visita = (id: string) => loja.visitas.find((v) => v.id === id);
const desc = (visitaId: string) => {
  const v = visita(visitaId), o = v && ovitrampa(v.ovitrampaId);
  return o ? `${o.codigo} · ${nomeBairro(o.bairroId)}, quarteirão ${o.quarteirao} · coletada em ${dataBR(v!.dataHora)}` : '';
};

// contagem de ovos
const ovos = reactive<Record<string, string>>({});
const cont = reactive({ data: hojeISO(), analista: loja.config.analistaPadrao });
const erroCont = reactive<Record<string, string>>({});
const aviso = ref('');
async function salvarContagem(visitaId: string) {
  erroCont[visitaId] = '';
  const txt = (ovos[visitaId] ?? '').trim();
  if (!/^\d+$/.test(txt)) { erroCont[visitaId] = 'Digite o número de ovos (0 se não tiver nenhum).'; return; }
  try {
    await registrarLeitura(visitaId, Number(txt), cont.data, cont.analista);
    aviso.value = `Contagem salva: ${txt} ovos ✓`; delete ovos[visitaId];
  } catch (e) { erroCont[visitaId] = (e as Error).message; }
}

// identificação de espécie
const aberta = ref<string | null>(null);
const id = reactive({ situacao: 'identificada' as SituacaoAnalise, larvas: '', aegypti: '', albopictus: '', outras: '', data: hojeISO(), analista: loja.config.analistaPadrao });
const erroId = ref<string[]>([]);
const n = (s: string) => (s.trim() === '' ? undefined : Number(s));
function abrirIdentificacao(leituraId: string) {
  aberta.value = leituraId; erroId.value = [];
  if (!id.analista) id.analista = cont.analista || loja.config.analistaPadrao;
}
async function salvarIdentificacao() {
  erroId.value = [];
  try {
    await registrarAnalise(aberta.value!, {
      situacao: id.situacao, larvasExaminadas: n(id.larvas), aegypti: n(id.aegypti), albopictus: n(id.albopictus), outras: n(id.outras),
      dataIdentificacao: id.data, analista: id.analista,
    });
    aviso.value = 'Identificação salva ✓'; aberta.value = null;
    Object.assign(id, { larvas: '', aegypti: '', albopictus: '', outras: '' });
  } catch (e) { erroId.value = (e as Error).message.split('\n'); }
}
</script>

<template>
  <section>
    <div class="abas-int">
      <button :class="{ on: aba === 'contagem' }" @click="aba = 'contagem'">🥚 Contar ovos <span class="contador">{{ contar.length }}</span></button>
      <button :class="{ on: aba === 'especie' }" @click="aba = 'especie'">🔬 Identificar espécie <span class="contador">{{ identificar.length }}</span></button>
    </div>
    <p v-if="aviso" class="ok-msg">{{ aviso }}</p>

    <template v-if="aba === 'contagem'">
      <div class="cartao linha">
        <label>Data da contagem<input v-model="cont.data" type="date"></label>
        <label>Quem contou<input v-model="cont.analista" autocomplete="off"></label>
      </div>
      <p v-if="!contar.length" class="vazio">Nenhuma palheta esperando contagem. 👍</p>
      <div v-for="v in contar" :key="v.id" class="cartao contagem">
        <p><b>Palheta {{ v.codigoPalheta || 'sem código' }}</b><br><span class="dica">{{ desc(v.id) }}</span></p>
        <form class="linha" @submit.prevent="salvarContagem(v.id)">
          <label>Ovos<input v-model="ovos[v.id]" inputmode="numeric" pattern="\d*" placeholder="0" :aria-label="`Ovos da palheta ${v.codigoPalheta}`"></label>
          <button type="submit" class="principal">Salvar</button>
        </form>
        <p v-if="erroCont[v.id]" class="erros">{{ erroCont[v.id] }}</p>
      </div>
    </template>

    <template v-else>
      <p class="dica">Só aparecem palhetas com ovos. A identificação é feita pelas larvas, depois da eclosão.</p>
      <p v-if="!identificar.length" class="vazio">Nenhuma palheta esperando identificação.</p>
      <div v-for="l in identificar" :key="l.id" class="cartao">
        <p><b>{{ l.ovos }} ovos</b> · <span class="dica">{{ desc(l.visitaId) }}</span></p>
        <button v-if="aberta !== l.id" class="secundario" @click="abrirIdentificacao(l.id)">Registrar identificação</button>
        <form v-else class="form" @submit.prevent="salvarIdentificacao">
          <div class="opcoes">
            <label class="opcao" :class="{ on: id.situacao === 'identificada' }"><input v-model="id.situacao" type="radio" value="identificada"><b>Identificada</b></label>
            <label class="opcao" :class="{ on: id.situacao === 'sem_eclosao' }"><input v-model="id.situacao" type="radio" value="sem_eclosao"><b>Não eclodiu</b><span class="dica">Fica sem dado de espécie (não é zero).</span></label>
          </div>
          <template v-if="id.situacao === 'identificada'">
            <div class="linha">
              <label>Larvas examinadas<input v-model="id.larvas" inputmode="numeric"></label>
              <label><i>Ae. aegypti</i><input v-model="id.aegypti" inputmode="numeric"></label>
            </div>
            <div class="linha">
              <label><i>Ae. albopictus</i><input v-model="id.albopictus" inputmode="numeric"></label>
              <label>Outras<input v-model="id.outras" inputmode="numeric"></label>
            </div>
          </template>
          <div class="linha">
            <label>Data<input v-model="id.data" type="date"></label>
            <label>Analista<input v-model="id.analista" autocomplete="off"></label>
          </div>
          <ul v-if="erroId.length" class="erros"><li v-for="e in erroId" :key="e">{{ e }}</li></ul>
          <div class="acoes"><button type="button" class="secundario" @click="aberta = null">Cancelar</button><button type="submit" class="principal">Salvar</button></div>
        </form>
      </div>
    </template>
  </section>
</template>
