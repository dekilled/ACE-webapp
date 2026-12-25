<script setup lang="ts">
import { reactive, ref } from 'vue';
import { validarCiclo, cicloDe } from '@ovitrampa/core';
import { loja, salvarConfig, exportarBackup, importarBackup, marcarBackupFeito } from '../dados/loja';
import { dataBR, hojeISO } from '../util';

const f = reactive({ ...loja.config, ciclo: { ...loja.config.ciclo } });
const msg = ref(''), erro = ref('');
const entrada = ref<HTMLInputElement | null>(null);

async function salvar() {
  erro.value = ''; msg.value = '';
  try {
    validarCiclo(f.ciclo);
    if (!Number.isInteger(f.prazoPalhetaDias) || f.prazoPalhetaDias < 1) throw new Error('O prazo da palheta deve ser de 1 dia ou mais.');
    await salvarConfig({ ciclo: { ...f.ciclo }, prazoPalhetaDias: f.prazoPalhetaDias, agentePadrao: f.agentePadrao, analistaPadrao: f.analistaPadrao });
    msg.value = 'Ajustes salvos ✓';
  } catch (e) { erro.value = (e as Error).message; }
}

function baixar() {
  const blob = new Blob([exportarBackup()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `ovitrampas-copia-${hojeISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  void marcarBackupFeito();
  msg.value = 'Cópia de segurança baixada ✓ Guarde em um pen drive ou mande para o seu e-mail.';
}

async function restaurar(e: Event) {
  const arq = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!arq) return;
  erro.value = ''; msg.value = '';
  try {
    const r = await importarBackup(await arq.text());
    msg.value = `Cópia juntada: ${r.novos} registro(s) novo(s), ${r.atualizados} atualizado(s). Nada foi apagado.`;
  } catch (er) { erro.value = (er as Error).message; }
}
</script>

<template>
  <section>
    <p v-if="msg" class="ok-msg">{{ msg }}</p>
    <p v-if="erro" class="erros" role="alert">{{ erro }}</p>

    <div class="cartao">
      <h2>💾 Cópia de segurança</h2>
      <p class="dica">Os dados ficam guardados neste aparelho. Faça uma cópia toda semana e guarde fora dele.
        {{ loja.ultimoBackup ? `Última cópia: ${dataBR(loja.ultimoBackup)}.` : 'Nenhuma cópia feita ainda.' }}</p>
      <div class="acoes">
        <button class="principal" @click="baixar">Baixar cópia de segurança</button>
        <button class="secundario" @click="entrada?.click()">Juntar uma cópia salva</button>
        <input ref="entrada" type="file" accept=".json,application/json" hidden @change="restaurar">
      </div>
      <p class="dica">Juntar uma cópia nunca apaga nada: para cada registro, fica a versão mais recente.</p>
    </div>

    <form class="cartao form" @submit.prevent="salvar">
      <h2>⚙️ Ciclo e prazos</h2>
      <p class="dica">Valores provisórios. Ajuste quando a coordenação confirmar.</p>
      <div class="linha">
        <label>Duração do ciclo<input v-model.number="f.ciclo.quantidade" type="number" min="1"></label>
        <label>Em<select v-model="f.ciclo.unidade"><option value="dias">dias</option><option value="meses">meses</option></select></label>
      </div>
      <label>Primeiro dia do ciclo 1<input v-model="f.ciclo.inicio" type="date"></label>
      <p class="dica">Com isso, o ciclo de hoje vai de {{ dataBR(cicloDe(hojeISO(), f.ciclo.quantidade >= 1 && f.ciclo.inicio ? f.ciclo : loja.config.ciclo).inicio) }}
        a {{ dataBR(cicloDe(hojeISO(), f.ciclo.quantidade >= 1 && f.ciclo.inicio ? f.ciclo : loja.config.ciclo).fim) }}.</p>
      <label>A palheta deve ser recolhida em até (dias)<input v-model.number="f.prazoPalhetaDias" type="number" min="1"></label>
      <div class="linha">
        <label>Agente (já vem preenchido)<input v-model="f.agentePadrao" autocomplete="off"></label>
        <label>Quem conta os ovos<input v-model="f.analistaPadrao" autocomplete="off"></label>
      </div>
      <div class="acoes"><button type="submit" class="principal">Salvar ajustes</button></div>
    </form>
  </section>
</template>
