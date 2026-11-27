<#
.SYNOPSIS
    Aprovisiona un entorno Preview / Sandbox o Produccion limpia en Google Apps Script + Google Sheets aislado usando clasp.
.EXAMPLE
    .\scripts\provision-preview.ps1 -Mode DEMO -EnvName "DEMO-ACME" -OrgName "ACME Electronics"
.EXAMPLE
    .\scripts\provision-preview.ps1 -Mode CLEAN -EnvName "PROD-CLIENTE-X" -OrgName "Cliente X" -AdminEmail "admin@clientex.com"
#>
[CmdletBinding()]
param(
    [ValidateSet("DEMO", "CLEAN")]
    [string]$Mode = "DEMO",

    [Parameter(Mandatory = $true)]
    [string]$EnvName,

    [string]$OrgName = "",
    [string]$AdminEmail = "",
    [string]$AppTitle = "ESD Control",
    [string]$PrimaryColor = "#1e40af",
    [switch]$SkipDeploy
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$ProdClaspPath = Join-Path $RepoRoot ".clasp.json"
$BackupClaspPath = Join-Path $RepoRoot ".clasp.prod.backup.json"
$ManifestDir = Join-Path $RepoRoot "previews"
$SafeEnvName = ($EnvName -replace '[^A-Za-z0-9_-]', '-')

if (-not $OrgName) {
    $OrgName = if ($Mode -eq "DEMO") { "Demo Comercial ($SafeEnvName)" } else { "Organización $SafeEnvName" }
}

if (-not (Get-Command clasp -ErrorAction SilentlyContinue)) {
    throw "No se encontró 'clasp' en el PATH. Instálalo con: npm install -g @google/clasp && clasp login"
}

if (-not (Test-Path $ProdClaspPath)) {
    throw "No se encontró .clasp.json en $RepoRoot"
}

Write-Host "=== [1/5] Respaldando .clasp.json productivo ===" -ForegroundColor Cyan
Copy-Item -Path $ProdClaspPath -Destination $BackupClaspPath -Force

$NewScriptId = ""
try {
    Push-Location $RepoRoot

    Write-Host "=== [2/5] Creando proyecto Google Apps Script aislado para '$SafeEnvName' ===" -ForegroundColor Cyan
    # clasp create escribe el nuevo scriptId en .clasp.json; el respaldo restaurará producción en finally.
    Remove-Item -Path $ProdClaspPath -Force
    clasp create --type webapp --title "ESD Control [$SafeEnvName - $Mode]" --rootDir .
    if ($LASTEXITCODE -ne 0) {
        throw "Falló 'clasp create'. Verifica tu sesión con 'clasp login'."
    }

    $NewClasp = Get-Content $ProdClaspPath -Raw | ConvertFrom-Json
    $NewScriptId = [string]$NewClasp.scriptId
    Write-Host "Nuevo Script ID creado: $NewScriptId" -ForegroundColor Green

    Write-Host "=== [3/5] Subiendo código fuente con 'clasp push --force' ===" -ForegroundColor Cyan
    clasp push --force
    if ($LASTEXITCODE -ne 0) {
        throw "Falló 'clasp push'."
    }

    Write-Host "=== [4/5] Ejecutando provisionFreshEnvironment (Modo: $Mode) ===" -ForegroundColor Cyan
    $ProvisionArgs = @{
        mode         = $Mode
        envName      = $SafeEnvName
        orgName      = $OrgName
        appTitle     = $AppTitle
        primaryColor = $PrimaryColor
    }
    if ($AdminEmail) { $ProvisionArgs.adminEmail = $AdminEmail }
    $PayloadJson = "[" + ($ProvisionArgs | ConvertTo-Json -Compress) + "]"

    $RunOk = $false
    try {
        $RunOutput = clasp run provisionFreshEnvironment -p $PayloadJson 2>&1
        if ($LASTEXITCODE -eq 0) {
            $RunOk = $true
            Write-Host "Base de datos aprovisionada automáticamente via clasp run:" -ForegroundColor Green
            Write-Host $RunOutput
        } else {
            Write-Warning "clasp run no pudo ejecutarse automáticamente (común si la Apps Script API / GCP Project no está vinculada al nuevo script)."
            Write-Warning ($RunOutput | Out-String)
        }
    } catch {
        Write-Warning "clasp run omitido: $($_.Exception.Message)"
    }

    if (-not $SkipDeploy) {
        Write-Host "=== [5/5] Publicando WebApp Preview con 'clasp deploy' ===" -ForegroundColor Cyan
        $DeployOutput = clasp deploy --description "Preview $SafeEnvName ($Mode)" 2>&1
        Write-Host ($DeployOutput | Out-String)
    }

    if (-not (Test-Path $ManifestDir)) {
        New-Item -ItemType Directory -Path $ManifestDir | Out-Null
    }
    $ManifestOut = Join-Path $ManifestDir "$SafeEnvName.env.json"
    @{
        envName       = $SafeEnvName
        mode          = $Mode
        orgName       = $OrgName
        scriptId      = $NewScriptId
        createdAt     = (Get-Date).ToString("o")
        provisioned   = $RunOk
        editorUrl     = "https://script.google.com/d/$NewScriptId/edit"
    } | ConvertTo-Json | Set-Content -Path $ManifestOut -Encoding UTF8

    Write-Host "`n✅ Entorno creado: https://script.google.com/d/$NewScriptId/edit" -ForegroundColor Green
    if (-not $RunOk) {
        $FallbackFn = if ($Mode -eq "DEMO") { "provisionDemoSandbox" } else { "provisionCleanProduction" }
        Write-Host "👉 ÚNICO PASO MANUAL PENDIENTE (por Apps Script API):" -ForegroundColor Yellow
        Write-Host "   1. Abre https://script.google.com/d/$NewScriptId/edit"
        Write-Host "   2. Selecciona '$FallbackFn' en el selector superior y haz clic en 'Ejecutar' (1 vez)."
    }
}
finally {
    if (Test-Path $BackupClaspPath) {
        Move-Item -Path $BackupClaspPath -Destination $ProdClaspPath -Force
        Write-Host "=== .clasp.json productivo restaurado de forma segura ===" -ForegroundColor DarkGray
    }
    Pop-Location
}
