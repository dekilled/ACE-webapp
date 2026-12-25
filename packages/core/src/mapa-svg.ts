/**
 * Importa o SVG exportado pelo Editor cartográfico (formato "editor-cartografico", versão 1).
 * Documentação do formato: docs/formato-svg-editor.md
 *
 * Não usa DOM: funciona igual no Electron, no Capacitor e nos testes (Node).
 * Tudo sai em lat/lng (como o resto do app) e também em x/y do SVG, para desenhar por cima do mapa.
 */
import type { Georreferencia, LatLng } from './geo';

export interface PontoXY { x: number; y: number }

export interface QuarteiraoImportado {
  /** Identificador interno do editor (muda se o quarteirão for apagado e refeito). Use bairro + número como chave. */
  idEditor: string;
  /** Número do quarteirão (texto; vazio se ainda não foi numerado no editor). */
  numero: string;
  /** Nome do bairro onde fica o centro do quarteirão (vazio se nenhum). */
  bairro: string;
  /** true quando foi desenhado à mão no editor (quarteirão aberto, com 2 ou 3 ruas). */
  manual: boolean;
  centro: LatLng;
  centroXY: PontoXY;
  contorno: LatLng[];
  contornoXY: PontoXY[];
}

export interface BairroImportado {
  idEditor: string;
  nome: string;
  cor: string;
  centro: LatLng | null;
  contorno: LatLng[];
  contornoXY: PontoXY[];
}

export interface RuaImportada {
  nome: string;
  /** Tipos dos trechos: rua, avenida, travessa, ponte, canteiro. */
  tipos: string[];
  /** Largura no desenho, em metros (aproximada). */
  larguraM: number | null;
  linhas: LatLng[][];
  linhasXY: PontoXY[][];
}

export interface AguaImportada {
  idEditor: string;
  nome: string;
  tipo: 'corrego' | 'rio' | string;
  linha: LatLng[];
  linhaXY: PontoXY[];
}

export type TipoGeorreferencia = 'mercator' | 'afim' | 'perspectiva';

export interface MapaImportado {
  versao: number;
  /** Área do desenho, nas mesmas unidades de todos os x/y. */
  viewBox: { x: number; y: number; largura: number; altura: number };
  tipoGeo: TipoGeorreferencia | null;
  /** null quando o mapa não foi georreferenciado no editor (aí só há x/y). */
  georreferencia: Georreferencia | null;
  quarteiroes: QuarteiraoImportado[];
  bairros: BairroImportado[];
  ruas: RuaImportada[];
  agua: AguaImportada[];
  /** Problemas que não impedem a importação, para mostrar ao usuário. */
  avisos: string[];
  /** O SVG original, para exibir como fundo do mapa. */
  svg: string;
}

export const FORMATO_EDITOR = 'editor-cartografico';
export const VERSAO_EDITOR_SUPORTADA = 1;

// ---------- leitura de texto (sem DOM) ----------

const ENTIDADES: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };
function decodificar(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTIDADES[e.toLowerCase()] ?? m;
  });
}

function atributos(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) out[m[1]!] = decodificar(m[2]!);
  return out;
}

/** Conteúdo de um <g id="..."> que não tem outros <g> dentro. */
function conteudoGrupo(svg: string, id: string): string | null {
  const m = svg.match(new RegExp(`<g\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</g>`));
  return m ? m[1]! : null;
}

function tags(trecho: string, nome: string): Record<string, string>[] {
  return [...trecho.matchAll(new RegExp(`<${nome}\\b([^>]*?)/?>`, 'g'))].map((m) => atributos(m[1]!));
}

/** Os caminhos de dados do editor só usam M, L e Z: basta ler os pares de números. */
function pontosDoCaminho(d: string | undefined): PontoXY[] {
  const nums = (d ?? '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
  const pts: PontoXY[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: nums[i]!, y: nums[i + 1]! });
  return pts;
}

const num = (v: string | undefined): number | null => {
  if (v === undefined || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// ---------- georreferência ----------

interface MetaGeo {
  versao?: number; tipo?: string;
  ox?: number; oy?: number; z?: number;
  a?: number; b?: number; c?: number; d?: number; e?: number; f?: number;
  perspectiva?: false | { a1: number; b1: number; c1: number; a2: number; b2: number; c2: number; g: number; h: number };
  correcao_local?: unknown;
}

function semErros(paraLatLng: Georreferencia['paraLatLng'], paraXY: Georreferencia['paraXY'], metrosPorPixel: number): Georreferencia {
  return { paraLatLng, paraXY, errosM: [], erroMedioM: 0, erroMaxM: 0, metrosPorPixel };
}

const R_MERC = 6_378_137;

function georrefMercator(g: Required<Pick<MetaGeo, 'ox' | 'oy' | 'z'>>, latRef: number): Georreferencia {
  const n = 256 * 2 ** g.z;
  const paraLatLng = (x: number, y: number): LatLng => {
    const X = x + g.ox, Y = y + g.oy;
    return { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * Y) / n))) * 180) / Math.PI, lng: (X / n) * 360 - 180 };
  };
  const paraXY = (lat: number, lng: number) => {
    const s = Math.sin((lat * Math.PI) / 180);
    return { x: ((lng + 180) / 360) * n - g.ox, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - g.oy };
  };
  const mpp = (2 * Math.PI * R_MERC * Math.cos((latRef * Math.PI) / 180)) / n;
  return semErros(paraLatLng, paraXY, mpp);
}

function metrosPorUnidade(paraLatLng: Georreferencia['paraLatLng'], x: number, y: number): number {
  const o = paraLatLng(x, y), u = paraLatLng(x + 1, y), w = paraLatLng(x, y + 1);
  const ky = 111_194.9, kx = ky * Math.cos((o.lat * Math.PI) / 180);
  const d = (p: LatLng) => Math.hypot((p.lng - o.lng) * kx, (p.lat - o.lat) * ky);
  return (d(u) + d(w)) / 2;
}

function georrefAfim(m: Required<Pick<MetaGeo, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>>, cx: number, cy: number): Georreferencia {
  const det = m.a * m.e - m.b * m.d;
  if (Math.abs(det) < 1e-18) throw new Error('Georreferência do arquivo está corrompida (afim degenerada)');
  const paraLatLng = (x: number, y: number): LatLng => ({ lng: m.a * x + m.b * y + m.c, lat: m.d * x + m.e * y + m.f });
  const paraXY = (lat: number, lng: number) => {
    const u = lng - m.c, v = lat - m.f;
    return { x: (m.e * u - m.b * v) / det, y: (-m.d * u + m.a * v) / det };
  };
  return semErros(paraLatLng, paraXY, metrosPorUnidade(paraLatLng, cx, cy));
}

function georrefPerspectiva(p: NonNullable<Exclude<MetaGeo['perspectiva'], false>>, cx: number, cy: number): Georreferencia {
  // H leva (x, y, 1) em (lng*w, lat*w, w)
  const H = [[p.a1, p.b1, p.c1], [p.a2, p.b2, p.c2], [p.g, p.h, 1]] as const;
  const det =
    H[0][0] * (H[1][1] * H[2][2] - H[1][2] * H[2][1]) - H[0][1] * (H[1][0] * H[2][2] - H[1][2] * H[2][0]) + H[0][2] * (H[1][0] * H[2][1] - H[1][1] * H[2][0]);
  if (Math.abs(det) < 1e-24) throw new Error('Georreferência do arquivo está corrompida (perspectiva degenerada)');
  const inv = [
    [(H[1][1] * H[2][2] - H[1][2] * H[2][1]) / det, (H[0][2] * H[2][1] - H[0][1] * H[2][2]) / det, (H[0][1] * H[1][2] - H[0][2] * H[1][1]) / det],
    [(H[1][2] * H[2][0] - H[1][0] * H[2][2]) / det, (H[0][0] * H[2][2] - H[0][2] * H[2][0]) / det, (H[0][2] * H[1][0] - H[0][0] * H[1][2]) / det],
    [(H[1][0] * H[2][1] - H[1][1] * H[2][0]) / det, (H[0][1] * H[2][0] - H[0][0] * H[2][1]) / det, (H[0][0] * H[1][1] - H[0][1] * H[1][0]) / det],
  ];
  const paraLatLng = (x: number, y: number): LatLng => {
    const w = p.g * x + p.h * y + 1;
    return { lng: (p.a1 * x + p.b1 * y + p.c1) / w, lat: (p.a2 * x + p.b2 * y + p.c2) / w };
  };
  const paraXY = (lat: number, lng: number) => {
    const X = inv[0]![0]! * lng + inv[0]![1]! * lat + inv[0]![2]!;
    const Y = inv[1]![0]! * lng + inv[1]![1]! * lat + inv[1]![2]!;
    const W = inv[2]![0]! * lng + inv[2]![1]! * lat + inv[2]![2]!;
    return { x: X / W, y: Y / W };
  };
  return semErros(paraLatLng, paraXY, metrosPorUnidade(paraLatLng, cx, cy));
}

// ---------- importação ----------

export function importarMapaSvg(texto: string): MapaImportado {
  const raiz = texto.match(/<svg\b([^>]*)>/);
  if (!raiz) throw new Error('O arquivo não é um SVG');
  const ra = atributos(raiz[1]!);
  if (ra['data-formato'] !== FORMATO_EDITOR)
    throw new Error('Este SVG não veio do Editor cartográfico. Exporte pelo editor: Menu → SVG (para o app das ovitrampas).');
  const versao = num(ra['data-versao']) ?? 1;
  const avisos: string[] = [];
  if (versao > VERSAO_EDITOR_SUPORTADA)
    avisos.push(`O mapa foi exportado por uma versão mais nova do editor (formato ${versao}). Algumas informações podem não ser lidas.`);

  const vb = (ra.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  const viewBox = { x: vb[0] ?? 0, y: vb[1] ?? 0, largura: vb[2] ?? 0, altura: vb[3] ?? 0 };
  const cx = viewBox.x + viewBox.largura / 2, cy = viewBox.y + viewBox.altura / 2;

  if (conteudoGrupo(texto, 'dados-quarteiroes') === null)
    throw new Error('Este SVG é de uma versão antiga do editor, sem os dados dos quarteirões. Abra o mapa no editor novo e exporte de novo.');

  // georreferência
  let tipoGeo: TipoGeorreferencia | null = null;
  let georreferencia: Georreferencia | null = null;
  const metaTxt = texto.match(/<metadata\b[^>]*\bid="georreferencia"[^>]*>([\s\S]*?)<\/metadata>/)?.[1];
  const quarteiraoTags = tags(conteudoGrupo(texto, 'dados-quarteiroes')!, 'path');
  const latRef = num(quarteiraoTags.find((q) => q['data-lat'])?.['data-lat']) ?? 0;
  if (metaTxt) {
    let meta: MetaGeo;
    try { meta = JSON.parse(decodificar(metaTxt.trim())) as MetaGeo; }
    catch { throw new Error('A georreferência do arquivo está corrompida'); }
    if (meta.tipo === 'mercator' || (meta.ox !== undefined && meta.z !== undefined)) {
      tipoGeo = 'mercator';
      georreferencia = georrefMercator({ ox: meta.ox!, oy: meta.oy!, z: meta.z! }, latRef || georrefMercator({ ox: meta.ox!, oy: meta.oy!, z: meta.z! }, 0).paraLatLng(cx, cy).lat);
    } else if (meta.perspectiva) {
      tipoGeo = 'perspectiva';
      georreferencia = georrefPerspectiva(meta.perspectiva, cx, cy);
    } else if ([meta.a, meta.b, meta.c, meta.d, meta.e, meta.f].every((v) => typeof v === 'number')) {
      tipoGeo = 'afim';
      georreferencia = georrefAfim(meta as Required<Pick<MetaGeo, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>>, cx, cy);
    }
    if (meta.correcao_local)
      avisos.push('O mapa usa correção local: os centros dos quarteirões são exatos, mas as outras coordenadas são aproximadas.');
  }
  if (!georreferencia) avisos.push('O mapa não foi georreferenciado no editor: só há posições no desenho, sem latitude e longitude.');

  const ll = (p: PontoXY): LatLng => (georreferencia ? georreferencia.paraLatLng(p.x, p.y) : { lat: NaN, lng: NaN });
  const centroide = (pts: PontoXY[]): PontoXY => {
    let a = 0, x = 0, y = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!, q = pts[(i + 1) % pts.length]!, k = p.x * q.y - q.x * p.y;
      a += k; x += (p.x + q.x) * k; y += (p.y + q.y) * k;
    }
    if (Math.abs(a) < 1e-9) return { x: pts.reduce((s, p) => s + p.x, 0) / (pts.length || 1), y: pts.reduce((s, p) => s + p.y, 0) / (pts.length || 1) };
    return { x: x / (3 * a), y: y / (3 * a) };
  };

  const quarteiroes: QuarteiraoImportado[] = quarteiraoTags.map((t) => {
    const contornoXY = pontosDoCaminho(t.d);
    const cxy = num(t['data-cx']) !== null && num(t['data-cy']) !== null ? { x: num(t['data-cx'])!, y: num(t['data-cy'])! } : centroide(contornoXY);
    const lat = num(t['data-lat']), lng = num(t['data-lon']);
    return {
      idEditor: (t.id ?? '').replace(/^quarteirao-/, ''),
      numero: (t['data-numero'] ?? '').trim(),
      bairro: (t['data-bairro'] ?? '').trim(),
      manual: t['data-manual'] === '1',
      centro: lat !== null && lng !== null ? { lat, lng } : ll(cxy),
      centroXY: cxy,
      contornoXY,
      contorno: contornoXY.map(ll),
    };
  });

  const bairros: BairroImportado[] = tags(conteudoGrupo(texto, 'dados-bairros') ?? '', 'path').map((t) => {
    const contornoXY = pontosDoCaminho(t.d), lat = num(t['data-lat']), lng = num(t['data-lon']);
    return {
      idEditor: (t.id ?? '').replace(/^bairro-/, ''),
      nome: (t['data-nome'] ?? '').trim(),
      cor: t['data-cor'] ?? '',
      centro: lat !== null && lng !== null ? { lat, lng } : georreferencia ? ll(centroide(contornoXY)) : null,
      contornoXY,
      contorno: contornoXY.map(ll),
    };
  });

  const agua: AguaImportada[] = tags(conteudoGrupo(texto, 'dados-hidrografia') ?? '', 'path').map((t) => {
    const linhaXY = pontosDoCaminho(t.d);
    return { idEditor: (t.id ?? '').replace(/^agua-/, ''), nome: (t['data-nome'] ?? '').trim(), tipo: t['data-tipo'] ?? '', linhaXY, linha: linhaXY.map(ll) };
  });

  // cada rua é um <g id="rua-N"> (sem grupos dentro) dentro de #eixos-das-ruas
  const inicioEixos = texto.search(/\bid="eixos-das-ruas"/);
  const eixos = inicioEixos < 0 ? '' : texto.slice(inicioEixos);
  const ruas: RuaImportada[] = [...eixos.matchAll(/<g\b([^>]*\bid="rua-\d+"[^>]*)>([\s\S]*?)<\/g>/g)].map((m) => {
    const a = atributos(m[1]!), caminhos = tags(m[2]!, 'path');
    const linhasXY = caminhos.map((p) => pontosDoCaminho(p.d));
    const larg = Math.max(0, ...caminhos.map((p) => num(p['stroke-width']) ?? 0));
    const mpp = georreferencia?.metrosPorPixel ?? null;
    return {
      nome: (a['data-nome'] ?? '').trim(),
      tipos: (a['data-tipos'] ?? '').split(',').map((s) => s.trim()).filter(Boolean),
      larguraM: larg && mpp ? Math.round(larg * mpp * 10) / 10 : null,
      linhasXY,
      linhas: linhasXY.map((l) => l.map(ll)),
    };
  });

  // conferências que ajudam o usuário antes de usar o mapa
  const semNumero = quarteiroes.filter((q) => !q.numero).length;
  if (semNumero) avisos.push(`${semNumero} quarteirão(ões) sem número. Numere no editor antes de distribuir as armadilhas.`);
  const semBairro = quarteiroes.filter((q) => !q.bairro).length;
  if (semBairro) avisos.push(`${semBairro} quarteirão(ões) fora de qualquer bairro.`);
  const vistos = new Map<string, number>();
  for (const q of quarteiroes) if (q.numero) { const k = `${q.bairro}|${q.numero}`; vistos.set(k, (vistos.get(k) ?? 0) + 1); }
  for (const [k, n] of vistos) if (n > 1) {
    const [b, nu] = k.split('|');
    avisos.push(`O quarteirão ${nu}${b ? ` do bairro ${b}` : ''} aparece ${n} vezes.`);
  }
  const ruasSemNome = ruas.filter((r) => !r.nome).length;
  if (ruasSemNome) avisos.push(`${ruasSemNome} rua(s) sem nome.`);

  return { versao, viewBox, tipoGeo, georreferencia, quarteiroes, bairros, ruas, agua, avisos, svg: texto };
}

// ---------- utilidades para o app ----------

function dentro(p: PontoXY, poly: readonly PontoXY[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Em qual quarteirão cai uma posição (lat/lng)? Útil para preencher bairro + quarteirão de uma armadilha. */
export function localizarQuarteirao(mapa: MapaImportado, lat: number, lng: number): QuarteiraoImportado | null {
  if (!mapa.georreferencia) return null;
  const p = mapa.georreferencia.paraXY(lat, lng);
  return mapa.quarteiroes.find((q) => dentro(p, q.contornoXY)) ?? null;
}
