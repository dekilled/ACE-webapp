<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { loja, cicloAtual, cicloPorIndice, indicesDoCiclo } from '../dados/loja';
import { montarRelatorio, imprimirHtml } from '../dados/relatorio';
import { dataBR } from '../util';

/** Relatório do ciclo para imprimir ou salvar em PDF. */
const atual = cicloAtual().indice;
// começa no último ciclo com armadilhas examinadas (o atual costuma estar em andamento)
const inicial = (() => { for (let k = 0; k < 8; k++) if (indicesDoCiclo(cicloPorIndice(atual - k)).geral.examinadas > 0) return atual - k; return atual; })();
const indice = ref(inicial);
const ciclo = computed(() => cicloPorIndice(indice.value));
const resumo = computed(() => indicesDoCiclo(ciclo.value).geral);
const o = reactive({ ondeAgir: true, historico: true, porArmadilha: true, observacoes: '' });
const erro = ref(''), gerando = ref(false);

async function imprimir() {
  erro.value = ''; gerando.value = true;
  try { await imprimirHtml(montarRelatorio(ciclo.value, o)); }
  catch (e) { erro.value = (e as Error).message; }
  finally { gerando.value = false; }
}
</script>

<template>
  <section class="tela">
    <p class="dica">Um relatório do ciclo em folha A4, para levar à coordenação ou à regional. Na janela de impressão, escolha a impressora ou <b>“Salvar como PDF”</b>.</p>
    <p v-if="!loja.config.municipio" class="aviso">Dica: preencha o nome do município e o código IBGE em <b>Equipe e ajustes</b> para saírem no cabeçalho.</p>
    <div class="cartao">
      <div class="ciclo-nav">
        <button class="secundario" aria-label="Ciclo anterior" @click="indice--">◀</button>
        <div><b>{{ indice === atual ? 'Ciclo atual' : 'Ciclo' }}</b><br>{{ dataBR(ciclo.inicio) }} a {{ dataBR(ciclo.fim) }}</div>
        <button class="secundario" aria-label="Próximo ciclo" :disabled="indice >= atual" @click="indice++">▶</button>
      </div>
      <p class="dica">{{ resumo.examinadas }} examinada(s) · {{ resumo.semDado }} sem dado · {{ resumo.pendentes }} pendente(s)</p>
      <p v-if="resumo.pendentes" class="aviso-ciclo">Ainda há {{ resumo.pendentes }} armadilha(s) pendente(s) neste ciclo: os índices podem mudar depois das contagens.</p>
    </div>
    <div class="cartao form">
      <h3>O que incluir</h3>
      <label class="marca"><input v-model="o.ondeAgir" type="checkbox"> “Onde agir” (alertas)</label>
      <label class="marca"><input v-model="o.historico" type="checkbox"> Gráfico do histórico</label>
      <label class="marca"><input v-model="o.porArmadilha" type="checkbox"> Tabela com cada armadilha</label>
      <label>Observações (opcional)<textarea v-model="o.observacoes" rows="3" placeholder="Ex.: chuvas fortes na semana; 2 armadilhas trocadas de imóvel; mutirão no bairro X."></textarea></label>
    </div>
    <p v-if="erro" class="erros">{{ erro }}</p>
    <div class="acoes"><button class="principal" :disabled="gerando" @click="imprimir">{{ gerando ? 'Preparando…' : 'Imprimir / salvar PDF' }}</button></div>
  </section>
</template>

<style scoped>
.marca{display:flex;align-items:center;gap:8px;min-height:40px}
.marca input{width:20px;height:20px;min-height:0}
textarea{width:100%;background:#161a21;color:var(--texto);border:1px solid var(--linha);border-radius:12px;padding:9px 12px;font:inherit}
</style>
