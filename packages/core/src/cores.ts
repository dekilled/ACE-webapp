/** Faixas de cor configuráveis, em ovos por palheta. Valores iniciais: referência a confirmar com a equipe. */
export interface FaixaCor {
  rotulo: string;
  /** Limite inferior inclusivo. */
  min: number;
  cor: string;
}

export const COR_SEM_DADO = '#7c3aed'; // roxo: "sem informação", nunca zero
export const ROTULO_SEM_DADO = 'Sem informação';

export const FAIXAS_PADRAO: readonly FaixaCor[] = [
  { rotulo: '0', min: 0, cor: '#2563eb' },
  { rotulo: '1–20', min: 1, cor: '#16a34a' },
  { rotulo: '21–50', min: 21, cor: '#eab308' },
  { rotulo: '51–100', min: 51, cor: '#f97316' },
  { rotulo: '101 ou mais', min: 101, cor: '#dc2626' },
];

export function validarFaixas(faixas: readonly FaixaCor[]): void {
  if (faixas.length === 0) throw new Error('Defina ao menos uma faixa');
  if (faixas[0]!.min !== 0) throw new Error('A primeira faixa deve começar em 0');
  for (let i = 1; i < faixas.length; i++) {
    if (faixas[i]!.min <= faixas[i - 1]!.min) throw new Error('Faixas devem ser crescentes e sem sobreposição');
  }
}

/**
 * Cor de um valor. null = sem leitura = roxo.
 * Para médias (IMO de bairro etc.): arredonda, mas qualquer valor > 0 nunca cai na faixa "0".
 */
export function corDe(valor: number | null, faixas: readonly FaixaCor[] = FAIXAS_PADRAO): string {
  if (valor === null) return COR_SEM_DADO;
  if (!(valor >= 0)) throw new Error(`Valor inválido: ${valor}`);
  const v = Math.max(Math.round(valor), valor > 0 ? 1 : 0);
  let escolhida = faixas[0]!;
  for (const f of faixas) if (v >= f.min) escolhida = f;
  return escolhida.cor;
}
