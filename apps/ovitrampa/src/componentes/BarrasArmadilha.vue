<script setup lang="ts">
/**
 * Ovos da armadilha ciclo a ciclo (barras na cor da faixa). Sem dado = "×" roxo; pendente = barra vazia tracejada.
 * Serve também para mostrar ao morador como está o quintal dele.
 */
import { computed } from 'vue';
import { corDe, COR_SEM_DADO, type Ciclo, type PontoSerie } from '@ovitrampa/core';
import { dataBR, fmtNum } from '../util';

const props = defineProps<{ ciclos: Ciclo[]; serie: PontoSerie[] }>();
const W = 340, H = 130, M = { e: 26, d: 6, t: 14, b: 22 };
const pontos = computed(() => props.ciclos.map((c) => ({ c, p: props.serie.find((s) => s.ciclo === c.indice) ?? null })));
const max = computed(() => Math.max(10, ...props.serie.map((s) => s.ovos ?? 0)));
const larg = computed(() => (W - M.e - M.d) / Math.max(1, pontos.value.length));
const x = (i: number) => M.e + i * larg.value + larg.value * 0.18;
const bw = computed(() => larg.value * 0.64);
const y = (v: number) => H - M.b - (v / max.value) * (H - M.t - M.b);
const passo = computed(() => Math.max(1, Math.ceil(pontos.value.length / 6)));

const resumo = computed(() => {
  const ex = props.serie.filter((s) => s.estado === 'examinada' && s.ovos !== null);
  if (!ex.length) return null;
  const pos = ex.filter((s) => s.ovos! > 0), maior = ex.reduce((a, b) => (b.ovos! > a.ovos! ? b : a));
  const cMaior = props.ciclos.find((c) => c.indice === maior.ciclo);
  return { media: ex.reduce((s, p) => s + p.ovos!, 0) / ex.length, maior: maior.ovos!, quando: cMaior ? dataBR(cMaior.inicio).slice(0, 5) : '', pos: pos.length, ex: ex.length,
    semDado: props.serie.filter((s) => s.estado === 'sem_dado').length };
});
</script>

<template>
  <div class="barras-ov">
    <svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="Ovos da armadilha em cada ciclo">
      <line :x1="M.e" :x2="W - M.d" :y1="y(0)" :y2="y(0)" stroke="#475569" />
      <line :x1="M.e" :x2="W - M.d" :y1="y(max)" :y2="y(max)" stroke="#334155" stroke-dasharray="3 3" />
      <text :x="M.e - 4" :y="y(max) + 3" text-anchor="end" class="eixo">{{ fmtNum(max, 0) }}</text>
      <text :x="M.e - 4" :y="y(0) + 3" text-anchor="end" class="eixo">0</text>
      <g v-for="(d, i) in pontos" :key="d.c.indice">
        <template v-if="d.p?.estado === 'examinada'">
          <rect :x="x(i)" :width="bw" :y="d.p.ovos ? y(d.p.ovos) : y(0) - 2" :height="d.p.ovos ? y(0) - y(d.p.ovos) : 2" :fill="corDe(d.p.ovos) ?? COR_SEM_DADO" rx="2" />
          <text v-if="d.p.ovos" :x="x(i) + bw / 2" :y="y(d.p.ovos) - 3" text-anchor="middle" class="valor">{{ d.p.ovos }}</text>
        </template>
        <text v-else-if="d.p?.estado === 'sem_dado'" :x="x(i) + bw / 2" :y="y(0) - 4" text-anchor="middle" class="x" :fill="COR_SEM_DADO">×</text>
        <rect v-else-if="d.p?.estado === 'pendente'" :x="x(i)" :width="bw" :y="y(max * 0.25)" :height="y(0) - y(max * 0.25)" fill="none" stroke="#64748b" stroke-dasharray="3 2" rx="2" />
        <text v-if="i % passo === 0 || i === pontos.length - 1" :x="x(i) + bw / 2" :y="H - 6" text-anchor="middle" class="eixo">{{ dataBR(d.c.inicio).slice(0, 5) }}</text>
      </g>
    </svg>
    <p v-if="resumo" class="dica">Média <b>{{ fmtNum(resumo.media) }}</b> ovos · maior <b>{{ resumo.maior }}</b><template v-if="resumo.quando"> (ciclo de {{ resumo.quando }})</template> ·
      positiva em <b>{{ resumo.pos }} de {{ resumo.ex }}</b> ciclo(s)<template v-if="resumo.semDado"> · {{ resumo.semDado }} sem dado</template></p>
    <p v-else class="dica">Ainda sem palheta contada nesta armadilha.</p>
    <p class="legenda-mini"><span class="x" :style="{ color: COR_SEM_DADO }">×</span> sem dado (perdida, quebrada ou seca) · <span class="pend" /> aguardando coleta ou contagem</p>
  </div>
</template>

<style scoped>
.barras-ov svg{width:100%;height:auto;display:block}
.eixo{font-size:9px;fill:#94a3b8}
.valor{font-size:9px;fill:#e2e8f0;font-weight:700}
.x{font-size:15px;font-weight:800}
.legenda-mini{font-size:11px;color:var(--mudo);margin:2px 0 0}
.legenda-mini .x{font-size:13px}
.pend{display:inline-block;width:9px;height:9px;border:1px dashed #64748b;border-radius:2px;vertical-align:-1px}
</style>
