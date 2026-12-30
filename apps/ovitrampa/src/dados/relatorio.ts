/**
 * Relatório do ciclo para imprimir (ou salvar em PDF pela janela de impressão).
 * Monta um documento HTML completo, em fundo branco, para levar à coordenação ou à regional.
 */
import { corDe, COR_SEM_DADO, FAIXAS_PADRAO, ROTULO_SEM_DADO, TIPOS_IMOVEL, variacao, resumirEspecies, type Ciclo, type Indices } from '@ovitrampa/core';
import {
  loja, indicesDoCiclo, amostrasDoCiclo, armadilhasParaAgir, serieDeIndices, ciclosComDados, cicloPorIndice, ovitrampa, instalacaoAtual, nomeBairro, agenteAtual,
} from './loja';
import { dataBR, fmtNum } from '../util';

export interface OpcoesRelatorio { ondeAgir: boolean; historico: boolean; porArmadilha: boolean; observacoes: string }

const esc = (s: string | number | null | undefined) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pct = (v: number | null) => (v === null ? 'sem dado' : `${fmtNum(v)}%`);
const num = (v: number | null) => (v === null ? 'sem dado' : fmtNum(v));
function seta(a: number | null, b: number | null): string {
  const v = variacao(a, b);
  if (!v || Math.abs(v.absoluta) < 0.05) return v ? '<span class="igual">=</span>' : '';
  return v.absoluta > 0 ? `<span class="sobe">▲ ${fmtNum(Math.abs(v.absoluta))}</span>` : `<span class="desce">▼ ${fmtNum(Math.abs(v.absoluta))}</span>`;
}
const bola = (cor: string) => `<i class="bola" style="background:${cor}"></i>`;

/** Gráfico do histórico em SVG (cores para papel). */
function svgHistorico(serie: { ciclo: Ciclo; ind: Indices }[]): string {
  const W = 680, H = 230, M = { e: 36, d: 40, t: 12, b: 40 }, larg = W - M.e - M.d, alt = H - M.t - M.b;
  const maxO = Math.max(5, ...serie.flatMap((s) => [s.ind.ido ?? 0, s.ind.idv ?? 0]));
  const topo = maxO <= 10 ? 10 : Math.ceil(maxO / 10) * 10;
  const maxP = Math.max(0, ...serie.map((s) => s.ind.ipo ?? 0)) > 50 ? 100 : 50;
  const x = (i: number) => M.e + (serie.length <= 1 ? larg / 2 : (i * larg) / (serie.length - 1));
  const yO = (v: number) => M.t + alt - (v / topo) * alt, yP = (v: number) => M.t + alt - (v / maxP) * alt;
  const linha = (f: (i: Indices) => number | null, y: (v: number) => number) => {
    let d = '', ab = false;
    serie.forEach((s, i) => { const v = f(s.ind); if (v === null) { ab = false; return; } d += `${ab ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; ab = true; });
    return d;
  };
  const pts = (f: (i: Indices) => number | null, y: (v: number) => number, cor: string) => serie.map((s, i) => { const v = f(s.ind); return v === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.6" fill="${cor}"/>`; }).join('');
  const passo = Math.max(1, Math.ceil(serie.length / 10));
  let g = '';
  for (const m of [0, 0.25, 0.5, 0.75, 1]) {
    g += `<line x1="${M.e}" x2="${W - M.d}" y1="${yO(m * topo)}" y2="${yO(m * topo)}" stroke="#e2e8f0"/>`;
    g += `<text x="${M.e - 4}" y="${yO(m * topo) + 3}" text-anchor="end">${fmtNum(m * topo, 0)}</text><text x="${W - M.d + 4}" y="${yP(m * maxP) + 3}" fill="#7e22ce">${m * maxP}%</text>`;
  }
  serie.forEach((s, i) => { if (i % passo === 0 || i === serie.length - 1) g += `<text x="${x(i)}" y="${H - M.b + 16}" text-anchor="middle">${dataBR(s.ciclo.inicio).slice(0, 5)}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" class="graf" xmlns="http://www.w3.org/2000/svg">${g}
    <path d="${linha((i) => i.ido, yO)}" fill="none" stroke="#16a34a" stroke-width="2"/>${pts((i) => i.ido, yO, '#16a34a')}
    <path d="${linha((i) => i.idv, yO)}" fill="none" stroke="#dc2626" stroke-width="2"/>${pts((i) => i.idv, yO, '#dc2626')}
    <path d="${linha((i) => i.ipo, yP)}" fill="none" stroke="#9333ea" stroke-width="2"/>${pts((i) => i.ipo, yP, '#9333ea')}
  </svg><p class="leg"><b style="color:#16a34a">━ IDO</b> ovos por armadilha positiva · <b style="color:#dc2626">━ IDV</b> ovos por armadilha examinada (eixo da esquerda) · <b style="color:#9333ea">━ IPO</b> % de armadilhas positivas (eixo da direita)</p>`;
}

export function montarRelatorio(c: Ciclo, o: OpcoesRelatorio): string {
  const ant = cicloPorIndice(c.indice - 1);
  const ind = indicesDoCiclo(c), indAnt = indicesDoCiclo(ant).geral, g = ind.geral;
  const amostras = amostrasDoCiclo(c);
  const mun = loja.config.municipio || 'Município', ibge = loja.config.codigoIbge;
  const instaladas = new Set(amostras.map((a) => a.ovitrampaId)).size;
  const ids = new Set(amostras.map((a) => a.visitaId).filter(Boolean));
  const leit = loja.leituras.filter((l) => ids.has(l.visitaId)).map((l) => l.id);
  const esp = resumirEspecies(loja.analises.filter((a) => leit.includes(a.leituraId)));
  const quem = agenteAtual()?.nome ?? '';

  let h = `<header><div><h1>Monitoramento com ovitrampas</h1><p>${esc(mun)}${ibge ? ` · IBGE ${esc(ibge)}` : ''} · Secretaria Municipal de Saúde</p></div>
    <div class="dir"><b>Ciclo ${dataBR(c.inicio)} a ${dataBR(c.fim)}</b><p>Emitido em ${dataBR(new Date().toISOString())}${quem ? ` por ${esc(quem)}` : ''}</p></div></header>`;

  h += `<section><h2>Índices do ciclo</h2><table class="ind"><tr>
    <td><span>IPO</span><b>${pct(g.ipo)}</b>${seta(g.ipo, indAnt.ipo)}<small>armadilhas com ovos</small></td>
    <td><span>IDO</span><b>${num(g.ido)}</b>${seta(g.ido, indAnt.ido)}<small>ovos por armadilha positiva</small></td>
    <td><span>IDV</span><b>${num(g.idv)}</b>${seta(g.idv, indAnt.idv)}<small>ovos por armadilha examinada</small></td></tr></table>
    <p class="mudo">Setas: comparação com o ciclo anterior (${dataBR(ant.inicio).slice(0, 5)} a ${dataBR(ant.fim).slice(0, 5)}). Fórmulas da NT 3/2025 (Ministério da Saúde).</p>
    <table class="op"><tr><th>Armadilhas no ciclo</th><th>Examinadas</th><th>Positivas</th><th>Total de ovos</th><th>Sem dado</th><th>Pendentes</th></tr>
    <tr><td>${instaladas}</td><td>${g.examinadas}</td><td>${g.positivas}</td><td>${g.totalOvos}</td><td>${g.semDado}</td><td>${g.pendentes}</td></tr></table>
    <p class="mudo">Sem dado = armadilha perdida, quebrada ou seca (não conta como examinada nem como zero). Pendente = ainda sem coleta ou sem contagem.</p>
    ${esp.identificadas ? `<p>Espécies identificadas: <i>Ae. aegypti</i> <b>${esp.aegypti}</b> · <i>Ae. albopictus</i> <b>${esp.albopictus}</b> · outras <b>${esp.outras}</b> (${esp.larvasExaminadas} larvas examinadas).</p>` : ''}</section>`;

  if (o.ondeAgir) {
    const al = armadilhasParaAgir();
    const TIT: Record<string, string> = { muitos_ovos: 'Muitos ovos', subiu: 'Subiu', persistente: 'Foco persistente', sem_dado_repetido: 'Ponto com problema' };
    h += `<section><h2>Onde agir</h2>${al.length ? `<p class="mudo">Situação na data de emissão. A NT 3/2025 orienta inspecionar e intensificar as ações num raio de 200 m quando os indicadores sobem.</p>
      <table><tr><th>Armadilha</th><th>Bairro / quarteirão</th><th>Endereço</th><th>Motivo</th></tr>${al.map((a) => {
        const ov = ovitrampa(a.ovitrampaId), inst = instalacaoAtual(a.ovitrampaId);
        return `<tr class="g${a.gravidade}"><td><b>${esc(ov?.codigo)}</b></td><td>${esc(nomeBairro(ov?.bairroId ?? ''))} · ${esc(ov?.quarteirao)}</td><td>${esc(inst?.endereco)}</td><td>${a.alertas.map((x) => `<b>${TIT[x.tipo]}</b>: ${esc(x.texto)}`).join('<br>')}</td></tr>`;
      }).join('')}</table>` : '<p>Nenhuma armadilha com alerta.</p>'}</section>`;
  }

  const bairros = [...ind.porBairro.entries()].sort((a, b) => (b[1].idv ?? -1) - (a[1].idv ?? -1));
  const antB = indicesDoCiclo(ant).porBairro;
  h += `<section><h2>Bairros (do pior para o melhor pelo IDV)</h2>${bairros.length ? `<table><tr><th>#</th><th>Bairro</th><th>IDV</th><th>IPO</th><th>IDO</th><th>Examinadas</th><th>Sem dado</th><th>Pendentes</th></tr>
    ${bairros.map(([n, i], k) => { const a = antB.get(n); return `<tr><td>${k + 1}</td><td>${bola(corDe(i.idv) ?? COR_SEM_DADO)} ${esc(n)}</td><td>${num(i.idv)} ${seta(i.idv, a?.idv ?? null)}</td><td>${pct(i.ipo)} ${seta(i.ipo, a?.ipo ?? null)}</td><td>${num(i.ido)} ${seta(i.ido, a?.ido ?? null)}</td><td>${i.examinadas}</td><td>${i.semDado}</td><td>${i.pendentes}</td></tr>`; }).join('')}</table>` : '<p>Sem armadilhas neste ciclo.</p>'}</section>`;

  if (o.historico) {
    const serie = serieDeIndices(ciclosComDados(26).filter((x) => x.indice <= c.indice));
    h += `<section class="quebra-evitar"><h2>Histórico</h2>${serie.length > 1 ? svgHistorico(serie) : '<p>Ainda não há ciclos suficientes para o gráfico.</p>'}</section>`;
  }

  if (o.porArmadilha) {
    const porOv = new Map<string, typeof amostras>();
    for (const a of amostras) (porOv.get(a.ovitrampaId) ?? porOv.set(a.ovitrampaId, []).get(a.ovitrampaId)!).push(a);
    const SIT: Record<string, string> = { perdida: 'perdida', quebrada: 'quebrada', sem_agua: 'seca' };
    const linhas = [...porOv.entries()].map(([id, as]) => ({ ov: ovitrampa(id), inst: instalacaoAtual(id), as }))
      .sort((a, b) => (a.ov?.codigo ?? '').localeCompare(b.ov?.codigo ?? '', 'pt-BR', { numeric: true }));
    h += `<section><h2>Armadilhas no ciclo</h2><table><tr><th>Armadilha</th><th>Bairro / quart.</th><th>Endereço</th><th>Imóvel</th><th>Resultado</th></tr>${linhas.map(({ ov, inst, as }) => {
      const ex = as.filter((a) => a.estado === 'examinada'), ovos = ex.reduce((s, a) => s + (a.ovos ?? 0), 0);
      const sd = as.find((a) => a.estado === 'sem_dado');
      const sit = sd ? loja.visitas.find((v) => v.id === sd.visitaId)?.situacao : undefined;
      const res = ex.length ? `${bola(corDe(ovos) ?? COR_SEM_DADO)} <b>${ovos}</b> ovo(s)` : sd ? `sem dado (${SIT[sit ?? ''] ?? 'problema'})` : 'pendente';
      return `<tr><td><b>${esc(ov?.codigo)}</b></td><td>${esc(nomeBairro(ov?.bairroId ?? ''))} · ${esc(ov?.quarteirao)}</td><td>${esc(inst?.endereco)}</td><td>${inst?.tipoImovel ? TIPOS_IMOVEL[inst.tipoImovel].rotulo : ''}</td><td>${res}</td></tr>`;
    }).join('')}</table>
    <p class="leg">${FAIXAS_PADRAO.map((f) => `${bola(f.cor)} ${esc(f.rotulo)}`).join(' &nbsp; ')} &nbsp; ${bola(COR_SEM_DADO)} ${esc(ROTULO_SEM_DADO)}</p></section>`;
  }

  if (o.observacoes.trim()) h += `<section><h2>Observações</h2><p class="obs">${esc(o.observacoes.trim()).replace(/\n/g, '<br>')}</p></section>`;
  h += `<footer><span>Responsável: ______________________________</span><span>Gerado pelo app Ovitrampas</span></footer>`;

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório ovitrampas ${dataBR(c.inicio)}</title><style>
    @page{size:A4;margin:14mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#111827;font-size:10.5pt;margin:0}
    header{display:flex;justify-content:space-between;gap:12px;border-bottom:2px solid #111827;padding-bottom:6px;margin-bottom:10px}
    h1{font-size:16pt;margin:0}h2{font-size:12pt;margin:14px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:2px}header p{margin:2px 0 0;color:#475569}.dir{text-align:right}
    table{width:100%;border-collapse:collapse;margin:4px 0}th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f1f5f9;font-size:9.5pt}
    tr{break-inside:avoid}.ind td{width:33%;text-align:center}.ind span{display:block;font-weight:800;color:#475569}.ind b{display:block;font-size:18pt}.ind small{display:block;color:#64748b}
    .op td,.op th{text-align:center}.mudo,.leg{color:#64748b;font-size:9pt;margin:3px 0}.bola{display:inline-block;width:9px;height:9px;border-radius:50%;vertical-align:0}
    .sobe{color:#dc2626;font-weight:700;font-size:9pt}.desce{color:#16a34a;font-weight:700;font-size:9pt}.igual{color:#64748b;font-size:9pt}
    tr.g3 td:first-child{border-left:4px solid #dc2626}tr.g2 td:first-child{border-left:4px solid #f59e0b}
    .graf{width:100%;height:auto}.graf text{font-size:9px;fill:#475569}.quebra-evitar{break-inside:avoid}.obs{white-space:normal}
    footer{display:flex;justify-content:space-between;margin-top:22px;color:#475569;font-size:9.5pt}
  </style></head><body>${h}</body></html>`;
}

/** Abre a janela de impressão com o relatório (navegador e app de computador). */
export async function imprimirHtml(doc: string): Promise<void> {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.contentDocument!.open(); f.contentDocument!.write(doc); f.contentDocument!.close();
  await new Promise((r) => setTimeout(r, 300));
  f.contentWindow!.focus(); f.contentWindow!.print();
  setTimeout(() => f.remove(), 60_000);
}
