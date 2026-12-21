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
const ETAPA_OPC = (sel = '') => `<option value="">Não mudar</option>${Object.entries({ novo: 'Novo', conversa: 'Em conversa', demo: 'Demonstração', negociacao: 'Negociação', fechou: 'Fechou', perdido: 'Perdido' }).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v}</option>`).join('')}`;
const nomeRegra = r => r && r.startsWith('fluxo:') ? 'regra: ' + r.slice(6) : (REGRA_NOME[r] || r);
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
  $('#atend').value = eu.atendimento || 'todos';
  carregaContatos(); carregaPainel();
}

/* ---------- abas ---------- */
$('#abas').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#abas button').forEach(x => x.classList.toggle('on', x === b));
  const alvo = b.dataset.aba === 'painel' ? 'painel-aba' : b.dataset.aba;
  $$('.aba').forEach(s => s.hidden = s.id !== alvo);
  ({ painel: carregaPainel, atendentes: carregaAtendentes, campanhas: carregaCampanhas, fluxo: carregaFluxo, treinar: carregaTreino, midias: carregaMidias, conexao: carregaConexao, ajustes: carregaAjustes }[b.dataset.aba] || carregaContatos)();
};

/* ---------- Kanban ---------- */
async function carregaContatos() {
  try {
    const d = await api('/api/contatos');
    estado.contatos = d.contatos; $('#nAvisos').textContent = d.avisos || '';
    if (estado.avisos !== undefined && d.avisos > estado.avisos && window.Notification?.permission === 'granted') new Notification('Prospecta', { body: 'Novo aviso: um lead precisa de você.' });
    estado.avisos = d.avisos;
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
  if (!estado.atendentes) await listaAt();
  const d = await api('/api/contato?id=' + encodeURIComponent(id)), c = d.contato;
  const p = $('#painel'); p.hidden = false;
  p.innerHTML = `<div><div class="pcab">
    <div class="linha"><button class="lnk" data-x>← Voltar</button><b style="flex:1">${esc(c.nome || c.empresa || '+' + c.telefone)}</b></div>
    <p class="sub">+${esc(c.telefone)}${c.empresa && c.nome ? ' · ' + esc(c.empresa) : ''} · origem: ${esc(c.origem || '—')}${c.campanha ? ' (' + esc(c.campanha) + ')' : ''}${c.autorizou_como ? ' · autorizou: ' + esc(c.autorizou_como) : ''}${c.fluxo_id ? ` · roteiro: passo ${c.passo}` : ''}</p>
    <div class="linha">
      <select data-at style="width:auto">${opcAt(c.atendente_id)}</select>
      <select data-etapa>${Object.entries(ETAPA_NOME).map(([k, v]) => `<option value="${k}"${k === c.etapa ? ' selected' : ''}>${v}</option>`).join('')}</select>
      ${c.optout ? '<span class="tag h">Pediu para sair: o robô não responde</span>' :
        c.bot_ativo ? '<button class="bt verm" data-bot="0">Assumir conversa</button>' : '<button class="bt lima" data-bot="1">Devolver ao robô</button>'}
    </div>
    <p class="sub" style="margin:6px 0 0">${c.bot_ativo ? '🤖 O robô está respondendo.' : '🙋 Você está atendendo: o robô não responde até você devolver.'}</p>
  </div>
  <div class="chat" id="chat">${d.mensagens.map(m => `<div class="msg ${m.direcao} ${m.autor === 'robo' ? 'robo' : ''}">${esc(m.texto)}
    <small>${m.autor === 'robo' ? '🤖 robô' + (m.regra ? ' · ' + esc(nomeRegra(m.regra)) : '') : m.autor === 'humano' ? '🙋 você' : ''} ${hora(m.criado_em)}</small>
    ${m.autor === 'robo' && m.tipo === 'texto' ? `<button class="lnk cor" data-cor="${m.id}">Corrigir resposta</button>` : ''}</div>`).join('') || '<p class="sub">Sem mensagens ainda.</p>'}
    ${d.pendentes.map(e => `<p class="sub">${e.status === 'pendente' && e.enviar_em && Date.parse(e.enviar_em) > Date.now() ? `⏳ Robô vai responder (${esc(e.tipo)}) às ${new Date(e.enviar_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : `Envio de ${esc(e.tipo)}: <span class="st ${e.status}">${esc(e.status)}</span> ${esc(e.erro)}`}</p>`).join('')}</div>
  ${c.optout ? '' : `<form class="enviar" data-env><input name="t" placeholder="Escreva sua mensagem" autocomplete="off"><button class="bt">Enviar</button></form>
  <div class="midiabts"><button class="bt sec" data-mid="video">🎬 Vídeo</button><button class="bt sec" data-mid="voz">🎙️ Seu áudio</button><button class="bt sec" data-mid="apresentacao">📄 Apresentação</button></div>`}</div>`;
  const ch = $('#chat'); ch.scrollTop = ch.scrollHeight;
  p.querySelector('[data-x]').onclick = fechaConversa;
  p.querySelector('[data-at]').onchange = async e => { await api('/api/contato', { id, atendente_id: e.target.value }); toast('Atendente trocada'); };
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
  toast(r.duplicado ? 'Evento repetido: ignorado, nada duplicou ✅' : 'Robô: ' + nomeRegra(r.regra) + ' (responde após a espera configurada)'); carregaContatos();
}, 'Simular');
$('#btAvisos').onclick = async () => {
  const d = await api('/api/avisos');
  modal(`<h2>Avisos</h2>${d.avisos.map(a => `<div class="aviso ${a.lido ? '' : 'novo'}">${esc(a.texto)}<br><small class="sub">${hora(a.criado_em)}</small></div>`).join('') || '<p class="sub">Nenhum aviso.</p>'}`,
    async () => { await api('/api/avisos/lidos', {}); $('#nAvisos').textContent = ''; }, 'Marcar como lidos');
};

/* ---------- chave do atendimento ---------- */
$('#atend').onchange = async e => { try { await api('/api/config', { atendimento: e.target.value }); toast({ todos: 'Robô responde todos', leads: 'Robô responde só seus leads (anúncio ou cadastrados)', desligado: 'Robô desligado: ninguém recebe resposta automática' }[e.target.value]); } catch (x) { toast(x.message); } };

/* ---------- Painel (dashboard) ---------- */
async function carregaPainel() {
  const d = await api('/api/painel'), et = Object.fromEntries(d.etapas.map(x => [x.etapa, x.n])), maior = Math.max(1, ...d.etapas.map(x => x.n));
  const r = d.respostas_30d;
  $('#dash').innerHTML = `${d.teste ? '<p class="dica">Modo teste: os números incluem os contatos simulados.</p>' : ''}
    <div class="kpis">
      <div class="kpi"><b>${d.atendimentos.hoje}</b><span>atendimentos hoje</span></div>
      <div class="kpi"><b>${d.atendimentos.semana}</b><span>na semana</span></div>
      <div class="kpi"><b>${d.atendimentos.mes}</b><span>no mês</span></div>
      <div class="kpi"><b>${d.fechou}</b><span>vendas fechadas (${d.taxa}% dos leads)</span></div>
      <div class="kpi q"><b>${d.esperando}</b><span>esperando você responder</span></div>
      <div class="kpi"><b>${d.anuncio}</b><span>vieram de anúncio</span></div>
    </div>
    <div class="duas"><div class="cartao"><h2>Funil</h2>${Object.entries(ETAPA_NOME).map(([k, v]) => `<div class="barra2"><span>${v}</span><i style="width:${Math.round((et[k] || 0) / maior * 60)}%"></i><em>${et[k] || 0}</em></div>`).join('')}
      <p class="sub">${d.novos.hoje} novos hoje · ${d.novos.semana} na semana · ${d.saiu} pediram para sair</p></div>
    <div class="cartao"><h2>🔥 Leads quentes</h2>${d.quentes.map(q => `<div class="aviso"><button class="lnk" data-abre="${esc(q.contato_id)}">${esc(q.texto)}</button><br><small class="sub">${hora(q.criado_em)}</small></div>`).join('') || '<p class="sub">Nenhum ainda.</p>'}
      <h3>Respostas nos últimos 30 dias</h3><p class="sub">🤖 Respostas prontas: ${r.robo || 0} · ✨ IA: ${r.ia || 0} · 🙋 Você: ${r.humano || 0}</p>
      ${window.Notification && Notification.permission !== 'granted' ? '<button class="bt sec" id="btNotif">Ativar notificações neste computador</button>' : ''}</div></div>`;
  $('#btNotif')?.addEventListener('click', async () => { await Notification.requestPermission(); carregaPainel(); });
}
$('#dash').onclick = e => { const id = e.target.dataset.abre; if (id) abreConversa(id); };

/* ---------- Fluxo (regras automáticas) ---------- */
let fluxo = [];
const MIDIA_NOME = { '': 'nada', video: 'vídeo', voz: 'seu áudio', apresentacao: 'apresentação' };
let roteiros = [];
async function carregaFluxo() {
  const tr = (await api('/api/treino')).rascunho, cf = await api('/api/config');
  fluxo = tr.fluxo || []; roteiros = tr.fluxos || [];
  $('#roteiros').innerHTML = roteiros.map((f, i) => `<div class="aviso"><b>${esc(f.nome)}</b> · ${f.passos.length} passos<br><small class="sub">${f.passos.map((p, j) => `${j + 1}. ${esc(p.nome)}${p.midia ? ' (' + MIDIA_NOME[p.midia] + ')' : ''}`).join(' → ')}</small><br><button class="lnk" data-rot="${i}">Editar</button> · <button class="lnk" data-rotx="${i}">Apagar</button></div>`).join('') || '<p class="sub">Nenhum roteiro.</p>';
  $('#fluxoPadrao').innerHTML = `<option value="">Nenhum (saudação + IA)</option>${roteiros.map(f => `<option value="${esc(f.id)}"${f.id === cf.fluxo_padrao ? ' selected' : ''}>${esc(f.nome)}</option>`).join('')}`;
  $('#regras').innerHTML = fluxo.map((f, i) => `<div class="cartao regra"><label class="ck" style="margin:2px 0"><input type="checkbox" data-liga="${i}"${f.ativo ? ' checked' : ''}></label>
    <div><b>${esc(f.nome)}</b>${f.quente ? ' <span class="tag h">🔥 lead quente</span>' : ''}
    <p class="sub">Quando disser: ${esc(f.palavras)}</p><p class="sub">Responde: ${esc((f.respostas || '').split('\n')[0])}${(f.respostas || '').includes('\n') ? ' (+ outras versões)' : ''}</p>
    <p class="sub">Envia junto: ${MIDIA_NOME[f.midia || '']} · Etapa: ${f.etapa ? ETAPA_NOME[f.etapa] : 'não muda'} · Depois: ${f.depois === 'humano' ? 'chama você' : 'robô continua'}</p></div>
    <div><button class="lnk" data-edita="${i}">Editar</button><br><button class="lnk" data-tira="${i}">Apagar</button></div></div>`).join('') || '<p class="sub">Nenhuma regra ainda.</p>';
}
const salvaFluxo = async () => { await api('/api/treino', { fluxo }); carregaFluxo(); toast('Salvo no rascunho. Teste no simulador e publique.'); };
function editaRegra(i) {
  const f = i === undefined ? { nome: '', ativo: true, palavras: '', respostas: '', midia: '', etapa: '', depois: 'continuar', quente: false } : fluxo[i];
  modal(`<h2>${i === undefined ? 'Nova regra' : 'Editar regra'}</h2>
    <label>Nome</label><input name="nome" value="${esc(f.nome)}" required placeholder="Ex.: Pergunta sobre agenda">
    <label>Quando a pessoa disser (palavras ou frases, separadas por vírgula)</label><textarea name="pal" required>${esc(f.palavras)}</textarea>
    <label>Responder (uma versão por linha; o robô sorteia). Use {, nome} para o nome</label><textarea name="resp">${esc(f.respostas)}</textarea>
    <label>Enviar junto</label><select name="midia">${Object.entries(MIDIA_NOME).map(([k, v]) => `<option value="${k}"${k === (f.midia || '') ? ' selected' : ''}>${v}</option>`).join('')}</select>
    <label>Mover para a etapa</label><select name="etapa">${ETAPA_OPC(f.etapa)}</select>
    <label>Depois</label><select name="dep"><option value="continuar">Robô continua atendendo</option><option value="humano"${f.depois === 'humano' ? ' selected' : ''}>Pausar o robô e me chamar</option></select>
    <label class="ck"><input type="checkbox" name="q"${f.quente ? ' checked' : ''}> Avisar como 🔥 lead quente</label>`, async fm => {
    const nova = { nome: fm.nome.value, ativo: f.ativo, palavras: fm.pal.value, respostas: fm.resp.value, midia: fm.midia.value, etapa: fm.etapa.value, depois: fm.dep.value, quente: fm.q.checked };
    if (!nova.respostas.trim() && !nova.midia) throw new Error('Coloque uma resposta ou uma mídia.');
    if (i === undefined) fluxo.push(nova); else fluxo[i] = nova;
    await salvaFluxo();
  });
}
$('#btRegra').onclick = () => editaRegra();
$('#regras').onclick = async e => {
  const d = e.target.dataset;
  if (d.edita !== undefined) editaRegra(+d.edita);
  if (d.tira !== undefined && confirm('Apagar esta regra?')) { fluxo.splice(+d.tira, 1); await salvaFluxo(); }
};
$('#regras').onchange = async e => { const i = e.target.dataset.liga; if (i !== undefined) { fluxo[+i].ativo = e.target.checked; await salvaFluxo(); } };
const salvaRoteiros = async () => { await api('/api/treino', { fluxos: roteiros }); carregaFluxo(); toast('Salvo no rascunho. Teste no simulador e publique.'); };
function editaRoteiro(i) {
  const f = i === undefined ? { nome: 'Fluxo ' + (roteiros.length + 1), passos: [{ nome: 'Abordagem', objetivo: '', mensagem: '', midia: '' }] } : JSON.parse(JSON.stringify(roteiros[i]));
  const passoHtml = (p, j) => `<div class="cartao" style="background:var(--fundo)" data-p="${j}"><b>Passo ${j + 1}</b>
    <label>Nome</label><input name="n${j}" value="${esc(p.nome)}"><label>Objetivo (o que a IA busca neste passo)</label><input name="o${j}" value="${esc(p.objetivo)}">
    <label>Mensagem (uma versão por linha)</label><textarea name="m${j}">${esc(p.mensagem)}</textarea>
    <label>Enviar junto</label><select name="d${j}">${Object.entries(MIDIA_NOME).map(([k, v]) => `<option value="${k}"${k === (p.midia || '') ? ' selected' : ''}>${v}</option>`).join('')}</select></div>`;
  modal(`<h2>Roteiro</h2><label>Nome</label><input name="nome" value="${esc(f.nome)}"><div id="passosEd">${f.passos.map(passoHtml).join('')}</div>
    <button type="button" class="bt sec" id="maisPasso">+ Passo</button> <button type="button" class="bt sec" id="menosPasso">− Último passo</button>`, async fm => {
    const n = fm.querySelectorAll('[data-p]').length, passos = [];
    for (let j = 0; j < n; j++) passos.push({ nome: fm['n' + j].value, objetivo: fm['o' + j].value, mensagem: fm['m' + j].value, midia: fm['d' + j].value });
    const novo = { id: f.id, nome: fm.nome.value, passos };
    if (i === undefined) roteiros.push(novo); else roteiros[i] = novo;
    await salvaRoteiros();
  });
  $('#maisPasso').onclick = () => { const n = $$('#passosEd [data-p]').length; if (n < 10) $('#passosEd').insertAdjacentHTML('beforeend', passoHtml({ nome: '', objetivo: '', mensagem: '', midia: '' }, n)); };
  $('#menosPasso').onclick = () => { const ps = $$('#passosEd [data-p]'); if (ps.length > 1) ps.at(-1).remove(); };
}
$('#btRoteiro').onclick = () => editaRoteiro();
$('#roteiros').onclick = async e => { const d = e.target.dataset; if (d.rot !== undefined) editaRoteiro(+d.rot); if (d.rotx !== undefined && confirm('Apagar este roteiro?')) { roteiros.splice(+d.rotx, 1); await salvaRoteiros(); } };
$('#fluxoPadrao').onchange = async e => { await api('/api/config', { fluxo_padrao: e.target.value }); toast('Salvo'); };

/* ---------- Atendentes ---------- */
async function listaAt() { const d = await api('/api/atendentes'); estado.atendentes = d.atendentes; estado.atPadrao = d.padrao; return d; }
const opcAt = (sel, vazio = 'Sem atendente') => `<option value="">${vazio}</option>${(estado.atendentes || []).map(a => `<option value="${esc(a.id)}"${a.id === sel ? ' selected' : ''}>${esc(a.nome)}${a.nicho ? ' — ' + esc(a.nicho) : ''}</option>`).join('')}`;
async function carregaAtendentes() {
  const d = await listaAt();
  $('#atPadrao').innerHTML = opcAt(d.padrao, 'Nenhuma');
  $('#listaAt').innerHTML = d.atendentes.map(a => `<div class="cartao"><div class="linha" style="justify-content:space-between;flex-wrap:wrap"><div><b>${esc(a.nome)}</b>${a.nicho ? ' · ' + esc(a.nicho) : ''}${a.id === d.padrao ? ' <span class="tag a">padrão</span>' : ''}<br>
    <small class="sub">Palavras do nicho: ${esc(a.palavras || '—')}</small></div>
    <div class="linha"><button class="bt" data-pdf="${a.id}">📄 Subir treinamento</button><button class="lnk" data-eda="${a.id}">Editar</button></div></div>
    <p class="sub" style="margin-top:8px">Material: ${a.docs.length ? a.docs.map(x => esc(x.nome)).join(', ') + ` (${a.chars < 1000 ? a.chars + " caracteres" : Math.round(a.chars / 1000) + " mil caracteres"})` : 'nenhum ainda'}${a.docs.length ? ` · <button class="lnk" data-limpa="${a.id}">Apagar material</button>` : ''}</p>
    ${a.resumo ? `<details><summary class="sub" style="cursor:pointer">Ver o que ela aprendeu (resumo)</summary><p style="white-space:pre-wrap;font-size:13.5px">${esc(a.resumo)}</p></details>` : a.docs.length ? '<p class="sub">Resumo indisponível agora (IA fora ou sem cota). Ela usa os trechos do material mesmo assim.</p>' : ''}
    ${a.instrucoes ? `<p class="sub">Como age: ${esc(a.instrucoes.slice(0, 160))}${a.instrucoes.length > 160 ? '…' : ''}</p>` : ''}</div>`).join('') || '<p class="sub">Nenhuma atendente. Crie a Duda (turismo) e a Lari (beleza), por exemplo.</p>';
}
function editaAt(a = { nome: '', nicho: '', instrucoes: '', palavras: '' }) {
  modal(`<h2>${a.id ? 'Editar' : 'Nova'} atendente</h2><label>Nome</label><input name="nome" value="${esc(a.nome)}" required placeholder="Ex.: Duda">
    <label>Nicho que ela atende</label><input name="nicho" value="${esc(a.nicho)}" placeholder="Ex.: agências de turismo">
    <label>Como ela deve agir</label><textarea name="ins" placeholder="Ex.: Simpática e objetiva, fala como quem entende de turismo, sempre puxa para mostrar o vídeo e fechar.">${esc(a.instrucoes)}</textarea>
    <label>Palavras do nicho (separe por vírgula) — mensagens com elas vão para esta atendente</label><input name="pal" value="${esc(a.palavras)}" placeholder="Ex.: viagem, turismo, excursão, agência, passagem">
    ${a.id ? '<button type="button" class="lnk" id="apagaAt" style="color:var(--verm)">Apagar atendente</button>' : ''}`, async f => {
    await api('/api/atendente', { id: a.id, nome: f.nome.value, nicho: f.nicho.value, instrucoes: f.ins.value, palavras: f.pal.value }); carregaAtendentes();
  });
  $('#apagaAt')?.addEventListener('click', async () => { if (confirm('Apagar esta atendente e o material dela?')) { await api('/api/atendente/apagar', { id: a.id }); $('#modal').hidden = true; carregaAtendentes(); } });
}
function sobeTreino(id) {
  modal(`<h2>Material de treinamento</h2><p class="sub">Envie o PDF com tudo (o que é, planos, preços, formas de pagamento, regras...). Pode enviar mais de um: eles se somam. Se o PDF for escaneado (só imagem), cole o texto abaixo.</p>
    <input type="file" name="arq" accept="application/pdf,.pdf,.txt,.md,text/plain"><label>Ou cole o texto</label><textarea name="txt"></textarea><p class="sub" id="progPdf"></p>`, async f => {
    const arq = f.arq.files[0]; let txt = f.txt.value, nome = 'Texto colado';
    if (arq) { nome = arq.name; txt = /\.pdf$/i.test(arq.name) || arq.type === 'application/pdf' ? await LerPDF(arq, m => $('#progPdf').textContent = m) : await arq.text(); }
    if (!txt.trim()) throw new Error('Escolha um arquivo ou cole o texto.');
    $('#progPdf').textContent = 'Estudando o material… (pode levar até 1 minuto)';
    const r = await api('/api/atendente/documento', { id, nome, texto: txt });
    toast(r.estudou ? 'Pronto! Ela estudou o material.' : 'Material salvo. O resumo não saiu agora, mas ela já consulta o material.'); carregaAtendentes();
  }, 'Enviar e estudar');
}
$('#btAt').onclick = () => editaAt();
$('#atPadrao').onchange = async e => { await api('/api/config', { atendente_padrao: e.target.value }); toast('Salvo'); carregaAtendentes(); };
$('#listaAt').onclick = async e => {
  const d = e.target.dataset;
  if (d.pdf) sobeTreino(d.pdf);
  if (d.eda) editaAt(estado.atendentes.find(a => a.id === d.eda));
  if (d.limpa && confirm('Apagar todo o material de treinamento desta atendente?')) { await api('/api/atendente/documento', { id: d.limpa, limpar: true }); carregaAtendentes(); }
};

/* ---------- Campanhas ---------- */
const ST_CAMP = { rodando: '▶️ rodando', pausada: '⏸️ pausada', concluida: '✅ concluída' };
async function carregaCampanhas() {
  const [d, tr] = await Promise.all([api('/api/campanhas'), api('/api/treino'), listaAt()]), pub = tr.publicado.fluxos || [];
  $('#btRodar').hidden = estado.modo === 'real';
  $('#listaCamp').innerHTML = d.campanhas.map(p => `<div class="cartao"><div class="linha" style="justify-content:space-between;flex-wrap:wrap"><div><b>${esc(p.nome)}</b> · ${ST_CAMP[p.status]}<br>
    <small class="sub">Atendente: ${esc((estado.atendentes || []).find(a => a.id === p.atendente_id)?.nome || '—')} · Roteiro: ${esc(pub.find(f => f.id === p.fluxo_id)?.nome || '— (publique um roteiro)')} · até ${p.por_dia}/dia · a cada ${p.intervalo_min}–${p.intervalo_max} min · das ${p.hora_ini}h às ${p.hora_fim}h · IA ${p.usa_ia ? 'ligada' : 'desligada'}</small></div>
    <div class="linha">${p.status === 'rodando' ? `<button class="bt verm" data-pausa="${p.id}">⏸️ Pausar</button>` : `<button class="bt" data-play="${p.id}">▶️ Play</button>`}<button class="bt sec" data-imp="${p.id}">Importar</button><button class="lnk" data-ed="${p.id}">Editar</button></div></div>
    <div class="kpis" style="margin:10px 0 0"><div class="kpi"><b>${p.fila}</b><span>na fila</span></div><div class="kpi"><b>${p.enviados}</b><span>receberam (${p.hoje} hoje)</span></div><div class="kpi"><b>${p.responderam}</b><span>responderam</span></div><div class="kpi"><b>${p.fecharam}</b><span>fecharam</span></div><div class="kpi"><b>${p.sairam}</b><span>pediram para sair</span></div></div></div>`).join('') || '<p class="sub">Nenhuma campanha ainda.</p>';
  estado.campanhas = d.campanhas; estado.roteirosPub = pub;
}
function editaCampanha(p = { nome: '', fluxo_id: '', por_dia: 15, intervalo_min: 4, intervalo_max: 12, hora_ini: 9, hora_fim: 19, usa_ia: 1 }) {
  modal(`<h2>${p.id ? 'Editar' : 'Nova'} campanha</h2><label>Nome</label><input name="nome" value="${esc(p.nome)}" required placeholder="Ex.: Nail designers BH">
    <label>Roteiro (só aparecem os publicados)</label><select name="fl">${(estado.roteirosPub || []).map(f => `<option value="${esc(f.id)}"${f.id === p.fluxo_id ? ' selected' : ''}>${esc(f.nome)}</option>`).join('')}</select>
    <label>Atendente</label><select name="at">${opcAt(p.atendente_id)}</select>
    <label>Máximo de contatos por dia (até 50)</label><input name="pd" type="number" min="1" max="50" value="${p.por_dia}">
    <label>Intervalo entre um contato e outro (minutos): mínimo e máximo</label><div class="linha"><input name="imin" type="number" min="2" value="${p.intervalo_min}"><input name="imax" type="number" min="2" value="${p.intervalo_max}"></div>
    <label>Horário de envio (de / até, horário de Brasília)</label><div class="linha"><input name="hi" type="number" min="0" max="23" value="${p.hora_ini}"><input name="hf" type="number" min="1" max="24" value="${p.hora_fim}"></div>
    <label class="ck"><input type="checkbox" name="ia"${p.usa_ia ? ' checked' : ''}> IA responde quando a pessoa sair do roteiro e volta para ele</label>
    <p class="sub">O limite geral de "conversas iniciadas por dia" em Ajustes também vale, somando todas as campanhas.</p>`, async f => {
    await api('/api/campanha', { id: p.id, nome: f.nome.value, fluxo_id: f.fl.value, por_dia: f.pd.value, intervalo_min: f.imin.value, intervalo_max: f.imax.value, hora_ini: f.hi.value, hora_fim: f.hf.value, usa_ia: f.ia.checked, atendente_id: f.at.value });
    carregaCampanhas();
  });
}
/* planilha: CSV (vírgula ou ponto e vírgula) ou colado do Excel (tabulação); acha as colunas pelo nome */
function lePlanilha(txt) {
  const linhas = txt.replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (!linhas.length) return [];
  const sep = linhas[0].includes('\t') ? '\t' : (linhas[0].split(';').length > linhas[0].split(',').length ? ';' : ',');
  const corta = l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
  const cab = corta(linhas[0]).map(h => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const acha = (...n) => cab.findIndex(h => n.some(x => h.includes(x)));
  const ci = { telefone: acha('telefone', 'whatsapp', 'celular', 'fone', 'numero'), nome: acha('nome', 'responsavel'), empresa: acha('empresa', 'estudio', 'negocio', 'loja'), autorizou_como: acha('autoriz', 'consent', 'origem do contato'), autorizou_em: acha('data', 'quando') };
  if (ci.telefone < 0) throw new Error('Não achei a coluna de telefone. Use um cabeçalho como: telefone, nome, empresa, autorizou_como, autorizou_em');
  if (ci.empresa === ci.nome) ci.empresa = -1;
  return linhas.slice(1).map(l => { const c = corta(l), o = {}; for (const [k, i] of Object.entries(ci)) o[k] = i >= 0 ? c[i] || '' : ''; return o; });
}
function importa(id) {
  modal(`<h2>Importar contatos</h2><p class="sub">Planilha em <b>CSV</b> (no Excel: Salvar como → CSV) ou cole as linhas copiadas do Excel. Colunas: <b>telefone</b>, nome, empresa, <b>autorizou_como</b> (obrigatória: como a pessoa autorizou o WhatsApp) e autorizou_em (data).</p>
    <input type="file" name="arq" accept=".csv,.txt,text/csv"><label>Ou cole aqui</label><textarea name="txt" placeholder="telefone;nome;empresa;autorizou_como;autorizou_em"></textarea>
    <label class="ck"><input type="checkbox" name="teste"${estado.modo !== 'real' ? ' checked' : ''}> Contatos de teste (nunca envia de verdade)</label>`, async f => {
    const txt = f.arq.files[0] ? await f.arq.files[0].text() : f.txt.value;
    const linhas = lePlanilha(txt);
    if (!linhas.length) throw new Error('Nenhuma linha encontrada.');
    const r = await api('/api/importar', { campanha_id: id, linhas, teste: f.teste.checked });
    alert(`Importados: ${r.importados}\nSem registro de autorização (ficaram de fora): ${r.sem_autorizacao}\nTelefone inválido: ${r.telefone_invalido}\nJá estavam no CRM: ${r.ja_no_crm}\nRepetidos na planilha: ${r.repetidos}`);
    carregaCampanhas();
  }, 'Importar');
}
$('#btCamp').onclick = async () => { if (!estado.roteirosPub) await carregaCampanhas(); await listaAt(); editaCampanha(); };
$('#btRodar').onclick = async () => { await api('/api/teste/campanhas', {}); toast('Rodou: 1 contato por campanha recebeu a abordagem (simulado)'); carregaCampanhas(); };
$('#listaCamp').onclick = async e => {
  const d = e.target.dataset;
  try {
    if (d.play) { await api('/api/campanha/status', { id: d.play, status: 'rodando' }); toast('Campanha rodando ▶️'); }
    if (d.pausa) { await api('/api/campanha/status', { id: d.pausa, status: 'pausada' }); toast('Campanha pausada'); }
    if (d.imp) return importa(d.imp);
    if (d.ed) { await listaAt(); return editaCampanha(estado.campanhas.find(p => p.id === d.ed)); }
  } catch (x) { toast(x.message); }
  carregaCampanhas();
};

$('#btPubFluxo').onclick = async () => { await api('/api/treino/publicar', {}); toast('Publicado: já vale nas conversas'); };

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
  await listaAt(); const atSel = $('#simAt').value; $('#simAt').innerHTML = opcAt(atSel); 
  $('#simFluxo').innerHTML = '<option value="">Sem roteiro</option>' + (t.fluxos || []).map(f => `<option value="${esc(f.id)}">Roteiro: ${esc(f.nome)}</option>`).join('');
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
let simHist = [], simPasso = 0;
function desenhaSim() {
  $('#simChat').innerHTML = simHist.map((m, i) => `<div class="msg ${m.direcao} ${m.direcao === 'out' ? 'robo' : ''}">${esc(m.texto)}${m.regra ? `<small>🤖 ${esc(nomeRegra(m.regra))}${m.motivo ? ' · ' + esc(m.motivo) : ''}</small>` : ''}
    ${m.direcao === 'out' && m.texto !== '[vídeo]' && m.texto !== '[áudio]' ? `<button class="lnk cor" data-i="${i}">Corrigir resposta</button>` : ''}</div>`).join('');
  $('#simChat').scrollTop = 1e9;
}
$('#simChat').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; corrigir([...simHist.slice(0, i)].reverse().find(m => m.direcao === 'in')?.texto || '', simHist[i].texto); };
$('#fSim').onsubmit = async e => {
  e.preventDefault(); const t = $('#simMsg').value.trim(); if (!t) return; $('#simMsg').value = '';
  const historico = simHist.slice(); simHist.push({ direcao: 'in', texto: t }); desenhaSim();
  try {
    await api('/api/treino', Object.fromEntries([...CAMPOS.map(([k]) => [k, $('#fTreino')[k].value]), ['emojis', $('#fTreino').emojis.checked], ['audio_na_saudacao', $('#fTreino').audio_na_saudacao.checked]]));
    const r = await api('/api/simular', { mensagem: t, historico, nome: $('#simNome').value, fluxo_id: $('#simFluxo').value, passo: simPasso, atendente_id: $('#simAt').value });
    simPasso = r.novo_passo || 0;
    for (const a of r.acoes) simHist.push({ direcao: 'out', texto: a.tipo === 'texto' ? a.texto : a.tipo === 'video' ? '[vídeo]' : a.tipo === 'voz' ? '[áudio]' : '[apresentação]', regra: r.regra, motivo: r.motivo });
    if (r.pausaria) simHist.push({ direcao: 'out', texto: r.optout ? '(o robô para e não manda mais nada)' : '(o robô pausaria e te avisaria)', regra: r.regra });
  } catch (x) { simHist.push({ direcao: 'out', texto: 'Erro: ' + x.message }); }
  desenhaSim();
};
$('#simLimpa').onclick = () => { simHist = []; simPasso = 0; desenhaSim(); };
$('#simFluxo').onchange = $('#simAt').onchange = () => { simHist = []; simPasso = 0; desenhaSim(); };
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
setInterval(() => { if ($('#app').hidden || document.hidden) return; if (estado.aberto) { const i = $('#painel [name=t]'); if ($('#modal').hidden && !(i && (i.value || document.activeElement === i))) abreConversa(estado.aberto); } else if (!$('#conversas').hidden) carregaContatos(); else { carregaContatos(); if (!$('#painel-aba').hidden) carregaPainel(); } }, 8000);
inicia().catch(() => mostraLogin());
