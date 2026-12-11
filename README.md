# Steep Notes

Caderno de provas de chá para o telemóvel. Quem prova chá dita uma nota por infusão enquanto prova, e a app organiza as notas e transforma a prova num post ou numa legenda pronta a partilhar. Resolve um problema simples: com as mãos ocupadas, escrever dá demasiado trabalho e as notas ficam pelas primeiras chávenas.

**Ver online:** https://steep-notes.netlify.app

## Pitch e motion

- Pitch (30 s): https://steep-notes.netlify.app/docs/pitch-30s.mp4
- Motion da app: https://steep-notes.netlify.app/video.html

## O problema

Na pesquisa de 4 de dezembro (desk research em fóruns e comunidades de chá, não entrevistas), um padrão repetia-se: as pessoas tomam notas nas primeiras chávenas e depois desistem, porque escrever com as mãos ocupadas, entre infusões, dá demasiado trabalho. A hipótese mais arriscada é esta: deixam de registar por causa do esforço, e não por já não precisarem das notas.

## Como funciona

1. **Input:** dita (ou escreve) uma nota por cada infusão, com o temporizador a contar.
2. **IA:** a IA divide o texto em notas por infusão. Se não estiver disponível, a app divide localmente, por linhas.
3. **Output:** no fim, gera um post ou uma legenda para Instagram, para copiar, descarregar em `.md` ou partilhar pelo telemóvel.

## Stack e decisões técnicas

- **Frontend:** HTML, CSS e JavaScript simples, sem frameworks nem build. Fácil de mudar e de perceber.
- **Dados:** `localStorage` no próprio browser, sem contas nem servidor. Para não perder dados, há backup e restauro num ficheiro `.json`.
- **IA:** `netlify/functions/chat.js` chama a OpenAI (`gpt-5.4-mini`). A chave fica no servidor, nunca no código do browser.
- **Voz:** Web Speech API, o reconhecimento de voz do próprio browser. Grátis e sem enviar áudio para a IA.
- **Feedback:** formulário → Make (ver abaixo).
- **Deploy:** Netlify, porque corre as functions (o GitHub Pages só serve ficheiros estáticos).

### Feedback com Make

O botão de feedback envia para `netlify/functions/feedback.js`, que reencaminha para o Make. Lá correm dois cenários:

- **A · Receção (imediato):** webhook `steep-notes-feedback` → nova linha no separador `raw` da Google Sheet *Steep Notes feedback*, com `received_ts`.
- **B · Resumo semanal (segundas, 09:00):** data store `last_digest_ts` → respostas desde o último resumo (Search rows) → Text aggregator → só segue com 5 ou mais respostas, ou ao fim de 21 dias → Make AI Toolkit (resumo, temas, bugs e ideias em JSON) → Parse JSON → linha no separador `digest`. Uma segunda rota apaga as respostas com mais de 30 dias.

Porquê o Make: foi sugestão do professor e o fluxo fica visual. O resumo vai para a Sheet e não por email, porque o Make bloqueia SMTP com contas Google. A IA é a do Make porque a conta OpenAI não tem crédito. Passo a passo em [docs/feedback-make.md](docs/feedback-make.md).

## Como correr localmente

1. Instala a Netlify CLI e corre `netlify dev` na pasta do projeto.
2. Cria um ficheiro `.env` com as variáveis `OPENAI_API_KEY` e, para o feedback, `MAKE_FEEDBACK_WEBHOOK`. O `.env` está no `.gitignore`.

Sem as variáveis, a app funciona na mesma; só a IA e o feedback falham.

## Testes e próximos passos

- **Feito:** duas avaliações heurísticas (Nielsen) a 11 de dezembro, com média de 3,0 e depois 3,8, e uma análise de fricção e de abandono do fluxo; as correções entraram nos PRs #5 a #11.
- **Com pessoas reais:** mostrei a app no telemóvel a 3 pessoas amigas que gostam de chá, enquanto lhes servia chá (uma na loja onde trabalha, outra em minha casa); uma delas publica sobre chá e comida. Gostaram muito, sobretudo das fotografias, dos nomes e de poder pesquisar no Notebook.
  - *"É um bocado too much entrar logo com o log, e se nunca tiver usado? Mas se já tiver usado não quero que me chateiem."* Daqui vieram a página inicial (`/welcome`; hoje abre sempre que se entra no site, com Log · Notebook a um toque) e o guia ("How it works").
  - *"Quero editar o que ditei, às vezes engana-se e com barulho é pior."* O ditado já cai numa caixa de texto editável, mas isso não é óbvio.
  - *"Gostava de guardar e depois completar em casa… não quero fechar logo."* A prova grava-se sozinha e pode ser reaberta no Notebook, mas depois de 3 horas a app começa uma prova nova e só oferece "Continue".
  - *"Só partilhar no Insta é chato, gosto de algo mais completo para guardar no Notion ou partilhar num blog."* Já há post em Markdown e download `.md`; cada pessoa quer coisas diferentes, por isso um só formato "completo" não serve.
- **Ainda não há métricas de uso.**
- **A seguir:** tornar a edição do ditado visível, deixar uma prova "por acabar" sem limite de horas, formatos de exportação à escolha de cada pessoa (Notion, blog, Instagram), observar 2 ou 3 colegas a usar a app, testar a partilha num Android e carregar crédito na OpenAI para a IA voltar a funcionar em produção.

## Autor

Maria Meireles
