<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { validarCiclo, cicloDe } from '@ovitrampa/core';
import { loja, salvarConfig, exportarBackup, importarBackup, marcarBackupFeito, agentesAtivos, cadastrarAgente, alterarAgente, definirAgenteAtual } from '../dados/loja';
import { dataBR, hojeISO } from '../util';

const f = reactive({ ...loja.config, ciclo: { ...loja.config.ciclo } });
const ATALHOS = [
  { t: 'Semanal', d: '7 dias', u: 'dias', q: 7 }, { t: 'Quinzenal', d: '14 dias', u: 'dias', q: 14 },
  { t: '15 dias', d: '10 ciclos/ano', u: 'dias', q: 15 }, { t: 'Mensal', d: '1 mês', u: 'meses', q: 1 },
] as const;
const atalho = (a: (typeof ATALHOS)[number]) => { f.ciclo.unidade = a.u; f.ciclo.quantidade = a.q; };
const cicloMudou = computed(() => f.ciclo.unidade !== loja.config.ciclo.unidade || f.ciclo.quantidade !== loja.config.ciclo.quantidade || f.ciclo.inicio !== loja.config.ciclo.inicio);
const temColetas = computed(() => loja.visitas.some((v) => v.tipo === 'coleta'));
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
    if (f.codigoIbge && !/^\d{7}$/.test(f.codigoIbge.trim())) throw new Error('O código IBGE do município tem 7 números.');
    await salvarConfig({ ciclo: { ...f.ciclo }, prazoPalhetaDias: f.prazoPalhetaDias, agentePadrao: f.agentePadrao, analistaPadrao: f.analistaPadrao,
      espacamentoM: f.espacamentoM, municipio: f.municipio.trim(), codigoIbge: f.codigoIbge.trim() });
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
    Object.assign(f, { ...loja.config, ciclo: { ...loja.config.ciclo } }); // a cópia pode ter trazido os ajustes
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
      <p class="dica">A norma (NT 3/2025) pede ciclo <b>semanal ou quinzenal</b> nas áreas prioritárias e <b>mensal</b> nas outras. Confirme com a coordenação.</p>
      <div class="chips">
        <button v-for="a in ATALHOS" :key="a.t" type="button" class="chip" :class="{ on: f.ciclo.unidade === a.u && f.ciclo.quantidade === a.q }" @click="atalho(a)">{{ a.t }}<small>{{ a.d }}</small></button>
      </div>
      <div class="linha">
        <label>Duração do ciclo<input v-model.number="f.ciclo.quantidade" type="number" min="1"></label>
        <label>Em<select v-model="f.ciclo.unidade"><option value="dias">dias</option><option value="meses">meses</option></select></label>
      </div>
      <label>Primeiro dia do ciclo 1<input v-model="f.ciclo.inicio" type="date"></label>
      <p class="dica">Com isso, o ciclo de hoje vai de {{ dataBR(cicloDe(hojeISO(), f.ciclo.quantidade >= 1 && f.ciclo.inicio ? f.ciclo : loja.config.ciclo).inicio) }}
        a {{ dataBR(cicloDe(hojeISO(), f.ciclo.quantidade >= 1 && f.ciclo.inicio ? f.ciclo : loja.config.ciclo).fim) }}.</p>
      <p v-if="cicloMudou && temColetas" class="aviso-ciclo">Atenção: já existem coletas registradas. Mudar a duração ou o início do ciclo reorganiza todo o histórico
        (as coletas passam a cair em outros ciclos e os índices antigos mudam). Combine com a coordenação antes de salvar.</p>
      <label>A palheta deve ser recolhida em até (dias)<input v-model.number="f.prazoPalhetaDias" type="number" min="1"></label>
      <p class="dica">A norma recomenda a troca da palheta <b>5 dias</b> depois da instalação, sem passar do prazo (a armadilha pode virar criadouro).</p>
      <h3>Grade de distribuição</h3>
      <div class="chips">
        <button v-for="m in [300, 400]" :key="m" type="button" class="chip" :class="{ on: f.espacamentoM === m }" @click="f.espacamentoM = m">{{ m }} m<small>entre armadilhas</small></button>
      </div>
      <p class="dica">Município infestado: uma armadilha a cada 300 ou 400 m, conforme a capacidade da equipe (NT 3/2025).</p>
      <h3>Município (para as etiquetas)</h3>
      <div class="linha">
        <label>Nome<input v-model="f.municipio" placeholder="Ex.: Botumirim" autocomplete="off"></label>
        <label>Código IBGE<input v-model="f.codigoIbge" inputmode="numeric" maxlength="7" placeholder="7 números" autocomplete="off"></label>
      </div>
      <p class="dica">O código IBGE vai na etiqueta da palheta, junto do número da armadilha e da data (NT 3/2025, item 4.9).</p>
      <div class="acoes"><button type="submit" class="principal">Salvar ajustes</button></div>
    </form>
  </section>
</template>
