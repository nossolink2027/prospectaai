# Prospecta

Robô de atendimento e CRM pelo WhatsApp. Ele roda na Cloudflare (servidor, banco e IA) e conecta ao WhatsApp pela Orkesio.

## O que faz
- **Conversas (Kanban):** colunas Novo → Em conversa → Demonstração → Negociação → Fechou → Perdido. Dentro de cada conversa você tem:
  - **Assumir conversa** (o robô para) e **Devolver ao robô**;
  - botões para enviar vídeo, áudio e apresentação.
  - Se você responder pelo celular, o robô pausa sozinho naquela conversa.
- **Robô:**
  - usa respostas prontas para saudação (com o primeiro nome), preço (da tabela que você cadastra), vídeo e "SAIR";
  - usa a IA só para as perguntas fora do roteiro;
  - não manda a resposta da IA se ela trouxer preço ou desconto que não está no treino. Nesse caso, ou se a IA estiver sem limite ou fora do ar, ele chama você.
- **Treinar atendente:**
  - oferta, planos, condições, tom, perguntas frequentes, objeções e assuntos que vão direto para você;
  - **Simulador** para testar antes de **Publicar**;
  - **Corrigir resposta**: a correção vira sugestão, que só vale depois que você aprova e publica.
- **Mídias:** você envia o vídeo, a apresentação e o áudio (ou grava o áudio na hora). Para trocar, é só enviar outro arquivo.
- **Proteção do número:**
  - responde quem chamou;
  - só deixa você iniciar conversa com quem autorizou (e registra como e quando);
  - limite de conversas iniciadas por dia;
  - consulta a cota do WhatsApp antes de abrir conversa nova;
  - "digitando…" antes de cada mensagem;
  - respeita o "SAIR".
- **Segurança:**
  - chaves só nos segredos da Cloudflare;
  - webhook com assinatura conferida;
  - evento repetido e clique duplo não duplicam mensagem;
  - resposta do robô com mais de 30 minutos não é enviada.
- **Modo teste:** enquanto as credenciais da Orkesio não estiverem configuradas, nada sai para o WhatsApp. O botão **Simular mensagem** testa o fluxo completo.

## Campanhas (importar e prospectar quem autorizou)
1. **Fluxo** → crie ou edite um **roteiro** (passo a passo até a venda) e toque em **Publicar**.
2. **Campanhas** → **+ Nova campanha**: escolha o roteiro, o limite por dia (até 50), o intervalo entre contatos e o horário.
3. **Importar**: planilha CSV ou linhas coladas do Excel com `telefone`, `nome`, `empresa`, `autorizou_como` (obrigatória) e `autorizou_em`. Linha sem autorização fica de fora.
4. **▶️ Play**: a cada intervalo sorteado, 1 contato recebe a primeira mensagem do roteiro. Quem responde segue o roteiro; a IA responde o que fugir dele e volta para o próximo passo. A campanha pausa sozinha se o WhatsApp travar conversas novas.

## Como colocar no ar (pelo site da Cloudflare, sem instalar nada)
1. **Banco:** Cloudflare → Storage & Databases (Armazenamento e bancos) → D1 → **Create** (Criar), com o nome `prospecta`. O ID já está no `wrangler.toml`. As tabelas são criadas sozinhas na primeira vez que o sistema abre.
2. **Código:** suba esta pasta num repositório do GitHub. Na Cloudflare: Workers & Pages → **Create** (Criar) → **Import a repository** (importar repositório) → escolha o repositório. Toda atualização no GitHub publica sozinha.
3. **Segredos:** no Worker, vá em Settings (Configurações) → **Variables and Secrets** (variáveis e segredos) → **Add** (Adicionar), escolha o tipo **Secret** (segredo) e cadastre:
   - `ADMIN_SENHA`: sua senha do painel (mínimo de 12 caracteres);
   - `SEGREDO`: um texto longo qualquer, de uns 40 caracteres misturados.

   Depois disso, o painel já funciona no **modo teste**, no endereço `prospecta.SUA-CONTA.workers.dev`.
4. **Orkesio** (quando assinar):
   1. Crie a inbox (caixa de entrada) no painel da Orkesio. Cadastre na Cloudflare, como segredos:
      - `ORKESIO_URL` = `https://SEU-SUBDOMINIO.orkesio.dev`
      - `ORKESIO_TOKEN` = token da inbox
      - `ORKESIO_INBOX` = id da inbox
   2. Crie o webhook (aviso automático) da inbox. Em URL, coloque `https://SEU-ENDERECO/webhook/orkesio`. Em eventos, marque `message.received`, `message.sent`, `message.status`, `message.failed` e `inbox.status`. Use o formato **assinado**, não o "v1/uazapi".
   3. Copie o `secret` (segredo, começa com `whsec_`) para o segredo `ORKESIO_WEBHOOK_SECRET`.
   4. No painel do Prospecta, vá em **Conexão** → QR Code (no computador) ou código (no celular).
   5. Em **Uso e ajustes**, mude para **Modo real**.

## Primeiro teste real (só com números seus)
1. Ainda no modo teste, cadastre o treino, suba o vídeo e o áudio e teste no simulador. Depois toque em **Publicar**.
2. Conecte o número comercial e ligue o **modo real**.
3. De outro celular seu, mande "Oi, vi o anúncio". Depois teste "quanto custa?", "tem vídeo?", uma pergunta fora do roteiro, "quero falar com uma pessoa" e "sair".
4. Responda você mesmo pelo celular comercial e confira se o robô pausou.

## O que conferir com o número real
- Os nomes dos campos que a Orkesio manda no webhook: nome do contato, dados do anúncio e mensagem enviada pelo celular. O sistema já aceita os formatos mais comuns, mas é preciso confirmar com um evento real.
- Se o áudio gravado no navegador chega como mensagem de voz (a Orkesio diz que converte o formato sozinha).

## Custos
- **Fixo:** Orkesio, R$ 38/mês para até 2 números.
- **Cloudflare (plano grátis):** cobre o servidor, o banco D1, a tarefa automática que roda a cada minuto e a IA (cota diária grátis de "neurons", a unidade de consumo deles). Quando a cota do dia acaba, o robô continua com as respostas prontas e passa as perguntas abertas para você. Nada é cobrado sem você ativar um plano pago.

## Testes
- `node teste/motor.test.mjs`: 28 testes das regras e da assinatura do webhook.
- `python3 teste/integracao.py`: 61 verificações ponta a ponta. Roda contra o `wrangler dev`, o servidor de teste no próprio computador.
