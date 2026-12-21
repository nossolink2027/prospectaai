'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chave = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
async function api(caminho, corpo, opc = {}) {
  const r = await fetch(caminho, corpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': opc.tipo || 'application/json' }, body: opc.tipo ? corpo : JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && caminho !== '/api/entrar') { mostraLogin(); throw new Error('Entre de novo.'); }
  if (!r.ok) throw new Error(d.erro || 'Erro');
  return d;
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }
const hora = iso => { const d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const ETAPA_NOME = { novo: 'Novo', conversa: 'Em conversa', demo: 'Demonstração', negociacao: 'Negociação', fechou: 'Fechou', perdido: 'Perdido' };
const REGRA_NOME = { saudacao: 'saudação', saudacao2: 'saudação', video: 'vídeo', preco: 'preço', ia: 'IA', humano: 'chamou você', encerrar: 'pediu para sair' };
let estado = { modo: 'teste', contatos: [], aberto: null };

/* ---------- login ---------- */
function mostraLogin() { $('#app').hidden = true; $('#login').hidden = false; }
$('#fLogin').onsubmit = async e => {
  e.preventDefault(); $('#eLogin').textContent = '';
  try { await api('/api/entrar', { senha: e.target.senha.value }); e.target.reset(); inicia(); } catch (x) { $('#eLogin').textContent = x.message; }
};
async function inicia() {
  const eu = await api('/api/eu');
  estado.modo = eu.modo;
  $('#login').hidden = true; $('#app').hidden = false;
  $('#selo').textContent = eu.modo === 'real' ? 'Modo real' : 'Modo teste (nada é enviado)';
  $('#selo').className = 'selo' + (eu.modo === 'real' ? ' real' : '');
  $('#btSimMsg').hidden = false;
  carregaContatos();
}

/* ---------- abas ---------- */
$('#abas').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#abas button').forEach(x => x.classList.toggle('on', x === b));
  $$('.aba').forEach(s => s.hidden = s.id !== b.dataset.aba);
  ({ treinar: carregaTreino, midias: carregaMidias, conexao: carregaConexao, ajustes: carregaAjustes }[b.dataset.aba] || carregaContatos)();
};

/* ---------- Kanban ---------- */
async function carregaContatos() {
  try {
    const d = await api('/api/contatos');
    estado.contatos = d.contatos; $('#nAvisos').textContent = d.avisos || '';
    desenhaKanban(d.etapas);
  } catch {}
}
function desenhaKanban(etapas = Object.keys(ETAPA_NOME)) {
  const q = $('#busca').value.toLowerCase();
  const lista = estado.contatos.filter(c => !q || (c.nome + c.empresa + c.telefone).toLowerCase().includes(q));
  $('#kanban').innerHTML = etapas.map(et => {
    const cs = lista.filter(c => c.etapa === et);
    return `<div class="col"><h3>${ETAPA_NOME[et]}<span>${cs.length}</span></h3>${cs.map(c => `
      <div class="card" data-id="${esc(c.id)}"><b>${esc(c.nome || c.empresa || '+' + c.telefone)}</b>
      <p>${esc(c.ultima_msg)}</p><div class="tags">
      ${c.nao_lidas ? `<span class="tag n">${c.nao_lidas} nova${c.nao_lidas > 1 ? 's' : ''}</span>` : ''}
      ${c.humano_pedido ? '<span class="tag h">Precisa de você</span>' : !c.bot_ativo && !c.optout ? '<span class="tag p">Você atendendo</span>' : ''}
      ${c.optout ? '<span class="tag h">Pediu para sair</span>' : ''}
      ${c.origem === 'anuncio' ? `<span class="tag a">Anúncio${c.campanha ? ': ' + esc(c.campanha.slice(0, 20)) : ''}</span>` : ''}
      ${c.teste ? '<span class="tag t">teste</span>' : ''}</div></div>`).join('')}</div>`;
  }).join('');
}
$('#busca').oninput = () => desenhaKanban();
$('#kanban').onclick = e => { const c = e.target.closest('.card'); if (c) abreConversa(c.dataset.id); };

/* ---------- conversa ---------- */
async function abreConversa(id) {
  estado.aberto = id;
  const d = await api('/api/contato?id=' + encodeURIComponent(id)), c = d.contato;
  const p = $('#painel'); p.hidden = false;
  p.innerHTML = `<div><div class="pcab">
    <div class="linha"><button class="lnk" data-x>← Voltar</button><b style="flex:1">${esc(c.nome || c.empresa || '+' + c.telefone)}</b></div>
    <p class="sub">+${esc(c.telefone)}${c.empresa && c.nome ? ' · ' + esc(c.empresa) : ''} · origem: ${esc(c.origem || '—')}${c.campanha ? ' (' + esc(c.campanha) + ')' : ''}${c.autorizou_como ? ' · autorizou: ' + esc(c.autorizou_como) : ''}</p>
    <div class="linha">
      <select data-etapa>${Object.entries(ETAPA_NOME).map(([k, v]) => `<option value="${k}"${k === c.etapa ? ' selected' : ''}>${v}</option>`).join('')}</select>
      ${c.optout ? '<span class="tag h">Pediu para sair: o robô não responde</span>' :
        c.bot_ativo ? '<button class="bt verm" data-bot="0">Assumir conversa</button>' : '<button class="bt lima" data-bot="1">Devolver ao robô</button>'}
    </div>
    <p class="sub" style="margin:6px 0 0">${c.bot_ativo ? '🤖 O robô está respondendo.' : '🙋 Você está atendendo: o robô não responde até você devolver.'}</p>
  </div>
  <div class="chat" id="chat">${d.mensagens.map(m => `<div class="msg ${m.direcao} ${m.autor === 'robo' ? 'robo' : ''}">${esc(m.texto)}
    <small>${m.autor === 'robo' ? '🤖 robô' + (m.regra ? ' · ' + esc(REGRA_NOME[m.regra] || m.regra) : '') : m.autor === 'humano' ? '🙋 você' : ''} ${hora(m.criado_em)}</small>
    ${m.autor === 'robo' && m.tipo === 'texto' ? `<button class="lnk cor" data-cor="${m.id}">Corrigir resposta</button>` : ''}</div>`).join('') || '<p class="sub">Sem mensagens ainda.</p>'}
    ${d.pendentes.map(e => `<p class="sub">${e.status === 'pendente' && e.enviar_em && Date.parse(e.enviar_em) > Date.now() ? `⏳ Robô vai responder (${esc(e.tipo)}) às ${new Date(e.enviar_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : `Envio de ${esc(e.tipo)}: <span class="st ${e.status}">${esc(e.status)}</span> ${esc(e.erro)}`}</p>`).join('')}</div>
  ${c.optout ? '' : `<form class="enviar" data-env><input name="t" placeholder="Escreva sua mensagem" autocomplete="off"><button class="bt">Enviar</button></form>
  <div class="midiabts"><button class="bt sec" data-mid="video">🎬 Vídeo</button><button class="bt sec" data-mid="voz">🎙️ Seu áudio</button><button class="bt sec" data-mid="apresentacao">📄 Apresentação</button></div>`}</div>`;
  const ch = $('#chat'); ch.scrollTop = ch.scrollHeight;
  p.querySelector('[data-x]').onclick = fechaConversa;
  p.querySelector('[data-etapa]').onchange = async e => { await api('/api/contato', { id, etapa: e.target.value }); carregaContatos(); };
  p.querySelector('[data-bot]')?.addEventListener('click', async e => { await api('/api/contato', { id, bot_ativo: e.target.dataset.bot === '1' }); abreConversa(id); carregaContatos(); });
  const f = p.querySelector('[data-env]');
  if (f) f.onsubmit = e => { e.preventDefault(); const t = f.t.value.trim(); if (!t) return; f.t.value = ''; enviaManual(id, 'texto', t); };
  p.querySelectorAll('[data-mid]').forEach(b => b.onclick = () => enviaManual(id, b.dataset.mid));
  p.querySelectorAll('[data-cor]').forEach(b => b.onclick = () => {
    const i = d.mensagens.findIndex(m => String(m.id) === b.dataset.cor);
    const pergunta = [...d.mensagens.slice(0, i)].reverse().find(m => m.direcao === 'in')?.texto || '';
    corrigir(pergunta, d.mensagens[i].texto);
  });
}
function fechaConversa() { $('#painel').hidden = true; estado.aberto = null; carregaContatos(); }
async function enviaManual(id, tipo, texto = '') {
  const btns = $$('#painel button'); btns.forEach(b => b.disabled = true);
  try { const r = await api('/api/enviar', { contato_id: id, tipo, texto, chave: chave() }); toast(r.envio?.status === 'enviado' ? (r.envio.simulado ? 'Enviado (simulado)' : 'Enviado') : 'Envio: ' + (r.envio?.status || '') + ' ' + (r.envio?.erro || '')); }
  catch (x) { toast(x.message); }
  abreConversa(id);
}

/* ---------- corrigir resposta -> sugestão de regra ---------- */
function corrigir(pergunta, resposta) {
  modal(`<h2>Corrigir resposta</h2><p class="sub">Vira uma sugestão de regra. Ela só passa a valer depois que você aprovar em Treinar atendente e publicar.</p>
    <label>O cliente perguntou</label><textarea name="p">${esc(pergunta)}</textarea>
    <label>A atendente respondeu</label><textarea disabled>${esc(resposta)}</textarea>
    <label>Como ela deveria responder</label><textarea name="c" required></textarea>`, async f => {
    await api('/api/sugestoes', { pergunta: f.p.value, resposta, correcao: f.c.value }); toast('Sugestão criada'); if (!$('#treinar').hidden) carregaSugestoes();
  });
}

/* ---------- modais ---------- */
function modal(html, aoSalvar, txt = 'Salvar') {
  const m = $('#modal'); m.hidden = false;
  m.innerHTML = `<form class="cartao">${html}<p class="erro"></p><div class="linha" style="margin-top:12px"><button class="bt">${txt}</button><button type="button" class="bt sec" data-fecha>Cancelar</button></div></form>`;
  const f = m.querySelector('form');
  m.querySelector('[data-fecha]').onclick = () => m.hidden = true;
  f.onsubmit = async e => { e.preventDefault(); try { await aoSalvar(f); m.hidden = true; } catch (x) { f.querySelector('.erro').textContent = x.message; } };
}
$('#btNovo').onclick = () => modal(`<h2>Contato que autorizou</h2>
  <p class="sub">Só cadastre quem pediu demonstração ou autorizou o WhatsApp. Telefone de perfil público, sozinho, não vale.</p>
  <label>Telefone (com 55 e DDD)</label><input name="tel" inputmode="numeric" placeholder="5531999998888" required>
  <label>Primeiro nome</label><input name="nome"><label>Nome do estúdio/negócio</label><input name="emp">
  <label>Origem</label><select name="ori"><option value="site">Formulário/site</option><option value="instagram">Direct do Instagram</option><option value="indicacao">Indicação</option><option value="evento">Evento</option><option value="outro">Outro</option></select>
  <label>Campanha (se souber)</label><input name="camp">
  <label>Como e quando autorizou o contato</label><textarea name="aut" required placeholder="Ex.: pediu demonstração no formulário do site em 20/12 e marcou que aceita WhatsApp"></textarea>
  <label class="ck"><input type="checkbox" name="teste"> Contato de teste (nunca envia de verdade)</label>`, async f => {
  await api('/api/contato/novo', { telefone: f.tel.value, nome: f.nome.value, empresa: f.emp.value, origem: f.ori.value, campanha: f.camp.value, autorizou_como: f.aut.value, teste: f.teste.checked });
  toast('Contato salvo'); carregaContatos();
});
$('#btSimMsg').onclick = () => modal(`<h2>Simular mensagem recebida</h2><p class="sub">Passa pelo mesmo caminho de uma mensagem real, mas nada sai para o WhatsApp.</p>
  <label>Telefone</label><input name="tel" value="5531900000001"><label>Nome no WhatsApp</label><input name="nome" placeholder="Ana Paula">
  <label>Mensagem</label><textarea name="txt" required>Olá! Vi o anúncio e quero saber mais</textarea>
  <label class="ck"><input type="checkbox" name="an" checked> Veio de anúncio</label><label>Campanha</label><input name="camp" value="Teste - nail designers">
  <label>Id do evento (repita para testar evento duplicado)</label><input name="ev" placeholder="opcional">`, async f => {
  const r = await api('/api/teste/mensagem', { telefone: f.tel.value, nome: f.nome.value, texto: f.txt.value, anuncio: f.an.checked, campanha: f.camp.value, evento_id: f.ev.value });
  toast(r.duplicado ? 'Evento repetido: ignorado, nada duplicou ✅' : 'Robô: ' + (REGRA_NOME[r.regra] || r.regra) + ' (responde após a espera configurada)'); carregaContatos();
}, 'Simular');
$('#btAvisos').onclick = async () => {
  const d = await api('/api/avisos');
  modal(`<h2>Avisos</h2>${d.avisos.map(a => `<div class="aviso ${a.lido ? '' : 'novo'}">${esc(a.texto)}<br><small class="sub">${hora(a.criado_em)}</small></div>`).join('') || '<p class="sub">Nenhum aviso.</p>'}`,
    async () => { await api('/api/avisos/lidos', {}); $('#nAvisos').textContent = ''; }, 'Marcar como lidos');
};

/* ---------- Treinar atendente ---------- */
const CAMPOS = [
  ['atendente', 'Nome da atendente', 'input'], ['oferta', 'Sua oferta (o que você vende)'],
  ['planos', 'Planos e preços — uma linha por plano: Nome | Preço | O que inclui'], ['condicoes', 'Prazos e condições (teste grátis, fidelidade, formas de pagamento...)'],
  ['recursos', 'Recursos incluídos'], ['opcionais', 'Recursos opcionais'], ['links', 'Links autorizados (demonstração, página de vendas)'],
  ['revisar', 'A REVISAR — itens que a atendente NÃO pode oferecer ainda'],
  ['saudacao', 'Primeira mensagem — escreva de 4 a 5 versões, UMA POR LINHA (o robô sorteia). Use {, nome} para incluir o nome'], ['intro_video', 'Texto antes do vídeo — várias versões, uma por linha'],
  ['tom', 'Tom de voz'], ['exemplos', 'Exemplos de boas respostas'], ['faq', 'Perguntas frequentes (P: ... R: ...)'],
  ['objecoes', 'Objeções e como responder'], ['humano', 'Assuntos que vão direto para você (separe por vírgula)'], ['regras', 'Regras aprovadas (vêm do "Corrigir resposta")'],
];
async function carregaTreino() {
  const d = await api('/api/treino'), t = d.rascunho;
  $('#fTreino').innerHTML = `<h2>Treinamento</h2><p class="sub">${d.publicado_em ? 'Publicado em ' + hora(d.publicado_em) : 'Ainda não publicado: o robô usa o texto padrão.'}</p>
    ${CAMPOS.map(([k, l, tipo]) => `<label>${l}</label>${tipo === 'input' ? `<input name="${k}" value="${esc(t[k])}">` : `<textarea name="${k}">${esc(t[k])}</textarea>`}`).join('')}
    <label class="ck"><input type="checkbox" name="emojis"${t.emojis ? ' checked' : ''}> Pode usar emojis</label>
    <label class="ck"><input type="checkbox" name="audio_na_saudacao"${t.audio_na_saudacao ? ' checked' : ''}> Mandar seu áudio logo depois da primeira mensagem</label>
    <div class="linha"><button class="bt sec" data-acao="salvar">Salvar rascunho</button><button class="bt" data-acao="publicar">Publicar</button></div>`;
  carregaSugestoes();
}
$('#fTreino').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, corpo = {};
  CAMPOS.forEach(([k]) => corpo[k] = f[k].value); corpo.emojis = f.emojis.checked; corpo.audio_na_saudacao = f.audio_na_saudacao.checked;
  try {
    await api('/api/treino', corpo);
    if (e.submitter?.dataset.acao === 'publicar') { await api('/api/treino/publicar', {}); toast('Publicado: já vale nas conversas'); carregaTreino(); }
    else toast('Rascunho salvo: teste no simulador');
  } catch (x) { toast(x.message); }
};
let simHist = [];
function desenhaSim() {
  $('#simChat').innerHTML = simHist.map((m, i) => `<div class="msg ${m.direcao} ${m.direcao === 'out' ? 'robo' : ''}">${esc(m.texto)}${m.regra ? `<small>🤖 ${esc(REGRA_NOME[m.regra] || m.regra)}${m.motivo ? ' · ' + esc(m.motivo) : ''}</small>` : ''}
    ${m.direcao === 'out' && m.texto !== '[vídeo]' && m.texto !== '[áudio]' ? `<button class="lnk cor" data-i="${i}">Corrigir resposta</button>` : ''}</div>`).join('');
  $('#simChat').scrollTop = 1e9;
}
$('#simChat').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; corrigir([...simHist.slice(0, i)].reverse().find(m => m.direcao === 'in')?.texto || '', simHist[i].texto); };
$('#fSim').onsubmit = async e => {
  e.preventDefault(); const t = $('#simMsg').value.trim(); if (!t) return; $('#simMsg').value = '';
  const historico = simHist.slice(); simHist.push({ direcao: 'in', texto: t }); desenhaSim();
  try {
    await api('/api/treino', Object.fromEntries([...CAMPOS.map(([k]) => [k, $('#fTreino')[k].value]), ['emojis', $('#fTreino').emojis.checked], ['audio_na_saudacao', $('#fTreino').audio_na_saudacao.checked]]));
    const r = await api('/api/simular', { mensagem: t, historico, nome: $('#simNome').value });
    for (const a of r.acoes) simHist.push({ direcao: 'out', texto: a.tipo === 'texto' ? a.texto : a.tipo === 'video' ? '[vídeo]' : a.tipo === 'voz' ? '[áudio]' : '[apresentação]', regra: r.regra, motivo: r.motivo });
    if (r.pausaria) simHist.push({ direcao: 'out', texto: r.optout ? '(o robô para e não manda mais nada)' : '(o robô pausaria e te avisaria)', regra: r.regra });
  } catch (x) { simHist.push({ direcao: 'out', texto: 'Erro: ' + x.message }); }
  desenhaSim();
};
$('#simLimpa').onclick = () => { simHist = []; desenhaSim(); };
async function carregaSugestoes() {
  const d = await api('/api/sugestoes');
  $('#sugestoes').innerHTML = d.sugestoes.map(s => `<div class="aviso"><small class="sub">Pergunta: ${esc(s.pergunta)}</small><br>Deveria responder: <b>${esc(s.correcao)}</b><br>
    ${s.status === 'pendente' ? `<button class="lnk" data-ap="${s.id}">Aprovar</button> · <button class="lnk" data-rc="${s.id}">Recusar</button>` : `<small class="sub">${esc(s.status)}</small>`}</div>`).join('') || '<p class="sub">Nenhuma sugestão ainda. Use "Corrigir resposta" no simulador ou nas conversas.</p>';
}
$('#sugestoes').onclick = async e => {
  const ap = e.target.dataset.ap, rc = e.target.dataset.rc; if (!ap && !rc) return;
  await api('/api/sugestoes/decidir', { id: +(ap || rc), aprovar: !!ap }); toast(ap ? 'Aprovada: entrou no rascunho. Publique para valer.' : 'Recusada'); carregaTreino();
};

/* ---------- Mídias ---------- */
async function sobe(papel, blob, nome) {
  toast('Enviando...');
  try { await api(`/api/midia?papel=${papel}&nome=${encodeURIComponent(nome)}`, blob, { tipo: (blob.type || '').split(';')[0] }); toast('Arquivo salvo'); carregaMidias(); } catch (x) { toast(x.message); }
}
$$('input[type=file]').forEach(i => i.onchange = () => { const f = i.files[0]; if (f) sobe(i.dataset.papel, f, f.name); i.value = ''; });
let gravador = null;
$('#btGravar').onclick = async () => {
  if (gravador) { gravador.stop(); return; }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true }), partes = [];
    gravador = new MediaRecorder(st);
    gravador.ondataavailable = e => partes.push(e.data);
    gravador.onstop = () => { st.getTracks().forEach(t => t.stop()); const b = new Blob(partes, { type: gravador.mimeType.split(';')[0] }); gravador = null; $('#btGravar').textContent = '🎙️ Gravar agora'; sobe('voz', b, 'audio-gravado'); };
    gravador.start(); $('#btGravar').textContent = '⏹️ Parar e salvar';
  } catch { toast('Não consegui usar o microfone. Permita o acesso no navegador.'); }
};
async function carregaMidias() {
  const d = await api('/api/midias'), nome = { video: 'Vídeo', voz: 'Áudio', apresentacao: 'Apresentação' }, usados = new Set();
  $('#listaMidias').innerHTML = d.midias.length ? `<table><tr><th>Tipo</th><th>Arquivo</th><th>Tamanho</th><th></th></tr>${d.midias.map(m => {
    const atual = !usados.has(m.papel); usados.add(m.papel);
    return `<tr><td>${nome[m.papel]}${atual ? ' <span class="tag a">em uso</span>' : ''}</td><td><a href="/m/${m.id}" target="_blank" rel="noopener">${esc(m.nome)}</a></td><td>${(m.bytes / 1048576).toFixed(1)} MB</td><td><button class="lnk" data-apaga="${m.id}">Apagar</button></td></tr>`;
  }).join('')}</table>` : '<p class="sub">Nenhum arquivo ainda.</p>';
}
$('#listaMidias').onclick = async e => { const id = e.target.dataset.apaga; if (id && confirm('Apagar este arquivo?')) { await api('/api/midia/apagar', { id }); carregaMidias(); } };

/* ---------- Conexão ---------- */
let timerCon = null;
async function carregaConexao() {
  clearTimeout(timerCon);
  const d = await api('/api/conexao'), box = $('#conexaoBox');
  if (!d.configurada) { box.innerHTML = '<h2>Conexão do WhatsApp</h2><p class="sub">Modo teste: as credenciais da Orkesio ainda não foram colocadas nos segredos da Cloudflare. Veja o passo a passo no LEIAME.</p>'; return; }
  const NOMES = { connected: '🟢 Conectado', connecting: '🟡 Conectando...', disconnected: '🔴 Desconectado', hibernated: '⚪ Em espera', erro: '⚠️ Erro' };
  box.innerHTML = `<h2>Conexão do WhatsApp</h2><p><b>${NOMES[d.status] || esc(d.status)}</b>${d.numero ? ' · ' + esc(d.numero) : ''}${d.motivo ? ` <span class="sub">(${esc(d.motivo)})</span>` : ''}${d.erro ? ` <span class="erro">${esc(d.erro)}</span>` : ''}</p>
    ${d.qr_code ? `<p class="sub">No celular: WhatsApp → Aparelhos conectados → Conectar aparelho → aponte para o QR Code.</p><img class="qr" src="${esc(d.qr_code)}" alt="QR Code">` : ''}
    ${d.pair_code ? `<p class="sub">No celular: WhatsApp → Aparelhos conectados → Conectar aparelho → "Conectar com número de telefone" e digite:</p><p class="codigo">${esc(d.pair_code)}</p>` : ''}
    ${d.status !== 'connected' ? `<div class="linha" style="flex-wrap:wrap"><button class="bt" data-qr>Conectar por QR Code (computador)</button></div>
      <label>Ou pelo código no celular — seu número com 55 e DDD</label><div class="linha"><input id="telPar" inputmode="numeric" placeholder="5531999998888"><button class="bt sec" data-par>Gerar código</button></div>` : ''}`;
  box.querySelector('[data-qr]')?.addEventListener('click', () => conecta(''));
  box.querySelector('[data-par]')?.addEventListener('click', () => conecta($('#telPar').value));
  if (d.status === 'connecting' && !$('#conexao').hidden) timerCon = setTimeout(carregaConexao, 5000);
}
async function conecta(tel) { try { await api('/api/conexao/conectar', { telefone: tel }); } catch (x) { toast(x.message); } carregaConexao(); }

/* ---------- Uso e ajustes ---------- */
async function carregaAjustes() {
  const d = await api('/api/config'), u = d.uso;
  $('#fCfg').innerHTML = `<h2>Ajustes</h2>
    <label>Modo</label><select name="modo"><option value="teste">Teste (nada sai para o WhatsApp)</option><option value="real"${d.modo === 'real' ? ' selected' : ''}>Real (envia de verdade)</option></select>
    ${d.segredos.orkesio ? '' : '<p class="sub">Para o modo real, coloque as credenciais da Orkesio nos segredos da Cloudflare.</p>'}
    <label class="ck"><input type="checkbox" name="ia"${d.ia_ligada ? ' checked' : ''}> IA ligada para perguntas abertas</label>
    <label>Modelo da IA (Cloudflare)</label><input name="modelo" value="${esc(d.modelo_ia)}">
    <label>Limite de chamadas de IA por mês</label><input name="lim" type="number" min="0" value="${d.limite_ia_mes}">
    <label>Máximo de conversas que você inicia por dia (protege o número)</label><input name="novos" type="number" min="0" max="50" value="${d.max_novos_dia}">
    <label>Espera antes de responder: mínimo (segundos)</label><input name="emin" type="number" min="0" max="1800" value="${d.espera_min}">
    <label>Espera antes de responder: máximo (segundos)</label><input name="emax" type="number" min="0" max="1800" value="${d.espera_max}">
    <p class="sub">O robô sorteia um tempo entre os dois (ex.: 60 e 300 = de 1 a 5 minutos). Se a pessoa mandar outra mensagem nesse meio-tempo, ele responde tudo junto. Coloque 0 e 0 para testar rápido.</p>
    <label>Número para te avisar quando pedirem humano (opcional)</label><input name="aviso" value="${esc(d.numero_aviso)}" placeholder="5531999998888">
    <button class="bt" style="margin-top:12px">Salvar</button>`;
  $('#uso').innerHTML = `<table><tr><td>Chamadas à IA</td><td><b>${u.chamadas}</b> de ${d.limite_ia_mes}</td></tr><tr><td>Respostas da IA enviadas</td><td>${u.respostas_ia}</td></tr>
    <tr><td>Tokens (entrada / saída), informados pela Cloudflare</td><td>${u.tokens_entrada} / ${u.tokens_saida}</td></tr><tr><td>Falhas da IA</td><td>${u.falhas}</td></tr></table>
    <p class="sub" style="margin-top:8px">Ao bater o limite ou se a IA falhar, as respostas prontas continuam e as perguntas abertas vão para você.</p>
    <p class="sub">Segredos: Orkesio ${d.segredos.orkesio ? '✅' : '—'} · Webhook ${d.segredos.webhook ? '✅' : '—'} · IA ${d.segredos.ia ? '✅' : '—'}</p>`;
  const e = await api('/api/envios');
  $('#envios').innerHTML = e.envios.length ? `<table><tr><th>Quando</th><th>Para</th><th>Tipo</th><th>Status</th><th></th></tr>${e.envios.map(x => `<tr><td>${hora(x.criado_em)}</td><td>${esc(x.nome || '+' + x.telefone)}</td><td>${esc(x.tipo)}${x.autor === 'humano' ? ' (você)' : ''}</td>
    <td><span class="st ${x.status}">${esc(x.status)}</span>${x.simulado ? ' (simulado)' : ''}<br><small class="sub">${esc(x.erro)}</small></td><td>${x.status === 'falha' ? `<button class="lnk" data-tenta="${x.id}">Tentar de novo</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="sub">Nenhum envio ainda.</p>';
}
$('#fCfg').onsubmit = async e => {
  e.preventDefault(); const f = e.target;
  try { await api('/api/config', { modo: f.modo.value, ia_ligada: f.ia.checked, modelo_ia: f.modelo.value, limite_ia_mes: f.lim.value, max_novos_dia: f.novos.value, numero_aviso: f.aviso.value, espera_min: f.emin.value, espera_max: f.emax.value }); toast('Salvo'); inicia(); carregaAjustes(); } catch (x) { toast(x.message); }
};
$('#envios').onclick = async e => { const id = e.target.dataset.tenta; if (id && confirm('Reenviar? Confira antes no WhatsApp se não chegou.')) { await api('/api/envios/tentar', { id: +id }); carregaAjustes(); } };

/* ---------- atualização automática ---------- */
setInterval(() => { if ($('#app').hidden || document.hidden) return; if (estado.aberto) { const i = $('#painel [name=t]'); if ($('#modal').hidden && !(i && (i.value || document.activeElement === i))) abreConversa(estado.aberto); } else if (!$('#conversas').hidden) carregaContatos(); }, 8000);
inicia().catch(() => mostraLogin());
