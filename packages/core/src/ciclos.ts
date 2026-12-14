import type { DataISO } from './tipos';

/** Ciclo modular: duração e data de início trocáveis nas configurações. Valor atual é provisório. */
export interface CicloConfig {
  unidade: 'dias' | 'meses';
  quantidade: number;
  /** Data (AAAA-MM-DD) em que o ciclo 0 começa. */
  inicio: string;
}

export const CICLO_PADRAO: CicloConfig = { unidade: 'dias', quantidade: 14, inicio: '2026-01-05' };

export interface Ciclo {
  indice: number;
  /** Primeiro dia, inclusivo (AAAA-MM-DD). */
  inicio: string;
  /** Último dia, inclusivo. */
  fim: string;
}

const DIA = 86_400_000;
const utc = (iso: string): number => {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return Date.UTC(a, m - 1, d);
};
const fmt = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

function somarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12), mes = total % 12;
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return fmt(Date.UTC(ano, mes, Math.min(d, ultimo)));
}

export function validarCiclo(c: CicloConfig): void {
  if (!Number.isInteger(c.quantidade) || c.quantidade < 1) throw new Error('Duração do ciclo inválida');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.inicio)) throw new Error('Data de início do ciclo inválida');
}

function inicioDoCiclo(indice: number, c: CicloConfig): string {
  return c.unidade === 'dias'
    ? fmt(utc(c.inicio) + indice * c.quantidade * DIA)
    : somarMeses(c.inicio, indice * c.quantidade);
}

export function cicloDe(data: DataISO, c: CicloConfig = CICLO_PADRAO): Ciclo {
  validarCiclo(c);
  const dia = data.slice(0, 10);
  let indice: number;
  if (c.unidade === 'dias') {
    indice = Math.floor((utc(dia) - utc(c.inicio)) / DIA / c.quantidade);
  } else {
    const [a, m] = dia.split('-').map(Number) as [number, number];
    const [a0, m0] = c.inicio.split('-').map(Number) as [number, number];
    indice = Math.floor(((a - a0) * 12 + (m - m0)) / c.quantidade);
    // Ajuste fino por causa do dia do mês.
    while (dia < inicioDoCiclo(indice, c)) indice--;
    while (dia >= inicioDoCiclo(indice + 1, c)) indice++;
  }
  const inicio = inicioDoCiclo(indice, c);
  const fim = fmt(utc(inicioDoCiclo(indice + 1, c)) - DIA);
  return { indice, inicio, fim };
}

/** A palheta vence 5 dias após a instalação (valor a confirmar com a equipe). */
export function vencimentoPalheta(dataInstalacao: DataISO, dias = 5): string {
  return fmt(utc(dataInstalacao) + dias * DIA);
}
