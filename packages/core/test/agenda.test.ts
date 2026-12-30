import { describe, it, expect } from 'vitest';
import { agendaDaArmadilha, diasEntre } from '../src';

const ciclo = { unidade: 'dias' as const, quantidade: 14, inicio: '2027-01-04' }; // segundas-feiras
describe('agenda de visitas', () => {
  it('instalada no meio do ciclo: recolher 5 dias depois, depois palheta nova no próximo ciclo', () => {
    const a = agendaDaArmadilha({ hoje: '2027-01-06', dataInstalacao: '2027-01-06', coletas: [], ciclo, prazoDias: 5 });
    expect(a).toEqual([{ data: '2027-01-11', acao: 'recolher' }, { data: '2027-01-18', acao: 'por_palheta' }]);
  });
  it('já recolhida no ciclo: próxima é pôr a palheta no início do ciclo seguinte', () => {
    const a = agendaDaArmadilha({ hoje: '2027-01-12', dataInstalacao: '2027-01-06', coletas: ['2027-01-11T09:00'], ciclo, prazoDias: 5 });
    expect(a).toEqual([{ data: '2027-01-18', acao: 'por_palheta' }, { data: '2027-01-23', acao: 'recolher' }]);
  });
  it('instalada antes do ciclo: recolher 5 dias depois do início do ciclo', () => {
    const a = agendaDaArmadilha({ hoje: '2027-01-19', dataInstalacao: '2027-01-06', coletas: ['2027-01-11'], ciclo, prazoDias: 5 });
    expect(a[0]).toEqual({ data: '2027-01-23', acao: 'recolher' });
  });
  it('palheta que vence já no ciclo seguinte: uma visita só para trocar', () => {
    const a = agendaDaArmadilha({ hoje: '2027-01-15', dataInstalacao: '2027-01-15', coletas: [], ciclo, prazoDias: 5 });
    expect(a).toEqual([{ data: '2027-01-20', acao: 'trocar' }, { data: '2027-01-25', acao: 'recolher' }]);
  });
  it('conta dias', () => { expect(diasEntre('2027-01-06', '2027-01-11')).toBe(5); });
});
