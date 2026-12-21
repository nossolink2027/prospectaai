// Utilidades: respostas, segurança, cripto e datas.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export const SEGURANCA = {
  'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

export class Erro extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
export const resposta = (corpo, status = 200, extra = {}) => new Response(JSON.stringify(corpo), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEGURANCA, ...extra },
});
export const erro = (m, s = 400) => resposta({ erro: m }, s);

export async function lerJson(req, limite = 64 * 1024) {
  const t = await req.text();
  if (t.length > limite) throw new Erro('Conteúdo grande demais.', 413);
  try { const v = JSON.parse(t || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch {}
  throw new Erro('Dados inválidos.');
}

export const agora = () => new Date().toISOString();
export const mesAtual = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 7);
export const hoje = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const aleatorio = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export function igual(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
export const texto = (v, max = 2000) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
export const soDigitos = v => String(v ?? '').split('@')[0].replace(/\D/g, '');
export const telefoneOk = t => /^\d{10,15}$/.test(t);

/* Assinatura dos webhooks da Orkesio (padrão "Standard Webhooks"):
   HMAC-SHA256 de "<Webhook-Id>.<Webhook-Timestamp>.<corpo cru>", chave = bytes do segredo whsec_ em base64. */
export async function assinaturaOk(segredo, headers, corpo, agoraSeg = Math.floor(Date.now() / 1000)) {
  const id = headers.get('webhook-id'), ts = headers.get('webhook-timestamp'), sig = headers.get('webhook-signature');
  if (!segredo || !id || !ts || !sig) return false;
  if (!/^\d+$/.test(ts) || Math.abs(agoraSeg - +ts) > 300) return false;
  const bytes = Uint8Array.from(atob(segredo.replace(/^whsec_/, '')), c => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${id}.${ts}.${corpo}`)));
  const esperada = btoa(String.fromCharCode(...mac));
  return sig.split(' ').some(s => s.startsWith('v1,') && igual(s.slice(3), esperada));
}
