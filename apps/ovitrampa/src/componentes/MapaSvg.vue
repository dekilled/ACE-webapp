<script setup lang="ts">
/**
 * Mostra o mapa importado do Editor cartográfico, com as armadilhas por cima.
 * Arrastar move, rodinha/dois dedos/botões aproximam. No modo "escolher", um toque marca o local.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { RAIO_AREA_M, corDe, COR_SEM_DADO, type Grade } from '@ovitrampa/core';
import { loja, ovosNoCiclo, cicloAtual, ciclosComDados, seriesDasArmadilhas } from '../dados/loja';

const props = withDefaults(defineProps<{
  modo?: 'ver' | 'escolher';
  marcador?: { lat: number; lng: number } | null;
  destaque?: string | null;
  mostrarAreas?: boolean;
  altura?: string;
  /** Onde a pessoa está (GPS): ponto azul com a precisão. */
  posicao?: { lat: number; lng: number; acc: number } | null;
  /** Grade de distribuição (quadrados de 400 m). */
  grade?: Grade | null;
  /** Como pintar a grade: distribuição (falta/ok/excesso), índice (média de ovos) ou maior índice (pior armadilha do quadrado). */
  modoGrade?: 'distribuicao' | 'indice' | 'maior' | 'persistencia';
}>(), { grade: null, modoGrade: 'distribuicao', modo: 'ver', marcador: null, destaque: null, mostrarAreas: true, altura: '60vh', posicao: null });
const emit = defineEmits<{ escolher: [lat: number, lng: number]; abrir: [id: string]; sugestao: [lat: number, lng: number] }>();
/** Persistência: em quantos dos últimos 12 ciclos alguma armadilha do quadrado deu positivo. */
const CORES_PERSISTENCIA = [{ ate: 0, cor: '#93c5fd', rotulo: 'nunca' }, { ate: 2, cor: '#facc15', rotulo: '1–2' }, { ate: 5, cor: '#fb923c', rotulo: '3–5' }, { ate: Infinity, cor: '#dc2626', rotulo: '6+' }];
const persistencia = computed(() => {
  if (!props.grade || props.modoGrade !== 'persistencia') return null;
  const series = seriesDasArmadilhas(ciclosComDados(12));
  return props.grade.quadrados.map((q) => {
    if (!q.armadilhas.length) return null;
    const exam = new Set<number>(), pos = new Set<number>();
    for (const id of q.armadilhas) for (const p of series.get(id) ?? []) {
      if (p.estado !== 'examinada') continue;
      exam.add(p.ciclo); if ((p.ovos ?? 0) > 0) pos.add(p.ciclo);
    }
    if (!exam.size) return { cor: COR_SEM_DADO, valor: null as number | null, rotulo: 'sem dado' };
    return { cor: CORES_PERSISTENCIA.find((f) => pos.size <= f.ate)!.cor, valor: pos.size, rotulo: `${pos.size}/${exam.size}` };
  });
});
/** Cor de cada quadrado nos modos de índice: média ou maior número de ovos das armadilhas dele no ciclo. */
const corQuadrado = computed(() => {
  if (persistencia.value) return persistencia.value;
  if (!props.grade || props.modoGrade === 'distribuicao') return null;
  return props.grade.quadrados.map((q) => {
    if (!q.armadilhas.length) return null;
    const v = q.armadilhas.map((id) => ovosNoCiclo(id, ciclo.value)).filter((n): n is number => n !== null);
    if (!v.length) return { cor: COR_SEM_DADO, valor: null as number | null };
    const valor = props.modoGrade === 'maior' ? Math.max(...v) : v.reduce((a, b) => a + b, 0) / v.length;
    return { cor: corDe(valor), valor };
  });
});
const COR_Q: Record<string, [string, string]> = { falta: ['#f59e0b22', '#f59e0b'], ok: ['#22c55e14', '#22c55e'], excesso: ['#ef444426', '#ef4444'], sem_quarteirao: ['none', '#9ca3af'] };

const caixa = ref<HTMLDivElement | null>(null);
const svgEl = ref<SVGSVGElement | null>(null);
const largura = ref(800);

const conteudo = computed(() => loja.mapaSvg.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, ''));
const original = computed(() => loja.mapa?.viewBox ?? { x: 0, y: 0, largura: 100, altura: 100 });
const vb = reactive({ x: 0, y: 0, w: 100, h: 100 });
function enquadrar() { const o = original.value; Object.assign(vb, { x: o.x, y: o.y, w: o.largura, h: o.altura }); }
watch(original, enquadrar, { immediate: true });

const escala = computed(() => vb.w / Math.max(1, largura.value)); // unidades do mapa por pixel da tela
const geo = computed(() => loja.mapa?.georreferencia ?? null);
const raioArea = computed(() => (geo.value ? RAIO_AREA_M / geo.value.metrosPorPixel : 0));
const ciclo = computed(() => cicloAtual());

const pontos = computed(() => {
  const g = geo.value;
  if (!g) return [];
  return loja.ovitrampas.filter((o) => o.ativa).map((o) => {
    const p = g.paraXY(o.lat, o.lng), ovos = ovosNoCiclo(o.id, ciclo.value);
    return { id: o.id, codigo: o.codigo, x: p.x, y: p.y, cor: ovos === null ? COR_SEM_DADO : corDe(ovos) };
  });
});
const posXY = computed(() => (props.posicao && geo.value ? { ...geo.value.paraXY(props.posicao.lat, props.posicao.lng), r: props.posicao.acc / geo.value.metrosPorPixel } : null));
const marcadorXY = computed(() => (props.marcador && geo.value ? geo.value.paraXY(props.marcador.lat, props.marcador.lng) : null));

function zoom(f: number, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) {
  const w = Math.min(original.value.largura * 4, Math.max(original.value.largura / 60, vb.w * f));
  const k = w / vb.w;
  vb.x = cx - (cx - vb.x) * k; vb.y = cy - (cy - vb.y) * k; vb.w = w; vb.h = vb.h * k;
}

function paraMapa(clientX: number, clientY: number) {
  const s = svgEl.value!, m = s.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

// ---- gestos ----
const toques = new Map<number, { x: number; y: number }>();
let arrasto: { x: number; y: number; vx: number; vy: number; moveu: boolean; alvo: string | null; sug: string | null } | null = null;
let pinca: { d: number; w: number; cx: number; cy: number } | null = null;

function baixo(e: PointerEvent) {
  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (toques.size === 2) {
    const [a, b] = [...toques.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const c = paraMapa((a.x + b.x) / 2, (a.y + b.y) / 2);
    pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), w: vb.w, cx: c.x, cy: c.y }; arrasto = null; return;
  }
  const alvo = (e.target as Element).closest?.('[data-ov]')?.getAttribute('data-ov') ?? null;
  const sug = (e.target as Element).closest?.('[data-sug]')?.getAttribute('data-sug') ?? null;
  arrasto = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y, moveu: false, alvo, sug };
}
function move(e: PointerEvent) {
  if (!toques.has(e.pointerId)) return;
  toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinca && toques.size === 2) {
    const [a, b] = [...toques.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    zoom((pinca.w * (pinca.d / Math.max(10, d))) / vb.w, pinca.cx, pinca.cy); return;
  }
  if (!arrasto) return;
  const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
  if (Math.hypot(dx, dy) > 6) arrasto.moveu = true;
  if (arrasto.moveu) { vb.x = arrasto.vx - dx * escala.value; vb.y = arrasto.vy - dy * escala.value; }
}
function cima(e: PointerEvent) {
  toques.delete(e.pointerId);
  if (toques.size < 2) pinca = null;
  if (!arrasto) return;
  const a = arrasto; arrasto = null;
  if (a.moveu) return;
  if (a.sug !== null && props.grade) { const q = props.grade.quadrados[+a.sug]; if (q?.sugestao) { emit('sugestao', q.sugestao.latLng.lat, q.sugestao.latLng.lng); return; } }
  if (props.modo === 'escolher' && geo.value) {
    const p = paraMapa(e.clientX, e.clientY), ll = geo.value.paraLatLng(p.x, p.y);
    emit('escolher', ll.lat, ll.lng);
  } else if (a.alvo) emit('abrir', a.alvo);
}
function roda(e: WheelEvent) { e.preventDefault(); const p = paraMapa(e.clientX, e.clientY); zoom(Math.pow(1.0015, e.deltaY), p.x, p.y); }

let ro: ResizeObserver | null = null;
onMounted(() => { ro = new ResizeObserver(() => { largura.value = caixa.value?.clientWidth ?? 800; }); if (caixa.value) ro.observe(caixa.value); });
onBeforeUnmount(() => ro?.disconnect());
/** Leva a vista até um ponto (lat/lng), com uns `metros` de largura na tela. */
function centralizar(lat: number, lng: number, metros = 300) {
  const g = geo.value; if (!g) return;
  const p = g.paraXY(lat, lng), w = metros / g.metrosPorPixel, h = w * (vb.h / vb.w || 1);
  Object.assign(vb, { x: p.x - w / 2, y: p.y - h / 2, w, h });
}
defineExpose({ enquadrar, centralizar });
</script>

<template>
  <div ref="caixa" class="mapa-caixa" :class="{ cheio: altura === '100%' }" :style="{ height: altura }">
    <p v-if="!loja.mapa" class="mapa-vazio"><slot name="vazio">Nenhum mapa importado ainda. Abra o menu e toque em <b>Importar mapa</b>.</slot></p>
    <template v-else>
      <svg ref="svgEl" class="mapa-svg" :class="{ escolher: modo === 'escolher' }" :viewBox="`${vb.x} ${vb.y} ${vb.w} ${vb.h}`"
           @pointerdown="baixo" @pointermove="move" @pointerup="cima" @pointercancel="cima" @wheel="roda">
        <g v-html="conteudo" />
        <g v-if="grade">
          <g v-for="(q, i) in grade.quadrados" :key="'q' + i">
            <rect v-if="corQuadrado" :x="q.x0" :y="q.y0" :width="q.x1 - q.x0" :height="q.y1 - q.y0" :fill="corQuadrado[i]?.cor ?? 'none'" fill-opacity=".45"
                  :stroke="corQuadrado[i]?.cor ?? '#9ca3af'" :stroke-width="(corQuadrado[i] ? 2 : 1) * escala" :stroke-dasharray="corQuadrado[i] ? undefined : `${6 * escala} ${5 * escala}`" :opacity="corQuadrado[i] ? 1 : .5" pointer-events="none" />
            <rect v-else :x="q.x0" :y="q.y0" :width="q.x1 - q.x0" :height="q.y1 - q.y0" :fill="COR_Q[q.situacao]![0]" :stroke="COR_Q[q.situacao]![1]"
                  :stroke-width="(q.situacao === 'sem_quarteirao' ? 1 : 2) * escala" :stroke-dasharray="q.situacao === 'sem_quarteirao' ? `${6 * escala} ${5 * escala}` : undefined" :opacity="q.situacao === 'sem_quarteirao' ? .5 : 1" pointer-events="none" />
            <text v-if="persistencia?.[i]" :x="q.x1 - 6 * escala" :y="q.y1 - 7 * escala" text-anchor="end" :font-size="16 * escala" font-weight="900" fill="#111827" stroke="#fff" :stroke-width="4 * escala" paint-order="stroke" pointer-events="none">{{ persistencia[i]!.rotulo }}</text>
            <text :x="q.x0 + 6 * escala" :y="q.y0 + 15 * escala" :font-size="13 * escala" font-weight="800" :fill="corQuadrado ? (corQuadrado[i]?.cor ?? '#6b7280') : COR_Q[q.situacao]![1]" stroke="#fff" :stroke-width="3 * escala" paint-order="stroke" pointer-events="none">{{ q.nome }}</text>
          </g>
          <g v-for="(q, i) in grade.quadrados" :key="'s' + i">
            <g v-if="q.sugestao && !corQuadrado" :data-sug="i" style="cursor:pointer">
              <circle :cx="q.sugestao.xy.x" :cy="q.sugestao.xy.y" :r="14 * escala" fill="#fff8" stroke="#f59e0b" :stroke-width="2.5 * escala" :stroke-dasharray="`${4 * escala} ${3 * escala}`" />
              <path :d="`M${q.sugestao.xy.x - 7 * escala} ${q.sugestao.xy.y}H${q.sugestao.xy.x + 7 * escala}M${q.sugestao.xy.x} ${q.sugestao.xy.y - 7 * escala}V${q.sugestao.xy.y + 7 * escala}`" stroke="#b45309" :stroke-width="3 * escala" stroke-linecap="round" />
            </g>
          </g>
        </g>
        <g v-if="mostrarAreas">
          <circle v-for="p in pontos" :key="'a' + p.id" :cx="p.x" :cy="p.y" :r="raioArea" fill="none" stroke="#1d4ed8" :stroke-width="1.5 * escala" stroke-dasharray="6 5" opacity=".55" pointer-events="none" />
        </g>
        <g>
          <g v-for="p in pontos" :key="p.id" :data-ov="p.id" style="cursor:pointer">
            <circle :cx="p.x" :cy="p.y" :r="(p.id === destaque ? 11 : 8) * escala" :fill="p.cor" stroke="#fff" :stroke-width="2.5 * escala" />
            <text :x="p.x + 11 * escala" :y="p.y - 9 * escala" :font-size="12 * escala" font-weight="700" fill="#111" stroke="#fff" :stroke-width="3 * escala" paint-order="stroke">{{ p.codigo }}</text>
          </g>
        </g>
        <g v-if="posXY" pointer-events="none">
          <circle :cx="posXY.x" :cy="posXY.y" :r="posXY.r" fill="#3b82f622" stroke="#3b82f6" :stroke-width="1.5 * escala" />
          <circle :cx="posXY.x" :cy="posXY.y" :r="7 * escala" fill="#3b82f6" stroke="#fff" :stroke-width="3 * escala" />
        </g>
        <g v-if="marcadorXY" pointer-events="none">
          <circle :cx="marcadorXY.x" :cy="marcadorXY.y" :r="raioArea" fill="#16a34a22" stroke="#16a34a" :stroke-width="2 * escala" />
          <circle :cx="marcadorXY.x" :cy="marcadorXY.y" :r="9 * escala" fill="#16a34a" stroke="#fff" :stroke-width="3 * escala" />
        </g>
      </svg>
      <div class="mapa-zoom">
        <button type="button" aria-label="Aproximar" @click="zoom(1 / 1.4)">+</button>
        <button type="button" aria-label="Afastar" @click="zoom(1.4)">−</button>
        <button type="button" aria-label="Ver o mapa todo" @click="enquadrar">⤢</button>
      </div>
    </template>
  </div>
</template>
