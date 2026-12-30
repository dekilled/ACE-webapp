/** Modelo de dados compartilhado (PC e celular). Todos os IDs são UUID para o sync da fase 2. */
export type UUID = string;
/** Data ISO: "2026-01-15" (dia) ou "2026-01-15T14:30:00-03:00" (data e hora). */
export type DataISO = string;

export interface Rastreio {
  criadoEm: DataISO;
  atualizadoEm: DataISO;
  /** Aparelho que criou/alterou por último (PC ou celular), para o sync mostrar conflitos. */
  dispositivoId: string;
}

export interface Bairro extends Rastreio {
  id: UUID;
  nome: string;
  /** Número no mapa de referência (ex.: Centro = 93). */
  codigoMapa?: number;
}

/** Pessoa da equipe. Cadastrada uma vez e compartilhada entre os aparelhos pela sincronização. */
export interface Agente extends Rastreio {
  id: UUID;
  nome: string;
  funcao?: 'agente' | 'laboratorio' | 'coordenacao';
  /** Quem saiu da equipe fica desativado (o histórico continua com o nome). */
  ativo: boolean;
}

/** Ponto de monitoramento: a armadilha em si (código + área). Nunca é apagada, só desativada. */
export interface Ovitrampa extends Rastreio {
  id: UUID;
  codigo: string;
  bairroId: UUID;
  /** A numeração de quarteirão se repete entre bairros: sempre bairro + quarteirão. */
  quarteirao: string;
  lat: number;
  lng: number;
  /** Posição no PNG (derivada da georreferência; guardada para conferência). */
  x?: number;
  y?: number;
  ativa: boolean;
}

export type MotivoFimInstalacao = 'troca' | 'desistencia' | 'viagem' | 'perda' | 'outro';

export interface TermoConsentimento {
  assinado: boolean;
  data?: DataISO;
}

/** Instalação: onde e quando a armadilha ficou. Mudar de imóvel fecha uma e abre outra. A armadilha fica no quintal (peridomicílio), nunca dentro da casa. */
/** Tipo de imóvel (categorias do trabalho de campo: residência, comércio, terreno baldio, ponto estratégico, imóvel especial, outros). */
export type TipoImovel = 'residencia' | 'comercio' | 'terreno_baldio' | 'ponto_estrategico' | 'imovel_especial' | 'outro';
export const TIPOS_IMOVEL: Record<TipoImovel, { rotulo: string; dica: string }> = {
  residencia: { rotulo: 'Residência', dica: 'casa, apartamento' },
  comercio: { rotulo: 'Comércio', dica: 'loja, bar, oficina' },
  imovel_especial: { rotulo: 'Imóvel especial', dica: 'escola, posto, igreja, prédio público' },
  ponto_estrategico: { rotulo: 'Ponto estratégico', dica: 'borracharia, ferro-velho, reciclagem' },
  terreno_baldio: { rotulo: 'Terreno baldio', dica: 'lote vago' },
  outro: { rotulo: 'Outro', dica: '' },
};

export interface Instalacao extends Rastreio {
  id: UUID;
  ovitrampaId: UUID;
  endereco: string;
  /** Bairro e quarteirão onde ficou NESTA instalação (a armadilha pode mudar de casa e de bairro). */
  bairroId?: UUID;
  quarteirao: string;
  pontoNoQuintal?: string;
  tipoImovel?: TipoImovel;
  moradorNome: string;
  moradorTelefone?: string;
  termo: TermoConsentimento;
  dataInstalacao: DataISO;
  /** Preenchido quando a instalação é encerrada. */
  dataFim?: DataISO;
  motivoFim?: MotivoFimInstalacao;
  responsavelAgente?: string;
  lat?: number;
  lng?: number;
}

export type TipoVisita = 'instalacao' | 'coleta';
export type SituacaoVisita = 'ok' | 'perdida' | 'quebrada' | 'sem_agua';

export interface Visita extends Rastreio {
  id: UUID;
  ovitrampaId: UUID;
  instalacaoId: UUID;
  tipo: TipoVisita;
  dataHora: DataISO;
  agente: string;
  situacao: SituacaoVisita;
  codigoPalheta?: string;
  observacao?: string;
}

/** Contagem de ovos de uma visita de coleta. */
export interface Leitura extends Rastreio {
  id: UUID;
  visitaId: UUID;
  ovos: number;
  dataAnalise: DataISO;
  analista: string;
}

export type SituacaoAnalise = 'aguardando_identificacao' | 'identificada' | 'sem_eclosao';

/** Identificação de espécie: etapa separada da contagem (feita pelas larvas, depois da eclosão). */
export interface AnaliseLab extends Rastreio {
  id: UUID;
  leituraId: UUID;
  situacao: SituacaoAnalise;
  larvasExaminadas?: number;
  aegypti?: number;
  albopictus?: number;
  outras?: number;
  dataIdentificacao?: DataISO;
  analista?: string;
}

/** Pendência "remover e realocar" criada quando o morador avisa que vai viajar. */
export interface PendenciaRealocacao extends Rastreio {
  id: UUID;
  instalacaoId: UUID;
  dataAviso: DataISO;
  dataSaida: DataISO;
  resolvida: boolean;
  resolvidaEm?: DataISO;
}
