-- Prospecta: robô de atendimento e CRM pelo WhatsApp (Cloudflare D1)
CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE sessoes (token_hash TEXT PRIMARY KEY, expira INTEGER NOT NULL);
CREATE TABLE tentativas (chave TEXT PRIMARY KEY, total INTEGER NOT NULL, expira INTEGER NOT NULL);

CREATE TABLE contatos (
  id TEXT PRIMARY KEY,
  telefone TEXT NOT NULL UNIQUE,        -- só dígitos, com DDI
  chat_id TEXT,
  nome TEXT NOT NULL DEFAULT '',        -- nome da pessoa (quando conhecido)
  empresa TEXT NOT NULL DEFAULT '',     -- nome do estúdio/negócio
  origem TEXT NOT NULL DEFAULT '',      -- anuncio | indicacao | site | instagram | manual | outro
  campanha TEXT NOT NULL DEFAULT '',
  autorizou_em TEXT,                    -- quando autorizou o contato (para quem não chamou primeiro)
  autorizou_como TEXT NOT NULL DEFAULT '',
  chamou_primeiro INTEGER NOT NULL DEFAULT 0,
  etapa TEXT NOT NULL DEFAULT 'novo',   -- novo | conversa | demo | negociacao | fechou | perdido
  bot_ativo INTEGER NOT NULL DEFAULT 1,
  humano_pedido INTEGER NOT NULL DEFAULT 0,
  optout INTEGER NOT NULL DEFAULT 0,
  nao_lidas INTEGER NOT NULL DEFAULT 0,
  ultima_msg TEXT NOT NULL DEFAULT '',
  teste INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX contatos_etapa ON contatos(etapa, atualizado_em);

CREATE TABLE mensagens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contato_id TEXT NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
  direcao TEXT NOT NULL,                -- in | out
  autor TEXT NOT NULL,                  -- cliente | robo | humano
  tipo TEXT NOT NULL DEFAULT 'texto',
  texto TEXT NOT NULL DEFAULT '',
  regra TEXT NOT NULL DEFAULT '',
  ext_id TEXT UNIQUE,
  criado_em TEXT NOT NULL
);
CREATE INDEX mensagens_contato ON mensagens(contato_id, id);

CREATE TABLE eventos (id TEXT PRIMARY KEY, recebido_em TEXT NOT NULL);   -- evita processar o mesmo evento duas vezes

CREATE TABLE envios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contato_id TEXT NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,                   -- texto | video | voz | apresentacao
  conteudo TEXT NOT NULL,               -- JSON
  autor TEXT NOT NULL DEFAULT 'robo',
  chave TEXT NOT NULL UNIQUE,           -- mesma chave = mesmo envio (clique duplo, evento repetido)
  status TEXT NOT NULL DEFAULT 'pendente', -- pendente | enviado | falha | cancelado
  tentativas INTEGER NOT NULL DEFAULT 0,
  erro TEXT NOT NULL DEFAULT '',
  ext_id TEXT,
  simulado INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL,
  enviado_em TEXT
);
CREATE INDEX envios_status ON envios(status, id);

CREATE TABLE midias (id TEXT PRIMARY KEY, papel TEXT NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL, bytes INTEGER NOT NULL, partes INTEGER NOT NULL, criada_em TEXT NOT NULL);
CREATE TABLE midia_partes (midia_id TEXT NOT NULL, n INTEGER NOT NULL, dados BLOB NOT NULL, PRIMARY KEY (midia_id, n));

CREATE TABLE uso_ia (mes TEXT PRIMARY KEY, chamadas INTEGER NOT NULL DEFAULT 0, tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0, falhas INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sugestoes (id INTEGER PRIMARY KEY AUTOINCREMENT, pergunta TEXT NOT NULL, resposta TEXT NOT NULL, correcao TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendente', criada_em TEXT NOT NULL);
CREATE TABLE avisos (id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL, texto TEXT NOT NULL, contato_id TEXT, lido INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL);
