/**
 * "Onde agir": alertas por armadilha a partir da série de ciclos.
 * Base: NT 3/2025, item 4.29 (indicadores em elevação → inspecionar e intensificar ações num raio de 200 m)
 * e SES-MG 1/2025 (ovitrampas positivas persistentes). "Sem dado" nunca vira zero.
 */
import type { EstadoAmostra } from './indices';

export interface PontoSerie { ciclo: number; estado: EstadoAmostra; ovos: number | null }
export type TipoAlerta = 'muitos_ovos' | 'subiu' | 'persistente' | 'sem_dado_repetido';
export interface Alerta { tipo: TipoAlerta; gravidade: 1 | 2 | 3; texto: string; ciclo: number }

export interface OpcoesAlerta {
  /** Ovos a partir dos quais a palheta é considerada muito alta (padrão 100: faixa vermelha). */
  limiteOvos?: number;
  /** Ciclos positivos seguidos para virar foco persistente (padrão 3). */
  persistencia?: number;
  /** Aumento mínimo para "subiu": precisa crescer pelo menos isto em ovos E em proporção. */
  subidaMinOvos?: number;
  subidaMinProporcao?: number;
}

/** @param serie ciclos em ordem (do mais antigo ao mais recente); ciclos sem registro podem faltar. */
export function alertasDaArmadilha(serie: readonly PontoSerie[], o: OpcoesAlerta = {}): Alerta[] {
  const limite = o.limiteOvos ?? 100, persist = o.persistencia ?? 3, minOvos = o.subidaMinOvos ?? 10, minProp = o.subidaMinProporcao ?? 0.5;
  const fechados = [...serie].sort((a, b) => a.ciclo - b.ciclo).filter((p) => p.estado !== 'pendente');
  const out: Alerta[] = [];
  if (!fechados.length) return out;
  const ultimo = fechados[fechados.length - 1]!;
  const examinados = fechados.filter((p) => p.estado === 'examinada' && p.ovos !== null);
  const ult = examinados[examinados.length - 1];

  if (ult && ult === ultimo) {
    if (ult.ovos! > limite) out.push({ tipo: 'muitos_ovos', gravidade: 3, ciclo: ult.ciclo, texto: `${ult.ovos} ovos na última coleta` });
    const ant = examinados[examinados.length - 2];
    // só compara com o ciclo anterior examinado se estiver perto (até 2 ciclos antes)
    if (ant && ult.ciclo - ant.ciclo <= 2) {
      const dif = ult.ovos! - ant.ovos!;
      if (dif >= minOvos && (ant.ovos! === 0 || dif / ant.ovos! >= minProp))
        out.push({ tipo: 'subiu', gravidade: 2, ciclo: ult.ciclo, texto: `subiu de ${ant.ovos} para ${ult.ovos} ovos` });
    }
    // positiva em ciclos seguidos (ciclo sem dado no meio quebra a sequência)
    let seguidos = 0;
    for (let i = fechados.length - 1; i >= 0; i--) {
      const p = fechados[i]!, prox = fechados[i + 1];
      if (p.estado !== 'examinada' || !p.ovos) break;
      if (prox && prox.ciclo - p.ciclo > 1) break;
      seguidos++;
    }
    if (seguidos >= persist) out.push({ tipo: 'persistente', gravidade: seguidos >= persist + 2 ? 3 : 2, ciclo: ult.ciclo, texto: `positiva há ${seguidos} ciclos seguidos` });
  }

  const ultimos2 = fechados.slice(-2);
  if (ultimos2.length === 2 && ultimos2.every((p) => p.estado === 'sem_dado'))
    out.push({ tipo: 'sem_dado_repetido', gravidade: 1, ciclo: ultimo.ciclo, texto: 'sem dado nas 2 últimas coletas (perdida, quebrada ou seca): talvez trocar de imóvel' });

  return out.sort((a, b) => b.gravidade - a.gravidade);
}
