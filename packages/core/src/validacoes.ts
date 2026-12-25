import type { Instalacao, DataISO, PendenciaRealocacao, UUID } from './tipos';

/** Sem permissão registrada, não deixar instalar. */
export function validarInstalacao(i: Pick<Instalacao, 'endereco' | 'moradorNome' | 'termo' | 'dataInstalacao'>): string[] {
  const erros: string[] = [];
  if (!i.termo.assinado || !i.termo.data) erros.push('Sem termo de permissão assinado (com data), não é possível instalar.');
  if (!i.endereco.trim()) erros.push('Informe o endereço.');
  if (!i.moradorNome.trim()) erros.push('Informe o nome do morador.');
  if (!i.dataInstalacao) erros.push('Informe a data de instalação.');
  return erros;
}

/** Fecha a instalação atual (mudança de imóvel, desistência etc.); o histórico continua. */
export function encerrarInstalacao<T extends Instalacao>(i: T, data: DataISO, motivo: NonNullable<Instalacao['motivoFim']>): T {
  if (i.dataFim) throw new Error('Instalação já encerrada');
  if (data.slice(0, 10) < i.dataInstalacao.slice(0, 10)) throw new Error('Data de fim anterior à instalação');
  return { ...i, dataFim: data, motivoFim: motivo };
}

/** "Morador avisou viagem": cria a pendência de remover e realocar. */
export function criarPendenciaViagem(
  instalacaoId: UUID, id: UUID, dataAviso: DataISO, dataSaida: DataISO, agora: DataISO, dispositivoId: string,
): PendenciaRealocacao {
  if (dataSaida.slice(0, 10) < dataAviso.slice(0, 10)) throw new Error('A saída não pode ser antes do aviso');
  return { id, instalacaoId, dataAviso, dataSaida, resolvida: false, criadoEm: agora, atualizadoEm: agora, dispositivoId };
}

/** Pendências abertas, as mais urgentes (saída mais próxima) primeiro. */
export function ordenarPendencias(p: readonly PendenciaRealocacao[]): PendenciaRealocacao[] {
  return p.filter((x) => !x.resolvida).sort((a, b) => a.dataSaida.localeCompare(b.dataSaida));
}
