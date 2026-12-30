<script setup lang="ts">
/**
 * Layout no estilo do Editor cartográfico: o mapa ocupa a tela, a barra de baixo abre os painéis
 * (que sobem por cima do mapa) e o ＋ marca uma armadilha nova direto no mapa.
 */
import { computed, ref } from 'vue';
import { COR_SEM_DADO, FAIXAS_PADRAO, ROTULO_SEM_DADO, montarGrade, ESPACAMENTO_M } from '@ovitrampa/core';
import { loja, importarMapa, cicloAtual, ovitrampa, instalacaoAtual, nomeBairro, coletasNoCiclo, vencimentoDaPalheta, coletasAguardandoContagem, sugerirLocal, ruaMaisProxima, conflitosEspacamento, armadilhasParaAgir, paraColetarHoje } from './dados/loja';
import { dataBR, hojeISO } from './util';
import MapaSvg from './componentes/MapaSvg.vue';
import Gaveta from './componentes/Gaveta.vue';
import Ic from './componentes/Ic.vue';
import FormInstalacao from './componentes/FormInstalacao.vue';
import Inicio from './telas/Inicio.vue';
import Armadilhas from './telas/Armadilhas.vue';
import Coleta from './telas/Coleta.vue';
import Laboratorio from './telas/Laboratorio.vue';
import Ajustes from './telas/Ajustes.vue';
import Etiquetas from './telas/Etiquetas.vue';
import Agenda from './telas/Agenda.vue';
import Relatorio from './telas/Relatorio.vue';

type Painel = 'ficha' | 'nova' | 'lista' | 'coleta' | 'laboratorio' | 'resumo' | 'ajustes' | 'etiquetas' | 'agenda' | 'relatorio';
const painel = ref<Painel | null>(null);
const alvo = ref<string | null>(null);      // armadilha aberta (ficha, coleta)
const rapido = ref(false);                  // coleta rápida (abre direto a câmera)
const chave = ref(0);
const menu = ref(false);
const mapa = ref<InstanceType<typeof MapaSvg> | null>(null);

const TITULOS: Record<Painel, string> = { ficha: 'Armadilha', nova: 'Nova armadilha', lista: 'Armadilhas', coleta: 'Coleta', laboratorio: 'Laboratório', resumo: 'Resumo do ciclo', ajustes: 'Equipe e ajustes', etiquetas: 'Etiquetas para imprimir', agenda: 'Próximas visitas', relatorio: 'Relatório do ciclo' };
const titulo = computed(() => (painel.value === 'ficha' && alvo.value ? ovitrampa(alvo.value)?.codigo ?? 'Armadilha' : painel.value ? TITULOS[painel.value] : ''));

function abrir(p: Painel | null, id: string | null = null, coletaRapida = false) {
  painel.value = p; alvo.value = id; rapido.value = coletaRapida; menu.value = false; escolhendo.value = false; chave.value++;
}
const fechar = () => { painel.value = null; alvo.value = null; novoPonto.value = null; };

// ---- barra de baixo ----
const ciclo = computed(() => cicloAtual());
const pendentes = computed(() => paraColetarHoje().length);
const aContar = computed(() => coletasAguardandoContagem().length);
const alertasFortes = computed(() => armadilhasParaAgir().filter((a) => a.gravidade >= 2).length);
const NAV = computed(() => [
  { id: null, ic: 'map', t: 'Mapa', n: 0 },
  { id: 'coleta' as Painel, ic: 'coleta', t: 'Coleta', n: pendentes.value },
  { id: 'laboratorio' as Painel, ic: 'lab', t: 'Laboratório', n: aContar.value },
  { id: 'resumo' as Painel, ic: 'resumo', t: 'Resumo', n: alertasFortes.value },
]);
const ativo = (id: Painel | null) => (id === null ? !painel.value || painel.value === 'ficha' || painel.value === 'nova' : painel.value === id);

declare const __VERSAO__: string;
const VERSAO = __VERSAO__;

// ---- nova armadilha pelo mapa ----
const escolhendo = ref(false);
const novoPonto = ref<{ lat: number; lng: number } | null>(null);
function comecarNova() {
  menu.value = false;
  // Sem mapa, ou com mapa sem coordenadas, tocar no desenho não vira lat/lng:
  // abre direto o formulário manual (GPS ou latitude/longitude digitadas),
  // em vez de deixar a pessoa presa numa faixa com "Concluir" sempre apagado.
  if (!loja.mapa?.georreferencia) { novoPonto.value = null; abrir('nova'); return; }
  painel.value = null; escolhendo.value = true; novoPonto.value = null;
}
// o toque só posiciona o ponto (com o raio); tocar de novo move. O painel abre em "Concluir".
function pontoEscolhido(lat: number, lng: number) {
  if (!escolhendo.value) return;
  novoPonto.value = { lat, lng };
}
function concluirPonto() { if (!novoPonto.value) return; escolhendo.value = false; abrir('nova'); }
function cancelarPonto() { escolhendo.value = false; novoPonto.value = null; }
const infoPonto = computed(() => {
  const p = novoPonto.value;
  if (!p) return null;
  const l = sugerirLocal(p.lat, p.lng), rua = ruaMaisProxima(p.lat, p.lng), perto = conflitosEspacamento(p.lat, p.lng);
  return { local: l ? `${l.bairro || 'Sem bairro'} · quart. ${l.quarteirao || '?'}` : 'Fora dos quarteirões do mapa', rua, perto };
});
function novaPeloGps() {
  if (!navigator.geolocation) { aviso.value = 'Este aparelho não informa a localização. Toque no mapa.'; return; }
  aviso.value = 'Procurando sua localização…';
  navigator.geolocation.getCurrentPosition((p) => { aviso.value = ''; minhaPos.value = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; pontoEscolhido(p.coords.latitude, p.coords.longitude); mapa.value?.centralizar(p.coords.latitude, p.coords.longitude, 450); },
    (e) => { aviso.value = e.code === 1 ? 'A localização está bloqueada. Toque no mapa.' : 'Não consegui achar sua localização. Toque no mapa.'; }, { enableHighAccuracy: true, timeout: 20000 });
}
function novaPronta(id: string) { novoPonto.value = null; abrir('ficha', id); }

// ---- grade de 400 m (uma armadilha por quadrado) ----
const verGrade = ref(localStorage.getItem('ovitrampa-grade') === '1');
function alternarGrade() {
  verGrade.value = !verGrade.value; try { localStorage.setItem('ovitrampa-grade', verGrade.value ? '1' : ''); } catch { /* sem armazenamento */ }
  if (verGrade.value && loja.mapa && !grade.value) {
    aviso.value = !loja.mapa.georreferencia ? 'Este mapa não tem a localização (coordenadas): exporte de novo pelo Satélite ao vivo do editor.'
      : 'O mapa não tem quarteirões nem ruas. No editor, detecte os quarteirões e exporte o SVG de novo.';
    setTimeout(() => (aviso.value = ''), 8000);
  } else if (verGrade.value && grade.value?.pelasRuas) {
    aviso.value = 'Grade feita pelas ruas: o mapa ainda não tem quarteirões. No editor, use "Detectar" e exporte de novo para uma grade mais certa.';
    setTimeout(() => (aviso.value = ''), 8000);
  }
}
const grade = computed(() => (verGrade.value && loja.mapa ? montarGrade(loja.mapa, loja.ovitrampas.filter((o) => o.ativa), loja.config.espacamentoM || ESPACAMENTO_M) : null));
type ModoGrade = 'distribuicao' | 'indice' | 'maior' | 'persistencia';
const modoGrade = ref<ModoGrade>((localStorage.getItem('ovitrampa-modo-grade') as ModoGrade) || 'distribuicao');
function trocarModoGrade(m: ModoGrade) { modoGrade.value = m; try { localStorage.setItem('ovitrampa-modo-grade', m); } catch { /* sem armazenamento */ } }
function sugestaoEscolhida(lat: number, lng: number) { painel.value = null; escolhendo.value = true; pontoEscolhido(lat, lng); }

// ---- onde eu estou ----
const minhaPos = ref<{ lat: number; lng: number; acc: number } | null>(null);
const aviso = ref('');
function localizar() {
  if (!navigator.geolocation) { aviso.value = 'Este aparelho não informa a localização.'; return; }
  aviso.value = 'Procurando sua localização…';
  navigator.geolocation.getCurrentPosition((p) => { minhaPos.value = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; aviso.value = ''; mapa.value?.centralizar(p.coords.latitude, p.coords.longitude, 400); },
    (e) => { aviso.value = e.code === 1 ? 'A localização está bloqueada. Permita no navegador.' : 'Não consegui achar sua localização.'; }, { enableHighAccuracy: true, timeout: 20000 });
}

// ---- tocar numa armadilha no mapa ----
function tocouArmadilha(id: string) { if (!escolhendo.value) abrir('ficha', id); }
function verNoMapa(id: string) { const o = ovitrampa(id); painel.value = null; if (o) setTimeout(() => mapa.value?.centralizar(o.lat, o.lng, 250), 50); alvo.value = id; }
const fichaColetada = computed(() => !!alvo.value && coletasNoCiclo(alvo.value, ciclo.value).length > 0);

// ---- importar o mapa ----
const entrada = ref<HTMLInputElement | null>(null);
const msgMapa = ref('');
async function arquivoMapa(e: Event) {
  const arq = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = '';
  if (!arq) return;
  try { const m = await importarMapa(await arq.text()); msgMapa.value = `Mapa importado: ${m.quarteiroes.length} quarteirões e ${m.ruas.length} ruas.` + (m.avisos.length ? ' ' + m.avisos[0] : ''); setTimeout(() => mapa.value?.enquadrar(), 50); }
  catch (er) { msgMapa.value = (er as Error).message; }
  setTimeout(() => (msgMapa.value = ''), 7000);
}
function irDoResumo(a: string) { abrir(a === 'mapa' ? null : (a as Painel)); if (a === 'mapa') entrada.value?.click(); }
</script>

<template>
  <header class="topo2">
    <div class="titulo"><b>Ovitrampas</b><span>Ciclo {{ dataBR(ciclo.inicio).slice(0, 5) }} a {{ dataBR(ciclo.fim).slice(0, 5) }}</span></div>
    <button class="hbtn" aria-label="Menu" title="Menu" @click="menu = !menu"><Ic n="menu" /></button>
  </header>

  <p v-if="loja.erroCarregar" class="erros" style="margin:12px">Não foi possível abrir os dados do aparelho: {{ loja.erroCarregar }}</p>
  <p v-else-if="!loja.pronto" class="vazio">Carregando…</p>
  <template v-else>
    <main class="palco">
      <MapaSvg ref="mapa" altura="100%" :modo="escolhendo ? 'escolher' : 'ver'" :marcador="novoPonto" :destaque="alvo" :posicao="minhaPos"
               :grade="grade" :modo-grade="modoGrade" @abrir="tocouArmadilha" @escolher="pontoEscolhido" @sugestao="sugestaoEscolhida">
        <template #vazio>
          <span class="vazio-mapa"><Ic n="map" /><b>Comece importando o mapa da cidade</b>O mapa vem do Editor cartográfico (Menu → Exportar → SVG).
            <button class="principal" @click.stop="entrada?.click()"><Ic n="upload" /> Importar mapa</button></span>
        </template>
      </MapaSvg>

      <div v-if="escolhendo" class="faixa">
        <div class="faixa-linha">
          <span v-if="!novoPonto" class="faixa-info"><b>Toque no quintal da casa</b><small>Toque de novo para mover o ponto</small></span>
          <span v-else-if="infoPonto" class="faixa-info"><b>{{ infoPonto.local }}</b><small v-if="infoPonto.rua">{{ infoPonto.rua }}</small>
            <small v-if="infoPonto.perto.length" class="faixa-alerta">A menos de {{ loja.config.espacamentoM || 400 }} m de {{ infoPonto.perto.map((c) => c.codigo).join(', ') }}</small></span>
          <button class="secundario faixa-gps" title="Estou no quintal: usar minha localização" aria-label="Estou no quintal: usar minha localização" @click="novaPeloGps"><Ic n="locate" /><span>Aqui</span></button>
        </div>
        <span class="faixa-acoes"><button class="secundario" @click="cancelarPonto">Cancelar</button>
          <button class="principal" :disabled="!novoPonto" @click="concluirPonto">Concluir</button></span>
      </div>
      <p v-if="aviso || msgMapa" class="nota" role="status">{{ aviso || msgMapa }}</p>
      <div v-if="grade && !escolhendo && !painel" class="grade-chip">
        <div class="seg" role="radiogroup" aria-label="Como pintar a grade">
          <button v-for="m in ([['distribuicao', 'Distrib.'], ['indice', 'Índice'], ['maior', 'Maior'], ['persistencia', 'Persist.']] as const)" :key="m[0]" role="radio"
                  :aria-checked="modoGrade === m[0]" :class="{ on: modoGrade === m[0] }" @click="trocarModoGrade(m[0])">{{ m[1] }}</button>
        </div>
        <span v-if="modoGrade === 'distribuicao'" class="gr-resumo"><b>{{ loja.config.espacamentoM || ESPACAMENTO_M }} m</b> ·
          <i class="q-ok" />{{ grade.resumo.comArmadilha }}/{{ grade.resumo.precisam }}
          <template v-if="grade.resumo.faltando"> · <i class="q-falta" />faltam {{ grade.resumo.faltando }} (toque no ＋)</template>
          <template v-if="grade.resumo.comExcesso"> · <i class="q-excesso" />{{ grade.resumo.comExcesso }} a mais</template></span>
        <span v-else-if="modoGrade === 'persistencia'" class="gr-resumo"><b>Ciclos positivos</b> (últimos 12):
          <i class="pz" style="background:#93c5fd" />nunca <i class="pz" style="background:#facc15" />1–2 <i class="pz" style="background:#fb923c" />3–5 <i class="pz" style="background:#dc2626" />6+</span>
        <span v-else class="gr-resumo"><b>{{ loja.config.espacamentoM || ESPACAMENTO_M }} m</b> · {{ modoGrade === 'indice' ? 'média de ovos do quadrado' : 'armadilha com mais ovos' }}</span>
      </div>

      <div v-show="!escolhendo" class="fabs">
        <button v-if="loja.mapa" class="fab" :class="{ ligado: verGrade }" title="Grade de 400 m" aria-label="Mostrar a grade de 400 metros" :aria-pressed="verGrade" @click="alternarGrade"><Ic n="grade" /></button>
        <button v-if="loja.mapa" class="fab" title="Onde estou (GPS)" aria-label="Onde estou" @click="localizar"><Ic n="locate" /></button>
        <button class="fab mais" title="Nova armadilha" aria-label="Nova armadilha" @click="comecarNova"><Ic n="plus" /></button>
      </div>
      <div v-if="loja.mapa && !painel && !escolhendo" class="legenda-chip" aria-label="Legenda: ovos no ciclo">
        <span v-for="fx in FAIXAS_PADRAO" :key="fx.rotulo" :title="fx.rotulo + ' ovos'"><i class="bola" :style="{ background: fx.cor }" />{{ fx.rotulo.replace(' ou mais', '+') }}</span>
        <span :title="ROTULO_SEM_DADO"><i class="bola" :style="{ background: COR_SEM_DADO }" />sem dado</span>
      </div>
    </main>

    <Gaveta v-if="painel" :key="painel + chave" :titulo="titulo" :baixa="painel === 'ficha'" @fechar="fechar">
      <template v-if="painel === 'ficha' && alvo">
        <div class="acoes-ficha">
          <button v-if="!fichaColetada && ovitrampa(alvo)?.ativa" class="principal" @click="abrir('coleta', alvo, true)"><Ic n="qr" /> Coletar (ler QR)</button>
          <span v-else-if="fichaColetada" class="etiqueta verde">coletada neste ciclo ✓</span>
          <span v-else-if="(vencimentoDaPalheta(alvo) ?? '9') < hojeISO()" class="etiqueta vermelha">venceu {{ dataBR(vencimentoDaPalheta(alvo)) }}</span>
        </div>
        <Armadilhas :abrir="alvo" na-gaveta @coletar="(id) => abrir('coleta', id)" @nova="comecarNova" @ver-no-mapa="verNoMapa" />
      </template>
      <FormInstalacao v-else-if="painel === 'nova'" sem-mapa :inicial="novoPonto" @pronto="novaPronta" @cancelar="fechar" />
      <Armadilhas v-else-if="painel === 'lista'" na-gaveta @coletar="(id) => abrir('coleta', id)" @nova="comecarNova" @ver-no-mapa="verNoMapa" />
      <Coleta v-else-if="painel === 'coleta'" :abrir="alvo" :rapido="rapido" />
      <Laboratorio v-else-if="painel === 'laboratorio'" />
      <Inicio v-else-if="painel === 'resumo'" @ir="irDoResumo" @ver="verNoMapa" />
      <Ajustes v-else-if="painel === 'ajustes'" />
      <Etiquetas v-else-if="painel === 'etiquetas'" />
      <Relatorio v-else-if="painel === 'relatorio'" />
      <Agenda v-else-if="painel === 'agenda'" @abrir="(id) => abrir('ficha', id)" />
    </Gaveta>

    <nav class="navbar" aria-label="Telas">
      <button v-for="n in NAV" :key="n.t" :class="{ on: ativo(n.id) }" @click="n.id === null ? fechar() : abrir(n.id)">
        <Ic :n="n.ic" /><span>{{ n.t }}</span><em v-if="n.n" class="contador">{{ n.n }}</em>
      </button>
    </nav>

    <div v-if="menu" class="menu-fundo" @click.self="menu = false">
      <div class="menu-gaveta" role="dialog" aria-label="Menu">
        <span class="alca-fixa" />
        <h2>Ovitrampas</h2>
        <div class="mlist">
          <button class="mrow" @click="abrir('lista')"><Ic n="lista" /><span>Armadilhas<small>{{ loja.ovitrampas.filter((o) => o.ativa).length }} ativas</small></span><Ic n="chev" /></button>
          <button class="mrow" @click="comecarNova"><Ic n="plus" /><span>Nova armadilha</span><Ic n="chev" /></button>
          <button class="mrow" @click="abrir('agenda')"><Ic n="coleta" /><span>Próximas visitas<small>agenda de cada armadilha</small></span><Ic n="chev" /></button>
          <button class="mrow" @click="abrir('relatorio')"><Ic n="resumo" /><span>Relatório do ciclo<small>imprimir ou salvar em PDF</small></span><Ic n="chev" /></button>
          <button class="mrow" @click="abrir('etiquetas')"><Ic n="qr" /><span>Etiquetas<small>pote e palheta, com QR</small></span><Ic n="chev" /></button>
          <button class="mrow" @click="abrir('ajustes')"><Ic n="users" /><span>Equipe, ciclo e cópia de segurança</span><Ic n="chev" /></button>
          <button class="mrow" @click="entrada?.click(); menu = false"><Ic n="upload" /><span>{{ loja.mapa ? 'Trocar o mapa' : 'Importar mapa' }}<small>SVG do Editor cartográfico</small></span><Ic n="chev" /></button>
        </div>
        <p class="versao">Versão de {{ VERSAO }}</p>
      </div>
    </div>
  </template>
  <input ref="entrada" type="file" accept=".svg,image/svg+xml" hidden @change="arquivoMapa">
</template>
