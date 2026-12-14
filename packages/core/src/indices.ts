import type { Leitura, Visita } from './tipos';

/**
 * Regras (spec):
 * - Armadilha perdida, quebrada ou seca é SEM DADO: não conta como examinada nem como zero.
 * - Visita ok sem leitura ainda lançada é PENDENTE: também não conta.
 * - IPO = positivas*100/examinadas · IDO = ovos/positivas · IDV (= IMO) = ovos/examinadas.
 * - Índice impossível de calcular (divisão por zero) é null = "sem dado", nunca 0.
 */
export type EstadoAmostra = 'examinada' | 'sem_dado' | 'pendente';

export interface Amostra {
  estado: EstadoAmostra;
  /** Só existe quando estado = 'examinada'. */
  ovos: number | null;
}

export interface Indices {
  examinadas: number;
  semDado: number;
  pendentes: number;
  positivas: number;
  totalOvos: number;
  ipo: number | null;
  ido: number | null;
  idv: number | null;
  /** Mesmo cálculo do IDV; é o nome usado na interface. */
  imo: number | null;
}

export function amostraDe(visita: Visita, leitura?: Pick<Leitura, 'ovos'>): Amostra {
  if (visita.tipo !== 'coleta') throw new Error('Só visitas de coleta geram amostra');
  if (visita.situacao !== 'ok') return { estado: 'sem_dado', ovos: null };
  if (!leitura) return { estado: 'pendente', ovos: null };
  validarOvos(leitura.ovos);
  return { estado: 'examinada', ovos: leitura.ovos };
}

export function validarOvos(ovos: number): void {
  if (!Number.isInteger(ovos) || ovos < 0) throw new Error(`Número de ovos inválido: ${ovos}`);
}

export function calcularIndices(amostras: readonly Amostra[]): Indices {
  let examinadas = 0, semDado = 0, pendentes = 0, positivas = 0, totalOvos = 0;
  for (const a of amostras) {
    if (a.estado === 'sem_dado') semDado++;
    else if (a.estado === 'pendente') pendentes++;
    else {
      if (a.ovos === null) throw new Error('Amostra examinada sem número de ovos');
      validarOvos(a.ovos);
      examinadas++;
      totalOvos += a.ovos;
      if (a.ovos > 0) positivas++;
    }
  }
  const idv = examinadas > 0 ? totalOvos / examinadas : null;
  return {
    examinadas, semDado, pendentes, positivas, totalOvos,
    ipo: examinadas > 0 ? (positivas * 100) / examinadas : null,
    ido: positivas > 0 ? totalOvos / positivas : null,
    idv,
    imo: idv,
  };
}

/** Agrupa e calcula por município, bairro ou área (qualquer chave). */
export function indicesPorGrupo<T extends Amostra>(
  itens: readonly T[],
  chave: (item: T) => string,
): Map<string, Indices> {
  const grupos = new Map<string, T[]>();
  for (const item of itens) {
    const k = chave(item);
    const lista = grupos.get(k);
    if (lista) lista.push(item); else grupos.set(k, [item]);
  }
  const saida = new Map<string, Indices>();
  for (const [k, lista] of grupos) saida.set(k, calcularIndices(lista));
  return saida;
}

export interface Variacao {
  absoluta: number;
  /** null quando o valor anterior é 0 (variação percentual indefinida). */
  percentual: number | null;
}

/** Comparação com o período anterior. Se um dos lados é sem dado, não há variação. */
export function variacao(atual: number | null, anterior: number | null): Variacao | null {
  if (atual === null || anterior === null) return null;
  return {
    absoluta: atual - anterior,
    percentual: anterior === 0 ? null : ((atual - anterior) * 100) / anterior,
  };
}
