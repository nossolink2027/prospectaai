# Teste ponta a ponta contra o "wrangler dev" local (modo teste, sem IA e sem Orkesio): python3 teste/integracao.py
import json, urllib.request, base64, hmac, hashlib, time, sys
B = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8799'
CK = {}
def req(m, p, corpo=None, h=None, cru=None):
    hd = {'Origin': B, 'Content-Type': 'application/json'}; hd.update(h or {})
    if CK: hd['Cookie'] = 'pp=' + CK['pp']
    dados = cru if cru is not None else (json.dumps(corpo).encode() if corpo is not None else None)
    r = urllib.request.Request(B + p, data=dados, method=m, headers=hd)
    try:
        with urllib.request.urlopen(r) as x:
            sc = x.headers.get('Set-Cookie') or ''
            if 'pp=' in sc: CK['pp'] = sc.split('pp=')[1].split(';')[0]
            t = x.read().decode(); return x.status, (json.loads(t) if t.startswith('{') else t)
    except urllib.error.HTTPError as e:
        t = e.read().decode(); return e.code, (json.loads(t) if t.startswith('{') else t)
ok = 0
def ver(nome, cond, extra=''):
    global ok
    if not cond: print('✗', nome, extra); sys.exit(1)
    ok += 1; print('✓', nome)
sim = lambda tel, nome, txt, ev='', an=False: req('POST', '/api/teste/mensagem', {'telefone': tel, 'nome': nome, 'texto': txt, 'evento_id': ev, 'anuncio': an, 'campanha': 'Nail - dezembro'})[1]
def contato(tel):
    c = [x for x in req('GET', '/api/contatos')[1]['contatos'] if x['telefone'] == tel][0]
    return req('GET', '/api/contato?id=' + c['id'])[1]

ver('senha errada recusada', req('POST', '/api/entrar', {'senha': 'x'})[0] == 401)
ver('entrar', req('POST', '/api/entrar', {'senha': 'senha-teste-123'})[0] == 200 and 'pp' in CK)
ver('sem Origin é recusado', req('POST', '/api/sair', {}, h={'Origin': 'https://outro.site'})[0] == 403)
req('POST', '/api/config', {'espera_min': 0, 'espera_max': 0})
# 1) conversa vinda de anúncio
r = sim('5531900000001', 'Ana Paula', 'Olá! Vi o anúncio e quero saber mais', 'ev-1', True)
ver('anúncio → saudação', r.get('regra') == 'saudacao', r)
d = contato('5531900000001'); c = d['contato']
ver('origem e campanha registradas', c['origem'] == 'anuncio' and c['campanha'] == 'Nail - dezembro' and c['nome'] == 'Ana', c)
ver('resposta usa o primeiro nome', d['mensagens'][-1]['texto'].startswith(('Oi, Ana', 'Olá, Ana')), d['mensagens'][-1])
# 2) mesmo evento duas vezes
ver('evento repetido não duplica', sim('5531900000001', 'Ana Paula', 'Olá! Vi o anúncio e quero saber mais', 'ev-1', True).get('duplicado') is True)
ver('só 1 resposta gravada', len([m for m in contato('5531900000001')['mensagens'] if m['direcao'] == 'out']) == 1)
# 3) preço, vídeo
ver('preço pela tabela', sim('5531900000001', 'Ana', 'quanto custa?', 'ev-2')['regra'] == 'preco')
ver('sem vídeo cadastrado: falha avisada', sim('5531900000001', 'Ana', 'tem vídeo mostrando?', 'ev-3')['regra'] == 'video' and any(e['status'] == 'falha' for e in contato('5531900000001')['pendentes']))
st, r = req('POST', '/api/midia?papel=video&nome=demo.mp4', cru=b'\x00\x00\x00\x18ftypmp42' + b'0' * 3000, h={'Content-Type': 'video/mp4'})
ver('upload do vídeo', st == 200, r)
ver('vídeo servido por link público', req('GET', '/m/' + r['id'])[0] == 200)
sim('5531900000001', 'Ana', 'me mostra como funciona', 'ev-4')
ver('vídeo enviado (simulado) com introdução', [m['texto'] for m in contato('5531900000001')['mensagens'] if m['direcao'] == 'out'][-1] == '[video]')
ver('etapa foi para Demonstração', contato('5531900000001')['contato']['etapa'] == 'demo')
# 4) pergunta fora do roteiro sem IA → humano
r = sim('5531900000001', 'Ana', 'consigo colocar meu catálogo de esmaltes?', 'ev-5')
d = contato('5531900000001')
ver('fora do roteiro sem IA → chama você e pausa', r['regra'] == 'humano' and d['contato']['bot_ativo'] == 0 and d['contato']['humano_pedido'] == 1, r)
ver('aviso criado', any('precisa de você' in a['texto'] for a in req('GET', '/api/avisos')[1]['avisos']))
ver('robô pausado não responde', sim('5531900000001', 'Ana', 'oi?', 'ev-6')['regra'] == 'pausado')
req('POST', '/api/contato', {'id': d['contato']['id'], 'bot_ativo': True})
ver('devolver ao robô', contato('5531900000001')['contato']['bot_ativo'] == 1)
# 5) limite da IA
req('POST', '/api/config', {'ia_ligada': True, 'limite_ia_mes': 0})
r = req('POST', '/api/simular', {'mensagem': 'vocês têm aplicativo para iPhone?', 'historico': [{'direcao': 'out', 'texto': 'Oi!'}]})[1]
ver('limite de IA atingido → humano', r['regra'] == 'humano' and 'limite' in r['motivo'], r)
req('POST', '/api/config', {'limite_ia_mes': 1500})
r = req('POST', '/api/simular', {'mensagem': 'quanto custa?', 'historico': []})[1]
ver('com limite, fluxo fixo continua', r['regra'] == 'preco')
# 6) SAIR
ver('SAIR encerra', sim('5531900000001', 'Ana', 'sair', 'ev-7')['regra'] == 'encerrar')
ver('depois de sair, robô fica quieto', sim('5531900000001', 'Ana', 'oi', 'ev-8')['regra'] == 'optout-silencio')
ver('envio manual bloqueado após sair', req('POST', '/api/enviar', {'contato_id': contato('5531900000001')['contato']['id'], 'tipo': 'texto', 'texto': 'oi', 'chave': 'aaaaaaaa1'})[0] == 400)
# 7) webhook real assinado
SEG = 'whsec_MTIzNDU2Nzg5MDEyMzQ1Njc4OTAxMjM0'
def hook(wid, ev, seg=SEG, ts=None):
    corpo = json.dumps(ev).encode(); ts = str(ts or int(time.time()))
    sig = base64.b64encode(hmac.new(base64.b64decode(SEG[6:]), f'{wid}.{ts}.'.encode() + corpo, hashlib.sha256).digest()).decode()
    if seg != SEG: sig = 'x' + sig
    return req('POST', '/webhook/orkesio', h={'webhook-id': wid, 'webhook-timestamp': ts, 'webhook-signature': 'v1,' + sig, 'Origin': 'https://orkesio.dev'}, cru=corpo)
ev = {'id': 'evt_1', 'type': 'message.received', 'data': {'id': 'wamid1', 'chat_id': '5531900000002@s.whatsapp.net', 'direction': 'in', 'type': 'text', 'text': 'Bom dia', 'sender_name': 'Studio Bella Nails'}}
ver('webhook com assinatura errada → 401', hook('evt_1', ev, seg='errado')[0] == 401)
ver('webhook velho (replay) → 401', hook('evt_1', ev, ts=int(time.time()) - 900)[0] == 401)
ver('webhook válido processa', hook('evt_1', ev)[1] == 'ok')
ver('webhook repetido ignorado', hook('evt_1', ev)[1] == 'ok (repetido)')
d = contato('5531900000002')
ver('nome de estúdio vira empresa e saudação natural', d['contato']['empresa'] == 'Studio Bella Nails' and d['contato']['nome'] == '' and 'pessoal do Studio Bella Nails' in d['mensagens'][-1]['texto'], d['mensagens'][-1])
ev2 = {'id': 'evt_2', 'type': 'message.sent', 'data': {'id': 'wamid2', 'chat_id': '5531900000002@s.whatsapp.net', 'direction': 'out', 'sent_by': 'phone', 'text': 'Oi! Aqui é o Samuel'}}
hook('evt_2', ev2)
ver('você respondeu pelo celular → robô pausa', contato('5531900000002')['contato']['bot_ativo'] == 0)
# 8) contato autorizado e envio manual sem duplicar
ver('telefone sem autorização é recusado', req('POST', '/api/contato/novo', {'telefone': '5531900000003', 'nome': 'Carla'})[0] == 400)
st, r = req('POST', '/api/contato/novo', {'telefone': '5531900000003', 'nome': 'Carla', 'origem': 'site', 'autorizou_como': 'pediu demonstração no site em 20/12'})
ver('contato autorizado salvo', st == 200)
for _ in range(2): req('POST', '/api/enviar', {'contato_id': r['id'], 'tipo': 'texto', 'texto': 'Oi Carla! Aqui é o Samuel.', 'chave': 'clique-duplo-1'})
ver('clique duplo envia uma vez só', len([m for m in req('GET', '/api/contato?id=' + r['id'])[1]['mensagens'] if m['direcao'] == 'out']) == 1)
# 9) dois clientes isolados
ver('conversas não se misturam', all(m['texto'] != 'Bom dia' for m in contato('5531900000001')['mensagens']))
# 10) treino, simulador e sugestão
t = req('GET', '/api/treino')[1]['rascunho']; t['planos'] = 'Único | R$ 29,90/mês | tudo incluso'; req('POST', '/api/treino', t)
ver('simulador usa o rascunho', 'R$ 29,90' in req('POST', '/api/simular', {'mensagem': 'qual o valor?', 'historico': []})[1]['acoes'][0]['texto'])
ver('conversa real ainda usa o publicado', sim('5531900000009', 'Bia', 'quanto custa?', 'ev-9') and 'R$ 19,90' in contato('5531900000009')['mensagens'][-1]['texto'])
req('POST', '/api/sugestoes', {'pergunta': 'tem fidelidade?', 'resposta': '...', 'correcao': 'Não tem fidelidade, cancela quando quiser.'})
sid = req('GET', '/api/sugestoes')[1]['sugestoes'][0]['id']; req('POST', '/api/sugestoes/decidir', {'id': sid, 'aprovar': True})
ver('sugestão aprovada vira regra no rascunho', 'cancela quando quiser' in req('GET', '/api/treino')[1]['rascunho']['regras'])
ver('modo real sem credenciais é recusado', req('POST', '/api/config', {'modo': 'real'})[0] == 400)
# 12) lead quente, modos de atendimento, painel, fluxo
r = sim('5531900000030', 'Lia', 'oi', 'ev-30'); r = sim('5531900000030', 'Lia', 'gostei, como pago?', 'ev-31')
d = contato('5531900000030')
ver('lead quente → Negociação + aviso 🔥', r['regra'] == 'fluxo:Lead quente' and d['contato']['etapa'] == 'negociacao' and any('Lead quente' in a['texto'] for a in req('GET', '/api/avisos')[1]['avisos']), r)
req('POST', '/api/config', {'atendimento': 'leads'})
ver('só leads: contato comum é ignorado', sim('5531900000031', 'Zé', 'oi', 'ev-32')['regra'] == 'fora-dos-leads')
ver('só leads: veio de anúncio é atendido', sim('5531900000032', 'Bel', 'oi', 'ev-33', True)['regra'] == 'saudacao')
req('POST', '/api/config', {'atendimento': 'desligado'})
ver('robô desligado não responde', sim('5531900000033', 'Rui', 'oi', 'ev-34', True)['regra'] == 'desligado')
req('POST', '/api/config', {'atendimento': 'todos'})
p_ = req('GET', '/api/painel')[1]
ver('painel com números', p_['total'] >= 5 and p_['atendimentos']['hoje'] >= 5 and p_['anuncio'] >= 1 and any(e['etapa'] == 'negociacao' for e in p_['etapas']), p_)
t = req('GET', '/api/treino')[1]['rascunho']; t['fluxo'].append({'nome': 'Agenda', 'ativo': True, 'palavras': 'agenda online', 'respostas': 'Tem sim! Quer ver?', 'midia': '', 'etapa': 'demo', 'depois': 'continuar'})
req('POST', '/api/treino', {'fluxo': t['fluxo']})
ver('salvar fluxo não apaga o resto do treino', 'Único' in req('GET', '/api/treino')[1]['rascunho']['planos'])
ver('regra nova funciona no simulador', req('POST', '/api/simular', {'mensagem': 'tem agenda online?', 'historico': [{'direcao': 'out', 'texto': 'Oi'}]})[1]['regra'] == 'fluxo:Agenda')
# 13) campanha com importação e roteiro
req('POST', '/api/campanha', {'nome': 'Nail BH', 'fluxo_id': 'f1', 'por_dia': 10, 'intervalo_min': 3, 'intervalo_max': 6})
cid = req('GET', '/api/campanhas')[1]['campanhas'][0]['id']
ver('play sem contatos é recusado', req('POST', '/api/campanha/status', {'id': cid, 'status': 'rodando'})[0] == 400)
linhas = [{'telefone': '(31) 98888-0001', 'nome': 'Carol Souza', 'empresa': 'Carol Nails', 'autorizou_como': 'cliente desde 2025'},
          {'telefone': '31988880002', 'nome': 'Duda', 'autorizou_como': 'preencheu formulário 10/12'},
          {'telefone': '31988880002', 'nome': 'Duda', 'autorizou_como': 'repetida'},
          {'telefone': '31988880003', 'nome': 'Sem Aut', 'autorizou_como': ''},
          {'telefone': '123', 'nome': 'X', 'autorizou_como': 'qualquer'}]
r = req('POST', '/api/importar', {'campanha_id': cid, 'linhas': linhas, 'teste': True})[1]
ver('importação: só entra quem autorizou', r == {'importados': 2, 'sem_autorizacao': 1, 'telefone_invalido': 1, 'ja_no_crm': 0, 'repetidos': 1}, r)
ver('importar de novo não duplica', req('POST', '/api/importar', {'campanha_id': cid, 'linhas': linhas[:1], 'teste': True})[1]['ja_no_crm'] == 1)
ver('play', req('POST', '/api/campanha/status', {'id': cid, 'status': 'rodando'})[0] == 200)
req('POST', '/api/teste/campanhas', {})
d = contato('5531988880001')
ver('campanha mandou a abordagem (1 contato por vez)', d['contato']['prospeccao'] == 'enviado' and d['contato']['passo'] == 1 and d['mensagens'][-1]['autor'] == 'campanha' and 'Carol' in d['mensagens'][-1]['texto'], d['mensagens'])
ver('segundo contato ainda na fila', contato_ := [x for x in req('GET', '/api/contatos')[1]['contatos'] if x['telefone'] == '5531988880002'] and True)
r = sim('5531988880001', 'Carol', 'uso só o whatsapp mesmo', 'ev-40')
d = contato('5531988880001')
ver('resposta simples segue o roteiro → vídeo (passo 2)', r['regra'] == 'roteiro:Mostrar o produto' and d['contato']['passo'] == 2 and d['contato']['prospeccao'] == 'respondeu' and d['mensagens'][-1]['texto'] == '[video]', (r, d['mensagens'][-2:]))
ver('fora do roteiro sem IA → chama você', sim('5531988880001', 'Carol', 'achei caro, tem desconto?', 'ev-41')['regra'] == 'humano')
c_ = req('GET', '/api/campanhas')[1]['campanhas'][0]
ver('números da campanha', c_['enviados'] == 1 and c_['responderam'] == 1 and c_['fila'] == 1, c_)
req('POST', '/api/campanha/status', {'id': cid, 'status': 'pausada'})
r = req('POST', '/api/simular', {'mensagem': 'oi', 'historico': [], 'fluxo_id': 'f1', 'passo': 0})[1]
ver('simulador com roteiro começa pela abordagem', r['regra'] == 'roteiro:Abordagem' and r['novo_passo'] == 1, r)
# 14) atendentes com material de treinamento
aid = req('POST', '/api/atendente', {'nome': 'Duda', 'nicho': 'agências de turismo', 'instrucoes': 'simpática', 'palavras': 'viagem, turismo, excursão'})[1]['id']
req('POST', '/api/atendente', {'nome': 'Lari', 'nicho': 'beleza', 'palavras': 'unha, cílios, salão'})
r = req('POST', '/api/atendente/documento', {'id': aid, 'nome': 'treino.pdf', 'texto': 'Nosso Link Turismo: R$ 49,90 por mês. Pagamento por Pix ou cartão.\n\nCadastro de viagens e passageiros.'})[1]
ver('material salvo', r['ok'] and r['chars'] > 40, r)
ver('arquivo sem texto é recusado', req('POST', '/api/atendente/documento', {'id': aid, 'nome': 'x.pdf', 'texto': '   '})[0] == 400)
sim('5531900000050', 'Paula', 'oi, tenho uma agência de viagem', 'ev-50')
d = contato('5531900000050')
ver('mensagem com palavra do nicho vai para a Duda', d['contato']['atendente_id'] == aid and 'Duda' in ''.join(m['texto'] for m in d['mensagens'] if m['direcao'] == 'out'), d['mensagens'][-1])
r = req('POST', '/api/simular', {'mensagem': 'quanto custa?', 'historico': [{'direcao': 'out', 'texto': 'Oi'}], 'atendente_id': aid})[1]
ver('com material próprio, preço não usa a tabela padrão', r['regra'] != 'preco', r)
ats = req('GET', '/api/atendentes')[1]['atendentes']
ver('lista de atendentes', len(ats) == 2 and ats[0]['docs'][0]['nome'] == 'treino.pdf')
# 11) espera antes de responder
req('POST', '/api/config', {'espera_min': 120, 'espera_max': 120})
sim('5531900000020', 'Duda', 'oi', 'ev-20')
d = contato('5531900000020')
ver('com espera: ainda não respondeu e está agendado', not [m for m in d['mensagens'] if m['direcao'] == 'out'] and d['pendentes'] and d['pendentes'][0].get('enviar_em'))
sim('5531900000020', 'Duda', 'quanto custa?', 'ev-21')
env_ = [e for e in req('GET', '/api/envios')[1]['envios'] if e['telefone'] == '5531900000020']
ver('mensagem nova antes da resposta: cancela a antiga e responde a última', sum(e['status'] == 'cancelado' for e in env_) == 1 and sum(e['status'] == 'pendente' for e in env_) == 1, env_)
req('POST', '/api/config', {'espera_min': 60, 'espera_max': 300})
print(f'\n{ok} verificações ok')
