import { describe, it, expect } from 'vitest';
import { validarAnalise, resumirEspecies, validarInstalacao, encerrarInstalacao, criarPendenciaViagem, ordenarPendencias, type AnaliseLab, type Instalacao } from '../src';

const termoOk = { assinado: true, data: '2026-01-02' };
const inst = { endereco: 'Rua A, 10', moradorNome: 'Maria', termo: termoOk, dataInstalacao: '2026-01-03' };

describe('instalação', () => {
  it('sem permissão registrada, não deixa instalar', () => {
    expect(validarInstalacao({ ...inst, termo: { assinado: false } })).not.toEqual([]);
    expect(validarInstalacao({ ...inst, termo: { assinado: true } })).not.toEqual([]);
    expect(validarInstalacao(inst)).toEqual([]);
  });
  it('encerrar fecha sem apagar e não fecha duas vezes', () => {
    const full = { ...inst, id: 'i', ovitrampaId: 'o', quarteirao: '1', criadoEm: '', atualizadoEm: '', dispositivoId: 'd' } as Instalacao;
    const f = encerrarInstalacao(full, '2026-02-01', 'troca');
    expect(f).toMatchObject({ dataFim: '2026-02-01', motivoFim: 'troca', endereco: 'Rua A, 10' });
    expect(full.dataFim).toBeUndefined();
    expect(() => encerrarInstalacao(f, '2026-02-02', 'troca')).toThrow();
    expect(() => encerrarInstalacao(full, '2026-01-01', 'troca')).toThrow();
  });
  it('pendências de viagem: abertas, mais urgentes primeiro', () => {
    const p = (id: string, saida: string) => criarPendenciaViagem('i', id, '2026-01-10', saida, '2026-01-10', 'd');
    const lista = [p('b', '2026-01-20'), p('a', '2026-01-12'), { ...p('c', '2026-01-11'), resolvida: true }];
    expect(ordenarPendencias(lista).map((x) => x.id)).toEqual(['a', 'b']);
    expect(() => criarPendenciaViagem('i', 'x', '2026-01-10', '2026-01-09', '', 'd')).toThrow();
  });
});

describe('laboratório', () => {
  const a = (x: Partial<AnaliseLab>) => x as AnaliseLab;
  it('aguardando e sem eclosão não aceitam contagem (nunca zero Aedes)', () => {
    expect(validarAnalise({ situacao: 'aguardando_identificacao' })).toEqual([]);
    expect(validarAnalise({ situacao: 'aguardando_identificacao', aegypti: 0 })).not.toEqual([]);
    expect(validarAnalise({ situacao: 'sem_eclosao', larvasExaminadas: 0 })).not.toEqual([]);
  });
  it('identificada exige tudo preenchido e soma coerente', () => {
    expect(validarAnalise({ situacao: 'identificada' })).not.toEqual([]);
    const ok = { situacao: 'identificada' as const, larvasExaminadas: 10, aegypti: 6, albopictus: 2, outras: 2, dataIdentificacao: '2026-01-20', analista: 'x' };
    expect(validarAnalise(ok)).toEqual([]);
    expect(validarAnalise({ ...ok, outras: 5 })).not.toEqual([]);
    expect(validarAnalise({ ...ok, aegypti: 0, albopictus: 0, outras: 0 })).toEqual([]); // zero identificado é legítimo
  });
  it('resumo por espécie só soma identificadas', () => {
    const r = resumirEspecies([
      a({ situacao: 'identificada', larvasExaminadas: 10, aegypti: 7, albopictus: 1, outras: 2 }),
      a({ situacao: 'aguardando_identificacao' }),
      a({ situacao: 'sem_eclosao' }),
    ]);
    expect(r).toEqual({ identificadas: 1, aguardando: 1, semEclosao: 1, larvasExaminadas: 10, aegypti: 7, albopictus: 1, outras: 2 });
  });
});
