import { describe, it, expect } from 'vitest';
import exemplo from './fixtures/exemplo-editor.svg?raw';
import { importarMapaSvg, montarGrade, quadradoDe, distanciaM } from '../src';

const mapa = importarMapaSvg(exemplo);
const q = (n: string) => mapa.quarteiroes.find((x) => x.numero === n)!;

describe('grade de 400 m', () => {
  it('quadrados de 400 m de lado cobrindo os quarteirões', () => {
    const g = montarGrade(mapa, [])!;
    expect(g.ladoM).toBe(400);
    const a = g.quadrados[0]!;
    const lado = distanciaM(mapa.georreferencia!.paraLatLng(a.x0, a.y0), mapa.georreferencia!.paraLatLng(a.x1, a.y0));
    expect(lado).toBeGreaterThan(395);
    expect(lado).toBeLessThan(405);
    for (const x of mapa.quarteiroes) expect(g.quadrados.some((k) => k.quarteiroes.includes(x))).toBe(true);
    expect(g.quadrados[0]!.nome).toBe('A1');
  });

  it('sem armadilhas, todo quadrado com quarteirão está faltando, com sugestão dentro dele', () => {
    const g = montarGrade(mapa, [])!;
    expect(g.resumo.faltando).toBe(g.resumo.precisam);
    for (const k of g.quadrados.filter((x) => x.situacao === 'falta')) {
      const s = k.sugestao!.xy;
      expect(s.x).toBeGreaterThanOrEqual(k.x0); expect(s.x).toBeLessThanOrEqual(k.x1);
      expect(s.y).toBeGreaterThanOrEqual(k.y0); expect(s.y).toBeLessThanOrEqual(k.y1);
    }
  });

  it('uma armadilha deixa o quadrado ok; duas, em excesso', () => {
    const c = q('1').centro;
    let g = montarGrade(mapa, [{ id: 'a', ...c }])!;
    const k = quadradoDe(g, mapa, c.lat, c.lng)!;
    expect(k.situacao).toBe('ok');
    expect(k.armadilhas).toEqual(['a']);
    g = montarGrade(mapa, [{ id: 'a', ...c }, { id: 'b', ...q('1').centro }])!;
    expect(quadradoDe(g, mapa, c.lat, c.lng)!.situacao).toBe('excesso');
    expect(g.resumo.comExcesso).toBe(1);
  });

  it('sem georreferência não há grade', () => {
    const sem = { ...mapa, georreferencia: null };
    expect(montarGrade(sem, [])).toBeNull();
  });
});

describe('grade sem quarteirões', () => {
  it('usa as ruas para saber onde há cidade', () => {
    const soRuas = { ...mapa, quarteiroes: [] };
    const g = montarGrade(soRuas, [])!;
    expect(g.pelasRuas).toBe(true);
    expect(g.resumo.precisam).toBeGreaterThan(0);
    const k = g.quadrados.find((x) => x.situacao === 'falta')!;
    expect(k.sugestao).not.toBeNull();
    expect(k.sugestao!.quarteirao).toBeNull();
  });
});
