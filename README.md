# Steep Notes

Caderno de provas de chá para o telemóvel. Quem prova chá dita uma nota por infusão enquanto prova, e a app organiza as notas e transforma a prova numa legenda de Instagram, num post de blog ou Substack, ou numa página de Notion, pronta a partilhar. Resolve um problema simples: com as mãos ocupadas, escrever dá demasiado trabalho e as notas ficam pelas primeiras chávenas.

**Ver online:** https://steep-notes.netlify.app

## Pitch e motion

- Pitch (30 s): https://steep-notes.netlify.app/docs/pitch-30s.mp4
- Motion da app: https://steep-notes.netlify.app/video.html

## O problema

Na pesquisa de 4 de dezembro (desk research em fóruns e comunidades de chá, não entrevistas), um padrão repetia-se: as pessoas tomam notas nas primeiras chávenas e depois desistem, porque escrever com as mãos ocupadas, entre infusões, dá demasiado trabalho. A hipótese mais arriscada é esta: deixam de registar por causa do esforço, e não por já não precisarem das notas.

## Como funciona

1. **Input:** dita (ou escreve) uma nota por infusão, com o temporizador a contar. Vês as palavras a aparecer e **Fix words** corrige o que o barulho baralhou.
2. **IA:** a IA divide o texto em notas por infusão. Se não estiver disponível, a app divide localmente, por linhas.
3. **Output:** no **Finish** (logo, ou mais tarde em casa: a prova espera no Notebook em *To finish*) escolhes o formato, **Instagram**, **Blog · Substack** ou **Notion**, e a app lembra-se dele. Copiar, descarregar `.md` ou partilhar pelo telemóvel.

## Stack e decisões técnicas

- **Frontend:** HTML, CSS e JavaScript simples, sem frameworks nem build. Fácil de mudar e de perceber.
- **Dados:** `localStorage` no próprio browser, sem contas nem servidor. Para não perder dados, há backup e restauro num ficheiro `.json`.
- **IA:** `netlify/functions/chat.js` chama a OpenAI (`gpt-5.4-mini`). A chave fica no servidor, nunca no código do browser.
- **Voz:** Web Speech API, o reconhecimento de voz do próprio browser. Grátis e sem enviar áudio para a IA.
- **Feedback:** formulário → Make (ver abaixo).
- **Deploy:** Netlify, porque corre as functions (o GitHub Pages só serve ficheiros estáticos).

### Feedback com Make

O botão de feedback envia para `netlify/functions/feedback.js`, que reencaminha para dois cenários no Make: **A** guarda cada resposta numa Google Sheet; **B**, às segundas, resume as respostas com o Make AI Toolkit (temas, bugs, ideias) num separador `digest` e apaga as que têm mais de 30 dias. Porquê o Make: sugestão do professor e fluxo visual; resumo na Sheet porque o Make bloqueia SMTP com contas Google. Passo a passo em [docs/feedback-make.md](docs/feedback-make.md).

## Como correr localmente

1. Instala a Netlify CLI e corre `netlify dev` na pasta do projeto.
2. Cria um ficheiro `.env` com as variáveis `OPENAI_API_KEY` e, para o feedback, `MAKE_FEEDBACK_WEBHOOK`. O `.env` está no `.gitignore`.

Sem as variáveis, a app funciona na mesma; só a IA e o feedback falham.

## Testes e próximos passos

- **Feito:** duas avaliações heurísticas (Nielsen) a 11 de dezembro, com média de 3,0 e depois 3,8, e uma análise de fricção e de abandono do fluxo; as correções entraram nos PRs #5 a #11.
- **Com pessoas reais:** mostrei a app no telemóvel a 3 pessoas amigas que gostam de chá, enquanto lhes servia chá; uma delas publica sobre chá e comida. Gostaram das fotografias, dos nomes e da pesquisa no Notebook. O que pediram, e o que mudou:
  - *"É um bocado too much entrar logo com o log."* → página inicial `/welcome` (abre sempre que se entra no site, com Log · Notebook a um toque) e guia "How it works".
  - *"Quero editar o que ditei, com barulho engana-se."* → nota realçada depois de ditar e botão **Fix words** (PR #17).
  - *"Gostava de guardar e depois completar em casa."* → a prova fica em *To finish* até ao Finish, sem limite de horas (PR #17).
  - *"Só partilhar no Insta é chato."* → cada pessoa quer coisas diferentes, por isso há três formatos à escolha: Instagram, Blog · Substack e Notion (PR #17).
- **Ainda não há métricas de uso.**
- **A seguir:** testar com as mesmas 3 pessoas se a edição do ditado e o "To finish" ficaram óbvios, confirmar a colagem no Notion e no Substack com quem publica, observar 2 ou 3 colegas a usar a app, testar a partilha num Android e carregar crédito na OpenAI para a IA voltar a funcionar em produção.

## Autor

Maria Meireles
