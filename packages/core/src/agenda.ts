/**
 * Agenda de visitas de cada armadilha, para combinar o dia certo com o morador.
 * Em cada ciclo: a palheta é posta no início do ciclo (ou na instalação) e recolhida depois do prazo (5 dias, NT 3/2025).
 * Depois de recolhida, a próxima visita é no início do ciclo seguinte, para pôr a palheta nova.
 */
import { cicloDe, type CicloConfig } from './ciclos';

export type AcaoAgenda = 'recolher' | 'por_palheta' | 'trocar';
export interface PassoAgenda { data: string; acao: AcaoAgenda }

const DIA = 86_400_000;
const ms = (iso: string) => { const [a, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number]; return Date.UTC(a, m - 1, d); };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const somarDiasISO = (d: string, n: number) => iso(ms(d) + n * DIA);
export const diasEntre = (de: string, ate: string) => Math.round((ms(ate) - ms(de)) / DIA);

/**
 * As duas próximas visitas.
 * @param dataInstalacao início da instalação atual
 * @param coletas datas das visitas de coleta (qualquer situação: perdida também encerra o ciclo)
 */
export function agendaDaArmadilha(p: { hoje: string; dataInstalacao: string; coletas: readonly string[]; ciclo: CicloConfig; prazoDias: number }): [PassoAgenda, PassoAgenda] {
  const c = cicloDe(p.hoje, p.ciclo);
  const prox = cicloDe(somarDiasISO(c.fim, 1), p.ciclo);
  const coletou = p.coletas.some((d) => d.slice(0, 10) >= c.inicio && d.slice(0, 10) <= c.fim && d.slice(0, 10) >= p.dataInstalacao.slice(0, 10));
  if (coletou) {
    return [{ data: prox.inicio, acao: 'por_palheta' }, { data: somarDiasISO(prox.inicio, p.prazoDias), acao: 'recolher' }];
  }
  const base = p.dataInstalacao.slice(0, 10) > c.inicio ? p.dataInstalacao.slice(0, 10) : c.inicio;
  const recolher = somarDiasISO(base, p.prazoDias);
  // a palheta só vence no ciclo seguinte: na mesma visita recolhe e já põe a nova
  if (recolher >= prox.inicio) return [{ data: recolher, acao: 'trocar' }, { data: somarDiasISO(recolher, p.prazoDias), acao: 'recolher' }];
  return [{ data: recolher, acao: 'recolher' }, { data: prox.inicio, acao: 'por_palheta' }];
}
