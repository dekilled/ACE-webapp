<script setup lang="ts">
import { computed, ref } from 'vue';
import QRCode from 'qrcode';
import { montarCodigoPalheta } from '@ovitrampa/core';
import { loja } from '../dados/loja';
import { dataBR, hojeISO } from '../util';

/**
 * Etiquetas conforme a NT 3/2025:
 * - pote (item 4.7): código único da armadilha, código do município, nome do município ou da Secretaria e aviso para não mexer;
 * - palheta (item 4.9): número da ovitrampa + código IBGE + data da instalação (também no QR, lido na coleta).
 */
const ativas = computed(() => [...loja.ovitrampas].filter((o) => o.ativa).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })));
const marcadas = ref<Set<string>>(new Set(ativas.value.map((o) => o.id)));
const data = ref(hojeISO());
const pote = ref(true), palheta = ref(true);
const erro = ref(''), gerando = ref(false);
const semIbge = computed(() => !loja.config.codigoIbge);

function alternar(id: string) { const s = new Set(marcadas.value); s.has(id) ? s.delete(id) : s.add(id); marcadas.value = s; }
function todas(sim: boolean) { marcadas.value = new Set(sim ? ativas.value.map((o) => o.id) : []); }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

async function imprimir() {
  erro.value = '';
  const lista = ativas.value.filter((o) => marcadas.value.has(o.id));
  if (!lista.length) { erro.value = 'Marque pelo menos uma armadilha.'; return; }
  if (!pote.value && !palheta.value) { erro.value = 'Escolha a etiqueta do pote, da palheta ou as duas.'; return; }
  gerando.value = true;
  try {
    const mun = esc(loja.config.municipio || 'Município'), ibge = esc(loja.config.codigoIbge || '');
    const qr = (t: string) => QRCode.toDataURL(t, { margin: 0, width: 240, errorCorrectionLevel: 'M' });
    let html = '';
    for (const o of lista) {
      const cod = esc(o.codigo);
      if (pote.value) {
        html += `<div class="pote"><img src="${await qr(o.codigo)}" alt=""><div><small>${mun}${ibge ? ' · IBGE ' + ibge : ''}</small>
          <b>${cod}</b><span>Monitoramento do mosquito da dengue</span><em>Por favor, não mexa!</em><small>Secretaria Municipal de Saúde</small></div></div>`;
      }
      if (palheta.value) {
        const cp = montarCodigoPalheta(loja.config.codigoIbge, o.codigo, data.value);
        html += `<div class="palheta"><img src="${await qr(cp)}" alt=""><div><b>${cod}</b><span>${ibge || '—'}</span><span>${esc(dataBR(data.value))}</span></div></div>`;
      }
    }
    const doc = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas</title><style>
      @page{margin:8mm}body{font-family:system-ui,sans-serif;margin:0;display:flex;flex-wrap:wrap;gap:4mm;align-content:flex-start}
      .pote{width:85mm;height:42mm;border:1px dashed #999;border-radius:3mm;display:flex;gap:3mm;padding:3mm;box-sizing:border-box;break-inside:avoid}
      .pote img{width:34mm;height:34mm;align-self:center}.pote div{display:flex;flex-direction:column;justify-content:center;gap:1mm;min-width:0}
      .pote b{font-size:22pt;line-height:1}.pote span{font-size:9pt}.pote em{font-style:normal;font-weight:800;font-size:12pt;color:#b00}.pote small{font-size:7.5pt;color:#444}
      .palheta{width:25mm;height:40mm;border:1px dashed #999;border-radius:2mm;padding:1.5mm;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:1mm;break-inside:avoid}
      .palheta img{width:21mm;height:21mm}.palheta div{display:flex;flex-direction:column;align-items:center;font-size:7pt;line-height:1.15}.palheta b{font-size:9pt}
    </style></head><body>${html}</body></html>`;
    // imprime por um iframe escondido: funciona no navegador e no app de computador
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    f.contentDocument!.open(); f.contentDocument!.write(doc); f.contentDocument!.close();
    await new Promise((r) => setTimeout(r, 300));
    f.contentWindow!.focus(); f.contentWindow!.print();
    setTimeout(() => f.remove(), 60_000);
  } catch (e) { erro.value = (e as Error).message; }
  finally { gerando.value = false; }
}
</script>

<template>
  <section class="tela">
    <p class="dica">Modelo da norma (NT 3/2025): no <b>pote</b>, o código da armadilha, o município e o aviso “Por favor, não mexa!”;
      na <b>palheta</b>, número da armadilha, código IBGE e data da instalação. O QR da palheta é o que você lê na coleta.</p>
    <p v-if="semIbge" class="aviso">Falta o código IBGE do município: preencha em <b>Equipe e ajustes</b> para ele sair na etiqueta da palheta.</p>
    <div class="cartao form">
      <label>Data da instalação (vai na palheta)<input v-model="data" type="date"></label>
      <div class="chips">
        <button type="button" class="chip" :class="{ on: pote }" @click="pote = !pote">Pote<small>8,5 × 4,2 cm</small></button>
        <button type="button" class="chip" :class="{ on: palheta }" @click="palheta = !palheta">Palheta<small>2,5 × 4 cm</small></button>
      </div>
    </div>
    <div class="cartao">
      <div class="linha-titulo"><h3>Armadilhas ({{ marcadas.size }} de {{ ativas.length }})</h3>
        <button type="button" class="voltar" @click="todas(marcadas.size < ativas.length)">{{ marcadas.size < ativas.length ? 'Marcar todas' : 'Desmarcar' }}</button></div>
      <p v-if="!ativas.length" class="dica">Nenhuma armadilha cadastrada ainda.</p>
      <label v-for="o in ativas" :key="o.id" class="marca"><input type="checkbox" :checked="marcadas.has(o.id)" @change="alternar(o.id)"> <b>{{ o.codigo }}</b></label>
    </div>
    <p v-if="erro" class="erro">{{ erro }}</p>
    <div class="acoes"><button type="button" class="principal" :disabled="gerando || !ativas.length" @click="imprimir">{{ gerando ? 'Preparando…' : 'Imprimir etiquetas' }}</button></div>
  </section>
</template>

<style scoped>
.linha-titulo{display:flex;justify-content:space-between;align-items:center;gap:8px}
.marca{display:flex;align-items:center;gap:8px;padding:6px 2px;min-height:40px}
.marca input{width:20px;height:20px;min-height:0}
</style>
