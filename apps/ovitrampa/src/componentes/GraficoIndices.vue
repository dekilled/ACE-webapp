<script setup lang="ts">
/**
 * Histórico dos índices por ciclo: IDO e IDV (ovos, eixo da esquerda) e IPO (%, eixo da direita).
 * Embaixo, quantas armadilhas foram examinadas em cada ciclo (com poucas, cada uma pesa muito no IPO).
 * Ciclo sem armadilha examinada fica como buraco na linha (sem dado nunca vira zero).
 */
import { computed, ref } from 'vue';
import type { Ciclo, Indices } from '@ovitrampa/core';
import { dataBR, fmtNum } from '../util';

const props = defineProps<{ serie: { ciclo: Ciclo; ind: Indices }[] }>();

const W = 360, H = 230, M = { e: 30, d: 30, t: 12, b: 46 };
const larg = W - M.e - M.d, alt = H - M.t - M.b, altBarras = 16;
const COR = { ido: '#16a34a', idv: '#ef4444', ipo: '#a855f7' };

const arred = (v: number) => { if (v <= 5) return 5; const p = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1); };
const maxOvos = computed(() => arred(Math.max(1, ...props.serie.flatMap((s) => [s.ind.ido ?? 0, s.ind.idv ?? 0]))));
const maxIpo = computed(() => (Math.max(0, ...props.serie.map((s) => s.ind.ipo ?? 0)) > 50 ? 100 : 50));
const maxEx = computed(() => Math.max(1, ...props.serie.map((s) => s.ind.examinadas)));
const x = (i: number) => M.e + (props.serie.length <= 1 ? larg / 2 : (i * larg) / (props.serie.length - 1));
const yO = (v: number) => M.t + alt - altBarras - 6 - (v / maxOvos.value) * (alt - altBarras - 6);
const yP = (v: number) => M.t + alt - altBarras - 6 - (v / maxIpo.value) * (alt - altBarras - 6);

/** Caminho com buracos onde não há valor. */
function linha(val: (i: Indices) => number | null, y: (v: number) => number): string {
  let d = '', aberto = false;
  props.serie.forEach((s, i) => { const v = val(s.ind); if (v === null) { aberto = false; return; } d += `${aberto ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; aberto = true; });
  return d;
}
const linhas = computed(() => [
  { k: 'ido', cor: COR.ido, d: linha((i) => i.ido, yO), v: (i: Indices) => i.ido, y: yO },
  { k: 'idv', cor: COR.idv, d: linha((i) => i.idv, yO), v: (i: Indices) => i.idv, y: yO },
  { k: 'ipo', cor: COR.ipo, d: linha((i) => i.ipo, yP), v: (i: Indices) => i.ipo, y: yP },
]);
const passoRotulo = computed(() => Math.max(1, Math.ceil(props.serie.length / 6)));
const marcas = [0, 0.25, 0.5, 0.75, 1];

// toque: mostra os valores do ciclo mais próximo
const sel = ref<number | null>(null);
const svg = ref<SVGSVGElement | null>(null);
function tocar(e: PointerEvent) {
  const r = svg.value!.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
  let melhor = 0, d = Infinity;
  props.serie.forEach((_, i) => { const dd = Math.abs(x(i) - px); if (dd < d) { d = dd; melhor = i; } });
  sel.value = sel.value === melhor ? null : melhor;
}
const ultimoComDado = computed(() => [...props.serie].reverse().find((s) => s.ind.examinadas > 0) ?? props.serie[props.serie.length - 1]);
const atual = computed(() => (sel.value !== null ? props.serie[sel.value] : ultimoComDado.value) ?? null);
</script>

<template>
  <div class="grafico">
    <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="Gráfico do histórico dos índices por ciclo" @pointerdown="tocar">
      <g class="eixo">
        <template v-for="m in marcas" :key="m">
          <line :x1="M.e" :x2="W - M.d" :y1="yO(m * maxOvos)" :y2="yO(m * maxOvos)" />
          <text :x="M.e - 4" :y="yO(m * maxOvos) + 3" text-anchor="end">{{ fmtNum(m * maxOvos, 0) }}</text>
          <text :x="W - M.d + 4" :y="yP(m * maxIpo) + 3" :fill="COR.ipo">{{ m * maxIpo }}%</text>
        </template>
      </g>
      <!-- armadilhas examinadas por ciclo -->
      <g>
        <rect v-for="(s, i) in serie" :key="'b' + i" :x="x(i) - 4" :width="8" :y="M.t + alt - (s.ind.examinadas / maxEx) * altBarras" :height="(s.ind.examinadas / maxEx) * altBarras" fill="#64748b" opacity=".55" rx="1.5" />
      </g>
      <line v-if="sel !== null" :x1="x(sel)" :x2="x(sel)" :y1="M.t" :y2="M.t + alt" stroke="#94a3b8" stroke-dasharray="3 3" />
      <g v-for="l in linhas" :key="l.k">
        <path :d="l.d" fill="none" :stroke="l.cor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
        <template v-for="(s, i) in serie" :key="l.k + i"><circle v-if="l.v(s.ind) !== null" :cx="x(i)" :cy="l.y(l.v(s.ind)!)" r="2.8" :fill="l.cor" /></template>
      </g>
      <g class="eixo">
        <template v-for="(s, i) in serie" :key="'r' + i">
          <text v-if="i % passoRotulo === 0 || i === serie.length - 1" :x="x(i)" :y="H - M.b + 18" text-anchor="middle">{{ dataBR(s.ciclo.inicio).slice(0, 5) }}</text>
        </template>
        <text :x="M.e" :y="H - 8" class="mudo">Barras: armadilhas examinadas no ciclo</text>
      </g>
    </svg>
    <div class="legenda-g">
      <span><i :style="{ background: COR.ido }" />IDO <small>ovos por positiva</small></span>
      <span><i :style="{ background: COR.idv }" />IDV <small>ovos por examinada</small></span>
      <span><i :style="{ background: COR.ipo }" />IPO <small>% positivas</small></span>
    </div>
    <p v-if="atual" class="valores">
      <b>{{ dataBR(atual.ciclo.inicio).slice(0, 5) }} a {{ dataBR(atual.ciclo.fim).slice(0, 5) }}</b> ·
      IPO {{ atual.ind.ipo === null ? 'sem dado' : fmtNum(atual.ind.ipo) + '%' }} · IDO {{ fmtNum(atual.ind.ido) }} · IDV {{ fmtNum(atual.ind.idv) }} ·
      {{ atual.ind.examinadas }} examinada(s)<template v-if="atual.ind.semDado">, {{ atual.ind.semDado }} sem dado</template>
      <small v-if="sel === null"> (toque no gráfico para ver outro ciclo)</small>
    </p>
  </div>
</template>

<style scoped>
.grafico svg{width:100%;height:auto;display:block;touch-action:pan-y;user-select:none}
.eixo line{stroke:#334155;stroke-width:1}
.eixo text{font-size:9.5px;fill:#94a3b8}
.eixo .mudo{font-size:9px;fill:#64748b}
.legenda-g{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;margin-top:4px}
.legenda-g span{display:inline-flex;align-items:center;gap:5px}
.legenda-g i{width:12px;height:4px;border-radius:2px;display:inline-block}
.legenda-g small{color:var(--mudo)}
.valores{font-size:12.5px;margin:6px 0 0;color:var(--texto)}
.valores small{color:var(--mudo)}
</style>
