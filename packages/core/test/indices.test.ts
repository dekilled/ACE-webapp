import { describe, it, expect } from 'vitest';
import { calcularIndices, amostraDe, variacao, indicesPorGrupo, type Amostra, type Visita } from '../src';

const ex = (ovos: number): Amostra => ({ estado: 'examinada', ovos });
const sd: Amostra = { estado: 'sem_dado', ovos: null };

describe('índices', () => {
  it('calcula IPO, IDO, IDV/IMO', () => {
    const r = calcularIndices([ex(0), ex(10), ex(30), ex(0)]);
    expect(r).toMatchObject({ examinadas: 4, positivas: 2, totalOvos: 40, ipo: 50, ido: 20, idv: 10, imo: 10 });
  });
  it('sem dado não conta como examinada nem como zero', () => {
    const com = calcularIndices([ex(10), sd, sd]);
    expect(com.examinadas).toBe(1);
    expect(com.semDado).toBe(2);
    expect(com.ipo).toBe(100);
    expect(com.idv).toBe(10);
  });
  it('tudo sem dado => índices null, nunca 0', () => {
    const r = calcularIndices([sd, sd]);
    expect(r.ipo).toBeNull();
    expect(r.idv).toBeNull();
    expect(r.ido).toBeNull();
  });
  it('nenhuma positiva: IPO 0, IDO null (sem dado)', () => {
    const r = calcularIndices([ex(0), ex(0)]);
    expect(r.ipo).toBe(0);
    expect(r.idv).toBe(0);
    expect(r.ido).toBeNull();
  });
  it('lista vazia não explode', () => {
    expect(calcularIndices([]).ipo).toBeNull();
  });
  it('pendente (sem leitura ainda) não conta', () => {
    const r = calcularIndices([ex(5), { estado: 'pendente', ovos: null }]);
    expect(r.examinadas).toBe(1);
    expect(r.pendentes).toBe(1);
  });
  it('rejeita ovos inválidos', () => {
    expect(() => calcularIndices([ex(-1)])).toThrow();
    expect(() => calcularIndices([ex(1.5)])).toThrow();
    expect(() => calcularIndices([{ estado: 'examinada', ovos: null }])).toThrow();
  });
  it('agrupa por chave', () => {
    const itens = [
      { ...ex(10), b: 'A' }, { ...ex(0), b: 'A' }, { ...sd, b: 'B' }, { ...ex(4), b: 'B' },
    ];
    const g = indicesPorGrupo(itens, (i) => i.b);
    expect(g.get('A')!.ipo).toBe(50);
    expect(g.get('B')!.examinadas).toBe(1);
  });
});

describe('amostraDe', () => {
  const base = { id: 'v', ovitrampaId: 'o', instalacaoId: 'i', tipo: 'coleta', dataHora: '2026-01-10', agente: 'a', criadoEm: '', atualizadoEm: '', dispositivoId: 'd' } as const;
  const v = (situacao: Visita['situacao']): Visita => ({ ...base, situacao });
  it.each(['perdida', 'quebrada', 'sem_agua'] as const)('%s => sem dado, mesmo com ovos lançados', (s) => {
    expect(amostraDe(v(s), { ovos: 0 })).toEqual({ estado: 'sem_dado', ovos: null });
  });
  it('ok sem leitura => pendente', () => expect(amostraDe(v('ok')).estado).toBe('pendente'));
  it('ok com 0 ovos => examinada zero (zero de verdade)', () => expect(amostraDe(v('ok'), { ovos: 0 })).toEqual({ estado: 'examinada', ovos: 0 }));
  it('instalação não gera amostra', () => expect(() => amostraDe({ ...v('ok'), tipo: 'instalacao' }, { ovos: 1 })).toThrow());
});

describe('variação', () => {
  it('calcula', () => expect(variacao(15, 10)).toEqual({ absoluta: 5, percentual: 50 }));
  it('anterior 0: percentual indefinido', () => expect(variacao(5, 0)).toEqual({ absoluta: 5, percentual: null }));
  it('qualquer lado sem dado => null', () => {
    expect(variacao(null, 10)).toBeNull();
    expect(variacao(10, null)).toBeNull();
  });
});
