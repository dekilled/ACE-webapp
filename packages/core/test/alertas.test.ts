import { describe, it, expect } from 'vitest';
import { alertasDaArmadilha, type PontoSerie } from '../src';

const ex = (ciclo: number, ovos: number): PontoSerie => ({ ciclo, estado: 'examinada', ovos });
const sd = (ciclo: number): PontoSerie => ({ ciclo, estado: 'sem_dado', ovos: null });
const tipos = (s: PontoSerie[]) => alertasDaArmadilha(s).map((a) => a.tipo);

describe('Onde agir', () => {
  it('muitos ovos na última coleta', () => { expect(tipos([ex(1, 20), ex(2, 150)])).toContain('muitos_ovos'); });
  it('subiu em relação ao ciclo anterior', () => {
    expect(alertasDaArmadilha([ex(1, 10), ex(2, 40)])[0]).toMatchObject({ tipo: 'subiu', texto: 'subiu de 10 para 40 ovos' });
    expect(tipos([ex(1, 10), ex(2, 14)])).not.toContain('subiu');   // pouco
    expect(tipos([ex(1, 0), ex(2, 12)])).toContain('subiu');        // de zero
    expect(tipos([ex(1, 10), ex(5, 40)])).not.toContain('subiu');   // ciclos longe demais
  });
  it('positiva em ciclos seguidos', () => {
    expect(tipos([ex(1, 5), ex(2, 3), ex(3, 8)])).toContain('persistente');
    expect(tipos([ex(1, 5), ex(2, 0), ex(3, 8)])).not.toContain('persistente');
    expect(tipos([ex(1, 5), sd(2), ex(3, 8), ex(4, 9)])).not.toContain('persistente');
  });
  it('sem dado repetido, e pendente não conta', () => {
    expect(tipos([ex(1, 5), sd(2), sd(3)])).toEqual(['sem_dado_repetido']);
    expect(tipos([ex(1, 5), ex(2, 120), { ciclo: 3, estado: 'pendente', ovos: null }])).toContain('muitos_ovos');
  });
  it('sem dados, sem alerta', () => { expect(alertasDaArmadilha([])).toEqual([]); });
});
