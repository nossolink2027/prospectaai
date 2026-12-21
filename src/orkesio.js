// Orkesio (WhatsApp Web): base https://SEU-SUBDOMINIO.orkesio.dev, headers "token" e "inboxid".
// Sem as credenciais (ou com o painel em modo teste) nada sai: tudo é simulado e marcado como teste.
import { Erro } from './util.js';

export const configurada = env => !!(env.ORKESIO_URL && env.ORKESIO_TOKEN && env.ORKESIO_INBOX);

async function chama(env, metodo, caminho, corpo) {
  const r = await fetch(env.ORKESIO_URL.replace(/\/$/, '') + caminho, {
    method: metodo,
    headers: { token: env.ORKESIO_TOKEN, inboxid: env.ORKESIO_INBOX, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Erro(d?.error?.message || d?.message || d?.error || `Orkesio respondeu ${r.status}`, r.status);
    e.codigo = d?.error?.code || d?.code || ''; e.retryAfter = +r.headers.get('Retry-After') || 0;
    throw e;
  }
  return d;
}

export const status = env => chama(env, 'GET', '/inbox/status');
export const limites = env => chama(env, 'GET', '/inbox/limits');
// com telefone: devolve código de pareamento (pair_code); sem: QR Code (qr_code em base64)
export const conectar = (env, telefone) => chama(env, 'POST', '/inbox/connect', { ...(telefone ? { phone: telefone } : {}), system_name: 'Prospecta' });
export const desconectar = env => chama(env, 'POST', '/inbox/disconnect');

/* Envia uma mensagem. item = { tipo: texto|video|voz|apresentacao, texto?, url?, nome? } */
export function envia(env, para, item, chave) {
  const tipo = { texto: 'text', video: 'video', voz: 'voice', apresentacao: 'document' }[item.tipo];
  if (!tipo) throw new Erro('Tipo de envio inválido.');
  // "digitando..." proporcional ao tamanho do texto; "gravando..." antes do áudio (com variação para não ficar sempre igual)
  const varia = (a, b) => Math.round(a + Math.random() * (b - a));
  const digitando = item.tipo === 'texto' ? Math.min(12000, varia(1500, 3000) + (item.texto || '').length * varia(40, 70)) : item.tipo === 'voz' ? varia(6000, 12000) : varia(1500, 3000);
  const corpo = {
    to: para, type: tipo,
    ...(item.tipo === 'texto' ? { text: item.texto } : { url: item.url, ...(item.texto ? { text: item.texto } : {}) }),
    options: { delay_ms: digitando, async: true },
    track_id: chave, track_source: 'prospecta',
  };
  return chama(env, 'POST', '/messages', corpo);
}
