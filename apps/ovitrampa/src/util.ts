/** Utilidades de data e identificador (sem dependências). */

export function novoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // reserva para ambientes sem randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

const z = (n: number) => String(n).padStart(2, '0');

/** Data de hoje no fuso do aparelho: "2026-01-15". */
export function hojeISO(d = new Date()): string {
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** Data e hora no fuso do aparelho, com o deslocamento: "2026-01-15T14:30:00-03:00". */
export function agoraISO(d = new Date()): string {
  const off = -d.getTimezoneOffset(), s = off >= 0 ? '+' : '-', a = Math.abs(off);
  return `${hojeISO(d)}T${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}${s}${z(Math.floor(a / 60))}:${z(a % 60)}`;
}

/** "2026-01-15" ou ISO completo → "15/01/2026". */
export function dataBR(iso?: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** Para <input type="datetime-local">: "2026-01-15T14:30". */
export function paraCampoDataHora(iso: string): string {
  return iso.slice(0, 16);
}

/** De <input type="datetime-local"> para ISO com o fuso do aparelho. */
export function deCampoDataHora(v: string): string {
  const [d, h] = v.split('T');
  const [a, m, dia] = (d ?? '').split('-').map(Number) as [number, number, number];
  const [hh, mm] = (h ?? '00:00').split(':').map(Number) as [number, number];
  return agoraISO(new Date(a, m - 1, dia, hh, mm, 0));
}

export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return hojeISO(new Date(a, m - 1, d + dias));
}

export function fmtNum(v: number | null, casas = 1): string {
  if (v === null || !Number.isFinite(v)) return 'sem dado';
  return v.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });
}

/** "seg", "ter"... de uma data AAAA-MM-DD. */
export function diaSemana(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(Date.UTC(a, m - 1, d)).getUTCDay()]!;
}
