/**
 * Grade de distribuição: quadrados de ESPACAMENTO_M (400 m) de lado sobre a área dos quarteirões.
 * A regra é uma armadilha por quadrado. A grade diz, para cada quadrado, se tem quarteirão
 * (precisa de armadilha), quantas armadilhas já tem e onde seria um bom lugar para a que falta.
 */
import { ESPACAMENTO_M, type LatLng } from './geo';
import type { MapaImportado, PontoXY, QuarteiraoImportado } from './mapa-svg';

export type SituacaoQuadrado = 'sem_quarteirao' | 'falta' | 'ok' | 'excesso';

export interface Quadrado {
  /** Nome para falar em campo: coluna (letra) + linha (número), ex.: "B3". */
  nome: string;
  coluna: number;
  linha: number;
  /** Cantos do quadrado nas coordenadas do mapa. */
  x0: number; y0: number; x1: number; y1: number;
  centro: LatLng;
  quarteiroes: QuarteiraoImportado[];
  /** Tem cidade dentro (quarteirão ou, se o mapa não tiver quarteirões, rua)? Então precisa de armadilha. */
  temArea: boolean;
  /** Armadilhas (ids) que estão dentro do quadrado. */
  armadilhas: string[];
  situacao: SituacaoQuadrado;
  /** Sugestão para o quadrado sem armadilha: o centro do quarteirão mais perto do centro do quadrado. */
  sugestao: { xy: PontoXY; latLng: LatLng; quarteirao: QuarteiraoImportado | null } | null;
}

export interface Grade {
  ladoM: number;
  /** Tamanho do lado em unidades do mapa. */
  ladoXY: number;
  colunas: number;
  linhas: number;
  quadrados: Quadrado[];
  /** true quando o mapa não tem quarteirões e a grade foi feita pelas ruas. */
  pelasRuas: boolean;
  resumo: { precisam: number; comArmadilha: number; faltando: number; comExcesso: number };
}

const letra = (n: number): string => (n < 26 ? String.fromCharCode(65 + n) : letra(Math.floor(n / 26) - 1) + String.fromCharCode(65 + (n % 26)));

function dentro(p: PontoXY, poly: readonly PontoXY[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** O quarteirão encosta no quadrado? (vértice dentro, centro do quadrado dentro do quarteirão, ou lados cruzando) */
function tocaQuadrado(q: QuarteiraoImportado, x0: number, y0: number, x1: number, y1: number): boolean {
  const pts = q.contornoXY;
  if (!pts.length) return false;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const p of pts) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
  if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) return false;
  if (pts.some((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)) return true;
  const cantos = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }];
  if (cantos.some((c) => dentro(c, pts))) return true;
  // lados do quarteirão atravessando o quadrado sem vértice dentro (quarteirão comprido)
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    for (let k = 1; k < 8; k++) { const t = k / 8, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true; }
  }
  return false;
}

/**
 * Monta a grade sobre os quarteirões do mapa.
 * @param armadilhas posições das armadilhas ativas
 */
export function montarGrade(mapa: MapaImportado, armadilhas: readonly (LatLng & { id: string })[], ladoM = ESPACAMENTO_M): Grade | null {
  const g = mapa.georreferencia;
  // sem quarteirões (ainda não detectados no editor), a grade usa as ruas para saber onde há cidade
  const linhasRuas = mapa.ruas.flatMap((r) => r.linhasXY).filter((l) => l.length > 1);
  const usarRuas = !mapa.quarteiroes.length;
  if (!g || (usarRuas && !linhasRuas.length)) return null;
  const ladoXY = ladoM / g.metrosPorPixel;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const todos = usarRuas ? linhasRuas.flat() : mapa.quarteiroes.flatMap((q) => q.contornoXY);
  for (const p of todos) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  if (!Number.isFinite(x0)) return null;
  const ruaNoQuadrado = (qx0: number, qy0: number, qx1: number, qy1: number): PontoXY[] => {
    const pts: PontoXY[] = [];
    for (const l of linhasRuas) for (let k = 1; k < l.length; k++) {
      const a = l[k - 1]!, b = l[k]!, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (ladoXY / 20)));
      for (let t = 0; t <= n; t++) { const x = a.x + ((b.x - a.x) * t) / n, y = a.y + ((b.y - a.y) * t) / n; if (x >= qx0 && x <= qx1 && y >= qy0 && y <= qy1) pts.push({ x, y }); }
    }
    return pts;
  };
  const colunas = Math.max(1, Math.ceil((x1 - x0) / ladoXY)), linhas = Math.max(1, Math.ceil((y1 - y0) / ladoXY));
  // centraliza a grade sobre a área, para sobrar igual dos dois lados
  const ox = x0 - (colunas * ladoXY - (x1 - x0)) / 2, oy = y0 - (linhas * ladoXY - (y1 - y0)) / 2;
  const pos = armadilhas.map((a) => ({ id: a.id, ...g.paraXY(a.lat, a.lng) }));
  const quadrados: Quadrado[] = [];
  for (let j = 0; j < linhas; j++) for (let i = 0; i < colunas; i++) {
    const qx0 = ox + i * ladoXY, qy0 = oy + j * ladoXY, qx1 = qx0 + ladoXY, qy1 = qy0 + ladoXY;
    const quarteiroes = mapa.quarteiroes.filter((q) => tocaQuadrado(q, qx0, qy0, qx1, qy1));
    const pontosRua = usarRuas ? ruaNoQuadrado(qx0, qy0, qx1, qy1) : [];
    const temArea = quarteiroes.length > 0 || pontosRua.length > 0;
    const dentroQ = pos.filter((p) => p.x >= qx0 && p.x < qx1 && p.y >= qy0 && p.y < qy1).map((p) => p.id);
    const cx = (qx0 + qx1) / 2, cy = (qy0 + qy1) / 2;
    const situacao: SituacaoQuadrado = !temArea ? (dentroQ.length > 1 ? 'excesso' : dentroQ.length ? 'ok' : 'sem_quarteirao')
      : dentroQ.length === 0 ? 'falta' : dentroQ.length === 1 ? 'ok' : 'excesso';
    let sugestao: Quadrado['sugestao'] = null;
    if (situacao === 'falta' && !quarteiroes.length && pontosRua.length) {
      // só ruas: o ponto de rua mais perto do centro do quadrado
      const xy = pontosRua.reduce((a, b) => (Math.hypot(b.x - cx, b.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? b : a));
      sugestao = { xy, latLng: g.paraLatLng(xy.x, xy.y), quarteirao: null };
    } else if (situacao === 'falta') {
      // centro do quarteirão mais perto do centro do quadrado, mas dentro do quadrado
      const cands = quarteiroes.filter((q) => q.centroXY.x >= qx0 && q.centroXY.x <= qx1 && q.centroXY.y >= qy0 && q.centroXY.y <= qy1);
      const lista = cands.length ? cands : quarteiroes;
      const melhor = lista.reduce((a, b) => (Math.hypot(b.centroXY.x - cx, b.centroXY.y - cy) < Math.hypot(a.centroXY.x - cx, a.centroXY.y - cy) ? b : a));
      // se o centro do quarteirão escolhido cai fora do quadrado, usa o ponto do quarteirão mais perto do centro
      let xy = melhor.centroXY;
      if (!(xy.x >= qx0 && xy.x <= qx1 && xy.y >= qy0 && xy.y <= qy1)) {
        xy = melhor.contornoXY.reduce((a, b) => (Math.hypot(b.x - cx, b.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? b : a));
      }
      sugestao = { xy, latLng: g.paraLatLng(xy.x, xy.y), quarteirao: melhor };
    }
    quadrados.push({ nome: `${letra(i)}${j + 1}`, coluna: i, linha: j, x0: qx0, y0: qy0, x1: qx1, y1: qy1, centro: g.paraLatLng(cx, cy), quarteiroes, temArea, armadilhas: dentroQ, situacao, sugestao });
  }
  const precisam = quadrados.filter((q) => q.temArea).length;
  return {
    ladoM, ladoXY, colunas, linhas, quadrados, pelasRuas: usarRuas,
    resumo: {
      precisam,
      comArmadilha: quadrados.filter((q) => q.temArea && q.armadilhas.length).length,
      faltando: quadrados.filter((q) => q.situacao === 'falta').length,
      comExcesso: quadrados.filter((q) => q.situacao === 'excesso').length,
    },
  };
}

/** Em qual quadrado cai uma posição. */
export function quadradoDe(grade: Grade, mapa: MapaImportado, lat: number, lng: number): Quadrado | null {
  const p = mapa.georreferencia?.paraXY(lat, lng);
  if (!p) return null;
  return grade.quadrados.find((q) => p.x >= q.x0 && p.x < q.x1 && p.y >= q.y0 && p.y < q.y1) ?? null;
}
