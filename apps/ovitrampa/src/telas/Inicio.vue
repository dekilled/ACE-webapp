<script setup lang="ts">
import { computed, ref } from 'vue';
import { corDe, variacao, COR_SEM_DADO, FAIXAS_PADRAO, ROTULO_SEM_DADO, resumirEspecies, TIPOS_IMOVEL, type TipoImovel, type TipoAlerta } from '@ovitrampa/core';
import GraficoIndices from '../componentes/GraficoIndices.vue';
import { armadilhasParaAgir, ciclosComDados, serieDeIndices, ovitrampa, nomeBairro as nomeDoBairro, loja, cicloAtual, cicloPorIndice, indicesDoCiclo, coletasAguardandoContagem, vencimentoDaPalheta, instalacaoAtual, amostrasDoCiclo, coletasNoCiclo, leiturasAguardandoIdentificacao, agenteAtual } from '../dados/loja';
import { dataBR, fmtNum, hojeISO } from '../util';

const emit = defineEmits<{ ir: [aba: string]; ver: [id: string] }>();

// ---- Onde agir ----
const alertas = computed(() => armadilhasParaAgir());
const verTodos = ref(false);
const ICONE: Record<TipoAlerta, string> = { muitos_ovos: '🔴', subiu: '📈', persistente: '🔁', sem_dado_repetido: '⚠️' };
const TITULO_ALERTA: Record<TipoAlerta, string> = { muitos_ovos: 'Muitos ovos', subiu: 'Subiu', persistente: 'Foco persistente', sem_dado_repetido: 'Ponto com problema' };

// ---- Histórico ----
const periodo = ref<'6m' | '1a' | 'tudo'>('6m');
const filtroBairro = ref(''), filtroTipo = ref<TipoImovel | ''>('');
const todosCiclos = computed(() => ciclosComDados());
const ciclosPeriodo = computed(() => {
  if (periodo.value === 'tudo') return todosCiclos.value;
  const dias = periodo.value === '6m' ? 182 : 365, corte = new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);
  return todosCiclos.value.filter((c) => c.fim >= corte);
});
const bairrosHist = computed(() => [...new Set(loja.ovitrampas.map((o) => nomeDoBairro(o.bairroId)).filter(Boolean))].sort());
const serie = computed(() => serieDeIndices(ciclosPeriodo.value, filtroBairro.value || filtroTipo.value
  ? (a) => (!filtroBairro.value || a.bairro === filtroBairro.value) && (!filtroTipo.value || a.tipoImovel === filtroTipo.value) : undefined));
const ciclosComExame = computed(() => serie.value.filter((s) => s.ind.examinadas > 0).length);
const indice = ref(cicloAtual().indice);
const ciclo = computed(() => cicloPorIndice(indice.value));
const anterior = computed(() => cicloPorIndice(indice.value - 1));
const ind = computed(() => indicesDoCiclo(ciclo.value));
const indAnt = computed(() => indicesDoCiclo(anterior.value).geral);
const ehAtual = computed(() => indice.value === cicloAtual().indice);

const vencidas = computed(() => loja.ovitrampas.filter((o) => o.ativa && instalacaoAtual(o.id) && (vencimentoDaPalheta(o.id) ?? '9') < hojeISO()).length);
const aContar = computed(() => coletasAguardandoContagem().length);
const diasSemBackup = computed(() => (loja.ultimoBackup ? Math.floor((Date.now() - new Date(loja.ultimoBackup).getTime()) / 86_400_000) : null));
const temDados = computed(() => loja.visitas.length > 0);
const pendentes = computed(() => { const c = cicloAtual(); return loja.ovitrampas.filter((o) => o.ativa && instalacaoAtual(o.id) && !coletasNoCiclo(o.id, c).length).length; });
const aIdentificar = computed(() => leiturasAguardandoIdentificacao().length);

const especies = computed(() => {
  const ids = new Set(amostrasDoCiclo(ciclo.value).map((a) => a.visitaId).filter(Boolean));
  const leit = loja.leituras.filter((l) => ids.has(l.visitaId)).map((l) => l.id);
  return resumirEspecies(loja.analises.filter((a) => leit.includes(a.leituraId)));
});

function seta(atual: number | null, ant: number | null) {
  const v = variacao(atual, ant);
  if (!v || v.absoluta === 0) return '';
  return v.absoluta > 0 ? `▲ ${fmtNum(Math.abs(v.absoluta))}` : `▼ ${fmtNum(Math.abs(v.absoluta))}`;
}
const bairros = computed(() => [...ind.value.porBairro.entries()].sort((a, b) => a[0].localeCompare(b[0])));
</script>

<template>
  <section>
    <div v-if="loja.ovitrampas.length" class="cartao">
      <h2 style="margin-bottom:10px">O que fazer hoje{{ agenteAtual() ? `, ${agenteAtual()!.nome.split(' ')[0]}` : '' }}</h2>
      <div class="hoje">
        <button :class="{ urgente: vencidas }" :disabled="!pendentes" @click="emit('ir', 'coleta')"><b>{{ pendentes }}</b>📋 armadilha(s) para coletar<span v-if="vencidas" class="dica">{{ vencidas }} com a palheta vencida</span></button>
        <button :disabled="!aContar" @click="emit('ir', 'laboratorio')"><b>{{ aContar }}</b>🥚 palheta(s) para contar os ovos</button>
        <button :disabled="!aIdentificar" @click="emit('ir', 'laboratorio')"><b>{{ aIdentificar }}</b>🔬 palheta(s) para identificar a espécie</button>
      </div>
    </div>
    <div v-if="!agenteAtual() || (temDados && (diasSemBackup === null || diasSemBackup >= 7)) || !loja.mapa" class="avisos">
      <button v-if="!agenteAtual()" class="aviso" @click="emit('ir', 'ajustes')">👤 Diga quem está usando este aparelho: o nome entra sozinho em tudo o que você preencher.</button>
      <button v-if="!loja.mapa" class="aviso" @click="emit('ir', 'mapa')">🗺️ Importe o mapa da cidade para marcar as armadilhas no lugar certo.</button>
      <button v-if="temDados && (diasSemBackup === null || diasSemBackup >= 7)" class="aviso" @click="emit('ir', 'ajustes')">
        💾 {{ diasSemBackup === null ? 'Você ainda não fez nenhuma cópia de segurança.' : `Última cópia de segurança há ${diasSemBackup} dias.` }} Fazer agora.</button>
    </div>

    <div v-if="temDados" class="cartao onde-agir">
      <h2>Onde agir</h2>
      <p v-if="!alertas.length" class="dica">Nenhum alerta agora. Aparecem aqui as armadilhas com <b>muitos ovos</b> (mais de 100), que <b>subiram</b> em relação ao ciclo anterior,
        que estão <b>positivas há 3 ciclos ou mais</b> ou que ficaram <b>sem dado</b> duas vezes seguidas.</p>
      <template v-else>
        <p class="dica">A norma pede para inspecionar e intensificar as ações num <b>raio de 200 m</b> quando o índice sobe (NT 3/2025). Toque para ver no mapa.</p>
        <button v-for="a in (verTodos ? alertas : alertas.slice(0, 5))" :key="a.ovitrampaId" class="alerta-item" :class="'g' + a.gravidade" @click="emit('ver', a.ovitrampaId)">
          <span class="alerta-ic">{{ ICONE[a.alertas[0]!.tipo] }}</span>
          <span><b>{{ ovitrampa(a.ovitrampaId)?.codigo }}</b> · {{ a.alertas.map((x) => TITULO_ALERTA[x.tipo]).join(' + ') }}
            <small>{{ a.alertas.map((x) => x.texto).join(' · ') }}</small>
            <small>{{ nomeDoBairro(ovitrampa(a.ovitrampaId)?.bairroId ?? '') || 'sem bairro' }}, quart. {{ ovitrampa(a.ovitrampaId)?.quarteirao }}</small></span>
        </button>
        <button v-if="alertas.length > 5" class="voltar" @click="verTodos = !verTodos">{{ verTodos ? 'Mostrar menos' : `Ver todos (${alertas.length})` }}</button>
      </template>
    </div>

    <div v-if="temDados" class="cartao">
      <h2>Histórico</h2>
      <div class="seg" role="radiogroup" aria-label="Período do gráfico">
        <button v-for="p in ([['6m', '6 meses'], ['1a', '1 ano'], ['tudo', 'Tudo']] as const)" :key="p[0]" role="radio" :aria-checked="periodo === p[0]" :class="{ on: periodo === p[0] }" @click="periodo = p[0]">{{ p[1] }}</button>
      </div>
      <div class="linha filtros-hist">
        <label>Bairro<select v-model="filtroBairro"><option value="">Todos</option><option v-for="b in bairrosHist" :key="b" :value="b">{{ b }}</option></select></label>
        <label>Tipo de imóvel<select v-model="filtroTipo"><option value="">Todos</option><option v-for="(t, k) in TIPOS_IMOVEL" :key="k" :value="k">{{ t.rotulo }}</option></select></label>
      </div>
      <GraficoIndices v-if="serie.length" :serie="serie" />
      <p v-if="ciclosComExame < 3" class="dica">Com {{ ciclosComExame }} ciclo(s) examinado(s) ainda não dá para falar em tendência: espere pelo menos 3.</p>
    </div>

    <div class="cartao">
      <div class="ciclo-nav">
        <button class="secundario" aria-label="Ciclo anterior" @click="indice--">◀</button>
        <div><b>{{ ehAtual ? 'Ciclo atual' : 'Ciclo' }}</b><br>{{ dataBR(ciclo.inicio) }} a {{ dataBR(ciclo.fim) }}</div>
        <button class="secundario" aria-label="Próximo ciclo" :disabled="ehAtual" @click="indice++">▶</button>
      </div>
      <div class="indices">
        <div class="ind"><span>IPO</span><b>{{ ind.geral.ipo === null ? 'sem dado' : fmtNum(ind.geral.ipo) + '%' }}</b><small>armadilhas com ovos</small><em>{{ seta(ind.geral.ipo, indAnt.ipo) }}</em></div>
        <div class="ind"><span>IDO</span><b>{{ fmtNum(ind.geral.ido) }}</b><small>ovos por armadilha positiva</small><em>{{ seta(ind.geral.ido, indAnt.ido) }}</em></div>
        <div class="ind"><span>IDV</span><b>{{ fmtNum(ind.geral.idv) }}</b><small>ovos por armadilha examinada</small><em>{{ seta(ind.geral.idv, indAnt.idv) }}</em></div>
      </div>
      <p class="dica">
        Examinadas: <b>{{ ind.geral.examinadas }}</b> · com ovos: <b>{{ ind.geral.positivas }}</b> · total de ovos: <b>{{ ind.geral.totalOvos }}</b> ·
        sem dado (perdida, quebrada, seca): <b>{{ ind.geral.semDado }}</b> · pendentes: <b>{{ ind.geral.pendentes }}</b>
      </p>
      <p v-if="especies.identificadas" class="dica">Espécies identificadas no ciclo: <i>Ae. aegypti</i> <b>{{ especies.aegypti }}</b> · <i>Ae. albopictus</i> <b>{{ especies.albopictus }}</b> · outras <b>{{ especies.outras }}</b> ({{ especies.larvasExaminadas }} larvas examinadas)</p>
    </div>

    <div class="cartao">
      <h3>Por bairro</h3>
      <p v-if="!bairros.length" class="dica">Sem armadilhas instaladas neste ciclo.</p>
      <div v-else class="rolagem"><table class="tabela">
        <thead><tr><th>Bairro</th><th>IPO</th><th>IDO</th><th>IDV</th><th>Examinadas</th></tr></thead>
        <tbody>
          <tr v-for="[nome, i] in bairros" :key="nome">
            <td><span class="bola" :style="{ background: corDe(i.idv) }" />{{ nome }}</td>
            <td>{{ i.ipo === null ? 'sem dado' : fmtNum(i.ipo) + '%' }}</td><td>{{ fmtNum(i.ido) }}</td><td>{{ fmtNum(i.idv) }}</td>
            <td>{{ i.examinadas }}<span v-if="i.pendentes" class="dica"> (+{{ i.pendentes }} pend.)</span></td>
          </tr>
        </tbody>
      </table></div>
      <div class="legenda">
        <span v-for="fx in FAIXAS_PADRAO" :key="fx.rotulo"><span class="bola" :style="{ background: fx.cor }" />{{ fx.rotulo }}</span>
        <span><span class="bola" :style="{ background: COR_SEM_DADO }" />{{ ROTULO_SEM_DADO }}</span>
      </div>
      <p class="dica">Cor pelo IDV (Índice de Densidade Vetorial: ovos por armadilha examinada, NT 3/2025). As faixas de cor são provisórias, a confirmar com a equipe.</p>
    </div>
  </section>
</template>
