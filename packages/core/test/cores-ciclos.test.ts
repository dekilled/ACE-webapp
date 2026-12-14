import { describe, it, expect } from 'vitest';
import { corDe, COR_SEM_DADO, FAIXAS_PADRAO, validarFaixas, cicloDe, vencimentoPalheta, type CicloConfig } from '../src';

describe('cores', () => {
  const c = (v: number | null) => corDe(v);
  it('faixas padrão e limites', () => {
    expect(c(0)).toBe(FAIXAS_PADRAO[0]!.cor);
    expect(c(1)).toBe(FAIXAS_PADRAO[1]!.cor);
    expect(c(20)).toBe(FAIXAS_PADRAO[1]!.cor);
    expect(c(21)).toBe(FAIXAS_PADRAO[2]!.cor);
    expect(c(50)).toBe(FAIXAS_PADRAO[2]!.cor);
    expect(c(51)).toBe(FAIXAS_PADRAO[3]!.cor);
    expect(c(100)).toBe(FAIXAS_PADRAO[3]!.cor);
    expect(c(101)).toBe(FAIXAS_PADRAO[4]!.cor);
    expect(c(5000)).toBe(FAIXAS_PADRAO[4]!.cor);
  });
  it('sem leitura é roxo, nunca azul (zero)', () => {
    expect(c(null)).toBe(COR_SEM_DADO);
    expect(c(null)).not.toBe(c(0));
  });
  it('média entre 0 e 1 nunca fica na faixa zero', () => {
    expect(c(0.2)).toBe(FAIXAS_PADRAO[1]!.cor);
  });
  it('faixas configuráveis', () => {
    expect(corDe(5, [{ rotulo: 'a', min: 0, cor: '#000' }, { rotulo: 'b', min: 5, cor: '#fff' }])).toBe('#fff');
  });
  it('valida faixas', () => {
    expect(() => validarFaixas([{ rotulo: 'x', min: 1, cor: '#000' }])).toThrow();
    expect(() => validarFaixas([{ rotulo: 'x', min: 0, cor: '#000' }, { rotulo: 'y', min: 0, cor: '#111' }])).toThrow();
    expect(() => validarFaixas(FAIXAS_PADRAO)).not.toThrow();
  });
});

describe('ciclos', () => {
  const dias: CicloConfig = { unidade: 'dias', quantidade: 14, inicio: '2026-01-05' };
  it('14 dias: bordas', () => {
    expect(cicloDe('2026-01-05', dias)).toEqual({ indice: 0, inicio: '2026-01-05', fim: '2026-01-18' });
    expect(cicloDe('2026-01-18', dias).indice).toBe(0);
    expect(cicloDe('2026-01-19', dias)).toEqual({ indice: 1, inicio: '2026-01-19', fim: '2026-02-01' });
  });
  it('antes do início: índice negativo', () => {
    expect(cicloDe('2026-01-04', dias)).toEqual({ indice: -1, inicio: '2025-12-22', fim: '2026-01-04' });
  });
  it('aceita data e hora', () => expect(cicloDe('2026-01-18T23:59:00-03:00', dias).indice).toBe(0));
  it('mensal, ancorado no dia 1', () => {
    const m: CicloConfig = { unidade: 'meses', quantidade: 1, inicio: '2026-01-01' };
    expect(cicloDe('2026-02-15', m)).toEqual({ indice: 1, inicio: '2026-02-01', fim: '2026-02-28' });
    expect(cicloDe('2026-12-31', m).indice).toBe(11);
  });
  it('mensal ancorado no dia 31 não quebra em meses curtos', () => {
    const m: CicloConfig = { unidade: 'meses', quantidade: 1, inicio: '2026-01-31' };
    const c = cicloDe('2026-03-05', m);
    expect(c.inicio <= '2026-03-05' && '2026-03-05' <= c.fim).toBe(true);
  });
  it('trocar a duração muda a divisão, sem mexer nos dados', () => {
    const a = cicloDe('2026-02-10', dias).inicio;
    const b = cicloDe('2026-02-10', { ...dias, quantidade: 7 }).inicio;
    expect(a).not.toBe(b);
  });
  it('rejeita configuração inválida', () => {
    expect(() => cicloDe('2026-01-01', { ...dias, quantidade: 0 })).toThrow();
    expect(() => cicloDe('2026-01-01', { ...dias, inicio: '05/01/2026' })).toThrow();
  });
  it('palheta vence em 5 dias (configurável)', () => {
    expect(vencimentoPalheta('2026-01-10')).toBe('2026-01-15');
    expect(vencimentoPalheta('2026-01-30', 7)).toBe('2026-02-06');
  });
});
