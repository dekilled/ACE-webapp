import { describe, it, expect } from 'vitest';
import { montarCodigoPalheta, lerCodigoPalheta, palhetaDeOutraArmadilha } from '../src';

describe('código da palheta (NT 3/2025)', () => {
  it('monta IBGE-CODIGO-AAAAMMDD', () => {
    expect(montarCodigoPalheta('3100000', 'OV-001', '2027-01-05')).toBe('3100000-OV-001-20270105');
    expect(montarCodigoPalheta('', 'ov-7', '2027-01-05T10:00')).toBe('OV-7-20270105');
  });
  it('lê de volta, com ou sem IBGE', () => {
    expect(lerCodigoPalheta('3100000-OV-001-20270105')).toEqual({ ibge: '3100000', ovitrampa: 'OV-001', data: '2027-01-05' });
    expect(lerCodigoPalheta(' ov-001-20270105 ')).toEqual({ ibge: '', ovitrampa: 'OV-001', data: '2027-01-05' });
  });
  it('código em outro formato não é lido', () => {
    expect(lerCodigoPalheta('PAL-0042')).toBeNull();
    expect(lerCodigoPalheta('OV-001-20271399')).toBeNull();
  });
  it('avisa palheta de outra armadilha', () => {
    expect(palhetaDeOutraArmadilha('3100000-OV-002-20270105', 'OV-001')).toBe('OV-002');
    expect(palhetaDeOutraArmadilha('3100000-OV-001-20270105', 'ov-001')).toBeNull();
    expect(palhetaDeOutraArmadilha('PAL-9', 'OV-001')).toBeNull();
  });
});
