<script setup lang="ts">
/** Formulário de instalação: armadilha nova, ou mudança de imóvel de uma armadilha existente. */
import { computed, reactive, ref } from 'vue';
import { TIPOS_IMOVEL, type MotivoFimInstalacao, type TipoImovel } from '@ovitrampa/core';
import {
  loja, proximoCodigo, sugerirLocal, conflitosEspacamento, ruaMaisProxima, nomeAgenteAtual, validarNovaArmadilha, cadastrarArmadilha, trocarDeCasa, ovitrampa, nomeBairro,
  type DadosNovaArmadilha,
} from '../dados/loja';
import { hojeISO, fmtNum } from '../util';
import MapaSvg from './MapaSvg.vue';
import CampoAgente from './CampoAgente.vue';

const props = defineProps<{ trocaDe?: string; inicial?: { lat: number; lng: number } | null; semMapa?: boolean }>();
const emit = defineEmits<{ pronto: [id: string]; cancelar: [] }>();
const ov = computed(() => (props.trocaDe ? ovitrampa(props.trocaDe) : undefined));

const d = reactive<DadosNovaArmadilha>({
  codigo: ov.value?.codigo ?? proximoCodigo(), lat: null, lng: null, bairro: '', quarteirao: '', endereco: '', pontoNoQuintal: '', tipoImovel: 'residencia',
  moradorNome: '', moradorTelefone: '', termoAssinado: false, termoData: hojeISO(), dataInstalacao: hojeISO(), agente: nomeAgenteAtual(), codigoPalheta: '',
});
const motivo = ref<MotivoFimInstalacao>('troca');
const erros = ref<string[]>([]);
const salvando = ref(false);
const latTxt = ref(''), lngTxt = ref('');

const mapaSemGeo = computed(() => !!loja.mapa && !loja.mapa.georreferencia);
const podeTocarNoMapa = computed(() => !!loja.mapa?.georreferencia && !props.semMapa);
const conflitos = computed(() => (d.lat !== null && d.lng !== null ? conflitosEspacamento(d.lat, d.lng, props.trocaDe) : []));
const bairrosConhecidos = computed(() => loja.bairros.map((b) => b.nome).sort((a, b) => a.localeCompare(b)));

const enderecoAuto = ref('');
function escolher(lat: number, lng: number) {
  d.lat = lat; d.lng = lng; latTxt.value = lat.toFixed(6); lngTxt.value = lng.toFixed(6);
  const s = sugerirLocal(lat, lng);
  if (s) { if (s.bairro) d.bairro = s.bairro; if (s.quarteirao) d.quarteirao = s.quarteirao; }
  // adianta o endereço com a rua mais próxima (só se a pessoa ainda não escreveu outra coisa)
  const rua = ruaMaisProxima(lat, lng);
  if (rua && (!d.endereco.trim() || d.endereco === enderecoAuto.value)) { d.endereco = rua + ', '; enderecoAuto.value = d.endereco; }
}
const gps = ref('');
function usarGps() {
  const alternativa = podeTocarNoMapa.value ? 'Toque no mapa.' : 'Digite a latitude e a longitude abaixo.';
  if (!navigator.geolocation) { gps.value = `Este aparelho não informa a localização. ${alternativa}`; return; }
  gps.value = 'Procurando sua localização…';
  navigator.geolocation.getCurrentPosition(
    (p) => { escolher(p.coords.latitude, p.coords.longitude); gps.value = `Localização marcada (precisão de uns ${Math.round(p.coords.accuracy)} m).${podeTocarNoMapa.value ? ' Se precisar, ajuste tocando no mapa.' : ''}`; },
    (e) => { gps.value = e.code === 1 ? `A localização está bloqueada. Permita no navegador, ou ${alternativa.charAt(0).toLowerCase() + alternativa.slice(1)}` : `Não consegui achar a localização. ${alternativa}`; },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
}
function digitarCoordenada() {
  const la = Number(latTxt.value.replace(',', '.')), lo = Number(lngTxt.value.replace(',', '.'));
  if (Number.isFinite(la) && Number.isFinite(lo) && latTxt.value && lngTxt.value) escolher(la, lo);
}
function colarCoordenada(e: ClipboardEvent) {
  const t = e.clipboardData?.getData('text') ?? '';
  const m = t.match(/(-?\d+[.,]\d+)\s*[,;\s]\s*(-?\d+[.,]\d+)/);
  if (m) { e.preventDefault(); latTxt.value = m[1]!.replace(',', '.'); lngTxt.value = m[2]!.replace(',', '.'); digitarCoordenada(); }
}

async function salvar() {
  erros.value = props.trocaDe ? validarNovaArmadilha({ ...d, codigo: '___livre___' }).filter((e) => !e.includes('código')) : validarNovaArmadilha(d);
  if (erros.value.length) { document.querySelector('.erros')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  salvando.value = true;
  try {
    if (props.trocaDe) { await trocarDeCasa(props.trocaDe, motivo.value, d); emit('pronto', props.trocaDe); }
    else emit('pronto', (await cadastrarArmadilha(d)).id);
  } catch (e) { erros.value = (e as Error).message.split('\n'); }
  finally { salvando.value = false; }
}
if (props.inicial) escolher(props.inicial.lat, props.inicial.lng);
</script>

<template>
  <form class="cartao form" @submit.prevent="salvar">
    <h2 v-if="!semMapa">{{ trocaDe ? `Mudar ${ov?.codigo} de imóvel` : 'Nova armadilha' }}</h2>
    <p v-if="trocaDe" class="dica">A instalação atual ({{ nomeBairro(ov!.bairroId) }}, quarteirão {{ ov?.quarteirao }}) será encerrada e fica no histórico.</p>

    <label v-if="!trocaDe">Código da armadilha<input v-model="d.codigo" required autocomplete="off"></label>
    <label v-else>Por que está saindo do imóvel atual?
      <select v-model="motivo">
        <option value="troca">Troca de lugar</option><option value="desistencia">O morador desistiu</option>
        <option value="viagem">O morador vai viajar</option><option value="perda">Perdida</option><option value="outro">Outro motivo</option>
      </select>
    </label>

    <fieldset>
      <legend>1. Onde fica</legend>
      <p v-if="mapaSemGeo" class="alerta">⚠️ Este mapa não tem a localização (coordenadas), então não dá para marcar o ponto tocando nele. Cadastre sem marcar no mapa: use sua localização (GPS) ou digite a latitude e a longitude, e preencha o bairro e o quarteirão manualmente. Para voltar a marcar tocando no mapa, exporte o SVG de novo pelo Satélite ao vivo do editor.</p>
      <button type="button" class="principal" @click="usarGps">📍 Estou no quintal: usar minha localização</button>
      <p v-if="gps" class="dica">{{ gps }}</p>
      <p v-if="!semMapa && !mapaSemGeo" class="dica">{{ loja.mapa ? 'Ou toque no mapa, no quintal do imóvel. O bairro, o quarteirão e a rua aparecem sozinhos.' : 'Sem mapa importado: use a localização ou cole a coordenada do Google Maps.' }}</p>
      <MapaSvg v-if="podeTocarNoMapa" modo="escolher" :marcador="d.lat !== null ? { lat: d.lat, lng: d.lng! } : null" altura="46vh" @escolher="escolher" />
      <div class="linha">
        <label>Latitude<input v-model="latTxt" inputmode="decimal" placeholder="-16.86" @change="digitarCoordenada" @paste="colarCoordenada"></label>
        <label>Longitude<input v-model="lngTxt" inputmode="decimal" placeholder="-43.00" @change="digitarCoordenada" @paste="colarCoordenada"></label>
      </div>
      <div v-if="conflitos.length" class="alerta">
        ⚠️ Muito perto de outra armadilha (o mínimo é 400 m):
        <span v-for="c in conflitos" :key="c.id"> <b>{{ c.codigo }}</b> a {{ fmtNum(c.distanciaM, 0) }} m.</span>
        Dá para salvar mesmo assim, se for necessário.
      </div>
      <div class="linha">
        <label>Bairro<input v-model="d.bairro" list="lista-bairros" autocomplete="off"></label>
        <label>Quarteirão<input v-model="d.quarteirao" inputmode="numeric" autocomplete="off"></label>
      </div>
      <datalist id="lista-bairros"><option v-for="b in bairrosConhecidos" :key="b" :value="b" /></datalist>
      <label>Endereço<input v-model="d.endereco" placeholder="Rua, número" autocomplete="off"></label>
      <div class="campo-rotulo">Tipo de imóvel</div>
      <div class="chips">
        <button v-for="(t, k) in TIPOS_IMOVEL" :key="k" type="button" class="chip" :class="{ on: d.tipoImovel === k }" @click="d.tipoImovel = k as TipoImovel">{{ t.rotulo }}<small v-if="t.dica">{{ t.dica }}</small></button>
      </div>
      <p class="dica norma">No quintal (nunca dentro de casa), a <b>no máximo 1,5 m</b> de altura, <b>na sombra e protegida da chuva</b>, longe de crianças e animais. Não mudar de lugar até a coleta.</p>
      <label>Lugar no quintal (ajuda a achar na coleta)<input v-model="d.pontoNoQuintal" placeholder="Ex.: fundos, na sombra, perto do tanque" autocomplete="off"></label>
    </fieldset>

    <fieldset>
      <legend>2. Morador</legend>
      <label>Nome do morador<input v-model="d.moradorNome" autocomplete="off"></label>
      <label>Telefone (opcional)<input v-model="d.moradorTelefone" inputmode="tel" autocomplete="off"></label>
      <label class="marcar"><input v-model="d.termoAssinado" type="checkbox"> O morador assinou o termo de permissão</label>
      <label v-if="d.termoAssinado">Data do termo<input v-model="d.termoData" type="date"></label>
    </fieldset>

    <fieldset>
      <legend>3. Instalação</legend>
      <div class="linha">
        <label>Data da instalação<input v-model="d.dataInstalacao" type="date"></label>
        <CampoAgente v-model="d.agente" />
      </div>
      <label>Código da palheta colocada (opcional)<input v-model="d.codigoPalheta" autocomplete="off"></label>
    </fieldset>

    <ul v-if="erros.length" class="erros" role="alert"><li v-for="e in erros" :key="e">{{ e }}</li></ul>
    <div class="acoes">
      <button type="button" class="secundario" @click="emit('cancelar')">Cancelar</button>
      <button type="submit" class="principal" :disabled="salvando">{{ salvando ? 'Salvando…' : trocaDe ? 'Salvar mudança de imóvel' : 'Salvar armadilha' }}</button>
    </div>
  </form>
</template>
