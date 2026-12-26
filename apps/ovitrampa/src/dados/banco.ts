/**
 * Armazenamento no aparelho (IndexedDB). Uma "coleção" por tipo de registro, mais um espaço chave-valor.
 * Prioridade absoluta: não perder dados. Nada aqui apaga registros; só grava e lê.
 * Na fase do Electron, esta camada pode ser trocada por SQLite sem mexer nas telas.
 */
export const COLECOES = ['bairros', 'agentes', 'ovitrampas', 'instalacoes', 'visitas', 'leituras', 'analises'] as const;
export type Colecao = (typeof COLECOES)[number];

const NOME = 'ovitrampa', VERSAO = 2; // 2: coleção de agentes
let conexao: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  conexao ??= new Promise((ok, erro) => {
    const r = indexedDB.open(NOME, VERSAO);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const c of COLECOES) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error ?? new Error('Não foi possível abrir o banco de dados do aparelho'));
  });
  return conexao;
}

function pedido<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
}

async function loja(nome: Colecao | 'kv', modo: IDBTransactionMode) {
  return (await abrir()).transaction(nome, modo).objectStore(nome);
}

export async function lerTodos<T>(c: Colecao): Promise<T[]> {
  return pedido((await loja(c, 'readonly')).getAll() as IDBRequest<T[]>);
}

/** Grava (ou atualiza) um registro. O objeto é copiado, para não guardar o estado reativo da tela. */
export async function gravar<T extends { id: string }>(c: Colecao, obj: T): Promise<void> {
  const store = (await abrir()).transaction(c, 'readwrite');
  store.objectStore(c).put(JSON.parse(JSON.stringify(obj)));
  await new Promise<void>((ok, erro) => { store.oncomplete = () => ok(); store.onerror = () => erro(store.error); });
}

export async function lerChave<T>(k: string): Promise<T | undefined> {
  return pedido((await loja('kv', 'readonly')).get(k) as IDBRequest<T | undefined>);
}

export async function gravarChave(k: string, v: unknown): Promise<void> {
  const tx = (await abrir()).transaction('kv', 'readwrite');
  tx.objectStore('kv').put(JSON.parse(JSON.stringify(v)), k);
  await new Promise<void>((ok, erro) => { tx.oncomplete = () => ok(); tx.onerror = () => erro(tx.error); });
}

/** Pede ao navegador para não apagar os dados quando faltar espaço. */
export async function pedirArmazenamentoPersistente(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
