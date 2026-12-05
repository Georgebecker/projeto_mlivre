// Descobre automaticamente os links de afiliado de uma lista do Mercado Livre.
//
// Etapa 1 (publica, sem login): abre a lista, rola ate o fim e coleta a URL de
// cada produto. Grava em data/raw/lista_produtos.json.
// Etapa 2 (exige login): abre cada produto, clica em "Compartilhar" no painel de
// afiliado e le o link curto (meli.la/...) do campo "Link do produto".
//
// Uso:
//   node scripts/descobrir_links.js --so-lista     (so a etapa 1)
//   node scripts/descobrir_links.js                (as duas etapas)
//
// O login e feito por voce, uma vez, na janela que o script abre. A sessao fica
// no perfil data/raw/perfil-afiliado (fora do git). O script espera voce entrar.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const LISTA = process.argv[2] && !process.argv[2].startsWith("--")
  ? process.argv[2]
  : "https://www.mercadolivre.com.br/social/fsimobiliaria/lists";
const SO_LISTA = process.argv.includes("--so-lista");
// --conectar: usa o Chrome ja aberto e autenticado (via CDP) em vez de abrir outro.
const CONECTAR = process.argv.includes("--conectar");
const CDP = process.env.CDP_URL || "http://127.0.0.1:9222";

const PERFIL = path.join("data", "raw", "perfil-afiliado");
const ARQ_PRODUTOS = path.join("data", "raw", "lista_produtos.json");
const ARQ_MAPA = path.join("data", "raw", "links_gerados.json");
const ARQ_LISTA = "listalinks.txt";

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

function idDoProduto(url) {
  const m = url.match(/\/(MLB-?\d+)/) || url.match(/\/p\/(MLB\d+)/);
  return m ? m[1].replace("-", "") : url;
}

// Roda em loops de teclado dentro da pagina: coleta as URLs de produto visiveis.
async function coletarProdutos(page) {
  return page.evaluate(() => {
    const links = [...document.querySelectorAll(".poly-card a[href], a[href*='/p/MLB'], a[href*='produto.mercadolivre']")]
      .map((a) => a.href.split("#")[0])
      .filter((h) => /mercadolivre\.com\.br/.test(h));
    return [...new Set(links)];
  });
}

async function esperarLogin(page) {
  console.log("\n>>> Faca o login no Mercado Livre na janela que abriu.");
  console.log(">>> Assim que a pagina de afiliados carregar, o script continua sozinho.\n");
  await page.goto("https://www.mercadolivre.com.br/afiliados/hub?is_affiliate=true", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  }).catch(() => {});
  for (let i = 0; i < 200; i++) {
    await pausa(3000);
    const url = page.url();
    if (!/login|identification/i.test(url)) {
      const texto = await page.evaluate(() => document.body.innerText.slice(0, 3000)).catch(() => "");
      if (/afiliad|ganhos|m[eÃ©]tricas/i.test(texto)) {
        console.log("login detectado, seguindo.\n");
        return true;
      }
    }
    if (i % 10 === 9) console.log(`aguardando login... (${(i + 1) * 3}s)`);
  }
  return false;
}

async function solucionarCaptcha(page) {
  const corpo = await page.evaluate(() => document.body.innerText.slice(0, 2000)).catch(() => "");
  if (!/por seguranÃ§a|complete esta etapa|nÃ£o sou um robÃ´/i.test(corpo)) return true;
  console.log("  ! verificacao de seguranca na tela: resolva na janela (ate 120s)...");
  for (let i = 0; i < 40; i++) {
    await pausa(3000);
    const atual = await page.evaluate(() => document.body.innerText.slice(0, 2000)).catch(() => "");
    if (!/por seguranÃ§a|complete esta etapa/i.test(atual)) return true;
  }
  return false;
}

async function gerarLinkDoProduto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await pausa(2500);
  if (!(await solucionarCaptcha(page))) return null;

  const botao = page.getByRole("button", { name: /^compartilhar$/i }).first();
  try {
    await botao.click({ timeout: 8000 });
  } catch (e) {
    // fallback: o botao pode estar fora da area visivel
    const link = page.getByText(/^Compartilhar$/i).first();
    try {
      await link.click({ timeout: 5000 });
    } catch (e2) {
      return null;
    }
  }
  await pausa(2500);

  const achado = await page.evaluate(() => {
    const valores = [...document.querySelectorAll("input, textarea")].map((i) => i.value || "");
    const direto = valores.find((v) => /meli\.la\//.test(v));
    if (direto) return direto.trim();
    const noTexto = document.body.innerText.match(/https?:\/\/meli\.la\/[A-Za-z0-9_-]+/);
    return noTexto ? noTexto[0] : null;
  });
  return achado;
}

function registrarLink(link) {
  const atual = fs.existsSync(ARQ_LISTA) ? fs.readFileSync(ARQ_LISTA, "utf8") : "";
  if (atual.includes(link)) return false;
  fs.appendFileSync(ARQ_LISTA, (atual.endsWith("\n") || !atual ? "" : "\n") + link + "\n", "utf8");
  return true;
}

(async () => {
  let ctx;
  let proprio = true; // true = o script abriu o navegador e pode fecha-lo

  if (CONECTAR) {
    // Usa o Chrome que ja esta aberto e logado (iniciado pelo conectar_chrome.ps1).
    const navegador = await chromium.connectOverCDP(CDP);
    ctx = navegador.contexts()[0];
    proprio = false;
    console.log(`conectado ao Chrome aberto em ${CDP}`);
  } else {
    fs.mkdirSync(PERFIL, { recursive: true });
    ctx = await chromium.launchPersistentContext(PERFIL, {
      channel: "chrome",
      headless: false, // a janela precisa ficar visivel para voce fazer o login
      locale: "pt-BR",
      timezoneId: "America/Sao_Paulo",
      viewport: null,
      args: ["--start-maximized"],
    });
  }
  const page = ctx.pages()[0] || (await ctx.newPage());

  // ---------- Etapa 1: descobrir os produtos da lista ----------
  console.log(`abrindo a lista: ${LISTA}`);
  await page.goto(LISTA, { waitUntil: "domcontentloaded", timeout: 90000 });
  await pausa(6000);

  const linkDetalhe = await page.evaluate(() => {
    const a = [...document.querySelectorAll("a[href*='/lists/']")]
      .find((x) => /\/lists\/[0-9a-f-]{36}/.test(x.href));
    return a ? a.href.split("#")[0] : null;
  });

  if (linkDetalhe) {
    await page.goto(linkDetalhe, { waitUntil: "domcontentloaded", timeout: 90000 });
    await pausa(6000);
  }

  let produtos = [];
  let anterior = 0;
  for (let i = 0; i < 60; i++) {
    produtos = [...new Set([...produtos, ...(await coletarProdutos(page))])];
    if (produtos.length === anterior && i > 4) break;
    anterior = produtos.length;
    await page.mouse.wheel(0, 1600);
    await pausa(1200);
  }

  fs.mkdirSync(path.dirname(ARQ_PRODUTOS), { recursive: true });
  fs.writeFileSync(
    ARQ_PRODUTOS,
    JSON.stringify({ quando: new Date().toISOString(), lista: linkDetalhe || LISTA, total: produtos.length, produtos }, null, 1),
    "utf8"
  );
  console.log(`produtos encontrados na lista: ${produtos.length} (salvos em ${ARQ_PRODUTOS})`);

  if (SO_LISTA) {
    console.log("modo --so-lista: encerrando sem gerar links.");
    if (proprio) { await ctx.close(); } else { process.exit(0); }
    return;
  }

  // ---------- Etapa 2: gerar o link curto de cada produto ----------
  if (!(await esperarLogin(page))) {
    console.error("login nao concluido a tempo; a lista ficou salva, rode de novo quando puder entrar.");
    if (proprio) { await ctx.close(); } else { process.exit(1); }
    process.exitCode = 1;
    return;
  }

  const mapa = fs.existsSync(ARQ_MAPA) ? JSON.parse(fs.readFileSync(ARQ_MAPA, "utf8")) : {};
  const trabalho = await ctx.newPage();
  let novos = 0;
  let falhas = 0;

  for (const [i, url] of produtos.entries()) {
    const id = idDoProduto(url);
    if (mapa[id]) {
      console.log(`[${i + 1}/${produtos.length}] ja tenho: ${mapa[id]}`);
      continue;
    }
    let link = null;
    try {
      link = await gerarLinkDoProduto(trabalho, url);
    } catch (e) {
      link = null;
    }
    if (link) {
      mapa[id] = link;
      fs.writeFileSync(ARQ_MAPA, JSON.stringify(mapa, null, 1), "utf8");
      const entrou = registrarLink(link);
      if (entrou) novos++;
      console.log(`[${i + 1}/${produtos.length}] ${link}${entrou ? "" : " (ja estava na lista)"}`);
    } else {
      falhas++;
      console.log(`[${i + 1}/${produtos.length}] SEM LINK -> ${url}`);
    }
    await pausa(1500);
  }

  console.log(`\nresumo: ${produtos.length} produtos | ${novos} links novos | ${falhas} falhas`);
  if (proprio) { await ctx.close(); } else { process.exit(0); }
})();
