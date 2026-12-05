# Prepara o Chrome para o script de descoberta "entrar" nele.
#
# O Chrome nao permite que outro programa assuma uma janela ja aberta: a unica
# porta de entrada e o CDP (--remote-debugging-port). A versao 136+ bloqueia essa
# porta quando se usa o perfil padrao, entao este script clona a sua sessao
# (cookies, preferencias) para um perfil proprio e abre o Chrome com ele.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File scripts\conectar_chrome.ps1
#   ... -FecharChrome    (fecha o Chrome aberto para poder copiar os cookies)
#
# Depois: node scripts/descobrir_links.js --conectar

param(
  [string]$Perfil = "data\raw\perfil-real",
  [int]$Porta = 9222,
  [switch]$FecharChrome
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

$origem = Join-Path $env:LOCALAPPDATA "Google\Chrome\User Data"
$destino = Join-Path $raiz $Perfil
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"

function PortaAberta {
  try {
    $r = Invoke-WebRequest "http://127.0.0.1:$Porta/json/version" -UseBasicParsing -TimeoutSec 2
    return $r.StatusCode -eq 200
  } catch { return $false }
}

if (PortaAberta) {
  Write-Host "O Chrome de automacao ja esta aberto na porta $Porta. Pode rodar o descobrir_links.js --conectar."
  return
}

# --- 1. o Chrome precisa estar fechado para copiar o banco de cookies
$aberto = @(Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle })
if ($aberto.Count -gt 0) {
  if (-not $FecharChrome) {
    Write-Host "O Chrome esta aberto ($($aberto.Count) janela). Feche o Chrome e rode de novo," -ForegroundColor Yellow
    Write-Host "ou use -FecharChrome para este script fecha-lo agora (as abas voltam ao reabrir)." -ForegroundColor Yellow
    return
  }
  Write-Host "fechando o Chrome..."
  $aberto | ForEach-Object { $_.CloseMainWindow() | Out-Null }
  Start-Sleep -Seconds 3
  Get-Process chrome -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
}

# --- 2. clonar a sessao (sem as pastas de cache, que sao grandes e inuteis)
Write-Host "clonando o perfil autenticado para $Perfil ..."
New-Item -ItemType Directory -Force -Path (Join-Path $destino "Default") | Out-Null
Copy-Item (Join-Path $origem "Local State") (Join-Path $destino "Local State") -Force -ErrorAction SilentlyContinue

$itens = @("Preferences", "Secure Preferences", "Network", "Local Storage", "Session Storage", "Login Data", "Web Data")
foreach ($item in $itens) {
  $de = Join-Path $origem "Default\$item"
  $para = Join-Path $destino "Default\$item"
  if (Test-Path $de) {
    robocopy $de $para /E /R:0 /W:0 /NFL /NDL /NJH /NJS | Out-Null
  }
}

if (-not (Test-Path (Join-Path $destino "Default\Network\Cookies"))) {
  Write-Host "AVISO: nao copiei os cookies. Faca o login uma vez na janela que vai abrir." -ForegroundColor Yellow
}

# --- 3. abrir o Chrome de automacao, ja na pagina de afiliados
Write-Host "abrindo o Chrome de automacao..."
Start-Process $chrome -ArgumentList @(
  "--user-data-dir=`"$destino`"",
  "--profile-directory=Default",
  "--remote-debugging-port=$Porta",
  "https://www.mercadolivre.com.br/afiliados/hub?is_affiliate=true"
)

for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Milliseconds 700
  if (PortaAberta) { break }
}

if (PortaAberta) {
  Write-Host "pronto: porta $Porta respondendo." -ForegroundColor Green
  Write-Host "confira a janela: se aparecer o painel de afiliados, a sessao veio junto."
  Write-Host "proximo passo: node scripts/descobrir_links.js --conectar"
} else {
  Write-Host "a porta $Porta nao respondeu. Veja se o Chrome abriu e se o antivirus nao bloqueou." -ForegroundColor Red
}
