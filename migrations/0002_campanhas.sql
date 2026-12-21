-- Campanhas, roteiros e importação (o sistema aplica sozinho; este arquivo é só registro)
CREATE TABLE IF NOT EXISTS campanhas (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, fluxo_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pausada',      -- pausada | rodando | concluida
  por_dia INTEGER NOT NULL DEFAULT 15, intervalo_min INTEGER NOT NULL DEFAULT 4, intervalo_max INTEGER NOT NULL DEFAULT 12,
  hora_ini INTEGER NOT NULL DEFAULT 9, hora_fim INTEGER NOT NULL DEFAULT 19, usa_ia INTEGER NOT NULL DEFAULT 1,
  proximo_envio TEXT, criada_em TEXT NOT NULL
);
ALTER TABLE contatos ADD COLUMN campanha_id TEXT;
ALTER TABLE contatos ADD COLUMN fluxo_id TEXT;
ALTER TABLE contatos ADD COLUMN passo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE contatos ADD COLUMN prospeccao TEXT NOT NULL DEFAULT '';   -- fila | enviado | respondeu
ALTER TABLE contatos ADD COLUMN usa_ia INTEGER NOT NULL DEFAULT 1;
ALTER TABLE contatos ADD COLUMN prospectado_em TEXT;
