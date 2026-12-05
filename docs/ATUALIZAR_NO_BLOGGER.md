# Atualizar o widget no Blogger — passo a passo

Este documento responde à pergunta que mais aparece depois da primeira instalação:
**"atualizei os preços na minha máquina, e agora como isso chega ao site?"**

## Primeiro: entenda o que NÃO acontece

O widget **não busca preços em tempo real**. O Blogger só serve HTML, CSS e
JavaScript estáticos — não existe servidor para consultar o Mercado Livre a cada
visita. Os preços ficam **gravados dentro do próprio arquivo**, na lista `DADOS`:

```js
var DADOS = [{"id":"MLB...","titulo":"...","preco":"R$ 467", ...}, ...];
```

Consequência prática, em três frases:

1. O arquivo que vale é o **local**, em `bloggermercadolivre.js`, na pasta do projeto.
2. O GitHub guarda uma cópia para histórico — o Blogger **não lê o GitHub**.
3. Atualizar o site é **copiar o arquivo novo e substituir o texto dentro do gadget**.
   Não existe botão de "sincronizar".

## Passo 1 — atualizar os dados na máquina

```powershell
cd D:\Projetos\projeto_becker
npm run atualizar
```

O comando extrai os preços de cada link do `listalinks.txt`, reescreve o `DADOS` do
widget e testa o resultado num navegador de verdade. Leva cerca de 4 a 5 segundos por
link.

Confira na saída três linhas antes de seguir:

```text
produtos unicos: 117 | falhas: 0
cobertura: preco anterior 91/117 | loja 78/117 | frete gratis 103/117
imagem carregou: true / trocou de produto: true / erros de console: nenhum
```

Se `falhas` for maior que zero, a lista mostra o link problemático — normalmente é
anúncio removido ou link expirado. Corrija o `listalinks.txt` e rode de novo.

A data da geração fica no cabeçalho do arquivo:

```text
Gerado em 05/12/2026 | 117 produtos | fonte: listalinks.txt
```

Guarde essa data: é ela que você vai procurar no Blogger para saber se a versão
publicada é a nova.

## Passo 2 — copiar o arquivo inteiro

Abra [bloggermercadolivre.js](../bloggermercadolivre.js) no editor e copie **tudo**:

- `Ctrl+A` e depois `Ctrl+C`.

Não copie só a lista `DADOS`, nem um trecho: o arquivo tem comentário, `<style>`,
HTML e `<script>` que precisam ir juntos.

## Passo 3 — abrir o lugar certo no Blogger

O widget pode estar em **um dos dois lugares**. Atualize **onde ele já está** — não
crie um novo:

| Onde você colocou na instalação | Como chegar até ele |
|---|---|
| Gadget na barra lateral | **Layout** → localize o gadget **HTML/JavaScript** → **Editar** |
| Página do blog | **Páginas** → localize a página → **Editar** → no editor, clique em **Exibir HTML** |
| Post | **Postagens** → localize o post → **Editar** → **Exibir HTML** |

Se você instalou nos três lugares, repita em cada um — cada cópia é independente.

## Passo 4 — substituir (não acrescentar)

Dentro do editor do Blogger:

1. Clique na área do código e pressione `Ctrl+A` — isso seleciona **todo** o conteúdo
   antigo.
2. Cole com `Ctrl+V`.

> **Cuidado:** colar sem selecionar tudo cria um **segundo card** na página (dois
> widgets com o mesmo `id="mlw-widget"`). Se isso acontecer, desfaça com `Ctrl+Z`,
> selecione tudo de novo e cole.

## Passo 5 — salvar e publicar

- Gadget: **Salvar**.
- Página: **Publicar** (ou **Atualizar**, se já estava publicada).
- Post: **Publicar** / **Atualizar**.

## Passo 6 — conferir no site

Abra o blog e atualize a página com `Ctrl+F5` (ou `Ctrl+Shift+R`). O `Ctrl+F5` ignora
o cache do navegador, que costuma guardar a versão antiga do gadget.

Sinais de que deu certo:

- O primeiro card é outro produto e o preço bate com o que você viu no teste local.
- Selos como **Frete grátis** e o percentual **OFF** aparecem.

Conferência definitiva: no editor do Blogger, procure a linha `Gerado em` e confira se
a data é a de hoje. Se a data for antiga, o texto novo não entrou — o passo 4 falhou.

## Se o card não mudar

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Preço antigo continua | Cache do navegador | `Ctrl+F5` |
| Preço antigo em outro aparelho também | Cache do Blogger/CDN | Aguarde alguns minutos e recarregue |
| Nada muda nem no editor | Você salvou no gadget/página errada | Repita o passo 3 e procure a linha `Gerado em` |
| Dois cards na página | Colou sem substituir | `Ctrl+Z` e repita o passo 4 |
| Card vazio ou só o título | Cópia incompleta (faltou `<script>`) | Copie o arquivo inteiro de novo |
| Erro no console do navegador | Rede bloqueando imagem do Mercado Livre | Teste em outro navegador; as imagens vêm do CDN do ML |

## Checklist rápido

- [ ] `npm run atualizar` terminou com `falhas: 0`
- [ ] A data no cabeçalho do arquivo é a de hoje
- [ ] Copiei o arquivo **inteiro**
- [ ] Selecionei tudo no editor do Blogger antes de colar
- [ ] Salvei/publicuei
- [ ] Abri o blog com `Ctrl+F5` e vi o preço novo

## Guardar a versão no GitHub (recomendado)

O widget gerado é versionado, então cada atualização fica registrada:

```powershell
git add bloggermercadolivre.js
git commit -m "Atualiza precos da vitrine"
git push
```

Isso não publica no blog — só guarda o histórico para você poder voltar atrás se
precisar.
