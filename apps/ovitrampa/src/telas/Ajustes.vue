<script setup lang="ts">
import { reactive, ref } from 'vue';
import { validarCiclo, cicloDe } from '@ovitrampa/core';
import { loja, salvarConfig, exportarBackup, importarBackup, marcarBackupFeito, agentesAtivos, cadastrarAgente, alterarAgente, definirAgenteAtual } from '../dados/loja';
import { dataBR, hojeISO } from '../util';

const f = reactive({ ...loja.config, ciclo: { ...loja.config.ciclo } });
const msg = ref(''), erro = ref('');
const entrada = ref<HTMLInputElement | null>(null);
const novoNome = ref(''), novaFuncao = ref<'agente' | 'laboratorio' | 'coordenacao'>('agente');
const FUNCOES = { agente: 'Agente de campo', laboratorio: 'Laboratório', coordenacao: 'Coordenação' } as const;
async function adicionar() {
  erro.value = ''; msg.value = '';
  try { const a = await cadastrarAgente(novoNome.value, novaFuncao.value); novoNome.value = ''; msg.value = `${a.nome} entrou na equipe ✓`; if (!loja.config.agenteAtualId) await definirAgenteAtual(a.id); }
  catch (e) { erro.value = (e as Error).message; }
}
async function eu(id: string) { await definirAgenteAtual(id); msg.value = 'Pronto! O seu nome vai entrar sozinho nos formulários.'; }
// renomear direto na lista (o Electron não tem a janelinha prompt())
const editando = ref<string | null>(null), nomeEditado = ref('');
function renomear(id: string, atual: string) { editando.value = id; nomeEditado.value = atual; }
async function salvarNome() {
  const n = nomeEditado.value.trim();
  if (editando.value && n) await alterarAgente(editando.value, { nome: n });
  editando.value = null;
}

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
      <h2>👥 Equipe</h2>
      <p class="dica">Cadastre cada pessoa uma vez. Depois, é só escolher quem está usando este aparelho: o nome entra sozinho na instalação, na coleta e na contagem.</p>
      <label>Quem está usando este aparelho?
        <select :value="loja.config.agenteAtualId" @change="eu(($event.target as HTMLSelectElement).value)">
          <option value="" disabled>Escolha seu nome…</option>
          <option v-for="a in agentesAtivos()" :key="a.id" :value="a.id">{{ a.nome }}</option>
        </select>
      </label>
      <ul class="lista" style="margin:12px 0">
        <li v-for="a in loja.agentes" :key="a.id" class="item" style="cursor:default" :style="{ opacity: a.ativo ? 1 : .55 }">
          <form v-if="editando === a.id" class="linha" style="flex:1" @submit.prevent="salvarNome"><input v-model="nomeEditado" aria-label="Novo nome" autofocus><button type="submit" class="principal">Salvar</button></form>
          <b v-else>{{ a.nome }}</b><span class="dica">{{ FUNCOES[a.funcao ?? 'agente'] }}{{ a.ativo ? '' : ' · saiu da equipe' }}</span>
          <span v-if="a.id === loja.config.agenteAtualId" class="etiqueta verde">este aparelho</span>
          <span style="margin-left:auto;display:flex;gap:6px">
            <button type="button" class="secundario" @click="renomear(a.id, a.nome)">Renomear</button>
            <button type="button" class="secundario" @click="alterarAgente(a.id, { ativo: !a.ativo })">{{ a.ativo ? 'Saiu da equipe' : 'Voltou' }}</button>
          </span>
        </li>
      </ul>
      <form class="linha" @submit.prevent="adicionar">
        <label>Nome<input v-model="novoNome" autocomplete="off" placeholder="Ex.: Maria das Graças"></label>
        <label>Função<select v-model="novaFuncao"><option value="agente">Agente de campo</option><option value="laboratorio">Laboratório</option><option value="coordenacao">Coordenação</option></select></label>
        <button type="submit" class="principal">＋ Adicionar</button>
      </form>
      <p class="dica">Quando a sincronização pelo Wi-Fi do PC ficar pronta, a equipe cadastrada aqui vai para todos os aparelhos. Por enquanto, a cópia de segurança leva a equipe junto.</p>
    </div>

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
      <div class="acoes"><button type="submit" class="principal">Salvar ajustes</button></div>
    </form>
  </section>
</template>
