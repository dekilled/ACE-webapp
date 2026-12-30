/**
 * Estado do app e as ações de preenchimento. As regras vêm de @ovitrampa/core;
 * aqui só se junta tudo e se grava no aparelho.
 */
import { reactive } from 'vue';
import {
  importarMapaSvg, localizarQuarteirao, verificarEspacamento, validarInstalacao, encerrarInstalacao,
  validarOvos, validarAnalise, amostraDe, calcularIndices, indicesPorGrupo, cicloDe, CICLO_PADRAO, palhetaDeOutraArmadilha, ESPACAMENTO_M, agendaDaArmadilha, alertasDaArmadilha,
  type PontoSerie, type Alerta,
  type TipoImovel, type PassoAgenda,
  type Agente, type Bairro, type Ovitrampa, type Instalacao, type Visita, type Leitura, type AnaliseLab,
  type MapaImportado, type CicloConfig, type Ciclo, type SituacaoVisita, type Amostra, type Indices,
  type MotivoFimInstalacao, type SituacaoAnalise, type ConflitoEspacamento,
} from '@ovitrampa/core';
import { COLECOES, gravar, gravarChave, lerChave, lerTodos, pedirArmazenamentoPersistente, type Colecao } from './banco';
import { agoraISO, hojeISO, novoId, somarDias } from '../util';

export interface Configuracao {
  ciclo: CicloConfig;
  /** Dias até a palheta precisar ser recolhida (a confirmar com a equipe). */
  prazoPalhetaDias: number;
  agentePadrao: string;
  analistaPadrao: string;
  /** Quem usa este aparelho (fica só neste aparelho; não vai na sincronização). */
  agenteAtualId: string;
  dispositivoId: string;
  proximoCodigo: number;
  /** Distância entre armadilhas na grade: 300 ou 400 m (NT 3/2025, item 4.12). */
  espacamentoM: number;
  /** Para as etiquetas (NT 3/2025, itens 4.7 e 4.9). */
  municipio: string;
  codigoIbge: string;
}

const CONFIG_PADRAO = (): Configuracao => ({
  ciclo: { ...CICLO_PADRAO }, prazoPalhetaDias: 5, agentePadrao: '', analistaPadrao: '', agenteAtualId: '', dispositivoId: novoId(), proximoCodigo: 1,
  espacamentoM: ESPACAMENTO_M, municipio: '', codigoIbge: '',
});

type Registros = { bairros: Bairro[]; agentes: Agente[]; ovitrampas: Ovitrampa[]; instalacoes: Instalacao[]; visitas: Visita[]; leituras: Leitura[]; analises: AnaliseLab[] };

export const loja = reactive({
  pronto: false,
  erroCarregar: '',
  bairros: [] as Bairro[],
  agentes: [] as Agente[],
  ovitrampas: [] as Ovitrampa[],
  instalacoes: [] as Instalacao[],
  visitas: [] as Visita[],
  leituras: [] as Leitura[],
  analises: [] as AnaliseLab[],
  config: CONFIG_PADRAO(),
  mapaSvg: '',
  mapa: null as MapaImportado | null,
  ultimoBackup: '' as string,
});

// ---------- carregar e gravar ----------

export async function carregar(): Promise<void> {
  try {
    for (const c of COLECOES) (loja as unknown as Registros)[c] = (await lerTodos(c)) as never;
    loja.config = { ...CONFIG_PADRAO(), ...((await lerChave<Configuracao>('config')) ?? {}) };
    await gravarChave('config', loja.config);
    loja.ultimoBackup = (await lerChave<string>('ultimoBackup')) ?? '';
    const svg = await lerChave<string>('mapaSvg');
    if (svg) { loja.mapaSvg = svg; try { loja.mapa = importarMapaSvg(svg); } catch { loja.mapa = null; } }
    void pedirArmazenamentoPersistente();
    loja.pronto = true;
  } catch (e) {
    loja.erroCarregar = (e as Error).message;
  }
}

/** Grava um registro novo ou alterado, com o rastreio (quando, em que aparelho). */
async function salvar<T extends { id: string; criadoEm?: string; atualizadoEm?: string; dispositivoId?: string }>(c: Colecao, obj: T): Promise<T> {
  const agora = agoraISO();
  const reg = { ...obj, criadoEm: obj.criadoEm || agora, atualizadoEm: agora, dispositivoId: loja.config.dispositivoId } as T;
  await gravar(c, reg);
  const lista = (loja as unknown as Registros)[c] as unknown as T[];
  const i = lista.findIndex((x) => x.id === reg.id);
  if (i >= 0) lista[i] = reg; else lista.push(reg);
  return reg;
}

export async function salvarConfig(parcial: Partial<Configuracao>): Promise<void> {
  loja.config = { ...loja.config, ...parcial };
  await gravarChave('config', loja.config);
}

// ---------- agentes ----------

export const agentesAtivos = () => loja.agentes.filter((a) => a.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
export const agenteAtual = () => loja.agentes.find((a) => a.id === loja.config.agenteAtualId && a.ativo);
/** Nome para preencher os formulários: quem usa o aparelho, ou o último digitado. */
export const nomeAgenteAtual = () => agenteAtual()?.nome ?? loja.config.agentePadrao;

export async function cadastrarAgente(nome: string, funcao: Agente['funcao'] = 'agente'): Promise<Agente> {
  const n = nome.trim();
  if (!n) throw new Error('Digite o nome.');
  const igual = loja.agentes.find((a) => a.nome.toLowerCase() === n.toLowerCase());
  if (igual) { if (!igual.ativo) return salvar('agentes', { ...igual, ativo: true }); throw new Error(`${n} já está na lista.`); }
  return salvar('agentes', { id: novoId(), nome: n, funcao, ativo: true } as Agente);
}
export async function alterarAgente(id: string, mudancas: Partial<Pick<Agente, 'nome' | 'funcao' | 'ativo'>>): Promise<void> {
  const a = loja.agentes.find((x) => x.id === id);
  if (a) await salvar('agentes', { ...a, ...mudancas });
}
export async function definirAgenteAtual(id: string): Promise<void> { await salvarConfig({ agenteAtualId: id }); }

// ---------- mapa ----------

export async function importarMapa(texto: string): Promise<MapaImportado> {
  const mapa = importarMapaSvg(texto); // lança erro com mensagem clara se o arquivo não servir
  for (const b of mapa.bairros) {
    if (b.nome && !loja.bairros.some((x) => x.nome.toLowerCase() === b.nome.toLowerCase()))
      await salvar('bairros', { id: novoId(), nome: b.nome } as Bairro);
  }
  loja.mapaSvg = texto;
  loja.mapa = mapa;
  await gravarChave('mapaSvg', texto);
  return mapa;
}

export function bairroPorNome(nome: string): Bairro | undefined {
  return loja.bairros.find((b) => b.nome.toLowerCase() === nome.trim().toLowerCase());
}

export async function garantirBairro(nome: string): Promise<Bairro> {
  return bairroPorNome(nome) ?? (await salvar('bairros', { id: novoId(), nome: nome.trim() } as Bairro));
}

export const nomeBairro = (id: string) => loja.bairros.find((b) => b.id === id)?.nome ?? '—';

/** Sugere bairro e quarteirão pela posição, usando o mapa importado. */
export function sugerirLocal(lat: number, lng: number): { bairro: string; quarteirao: string } | null {
  if (!loja.mapa) return null;
  const q = localizarQuarteirao(loja.mapa, lat, lng);
  return q ? { bairro: q.bairro, quarteirao: q.numero } : null;
}

/** Nome da rua mais perto da posição (até ~60 m), para adiantar o endereço. */
export function ruaMaisProxima(lat: number, lng: number): string | null {
  const g = loja.mapa?.georreferencia;
  if (!g || !loja.mapa) return null;
  const p = g.paraXY(lat, lng), limite = 60 / g.metrosPorPixel;
  let melhor: { nome: string; d: number } | null = null;
  for (const r of loja.mapa.ruas) {
    if (!r.nome) continue;
    for (const l of r.linhasXY) for (let i = 1; i < l.length; i++) {
      const a = l[i - 1]!, b = l[i]!, dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
      const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
      if (d < limite && (!melhor || d < melhor.d)) melhor = { nome: r.nome, d };
    }
  }
  return melhor?.nome ?? null;
}

export function conflitosEspacamento(lat: number, lng: number, ignorarId?: string): (ConflitoEspacamento & { codigo: string })[] {
  const ativas = loja.ovitrampas.filter((o) => o.ativa && o.id !== ignorarId);
  return verificarEspacamento({ lat, lng }, ativas, loja.config.espacamentoM || ESPACAMENTO_M).map((c) => ({ ...c, codigo: ativas.find((o) => o.id === c.id)?.codigo ?? '' }));
}

// ---------- consultas ----------

export const ovitrampa = (id: string) => loja.ovitrampas.find((o) => o.id === id);
export const instalacaoAtual = (ovId: string) =>
  loja.instalacoes.filter((i) => i.ovitrampaId === ovId && !i.dataFim).sort((a, b) => b.dataInstalacao.localeCompare(a.dataInstalacao))[0];
export const visitasDe = (ovId: string) => loja.visitas.filter((v) => v.ovitrampaId === ovId).sort((a, b) => b.dataHora.localeCompare(a.dataHora));
export const leituraDe = (visitaId: string) => loja.leituras.find((l) => l.visitaId === visitaId);
export const analiseDe = (leituraId: string) => loja.analises.find((a) => a.leituraId === leituraId);

export function cicloAtual(): Ciclo { return cicloDe(hojeISO(), loja.config.ciclo); }
export function cicloPorIndice(indice: number): Ciclo {
  // anda dia a dia a partir de um ciclo conhecido até achar o índice pedido
  let c = cicloAtual();
  for (let guarda = 0; c.indice !== indice && guarda < 5000; guarda++)
    c = cicloDe(c.indice < indice ? somarDias(c.fim, 1) : somarDias(c.inicio, -1), loja.config.ciclo);
  return c;
}

const noCiclo = (iso: string, c: Ciclo) => iso.slice(0, 10) >= c.inicio && iso.slice(0, 10) <= c.fim;

export function coletasNoCiclo(ovId: string, c: Ciclo): Visita[] {
  return loja.visitas.filter((v) => v.ovitrampaId === ovId && v.tipo === 'coleta' && noCiclo(v.dataHora, c));
}

/** As duas próximas visitas da armadilha (recolher a palheta / pôr palheta nova no próximo ciclo). */
export function agendaDe(ovId: string): [PassoAgenda, PassoAgenda] | null {
  const inst = instalacaoAtual(ovId);
  if (!inst) return null;
  const coletas = loja.visitas.filter((v) => v.ovitrampaId === ovId && v.instalacaoId === inst.id && v.tipo === 'coleta').map((v) => v.dataHora);
  return agendaDaArmadilha({ hoje: hojeISO(), dataInstalacao: inst.dataInstalacao, coletas, ciclo: loja.config.ciclo, prazoDias: loja.config.prazoPalhetaDias });
}

/** Quando a palheta atual precisa ser recolhida (pela agenda: no ciclo atual, ou no próximo se já foi recolhida). */
export function vencimentoDaPalheta(ovId: string): string | null {
  const a = agendaDe(ovId);
  return a ? (a.find((p) => p.acao !== 'por_palheta')?.data ?? null) : null;
}

/** Instalações de uma armadilha que estiveram ativas em algum momento do ciclo (a mais recente primeiro). */
function instalacoesNoCiclo(ovId: string, c: Ciclo): Instalacao[] {
  return loja.instalacoes.filter((i) => i.ovitrampaId === ovId && i.dataInstalacao.slice(0, 10) <= c.fim && (!i.dataFim || i.dataFim.slice(0, 10) >= c.inicio))
    .sort((a, b) => b.dataInstalacao.localeCompare(a.dataInstalacao));
}

/** Armadilhas ativas cuja palheta já deve ser recolhida (hoje ou atrasada), pela agenda. */
export function paraColetarHoje(): Ovitrampa[] {
  const hoje = hojeISO();
  return loja.ovitrampas.filter((o) => { if (!o.ativa) return false; const a = agendaDe(o.id); return !!a && a[0].acao !== 'por_palheta' && a[0].data <= hoje; });
}

/** Armadilhas que estavam instaladas em algum momento do ciclo. */
function armadilhasDoCiclo(c: Ciclo): Ovitrampa[] {
  return loja.ovitrampas.filter((o) => instalacoesNoCiclo(o.id, c).length > 0);
}

export interface AmostraDoCiclo extends Amostra { ovitrampaId: string; bairro: string; quarteirao: string; visitaId?: string; tipoImovel?: TipoImovel }

/**
 * Uma amostra por coleta no ciclo; armadilha sem coleta no ciclo entra como "pendente" (nunca como zero).
 * Bairro, quarteirão e tipo de imóvel são os da instalação daquela época: se a armadilha mudou de casa, o histórico fica onde foi colhido.
 * Armadilha retirada no ciclo (desativada) sem nenhuma coleta conta como "sem dado", e não como pendente para sempre.
 */
export function amostrasDoCiclo(c: Ciclo): AmostraDoCiclo[] {
  const out: AmostraDoCiclo[] = [];
  for (const o of armadilhasDoCiclo(c)) {
    const insts = instalacoesNoCiclo(o.id, c);
    const local = (i: Instalacao | undefined) => ({ ovitrampaId: o.id, bairro: nomeBairro(i?.bairroId ?? o.bairroId), quarteirao: i?.quarteirao || o.quarteirao, tipoImovel: i?.tipoImovel });
    const coletas = coletasNoCiclo(o.id, c);
    if (!coletas.length) {
      const retirada = insts.every((i) => i.dataFim && i.dataFim.slice(0, 10) <= c.fim) && !instalacaoAtual(o.id);
      out.push({ ...local(insts[0]), estado: retirada ? 'sem_dado' : 'pendente', ovos: null });
      continue;
    }
    for (const v of coletas) out.push({ ...local(loja.instalacoes.find((i) => i.id === v.instalacaoId) ?? insts[0]), visitaId: v.id, ...amostraDe(v, leituraDe(v.id)) });
  }
  return out;
}

/** Junta as amostras de uma mesma armadilha no ciclo (duas coletas no mesmo ciclo contam como UMA armadilha examinada, com a soma dos ovos). */
export function porArmadilha(amostras: AmostraDoCiclo[]): AmostraDoCiclo[] {
  const m = new Map<string, AmostraDoCiclo[]>();
  for (const a of amostras) (m.get(a.ovitrampaId) ?? m.set(a.ovitrampaId, []).get(a.ovitrampaId)!).push(a);
  return [...m.values()].map((as) => {
    const ex = as.filter((a) => a.estado === 'examinada'), ult = as[as.length - 1]!;
    if (ex.length) return { ...ult, estado: 'examinada' as const, ovos: ex.reduce((s, a) => s + (a.ovos ?? 0), 0) };
    if (as.some((a) => a.estado === 'pendente')) return { ...ult, estado: 'pendente' as const, ovos: null };
    return { ...ult, estado: 'sem_dado' as const, ovos: null };
  });
}

export function indicesDoCiclo(c: Ciclo): { geral: Indices; porBairro: Map<string, Indices> } {
  const a = porArmadilha(amostrasDoCiclo(c));
  return { geral: calcularIndices(a), porBairro: indicesPorGrupo(a, (x) => x.bairro || 'Sem bairro') };
}

/** Ovos da armadilha no ciclo (soma das leituras); null = sem dado. */
export function ovosNoCiclo(ovId: string, c: Ciclo): number | null {
  const ex = amostrasDoCiclo(c).filter((a) => a.ovitrampaId === ovId && a.estado === 'examinada');
  return ex.length ? ex.reduce((s, a) => s + (a.ovos ?? 0), 0) : null;
}

// ---------- histórico e "Onde agir" ----------

/** Ciclos do primeiro com armadilha instalada até o atual (no máximo `limite`, os mais recentes). */
export function ciclosComDados(limite = 120): Ciclo[] {
  const primeira = loja.instalacoes.map((i) => i.dataInstalacao.slice(0, 10)).sort()[0];
  const atual = cicloAtual();
  if (!primeira) return [atual];
  const ini = Math.max(cicloDe(primeira, loja.config.ciclo).indice, atual.indice - limite + 1);
  const out: Ciclo[] = [];
  let c = cicloPorIndice(ini);
  for (let g = 0; g < limite && c.indice <= atual.indice; g++) { out.push(c); c = cicloDe(somarDias(c.fim, 1), loja.config.ciclo); }
  return out;
}

/** Série de cada armadilha nos ciclos dados (um ponto por ciclo em que ela estava instalada). */
export function seriesDasArmadilhas(ciclos: Ciclo[]): Map<string, PontoSerie[]> {
  const m = new Map<string, PontoSerie[]>();
  for (const c of ciclos) {
    const porOv = new Map<string, AmostraDoCiclo[]>();
    for (const a of amostrasDoCiclo(c)) (porOv.get(a.ovitrampaId) ?? porOv.set(a.ovitrampaId, []).get(a.ovitrampaId)!).push(a);
    for (const [id, as] of porOv) {
      const ex = as.filter((a) => a.estado === 'examinada');
      const p: PontoSerie = ex.length ? { ciclo: c.indice, estado: 'examinada', ovos: ex.reduce((s, a) => s + (a.ovos ?? 0), 0) }
        : as.some((a) => a.estado === 'pendente') ? { ciclo: c.indice, estado: 'pendente', ovos: null } : { ciclo: c.indice, estado: 'sem_dado', ovos: null };
      (m.get(id) ?? m.set(id, []).get(id)!).push(p);
    }
  }
  return m;
}

export interface AlertaArmadilha extends Alerta { ovitrampaId: string }
/** Alertas juntados por armadilha: uma linha por armadilha, com o motivo mais grave primeiro. */
export function armadilhasParaAgir(): { ovitrampaId: string; gravidade: number; alertas: AlertaArmadilha[] }[] {
  const m = new Map<string, AlertaArmadilha[]>();
  for (const a of alertasOndeAgir()) (m.get(a.ovitrampaId) ?? m.set(a.ovitrampaId, []).get(a.ovitrampaId)!).push(a);
  return [...m.entries()].map(([ovitrampaId, alertas]) => ({ ovitrampaId, alertas, gravidade: Math.max(...alertas.map((a) => a.gravidade)) }))
    .sort((a, b) => b.gravidade - a.gravidade || b.alertas.length - a.alertas.length);
}
/** Alertas das armadilhas ativas, olhando os últimos 12 ciclos (o mesmo período do gráfico da ficha). Mais graves primeiro. */
export function alertasOndeAgir(): AlertaArmadilha[] {
  const series = seriesDasArmadilhas(ciclosComDados(12));
  const out: AlertaArmadilha[] = [];
  for (const o of loja.ovitrampas) {
    if (!o.ativa || !instalacaoAtual(o.id)) continue;
    for (const a of alertasDaArmadilha(series.get(o.id) ?? [])) out.push({ ...a, ovitrampaId: o.id });
  }
  return out.sort((a, b) => b.gravidade - a.gravidade || a.tipo.localeCompare(b.tipo));
}

/** Índices de cada ciclo, com filtro opcional (bairro, tipo de imóvel). */
export function serieDeIndices(ciclos: Ciclo[], filtro?: (a: AmostraDoCiclo) => boolean): { ciclo: Ciclo; ind: Indices }[] {
  return ciclos.map((c) => { const a = porArmadilha(amostrasDoCiclo(c)); return { ciclo: c, ind: calcularIndices(filtro ? a.filter(filtro) : a) }; });
}

// ---------- ações de preenchimento ----------

export interface DadosNovaArmadilha {
  codigo: string;
  lat: number | null;
  lng: number | null;
  bairro: string;
  quarteirao: string;
  endereco: string;
  pontoNoQuintal: string;
  tipoImovel: TipoImovel | '';
  moradorNome: string;
  moradorTelefone: string;
  termoAssinado: boolean;
  termoData: string;
  dataInstalacao: string;
  agente: string;
  codigoPalheta: string;
}

export function proximoCodigo(): string {
  let n = loja.config.proximoCodigo;
  while (loja.ovitrampas.some((o) => o.codigo === `OV-${String(n).padStart(3, '0')}`)) n++;
  return `OV-${String(n).padStart(3, '0')}`;
}

export function validarNovaArmadilha(d: DadosNovaArmadilha): string[] {
  const erros: string[] = [];
  if (!d.codigo.trim()) erros.push('Informe o código da armadilha.');
  else if (loja.ovitrampas.some((o) => o.codigo.toLowerCase() === d.codigo.trim().toLowerCase())) erros.push(`Já existe uma armadilha com o código ${d.codigo}.`);
  if (d.lat === null || d.lng === null) erros.push('Marque o local da armadilha no mapa (ou digite a latitude e a longitude).');
  if (!d.bairro.trim()) erros.push('Informe o bairro.');
  if (!d.quarteirao.trim()) erros.push('Informe o quarteirão.');
  if (!d.agente.trim()) erros.push('Informe o agente.');
  if (d.dataInstalacao && d.dataInstalacao.slice(0, 10) > hojeISO()) erros.push('A data da instalação não pode ser no futuro.');
  erros.push(...validarInstalacao({
    endereco: d.endereco, moradorNome: d.moradorNome, dataInstalacao: d.dataInstalacao,
    termo: { assinado: d.termoAssinado, data: d.termoAssinado ? d.termoData || undefined : undefined },
  }));
  return erros;
}

/** Cadastra a armadilha, a instalação e a visita de instalação. */
export async function cadastrarArmadilha(d: DadosNovaArmadilha): Promise<Ovitrampa> {
  const erros = validarNovaArmadilha(d);
  if (erros.length) throw new Error(erros.join('\n'));
  const bairro = await garantirBairro(d.bairro);
  const ov = await salvar('ovitrampas', {
    id: novoId(), codigo: d.codigo.trim().toUpperCase(), bairroId: bairro.id, quarteirao: d.quarteirao.trim(),
    lat: d.lat!, lng: d.lng!, ativa: true,
  } as Ovitrampa);
  const inst = await salvar('instalacoes', {
    id: novoId(), ovitrampaId: ov.id, endereco: d.endereco.trim(), bairroId: bairro.id, quarteirao: d.quarteirao.trim(),
    pontoNoQuintal: d.pontoNoQuintal.trim() || undefined, tipoImovel: d.tipoImovel || undefined, moradorNome: d.moradorNome.trim(),
    moradorTelefone: d.moradorTelefone.trim() || undefined, termo: { assinado: true, data: d.termoData },
    dataInstalacao: d.dataInstalacao, responsavelAgente: d.agente.trim(), lat: d.lat!, lng: d.lng!,
  } as Instalacao);
  await salvar('visitas', {
    id: novoId(), ovitrampaId: ov.id, instalacaoId: inst.id, tipo: 'instalacao', dataHora: d.dataInstalacao.length === 10 ? `${d.dataInstalacao}T08:00:00` : d.dataInstalacao,
    agente: d.agente.trim(), situacao: 'ok', codigoPalheta: d.codigoPalheta.trim() || undefined,
  } as Visita);
  const n = Number(ov.codigo.replace(/\D/g, ''));
  if (Number.isFinite(n) && n >= loja.config.proximoCodigo) await salvarConfig({ proximoCodigo: n + 1 });
  if (!loja.config.agentePadrao) await salvarConfig({ agentePadrao: d.agente.trim() });
  return ov;
}

export interface DadosColeta { ovitrampaId: string; dataHora: string; agente: string; situacao: SituacaoVisita; codigoPalheta: string; observacao: string }

export async function registrarColeta(d: DadosColeta): Promise<Visita> {
  const inst = instalacaoAtual(d.ovitrampaId);
  if (!inst) throw new Error('Esta armadilha não está instalada em nenhum imóvel no momento.');
  if (!d.agente.trim()) throw new Error('Informe o agente.');
  if (d.situacao === 'ok' && !d.codigoPalheta.trim()) throw new Error('Informe o código da palheta recolhida.');
  if (d.dataHora.slice(0, 10) < inst.dataInstalacao.slice(0, 10)) throw new Error('A coleta não pode ser antes da instalação.');
  if (d.dataHora.slice(0, 10) > hojeISO()) throw new Error('A data da coleta não pode ser no futuro.');
  const outra = d.codigoPalheta.trim() ? palhetaDeOutraArmadilha(d.codigoPalheta, ovitrampa(d.ovitrampaId)?.codigo ?? '') : null;
  if (outra) throw new Error(`Esta palheta é da ${outra}, não da ${ovitrampa(d.ovitrampaId)?.codigo}. Confira se pegou a palheta certa.`);
  const usada = d.codigoPalheta.trim() ? palhetaJaUsada(d.codigoPalheta) : undefined;
  if (usada && d.situacao === 'ok') throw new Error(`A palheta ${d.codigoPalheta.trim()} já foi registrada em outra coleta (${ovitrampa(usada.ovitrampaId)?.codigo ?? ''}). Confira o QR.`);
  const v = await salvar('visitas', {
    id: novoId(), ovitrampaId: d.ovitrampaId, instalacaoId: inst.id, tipo: 'coleta', dataHora: d.dataHora,
    agente: d.agente.trim(), situacao: d.situacao, codigoPalheta: d.codigoPalheta.trim() || undefined, observacao: d.observacao.trim() || undefined,
  } as Visita);
  if (!agenteAtual()) await salvarConfig({ agentePadrao: d.agente.trim() });
  return v;
}

/** Coleta no caso mais comum: palheta recolhida, agora, por quem usa o aparelho. */
export async function coletaRapida(ovitrampaId: string, codigoPalheta: string): Promise<Visita> {
  const agente = nomeAgenteAtual();
  if (!agente) throw new Error('Diga quem está usando este aparelho (em Ajustes) antes de coletar.');
  return registrarColeta({ ovitrampaId, dataHora: agoraISO(), agente, situacao: 'ok', codigoPalheta, observacao: '' });
}

const normalizarCodigo = (c: string) => c.trim().toUpperCase();

/** Palheta já usada em outra coleta (o QR deveria ser único). */
export function palhetaJaUsada(codigo: string): Visita | undefined {
  const c = normalizarCodigo(codigo);
  return loja.visitas.find((v) => v.codigoPalheta && normalizarCodigo(v.codigoPalheta) === c);
}

/** Acha a coleta de uma palheta (pelo QR) que ainda espera a contagem. */
export function coletaPorPalheta(codigo: string): Visita | undefined {
  const c = normalizarCodigo(codigo);
  return coletasAguardandoContagem().find((v) => v.codigoPalheta && normalizarCodigo(v.codigoPalheta) === c);
}

/** Coletas com palheta boa que ainda não tiveram os ovos contados. */
export function coletasAguardandoContagem(): Visita[] {
  return loja.visitas.filter((v) => v.tipo === 'coleta' && v.situacao === 'ok' && !leituraDe(v.id)).sort((a, b) => a.dataHora.localeCompare(b.dataHora));
}

export async function registrarLeitura(visitaId: string, ovos: number, dataAnalise: string, analista: string): Promise<Leitura> {
  validarOvos(ovos);
  if (!analista.trim()) throw new Error('Informe quem fez a contagem.');
  if (leituraDe(visitaId)) throw new Error('Esta palheta já foi contada. Para mudar o número, use "corrigir" no histórico da armadilha.');
  const v = loja.visitas.find((x) => x.id === visitaId);
  if (!v || v.tipo !== 'coleta' || v.situacao !== 'ok') throw new Error('Só dá para contar palheta de uma coleta com a palheta recolhida.');
  if (dataAnalise.slice(0, 10) < v.dataHora.slice(0, 10)) throw new Error('A contagem não pode ser antes da coleta.');
  if (dataAnalise.slice(0, 10) > hojeISO()) throw new Error('A data da contagem não pode ser no futuro.');
  const l = await salvar('leituras', { id: novoId(), visitaId, ovos, dataAnalise, analista: analista.trim() } as Leitura);
  await salvarConfig({ analistaPadrao: analista.trim() });
  if (ovos > 0) await salvar('analises', { id: novoId(), leituraId: l.id, situacao: 'aguardando_identificacao' } as AnaliseLab);
  return l;
}

/** Corrige o número de ovos de uma palheta já contada (erro de digitação). Fica registrado quem corrigiu e quando. */
export async function corrigirLeitura(leituraId: string, ovos: number, quem: string): Promise<Leitura> {
  validarOvos(ovos);
  const l = loja.leituras.find((x) => x.id === leituraId);
  if (!l) throw new Error('Contagem não encontrada.');
  if (!quem.trim()) throw new Error('Informe quem está corrigindo.');
  const nova = await salvar('leituras', { ...l, ovos, analista: l.analista === quem.trim() ? l.analista : `${l.analista} (corrigido por ${quem.trim()})` });
  if (ovos > 0 && !analiseDe(l.id)) await salvar('analises', { id: novoId(), leituraId: l.id, situacao: 'aguardando_identificacao' } as AnaliseLab);
  return nova;
}

/** Leituras com ovos cuja espécie ainda não foi identificada. */
export function leiturasAguardandoIdentificacao(): Leitura[] {
  return loja.leituras.filter((l) => l.ovos > 0 && analiseDe(l.id)?.situacao === 'aguardando_identificacao');
}

export interface DadosAnalise { situacao: SituacaoAnalise; larvasExaminadas?: number; aegypti?: number; albopictus?: number; outras?: number; dataIdentificacao?: string; analista?: string }

export async function registrarAnalise(leituraId: string, d: DadosAnalise): Promise<AnaliseLab> {
  const limpo: DadosAnalise = d.situacao === 'identificada' ? d : { situacao: d.situacao, dataIdentificacao: d.dataIdentificacao, analista: d.analista };
  const erros = validarAnalise(limpo);
  if (erros.length) throw new Error(erros.join('\n'));
  const atual = analiseDe(leituraId);
  return salvar('analises', { ...(atual ?? { id: novoId(), leituraId }), ...limpo } as AnaliseLab);
}

/** Mudança de imóvel: encerra a instalação atual e abre outra (o histórico continua). */
export async function trocarDeCasa(ovId: string, motivo: MotivoFimInstalacao, nova: Omit<DadosNovaArmadilha, 'codigo' | 'bairro' | 'quarteirao'> & { bairro: string; quarteirao: string }): Promise<void> {
  const atual = instalacaoAtual(ovId);
  const ov = ovitrampa(ovId)!;
  const erros = validarNovaArmadilha({ ...nova, codigo: '___livre___' }).filter((e) => !e.includes('código'));
  if (erros.length) throw new Error(erros.join('\n'));
  if (atual) await salvar('instalacoes', encerrarInstalacao(atual, nova.dataInstalacao, motivo));
  const bairro = await garantirBairro(nova.bairro);
  await salvar('ovitrampas', { ...ov, bairroId: bairro.id, quarteirao: nova.quarteirao.trim(), lat: nova.lat!, lng: nova.lng! });
  const inst = await salvar('instalacoes', {
    id: novoId(), ovitrampaId: ovId, endereco: nova.endereco.trim(), bairroId: bairro.id, quarteirao: nova.quarteirao.trim(),
    pontoNoQuintal: nova.pontoNoQuintal.trim() || undefined, tipoImovel: nova.tipoImovel || undefined, moradorNome: nova.moradorNome.trim(),
    moradorTelefone: nova.moradorTelefone.trim() || undefined, termo: { assinado: true, data: nova.termoData },
    dataInstalacao: nova.dataInstalacao, responsavelAgente: nova.agente.trim(), lat: nova.lat!, lng: nova.lng!,
  } as Instalacao);
  await salvar('visitas', {
    id: novoId(), ovitrampaId: ovId, instalacaoId: inst.id, tipo: 'instalacao', dataHora: `${nova.dataInstalacao}T08:00:00`,
    agente: nova.agente.trim(), situacao: 'ok', codigoPalheta: nova.codigoPalheta.trim() || undefined,
  } as Visita);
}

/** Desativa a armadilha (nunca apaga): encerra a instalação e tira da lista de coleta. */
export async function desativarArmadilha(ovId: string, data: string, motivo: MotivoFimInstalacao): Promise<void> {
  const atual = instalacaoAtual(ovId);
  if (atual) await salvar('instalacoes', encerrarInstalacao(atual, data, motivo));
  await salvar('ovitrampas', { ...ovitrampa(ovId)!, ativa: false });
}

// ---------- cópia de segurança ----------

export function exportarBackup(): string {
  const r: Record<string, unknown> = { formato: 'ovitrampa-backup', versao: 1, geradoEm: agoraISO(), config: loja.config, mapaSvg: loja.mapaSvg };
  for (const c of COLECOES) r[c] = (loja as unknown as Registros)[c];
  return JSON.stringify(r);
}

export async function marcarBackupFeito(): Promise<void> {
  loja.ultimoBackup = agoraISO();
  await gravarChave('ultimoBackup', loja.ultimoBackup);
}

/**
 * Junta uma cópia de segurança com o que já está no aparelho.
 * Nunca apaga: para cada registro, fica a versão alterada mais recentemente.
 */
export async function importarBackup(texto: string): Promise<{ novos: number; atualizados: number }> {
  let d: Record<string, unknown>;
  try { d = JSON.parse(texto); } catch { throw new Error('O arquivo não é uma cópia de segurança válida.'); }
  if (d.formato !== 'ovitrampa-backup') throw new Error('O arquivo não é uma cópia de segurança do app das ovitrampas.');
  let novos = 0, atualizados = 0;
  // aparelho ainda vazio: traz também os ajustes (ciclo, prazo, distância, município), senão os índices sairiam diferentes
  const vazio = COLECOES.every((c) => !((loja as unknown as Registros)[c] as unknown[]).length);
  const cfg = d.config as Partial<Configuracao> | undefined;
  if (vazio && cfg && typeof cfg === 'object') {
    const { ciclo, prazoPalhetaDias, espacamentoM, municipio, codigoIbge, proximoCodigo } = cfg;
    await salvarConfig({ ...(ciclo ? { ciclo } : {}), ...(prazoPalhetaDias ? { prazoPalhetaDias } : {}), ...(espacamentoM ? { espacamentoM } : {}),
      ...(municipio ? { municipio } : {}), ...(codigoIbge ? { codigoIbge } : {}), ...(proximoCodigo ? { proximoCodigo } : {}) });
  }
  for (const c of COLECOES) {
    const lista = Array.isArray(d[c]) ? (d[c] as { id: string; atualizadoEm?: string }[]) : [];
    const atuais = (loja as unknown as Registros)[c] as unknown as { id: string; atualizadoEm?: string }[];
    for (const reg of lista) {
      if (!reg?.id) continue;
      const i = atuais.findIndex((x) => x.id === reg.id);
      if (i < 0) { await gravar(c, reg); atuais.push(reg); novos++; }
      else if ((reg.atualizadoEm ?? '') > (atuais[i]!.atualizadoEm ?? '')) { await gravar(c, reg); atuais[i] = reg; atualizados++; }
    }
  }
  if (!loja.mapaSvg && typeof d.mapaSvg === 'string' && d.mapaSvg) {
    try { await importarMapa(d.mapaSvg); } catch { /* mapa da cópia inválido: ignora */ }
  }
  return { novos, atualizados };
}
