# Steep Notes

Caderno de provas de chá para o telemóvel. Quem prova chá dita uma nota por infusão enquanto prova, e a app organiza as notas e transforma a prova num post ou numa legenda pronta a partilhar. Resolve um problema simples: com as mãos ocupadas, escrever dá demasiado trabalho e as notas ficam pelas primeiras chávenas.

**Ver online:** https://steep-notes.netlify.app

## Pitch e motion

- Pitch (30 s): [link]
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
- **Feedback:** um formulário envia para um webhook do Make, que guarda numa Google Sheet e escreve um resumo semanal.
- **Deploy:** Netlify, porque corre as functions (o GitHub Pages só serve ficheiros estáticos).

## Como correr localmente

1. Instala a Netlify CLI e corre `netlify dev` na pasta do projeto.
2. Cria um ficheiro `.env` com as variáveis `OPENAI_API_KEY` e, para o feedback, `MAKE_FEEDBACK_WEBHOOK`. O `.env` está no `.gitignore`.

Sem as variáveis, a app funciona na mesma; só a IA e o feedback falham.

## Testes e próximos passos

- **Feito:** duas avaliações heurísticas (Nielsen) a 11 de dezembro, com média de 3,0 e depois 3,8, e uma análise de fricção e de abandono do fluxo; as correções entraram nos PRs #5 a #11.
- **Ainda não há dados de utilizadores reais.**
- **A seguir:** observar 2 ou 3 colegas a usar a app, testar a partilha num Android e carregar crédito na OpenAI para a IA voltar a funcionar em produção.

## Autor

Maria Meireles
