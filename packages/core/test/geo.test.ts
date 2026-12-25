import { describe, it, expect } from 'vitest';
import { ajustarGeorreferencia, conferirDistancias, distanciaM, verificarEspacamento, ESPACAMENTO_M, RAIO_AREA_M, type PontoControle } from '../src';

// Botumirim/MG (aprox.). Mundo "verdadeiro": imagem 2448x1512 com 0,5 m/pixel, rotacionada 20° em relação ao norte.
const ORIGEM = { lat: -16.8667, lng: -43.0 };
const M_LAT = 111_194.9, M_LNG = 111_194.9 * Math.cos((ORIGEM.lat * Math.PI) / 180);
function verdade(x: number, y: number, mpp = 0.5, ang = 20) {
  const t = (ang * Math.PI) / 180;
  const u = x * mpp, v = -y * mpp; // y da imagem para baixo
  const e = u * Math.cos(t) - v * Math.sin(t), n = u * Math.sin(t) + v * Math.cos(t);
  return { lat: ORIGEM.lat + n / M_LAT, lng: ORIGEM.lng + e / M_LNG };
}
const ponto = (x: number, y: number): PontoControle => ({ x, y, ...verdade(x, y) });

describe('georreferência', () => {
  it('2 pontos recuperam escala e rotação', () => {
    const g = ajustarGeorreferencia([ponto(100, 100), ponto(2000, 1300)]);
    expect(g.metrosPorPixel).toBeCloseTo(0.5, 2);
    const alvo = verdade(1200, 700), got = g.paraLatLng(1200, 700);
    expect(distanciaM(alvo, got)).toBeLessThan(0.5);
  });
  it('3+ pontos: ida e volta (lat/lng ↔ x/y) é consistente', () => {
    const g = ajustarGeorreferencia([ponto(100, 100), ponto(2300, 150), ponto(1200, 1400), ponto(300, 1200)]);
    for (const [x, y] of [[0, 0], [1224, 756], [2448, 1512]] as const) {
      const ll = g.paraLatLng(x, y), back = g.paraXY(ll.lat, ll.lng);
      expect(back.x).toBeCloseTo(x, 3);
      expect(back.y).toBeCloseTo(y, 3);
    }
    expect(g.erroMaxM).toBeLessThan(0.5);
  });
  it('mapa desenhado à mão: 3+ pontos mostram o erro em metros', () => {
    const pts = [ponto(100, 100), ponto(2300, 150), ponto(1200, 1400), ponto(300, 1200)];
    pts[2] = { ...pts[2]!, ...verdade(1200 + 40, 1400 - 30) }; // um ponto marcado ~25 m fora
    const g = ajustarGeorreferencia(pts);
    expect(g.erroMaxM).toBeGreaterThan(3);
  });
  it('pontos em linha reta são recusados', () => {
    expect(() => ajustarGeorreferencia([ponto(0, 0), ponto(100, 100), ponto(200, 200)])).toThrow(/linha reta/);
  });
  it('menos de 2 pontos é recusado', () => {
    expect(() => ajustarGeorreferencia([ponto(0, 0)])).toThrow();
  });
  it('conferência de distâncias avisa quando o erro é alto', () => {
    const g = ajustarGeorreferencia([ponto(100, 100), ponto(2000, 1300)]);
    const ok = conferirDistancias(g, [{ a: { x: 0, y: 0 }, b: { x: 600, y: 0 }, metrosReais: 300 }]);
    expect(ok.alto).toBe(false);
    const ruim = conferirDistancias(g, [{ a: { x: 0, y: 0 }, b: { x: 600, y: 0 }, metrosReais: 250 }]);
    expect(ruim.alto).toBe(true);
    expect(ruim.itens[0]!.erroPct).toBeCloseTo(20, 0);
  });
});

describe('espaçamento de 400 m', () => {
  const base = { id: 'a', ...verdade(1000, 700) };
  it('o padrão é 400 m, com áreas de 200 m de raio', () => {
    expect(ESPACAMENTO_M).toBe(400);
    expect(RAIO_AREA_M).toBe(200);
  });
  it('alerta quando está perto demais', () => {
    const perto = verdade(1000 + 700, 700); // 350 m
    const r = verificarEspacamento(perto, [base]);
    expect(r).toHaveLength(1);
    expect(r[0]!.distanciaM).toBeGreaterThan(340);
  });
  it('sem alerta a 400 m ou mais', () => {
    expect(verificarEspacamento(verdade(1000 + 820, 700), [base])).toHaveLength(0);
  });
  it('ordena pelo mais próximo', () => {
    const r = verificarEspacamento(base, [{ id: 'longe', ...verdade(1200, 700) }, { id: 'perto', ...verdade(1050, 700) }]);
    expect(r.map((c) => c.id)).toEqual(['perto', 'longe']);
  });
});
