import type { AnaliseLab } from './tipos';

/** Contagem de ovos e identificação são etapas separadas. "Aguardando" e "sem eclosão" nunca contam como zero Aedes. */
export function validarAnalise(a: Pick<AnaliseLab, 'situacao' | 'larvasExaminadas' | 'aegypti' | 'albopictus' | 'outras' | 'dataIdentificacao' | 'analista'>): string[] {
  const erros: string[] = [];
  const contagens = [a.aegypti, a.albopictus, a.outras];
  if (a.situacao !== 'identificada') {
    if (contagens.some((c) => c !== undefined) || a.larvasExaminadas !== undefined)
      erros.push('Sem identificação concluída, as contagens de espécie devem ficar vazias (não zero).');
    return erros;
  }
  if (a.larvasExaminadas === undefined || contagens.some((c) => c === undefined)) erros.push('Informe larvas examinadas e a quantidade de cada espécie.');
  if (!a.dataIdentificacao) erros.push('Informe a data da identificação.');
  if (!a.analista) erros.push('Informe o analista.');
  if (contagens.some((c) => c !== undefined && (!Number.isInteger(c) || c < 0))) erros.push('Contagens devem ser inteiros ≥ 0.');
  if (a.larvasExaminadas !== undefined && !contagens.some((c) => c === undefined)) {
    const soma = (a.aegypti ?? 0) + (a.albopictus ?? 0) + (a.outras ?? 0);
    if (soma > a.larvasExaminadas) erros.push('A soma das espécies passa do total de larvas examinadas.');
  }
  return erros;
}

export interface ResumoEspecies {
  identificadas: number;
  aguardando: number;
  semEclosao: number;
  larvasExaminadas: number;
  aegypti: number;
  albopictus: number;
  outras: number;
}

/** Só análises identificadas entram nas somas por espécie. */
export function resumirEspecies(analises: readonly AnaliseLab[]): ResumoEspecies {
  const r: ResumoEspecies = { identificadas: 0, aguardando: 0, semEclosao: 0, larvasExaminadas: 0, aegypti: 0, albopictus: 0, outras: 0 };
  for (const a of analises) {
    if (a.situacao === 'aguardando_identificacao') r.aguardando++;
    else if (a.situacao === 'sem_eclosao') r.semEclosao++;
    else {
      r.identificadas++;
      r.larvasExaminadas += a.larvasExaminadas ?? 0;
      r.aegypti += a.aegypti ?? 0;
      r.albopictus += a.albopictus ?? 0;
      r.outras += a.outras ?? 0;
    }
  }
  return r;
}
