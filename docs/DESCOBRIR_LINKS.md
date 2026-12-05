# Descobrir links automaticamente a partir da sua lista

O `listalinks.txt` normalmente é montado à mão: abrir cada produto, clicar em
**Compartilhar**, copiar o `meli.la/...` e colar. Este script faz esse trabalho.

## Usar a sua sessão já logada (recomendado)

O Chrome **não permite** que outro programa assuma uma janela já aberta: a única
porta é o CDP (`--remote-debugging-port`), e a versão 136+ bloqueia essa porta quando
se usa o perfil padrão. Por isso o script tem um preparador que **clona a sua sessão**
(cookies e preferências) para um perfil próprio e abre o Chrome com ele:

```powershell
# 1. prepara o Chrome de automacao (pede para fechar o Chrome; ou use -FecharChrome)
powershell -ExecutionPolicy Bypass -File scripts/conectar_chrome.ps1 -FecharChrome

# 2. roda a descoberta anexada nesse navegador, que ja esta autenticado
node scripts/descobrir_links.js --conectar
```

Se o painel de afiliados abrir logado, não há login a fazer. Se o preparador avisar
que não copiou os cookies, entre uma vez naquela janela — a sessão fica salva em
`data/raw/perfil-real`.

Sem `--conectar`, o script abre um navegador próprio (`data/raw/perfil-afiliado`) e
espera você fazer o login nele. Os dois caminhos fazem o mesmo trabalho.

## Como funciona (duas etapas)

| Etapa | O que faz | Precisa de login? |
|---|---|---|
| 1. Descobrir produtos | Abre a sua lista, rola até o fim e coleta a URL de cada item | Não — a lista é pública |
| 2. Gerar links curtos | Abre cada produto, clica em **Compartilhar** e lê o campo "Link do produto" | **Sim** |

```powershell
# só descobrir os produtos da lista (não altera nada)
node scripts/descobrir_links.js --so-lista

# descobrir e gerar os links novos
node scripts/descobrir_links.js
```

A lista padrão é `https://www.mercadolivre.com.br/social/fsimobiliaria/lists`.
Para usar outra, passe a URL antes das opções:

```powershell
node scripts/descobrir_links.js "https://www.mercadolivre.com.br/social/SEU_USUARIO/lists"
```

## O login é seu, e só uma vez

O script abre uma janela do Chrome com um perfil próprio em
`data/raw/perfil-afiliado` (fora do git). Na primeira execução, faça o login
normalmente nessa janela — e-mail/telefone, senha e, se aparecer, a verificação.
O script fica esperando a página de afiliados carregar e segue sozinho.

Nas próximas execuções o login já está salvo no perfil: a janela abre e o trabalho
começa direto.

## O que esperar

- Um item a cada ~10 segundos (abrir produto, clicar, ler o link).
- Log por produto: `[3/16] https://meli.la/2USwFr7`.
- Ao final: `resumo: 16 produtos | 12 links novos | 0 falhas`.
- Só os links **novos** entram no `listalinks.txt`; os repetidos são ignorados.

Arquivos gerados (todos fora do git):

| Arquivo | Conteúdo |
|---|---|
| `data/raw/lista_produtos.json` | URLs dos produtos descobertos na lista |
| `data/raw/links_gerados.json` | Memória produto → link curto, para não repetir trabalho |

## Limites honestos

- **Verificação de segurança (reCAPTCHA).** O Mercado Livre pode pedir "Por
  segurança, complete esta etapa" quando percebe navegação automatizada. O script
  detecta, avisa e espera até 2 minutos: você resolve na janela e ele continua
  daquele produto.
- **A lista mostra o que é público.** Hoje a sua lista "Minhas recomendações"
  renderiza 16 itens; o script captura exatamente isso. Se a lista crescer, o
  número acompanha.
- **É a interface, não a API.** O script clica no botão como uma pessoa clicaria.
  Não chama endpoint interno nem contorna bloqueio. Se o Mercado Livre mudar o
  botão de lugar, o seletor precisa de ajuste — o sintoma é `SEM LINK` no log.
- **O link gerado pertence à sua etiqueta de afiliado.** Confira no painel se a
  etiqueta correta ("fsimobiliaria") está ativa antes de rodar.

## Depois de descobrir

```powershell
npm run atualizar   # extrai preços dos links novos e regera o widget
```

O restante do processo (publicar no Blogger) está em
[ATUALIZAR_NO_BLOGGER.md](ATUALIZAR_NO_BLOGGER.md).
