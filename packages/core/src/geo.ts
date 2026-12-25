/**
 * Georreferência: encaixa o PNG (x,y em pixels) no mapa real (lat,lng).
 * Com 2 pontos: semelhança (escala + rotação + deslocamento).
 * Com 3 ou mais: afim por mínimos quadrados (corrige também a distorção do desenho à mão).
 * Tudo no app passa a ser guardado em lat/lng; x/y é derivado.
 */
const R = 6_371_008.8; // raio médio da Terra (m)
const rad = (g: number) => (g * Math.PI) / 180;

export interface LatLng { lat: number; lng: number }
export interface PontoControle { x: number; y: number; lat: number; lng: number }

export function distanciaM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Georreferencia {
  paraLatLng(x: number, y: number): LatLng;
  paraXY(lat: number, lng: number): { x: number; y: number };
  /** Erro de cada ponto de controle, em metros. */
  errosM: number[];
  erroMedioM: number;
  erroMaxM: number;
  /** Metros por pixel (aproximado, média). */
  metrosPorPixel: number;
}

type Coef = [number, number, number]; // a*x + b*y + c

function resolver3(m: number[][], v: number[]): number[] {
  const a = m.map((l, i) => [...l, v[i]!]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(a[r]![i]!) > Math.abs(a[p]![i]!)) p = r;
    if (Math.abs(a[p]![i]!) < 1e-12) throw new Error('Pontos de controle em linha reta: use pontos espalhados');
    [a[i], a[p]] = [a[p]!, a[i]!];
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const f = a[r]![i]! / a[i]![i]!;
      for (let c = i; c < 4; c++) a[r]![c] = a[r]![c]! - f * a[i]![c]!;
    }
  }
  return [0, 1, 2].map((i) => a[i]![3]! / a[i]![i]!);
}

export function ajustarGeorreferencia(pontos: readonly PontoControle[]): Georreferencia {
  if (pontos.length < 2) throw new Error('Informe ao menos 2 pontos de controle (3 ou mais é melhor)');
  const lat0 = pontos.reduce((s, p) => s + p.lat, 0) / pontos.length;
  const lng0 = pontos.reduce((s, p) => s + p.lng, 0) / pontos.length;
  const kx = R * Math.cos(rad(lat0));
  const toEN = (lat: number, lng: number) => ({ e: rad(lng - lng0) * kx, n: rad(lat - lat0) * R });
  const fromEN = (e: number, n: number): LatLng => ({ lat: lat0 + (n / R) * (180 / Math.PI), lng: lng0 + (e / kx) * (180 / Math.PI) });

  let direto: (x: number, y: number) => { e: number; n: number };
  let inverso: (e: number, n: number) => { x: number; y: number };

  if (pontos.length === 2) {
    const [p1, p2] = pontos as [PontoControle, PontoControle];
    // Números complexos; y da imagem aponta para baixo, então v = -y.
    const z1 = { r: p1.x, i: -p1.y }, z2 = { r: p2.x, i: -p2.y };
    const w1 = toEN(p1.lat, p1.lng), w2 = toEN(p2.lat, p2.lng);
    const dz = { r: z2.r - z1.r, i: z2.i - z1.i }, dw = { r: w2.e - w1.e, i: w2.n - w1.n };
    const den = dz.r ** 2 + dz.i ** 2;
    if (den === 0) throw new Error('Os 2 pontos estão no mesmo lugar do PNG');
    const a = { r: (dw.r * dz.r + dw.i * dz.i) / den, i: (dw.i * dz.r - dw.r * dz.i) / den };
    const b = { r: w1.e - (a.r * z1.r - a.i * z1.i), i: w1.n - (a.r * z1.i + a.i * z1.r) };
    direto = (x, y) => ({ e: a.r * x + a.i * y + b.r, n: a.i * x - a.r * y + b.i });
    const m2 = a.r ** 2 + a.i ** 2;
    inverso = (e, n) => {
      const u = e - b.r, v = n - b.i;
      return { x: (a.r * u + a.i * v) / m2, y: -((a.r * v - a.i * u) / m2) };
    };
  } else {
    const xs = pontos.map((p) => [p.x, p.y, 1]);
    const normal = [0, 1, 2].map((i) => [0, 1, 2].map((j) => xs.reduce((s, r) => s + r[i]! * r[j]!, 0)));
    const ajuste = (alvo: number[]): Coef => resolver3(normal, [0, 1, 2].map((i) => xs.reduce((s, r, k) => s + r[i]! * alvo[k]!, 0))) as Coef;
    const en = pontos.map((p) => toEN(p.lat, p.lng));
    const [ae, be, ce] = ajuste(en.map((q) => q.e));
    const [an, bn, cn] = ajuste(en.map((q) => q.n));
    direto = (x, y) => ({ e: ae * x + be * y + ce, n: an * x + bn * y + cn });
    const det = ae * bn - be * an;
    if (Math.abs(det) < 1e-12) throw new Error('Pontos de controle degenerados');
    inverso = (e, n) => {
      const u = e - ce, v = n - cn;
      return { x: (bn * u - be * v) / det, y: (-an * u + ae * v) / det };
    };
  }

  const paraLatLng = (x: number, y: number) => { const { e, n } = direto(x, y); return fromEN(e, n); };
  const paraXY = (lat: number, lng: number) => { const { e, n } = toEN(lat, lng); return inverso(e, n); };
  const errosM = pontos.map((p) => distanciaM(paraLatLng(p.x, p.y), p));
  const o = direto(0, 0), u = direto(1, 0), w = direto(0, 1);
  const metrosPorPixel = (Math.hypot(u.e - o.e, u.n - o.n) + Math.hypot(w.e - o.e, w.n - o.n)) / 2;
  return {
    paraLatLng, paraXY, errosM,
    erroMedioM: errosM.reduce((s, e) => s + e, 0) / errosM.length,
    erroMaxM: Math.max(...errosM),
    metrosPorPixel,
  };
}

export interface DistanciaConhecida { a: { x: number; y: number }; b: { x: number; y: number }; metrosReais: number }
export interface ResultadoConferencia {
  itens: { metrosReais: number; metrosNoMapa: number; erroM: number; erroPct: number }[];
  erroMaxPct: number;
  /** true quando o erro passa do limite: avisar ANTES de desenhar os raios das áreas. */
  alto: boolean;
}

/** Confere distâncias conhecidas em pontos diferentes do mapa desenhado à mão. */
export function conferirDistancias(g: Georreferencia, conhecidas: readonly DistanciaConhecida[], limitePct = 5): ResultadoConferencia {
  const itens = conhecidas.map((d) => {
    const noMapa = distanciaM(g.paraLatLng(d.a.x, d.a.y), g.paraLatLng(d.b.x, d.b.y));
    const erroM = noMapa - d.metrosReais;
    return { metrosReais: d.metrosReais, metrosNoMapa: noMapa, erroM, erroPct: Math.abs(erroM) * 100 / d.metrosReais };
  });
  const erroMaxPct = itens.reduce((m, i) => Math.max(m, i.erroPct), 0);
  return { itens, erroMaxPct, alto: erroMaxPct > limitePct };
}

/** Distância mínima entre armadilhas (definida pela equipe: 400 m). */
export const ESPACAMENTO_M = 400;
/** Raio da área de cada armadilha: metade do espaçamento, para as áreas vizinhas só se encostarem. */
export const RAIO_AREA_M = ESPACAMENTO_M / 2;

export interface ConflitoEspacamento { id: string; distanciaM: number }

/** Armadilhas mais perto que o espaçamento mínimo (as áreas se sobrepõem). */
export function verificarEspacamento(
  novo: LatLng,
  existentes: readonly (LatLng & { id: string })[],
  minimoM = ESPACAMENTO_M,
): ConflitoEspacamento[] {
  return existentes
    .map((o) => ({ id: o.id, distanciaM: distanciaM(novo, o) }))
    .filter((c) => c.distanciaM < minimoM)
    .sort((a, b) => a.distanciaM - b.distanciaM);
}
