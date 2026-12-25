import { describe, it, expect } from 'vitest';
import exemplo from './fixtures/exemplo-editor.svg?raw';
import { importarMapaSvg, localizarQuarteirao, distanciaM } from '../src';

describe('importar SVG do Editor cartográfico', () => {
  const mapa = importarMapaSvg(exemplo);

  it('lê quarteirões, bairros, ruas e córregos', () => {
    expect(mapa.versao).toBe(1);
    expect(mapa.tipoGeo).toBe('mercator');
    expect(mapa.quarteiroes).toHaveLength(7);
    expect(mapa.bairros.map((b) => b.nome)).toEqual(['Centro']);
    expect(mapa.agua[0]).toMatchObject({ nome: 'Córrego do Cedro', tipo: 'corrego' });
    expect(mapa.ruas.map((r) => r.nome)).toContain('Avenida Central');
    expect(mapa.ruas.find((r) => r.nome === 'Avenida Central')!.tipos).toEqual(['avenida']);
    expect(mapa.viewBox.largura).toBeGreaterThan(0);
  });

  it('quarteirões trazem número, bairro e se foram desenhados à mão', () => {
    const q1 = mapa.quarteiroes.find((q) => q.numero === '1')!;
    expect(q1.bairro).toBe('Centro');
    expect(q1.contornoXY.length).toBeGreaterThanOrEqual(4);
    expect(mapa.quarteiroes.filter((q) => q.manual)).toHaveLength(1);
  });

  it('a conta de coordenadas bate com o centro gravado pelo editor', () => {
    const g = mapa.georreferencia!;
    for (const q of mapa.quarteiroes) {
      const calc = g.paraLatLng(q.centroXY.x, q.centroXY.y);
      expect(distanciaM(calc, q.centro)).toBeLessThan(0.05);
    }
  });

  it('ida e volta lat/lng ↔ x/y é exata', () => {
    const g = mapa.georreferencia!;
    const ll = g.paraLatLng(123.4, 56.7), xy = g.paraXY(ll.lat, ll.lng);
    expect(xy.x).toBeCloseTo(123.4, 6);
    expect(xy.y).toBeCloseTo(56.7, 6);
  });

  it('metros por unidade do desenho fazem sentido (≈1,14 m em Botumirim, zoom 17)', () => {
    expect(mapa.georreferencia!.metrosPorPixel).toBeGreaterThan(1.1);
    expect(mapa.georreferencia!.metrosPorPixel).toBeLessThan(1.2);
    // quarteirão de 90 x 80 unidades ≈ 103 m de largura
    const q1 = mapa.quarteiroes.find((q) => q.numero === '1')!;
    const xs = q1.contorno.map((p) => p.lng), lat = q1.centro.lat;
    const largura = distanciaM({ lat, lng: Math.min(...xs) }, { lat, lng: Math.max(...xs) });
    expect(largura).toBeGreaterThan(95);
    expect(largura).toBeLessThan(110);
  });

  it('acha o quarteirão de uma armadilha pela posição', () => {
    const q = mapa.quarteiroes.find((x) => x.numero === '2')!;
    expect(localizarQuarteirao(mapa, q.centro.lat, q.centro.lng)?.numero).toBe('2');
    expect(localizarQuarteirao(mapa, -16.5, -43.5)).toBeNull();
  });
});

describe('importação: erros e avisos', () => {
  const base = (meta: string, extra = '') =>
    `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" data-formato="editor-cartografico" data-versao="1" viewBox="0 0 100 100">${meta}` +
    `<g id="dados" display="none"><g id="dados-quarteiroes">${extra}</g><g id="dados-bairros"></g><g id="dados-hidrografia"></g></g>` +
    `<g id="eixos-das-ruas"><g id="rua-1" data-nome="Rua A &amp; B" data-tipos="rua,ponte"><title>x</title><path d="M0 0L10 0" stroke-width="8"/></g></g></svg>`;

  it('recusa SVG que não veio do editor', () => {
    expect(() => importarMapaSvg('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toThrow(/Editor cartográfico/);
    expect(() => importarMapaSvg('texto qualquer')).toThrow(/não é um SVG/);
  });

  it('recusa exportação antiga, sem os dados dos quarteirões', () => {
    const antigo = '<svg xmlns="http://www.w3.org/2000/svg" data-formato="editor-cartografico" viewBox="0 0 1 1"></svg>';
    expect(() => importarMapaSvg(antigo)).toThrow(/versão antiga/);
  });

  it('lê nomes com caracteres especiais e avisa o que falta', () => {
    const m = importarMapaSvg(base('', '<path id="quarteirao-b1" d="M0 0L10 0L10 10Z" data-numero="" data-bairro=""/>' +
      '<path id="quarteirao-b2" d="M20 0L30 0L30 10Z" data-numero="5" data-bairro="Centro"/><path id="quarteirao-b3" d="M40 0L50 0L50 10Z" data-numero="5" data-bairro="Centro"/>'));
    expect(m.ruas[0]).toMatchObject({ nome: 'Rua A & B', tipos: ['rua', 'ponte'] });
    expect(m.georreferencia).toBeNull();
    expect(m.avisos.join(' ')).toMatch(/sem número/);
    expect(m.avisos.join(' ')).toMatch(/quarteirão 5 do bairro Centro aparece 2 vezes/);
    expect(m.avisos.join(' ')).toMatch(/não foi georreferenciado/);
  });

  it('georreferência afim e perspectiva fazem ida e volta', () => {
    const afim = { versao: 1, tipo: 'afim', a: 1e-5, b: 2e-7, c: -43, d: 1e-7, e: -9.5e-6, f: -16.85, perspectiva: false };
    const persp = { versao: 1, tipo: 'perspectiva', a: 0, b: 0, c: 0, d: 0, e: 0, f: 0,
      perspectiva: { a1: -43.0 * 4e-4 + 1e-5, b1: -43.0 * 1e-4 + 1e-6, c1: -43.0, a2: -16.85 * 4e-4, b2: -16.85 * 1e-4 - 1e-5, c2: -16.85, g: 4e-4, h: 1e-4 } };
    for (const meta of [afim, persp]) {
      const tag = `<metadata id="georreferencia">${JSON.stringify(meta).replace(/"/g, '&quot;')}</metadata>`;
      const m = importarMapaSvg(base(tag));
      expect(m.tipoGeo).toBe(meta.tipo);
      const ll = m.georreferencia!.paraLatLng(40, 70), xy = m.georreferencia!.paraXY(ll.lat, ll.lng);
      expect(xy.x).toBeCloseTo(40, 5);
      expect(xy.y).toBeCloseTo(70, 5);
      expect(ll.lat).toBeLessThan(-16);
    }
  });
});
