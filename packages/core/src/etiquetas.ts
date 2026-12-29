/**
 * Código da palheta conforme a NT 3/2025 (item 4.9): número da ovitrampa + código IBGE do município + data da instalação.
 * Formato do QR: "IBGE-CODIGO-AAAAMMDD", ex.: "3100000-OV-001-20270105". Fica único por instalação, como o app exige.
 */
export interface CodigoPalheta { ibge: string; ovitrampa: string; data: string }

const limpar = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '');

export function montarCodigoPalheta(ibge: string, codigoOvitrampa: string, dataISO: string): string {
  const i = ibge.replace(/\D/g, ''), d = dataISO.slice(0, 10).replace(/-/g, '');
  if (!/^\d{8}$/.test(d)) throw new Error('Data da instalação inválida');
  return `${i ? i + '-' : ''}${limpar(codigoOvitrampa)}-${d}`;
}

/** Lê um código de palheta no formato da norma. Códigos em outro formato (ex.: "PAL-0042") devolvem null. */
export function lerCodigoPalheta(codigo: string): CodigoPalheta | null {
  const m = /^(?:(\d{6,7})-)?(.+)-(\d{4})(\d{2})(\d{2})$/.exec(limpar(codigo));
  if (!m) return null;
  const [, ibge = '', ov, a, me, d] = m as unknown as [string, string | undefined, string, string, string, string];
  if (+me! < 1 || +me! > 12 || +d! < 1 || +d! > 31) return null;
  return { ibge, ovitrampa: ov!, data: `${a}-${me}-${d}` };
}

/** Se o código é do formato da norma e aponta para outra armadilha, devolve o código da outra; senão, null. */
export function palhetaDeOutraArmadilha(codigoPalheta: string, codigoOvitrampa: string): string | null {
  const p = lerCodigoPalheta(codigoPalheta);
  if (!p) return null;
  return p.ovitrampa === limpar(codigoOvitrampa) ? null : p.ovitrampa;
}
