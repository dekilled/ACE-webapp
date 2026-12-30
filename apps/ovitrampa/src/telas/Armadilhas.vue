<script setup lang="ts">
import { TIPOS_IMOVEL } from '@ovitrampa/core';
import { diaSemana } from '../util';
import { computed, ref } from 'vue';
import type { MotivoFimInstalacao } from '@ovitrampa/core';
import {
  loja, nomeBairro, instalacaoAtual, visitasDe, agendaDe, corrigirLeitura, nomeAgenteAtual, ciclosComDados, seriesDasArmadilhas, armadilhasParaAgir, leituraDe, analiseDe, vencimentoDaPalheta, desativarArmadilha, ovitrampa,
} from '../dados/loja';
import { dataBR, hojeISO } from '../util';
import FormInstalacao from '../componentes/FormInstalacao.vue';
import MapaSvg from '../componentes/MapaSvg.vue';
import BarrasArmadilha from '../componentes/BarrasArmadilha.vue';

const props = defineProps<{ abrir?: string | null; naGaveta?: boolean }>();
const emit = defineEmits<{ coletar: [id: string]; nova: []; verNoMapa: [id: string] }>();

const modo = ref<'lista' | 'nova' | 'detalhe' | 'troca'>(props.abrir ? 'detalhe' : 'lista');
const selecionada = ref<string | null>(props.abrir ?? null);
const busca = ref('');
const mostrarInativas = ref(false);
const aviso = ref('');
// corrigir uma contagem digitada errado
const corrigindo = ref<string | null>(null), novoValor = ref(''), erroCorr = ref('');
function abrirCorrecao(leituraId: string, atual: number) { corrigindo.value = leituraId; novoValor.value = String(atual); erroCorr.value = ''; }
async function salvarCorrecao() {
  erroCorr.value = '';
  if (!/^\d+$/.test(novoValor.value.trim())) { erroCorr.value = 'Digite o número de ovos.'; return; }
  try { await corrigirLeitura(corrigindo.value!, Number(novoValor.value.trim()), nomeAgenteAtual() || 'equipe'); aviso.value = 'Contagem corrigida ✓'; corrigindo.value = null; }
  catch (e) { erroCorr.value = (e as Error).message; }
}
// ovos ciclo a ciclo (últimos 12) e alertas da armadilha aberta
const ciclosGrafico = computed(() => ciclosComDados(12));
const serieAtual = computed(() => (selecionada.value ? seriesDasArmadilhas(ciclosGrafico.value).get(selecionada.value) ?? [] : []));
const alertasAtual = computed(() => armadilhasParaAgir().find((a) => a.ovitrampaId === selecionada.value)?.alertas ?? []);

const lista = computed(() => {
  const q = busca.value.trim().toLowerCase();
  return loja.ovitrampas
    .filter((o) => (mostrarInativas.value || o.ativa))
    .map((o) => ({ o, inst: instalacaoAtual(o.id), venc: vencimentoDaPalheta(o.id) }))
    .filter(({ o, inst }) => !q || [o.codigo, nomeBairro(o.bairroId), o.quarteirao, inst?.endereco, inst?.moradorNome].some((t) => t?.toLowerCase().includes(q)))
    .sort((a, b) => a.o.codigo.localeCompare(b.o.codigo, 'pt-BR', { numeric: true }));
});

const atual = computed(() => (selecionada.value ? ovitrampa(selecionada.value) : undefined));
const instAtual = computed(() => (atual.value ? instalacaoAtual(atual.value.id) : undefined));
const historico = computed(() => (atual.value ? visitasDe(atual.value.id) : []));
const instalacoes = computed(() => loja.instalacoes.filter((i) => i.ovitrampaId === selecionada.value).sort((a, b) => b.dataInstalacao.localeCompare(a.dataInstalacao)));

const SITUACAO: Record<string, string> = { ok: 'Palheta recolhida', perdida: 'Armadilha perdida', quebrada: 'Armadilha quebrada', sem_agua: 'Armadilha seca' };
const MOTIVO: Record<string, string> = { troca: 'troca de lugar', desistencia: 'morador desistiu', viagem: 'viagem do morador', perda: 'perdida', outro: 'outro motivo' };

function abrirDetalhe(id: string) { selecionada.value = id; modo.value = 'detalhe'; aviso.value = ''; }
function pronto(id: string) { abrirDetalhe(id); aviso.value = 'Salvo! ✓'; }

const desativando = ref(false), motivoDesativar = ref<MotivoFimInstalacao>('outro');
async function desativar() {
  if (!atual.value) return;
  await desativarArmadilha(atual.value.id, hojeISO(), motivoDesativar.value);
  desativando.value = false; aviso.value = 'Armadilha desativada. O histórico continua guardado.';
}
</script>

<template>
  <section>
    <FormInstalacao v-if="modo === 'nova'" @pronto="pronto" @cancelar="modo = 'lista'" />
    <FormInstalacao v-else-if="modo === 'troca' && atual" :troca-de="atual.id" @pronto="pronto" @cancelar="modo = 'detalhe'" />

    <template v-else-if="modo === 'detalhe' && atual">
      <button v-if="!(naGaveta && abrir)" class="voltar" @click="modo = 'lista'">← Todas as armadilhas</button>
      <div class="cartao">
        <p v-if="aviso" class="ok-msg">{{ aviso }}</p>
        <h2 v-if="!naGaveta || !abrir">{{ atual.codigo }} <span v-if="!atual.ativa" class="etiqueta cinza">desativada</span></h2>
        <dl class="ficha">
          <dt>Bairro</dt><dd>{{ nomeBairro(atual.bairroId) }}</dd>
          <dt>Quarteirão</dt><dd>{{ atual.quarteirao }}</dd>
          <template v-if="instAtual">
            <dt>Endereço</dt><dd>{{ instAtual.endereco }}</dd>
            <dt>Morador</dt><dd>{{ instAtual.moradorNome }}<span v-if="instAtual.moradorTelefone"> · {{ instAtual.moradorTelefone }}</span></dd>
            <dt>Tipo de imóvel</dt><dd>{{ instAtual.tipoImovel ? TIPOS_IMOVEL[instAtual.tipoImovel].rotulo : '—' }}</dd>
            <dt>Lugar no quintal</dt><dd>{{ instAtual.pontoNoQuintal || '—' }}</dd>
            <dt>Instalada em</dt><dd>{{ dataBR(instAtual.dataInstalacao) }}</dd>
            <dt>Próxima visita</dt><dd v-if="agendaDe(atual.id)">{{ diaSemana(agendaDe(atual.id)![0].data) }} {{ dataBR(agendaDe(atual.id)![0].data) }} · {{ ({ recolher: 'recolher a palheta', por_palheta: 'pôr palheta nova', trocar: 'trocar a palheta' })[agendaDe(atual.id)![0].acao] }}</dd><dd v-else>—</dd>
          </template>
          <dt>Posição</dt><dd>{{ atual.lat.toFixed(6) }}, {{ atual.lng.toFixed(6) }}</dd>
        </dl>
        <div v-if="atual.ativa" class="acoes">
          <button class="principal" @click="emit('coletar', atual.id)">📋 Registrar coleta</button>
          <button class="secundario" @click="modo = 'troca'">🏠 Mudar de imóvel</button>
          <button v-if="naGaveta" class="secundario" @click="emit('verNoMapa', atual.id)">Ver no mapa</button>
          <button class="secundario perigo" @click="desativando = !desativando">Desativar</button>
        </div>
        <div v-if="desativando" class="alerta">
          <label>Motivo
            <select v-model="motivoDesativar"><option value="perda">Perdida</option><option value="desistencia">Morador desistiu</option><option value="outro">Outro motivo</option></select>
          </label>
          <p class="dica">A armadilha sai da lista de coleta, mas nada é apagado.</p>
          <button class="principal perigo" @click="desativar">Confirmar desativação</button>
        </div>
      </div>
      <MapaSvg v-if="loja.mapa && !naGaveta" :destaque="atual.id" altura="34vh" />

      <div class="cartao">
        <h3>Ovos por ciclo</h3>
        <p v-for="a in alertasAtual" :key="a.tipo" class="alerta-ficha" :class="'g' + a.gravidade">{{ a.texto }}</p>
        <BarrasArmadilha :ciclos="ciclosGrafico" :serie="serieAtual" />
      </div>

      <div class="cartao">
        <h3>Histórico de visitas</h3>
        <p v-if="!historico.length" class="dica">Nenhuma visita ainda.</p>
        <ul class="historico">
          <li v-for="v in historico" :key="v.id">
            <b>{{ dataBR(v.dataHora) }}</b> · {{ v.tipo === 'instalacao' ? 'Instalação' : SITUACAO[v.situacao] }} · {{ v.agente }}
            <span v-if="v.codigoPalheta" class="dica"> · palheta {{ v.codigoPalheta }}</span>
            <template v-if="v.tipo === 'coleta' && v.situacao === 'ok'">
              <template v-if="leituraDe(v.id)">
                <span class="etiqueta">{{ leituraDe(v.id)!.ovos }} ovos</span>
                <button v-if="corrigindo !== leituraDe(v.id)!.id" type="button" class="voltar corrigir" @click="abrirCorrecao(leituraDe(v.id)!.id, leituraDe(v.id)!.ovos)">corrigir</button>
                <span v-else class="corr"><input v-model="novoValor" inputmode="numeric" aria-label="Número de ovos correto" @keyup.enter="salvarCorrecao"><button type="button" class="principal" @click="salvarCorrecao">Salvar</button><button type="button" class="secundario" @click="corrigindo = null">✕</button><small v-if="erroCorr" class="erro-txt">{{ erroCorr }}</small></span>
              </template>
              <span v-else class="etiqueta amarela">aguardando contagem</span>
              <span v-if="leituraDe(v.id) && analiseDe(leituraDe(v.id)!.id)?.situacao === 'identificada'" class="dica">
                · Ae. aegypti {{ analiseDe(leituraDe(v.id)!.id)!.aegypti }}, Ae. albopictus {{ analiseDe(leituraDe(v.id)!.id)!.albopictus }}</span>
            </template>
            <span v-if="v.observacao" class="dica"> · {{ v.observacao }}</span>
          </li>
        </ul>
        <h3>Imóveis onde já ficou</h3>
        <ul class="historico">
          <li v-for="i in instalacoes" :key="i.id">{{ dataBR(i.dataInstalacao) }} até {{ i.dataFim ? dataBR(i.dataFim) : 'hoje' }} · {{ i.endereco }} ({{ i.moradorNome }})
            <span v-if="i.motivoFim" class="dica"> · saiu por {{ MOTIVO[i.motivoFim] }}</span></li>
        </ul>
      </div>
    </template>

    <template v-else>
      <div class="barra">
        <input v-model="busca" type="search" placeholder="Procurar por código, bairro, rua ou morador" aria-label="Procurar armadilha">
        <button class="principal" @click="naGaveta ? emit('nova') : (modo = 'nova')">＋ Nova armadilha</button>
      </div>
      <label class="marcar"><input v-model="mostrarInativas" type="checkbox"> Mostrar desativadas</label>
      <p v-if="!loja.ovitrampas.length" class="vazio">Nenhuma armadilha cadastrada. Toque em <b>＋ Nova armadilha</b> para começar.</p>
      <ul class="lista">
        <li v-for="{ o, inst, venc } in lista" :key="o.id">
          <button class="item" @click="abrirDetalhe(o.id)">
            <b>{{ o.codigo }}</b>
            <span>{{ nomeBairro(o.bairroId) }} · quarteirão {{ o.quarteirao }}</span>
            <span class="dica">{{ inst ? `${inst.endereco} · ${inst.moradorNome}` : 'sem instalação' }}</span>
            <span v-if="!o.ativa" class="etiqueta cinza">desativada</span>
            <span v-else-if="venc && venc < hojeISO()" class="etiqueta vermelha">palheta vencida</span>
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
