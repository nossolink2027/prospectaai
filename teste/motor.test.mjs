// Testes do motor (sem rede): node teste/motor.test.mjs
import assert from 'node:assert/strict';
import { decide, separaNome, comNome, confereIA, pedidoIA, trechos, TREINO_PADRAO as T } from '../src/motor.js';
import { assinaturaOk } from '../src/util.js';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('✓', n); };
const ana = { nome: 'Ana', empresa: '' };
t('anúncio: saudação com nome', () => { const d = decide('Olá! Vi o anúncio e quero saber mais', ana, [], T); assert.equal(d.regra, 'saudacao'); assert.match(d.acoes[0].texto, /^(Oi|Olá), Ana[!,]/); });
t('sem nome não inventa nome', () => { const d = decide('oi', { nome: '', empresa: '' }, [], T); assert.match(d.acoes[0].texto, /^(Oi|Olá)[!,] /); });
t('nome de estúdio vira empresa', () => { assert.deepEqual(separaNome('Studio Bella Nails'), { nome: '', empresa: 'Studio Bella Nails' }); assert.equal(separaNome('ana paula ✨').nome, 'Ana'); });
t('pediu vídeo', () => { const d = decide('tem um vídeo mostrando?', ana, [], T); assert.equal(d.regra, 'video'); assert.equal(d.acoes[1].tipo, 'video'); });
t('preço vem da tabela', () => { const d = decide('quanto custa?', ana, [], T); assert.equal(d.regra, 'preco'); assert.match(d.acoes[0].texto, /R\$ 19,90/); });
t('pediu humano pausa', () => { const d = decide('quero falar com uma pessoa', ana, [], T); assert.ok(d.pausar && d.humano); });
t('gatilho do treino vai para humano', () => { assert.equal(decide('como faço o reembolso?', ana, [], T).regra, 'humano'); });
t('SAIR encerra', () => { const d = decide('Sair', ana, [], T); assert.ok(d.optout); });
t('"sair" no meio da frase não encerra', () => { assert.notEqual(decide('quero sair do meu sistema atual, o de vocês faz agenda?', ana, [{ direcao: 'out' }], T).regra, 'encerrar'); });
t('pergunta fora do roteiro vai para IA', () => { assert.ok(decide('dá pra colocar meu catálogo de produtos?', ana, [{ direcao: 'out' }], T).usarIA); });
t('IA: preço inventado é barrado', () => { assert.equal(confereIA('{"resposta":"Sai por R$ 9,90 hoje!","chamar_humano":false}', T).ok, false); });
t('IA: desconto inventado é barrado', () => { assert.equal(confereIA({ resposta: 'Te dou 20% de desconto', chamar_humano: false }, T).ok, false); });
t('IA: preço do treino passa', () => { assert.equal(confereIA({ resposta: 'O Básico é R$ 19,90/mês.', chamar_humano: false }, T).ok, true); });
t('IA: pediu humano', () => { assert.equal(confereIA({ resposta: 'x', chamar_humano: true }, T).ok, false); });
t('IA recebe só esta conversa', () => { const m = pedidoIA(T, ana, [{ direcao: 'in', texto: 'oi' }, { direcao: 'out', texto: 'Oi, Ana!' }], 'faz agenda?'); assert.equal(m.length, 4); assert.equal(m.at(-1).content, 'faz agenda?'); });
const seg = 'whsec_' + Buffer.from('123456789012345678901234').toString('base64');
async function assina(id, ts, corpo) { const k = await crypto.subtle.importKey('raw', Buffer.from('123456789012345678901234'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return 'v1,' + Buffer.from(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${id}.${ts}.${corpo}`))).toString('base64'); }
const ts = Math.floor(Date.now() / 1000), h = (s, tt = ts) => new Headers({ 'webhook-id': 'msg_1', 'webhook-timestamp': String(tt), 'webhook-signature': s });
assert.equal(await assinaturaOk(seg, h(await assina('msg_1', ts, '{"a":1}')), '{"a":1}'), true); ok++; console.log('✓ webhook: assinatura válida');
assert.equal(await assinaturaOk(seg, h(await assina('msg_1', ts, '{"a":1}')), '{"a":2}'), false); ok++; console.log('✓ webhook: corpo alterado é recusado');
assert.equal(await assinaturaOk(seg, h(await assina('msg_1', ts - 600, '{"a":1}'), ts - 600), '{"a":1}'), false); ok++; console.log('✓ webhook: evento velho (replay) é recusado');
{ const v = new Set(); for (let i = 0; i < 60; i++) v.add(decide('oi', ana, [], T).acoes[0].texto); assert.ok(v.size >= 3); ok++; console.log('✓ primeira mensagem varia entre versões'); }
t('regra do fluxo: lead quente', () => { const d = decide('beleza, como faço pra assinar?', ana, [{ direcao: 'out' }], T); assert.equal(d.regra, 'fluxo:Lead quente'); assert.ok(d.quente && d.humano); assert.equal(d.etapa, 'negociacao'); });
t('regra criada por você com mídia', () => { const T2 = { ...T, fluxo: [{ nome: 'Agenda', ativo: true, palavras: 'agenda online', respostas: 'Tem sim{, nome}!', midia: 'video', etapa: 'demo', depois: 'continuar' }] }; const d = decide('vocês têm agenda online?', ana, [{ direcao: 'out' }], T2); assert.equal(d.acoes[0].texto, 'Tem sim, Ana!'); assert.equal(d.acoes[1].tipo, 'video'); assert.ok(!d.pausar); });
t('regra desligada é ignorada', () => { const T2 = { ...T, fluxo: [{ nome: 'X', ativo: false, palavras: 'agenda online', respostas: 'x' }] }; assert.equal(decide('tem agenda online?', ana, [{ direcao: 'out' }], T2).regra, 'ia'); });
t('IA no roteiro pode só avançar', () => { const r = confereIA({ resposta: '', avancar: true, chamar_humano: false }, T); assert.ok(r.ok && r.avancar); });
t('pedido do roteiro diz o próximo passo', () => { const m = pedidoIA(T, ana, [], 'oi', { passos: T.fluxos[0].passos, passo: 1 }); assert.match(m[0].content, /Próximo passo: "Mostrar o produto"/); });
t('{planos} vira a tabela', () => { assert.match(comNome('Planos:\n{planos}', ana, T), /Básico\* — R\$ 19,90/); });
t('acha o trecho certo do material', () => { const txt = 'Pacote Gramado: R$ 1.890 por pessoa, 5 dias.\n\nFormas de pagamento: Pix ou cartão em até 10x.\n\nCancelamento: até 30 dias antes.'; const r = trechos(txt, 'aceita cartão? parcela?'); assert.match(r, /10x/); });
t('nome da atendente na mensagem', () => { assert.equal(comNome('Aqui é a {atendente}{, nome}', { nome: 'Ana', atendente_nome: 'Duda' }, T), 'Aqui é a Duda, Ana'); });
t('preço do material não é barrado', () => { assert.ok(confereIA({ resposta: 'Sai R$ 1.890 por pessoa.', chamar_humano: false }, T, 'Pacote Gramado: R$ 1.890 por pessoa').ok); });
console.log(`\n${ok} testes ok`);
