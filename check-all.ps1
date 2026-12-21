$ErrorActionPreference = "Continue"
$root = $PSScriptRoot
$fallos = 0

function Check-Ok($msg)   { Write-Host "  [OK]   $msg" -ForegroundColor Green }
function Check-Warn($msg) { Write-Host "  [WARN] $msg" -ForegroundColor Yellow }
function Check-Fail($msg) { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:fallos++ }

Write-Host "`n=== AUDITORIA DE PROYECTO: opo-saas-core ===" -ForegroundColor Cyan

# 1. Existencia de archivos clave
Write-Host "`n1. Estructura de archivos:" -ForegroundColor White
$archivos = @(
    "package.json",
    "server\package.json",
    "server\tsconfig.json",
    "server\src\index.ts",
    "server\src\db\database.ts",
    "server\src\db\schema.sql",
    "server\src\routes\convocatorias.ts",
    "server\src\routes\boe.ts",
    "server\src\routes\simulacros.ts",
    "server\src\routes\apuntes.ts",
    "server\src\routes\audio.ts",
    "server\src\services\fsrs.ts",
    "server\src\services\ttsPipeline.ts",
    "server\scripts\seed-1188.ts",
    "server\scripts\ingest-boe.ts",
    "server\scripts\seed-preguntas-demo.ts",
    "server\scripts\seed-supuestos-demo.ts",
    "client\package.json",
    "client\tsconfig.json",
    "client\vite.config.ts",
    "client\index.html",
    "client\src\main.tsx",
    "client\src\App.tsx",
    "client\src\index.css",
    "client\src\services\api.ts"
)

foreach ($rel in $archivos) {
    $full = Join-Path $root $rel
    if (Test-Path $full) {
        if ((Get-Item $full).Length -gt 0) { Check-Ok $rel }
        else { Check-Fail "$rel existe pero esta vacio" }
    } else {
        Check-Fail "Falta $rel"
    }
}

# 2. Validacion de archivos JSON
Write-Host "`n2. Validacion JSON:" -ForegroundColor White
$jsons = @(
    "package.json",
    "server\package.json",
    "server\tsconfig.json",
    "client\package.json",
    "client\tsconfig.json"
)
foreach ($rel in $jsons) {
    $full = Join-Path $root $rel
    if (Test-Path $full) {
        try {
            Get-Content $full -Raw | ConvertFrom-Json | Out-Null
            Check-Ok "$rel es JSON valido"
        } catch {
            Check-Fail "$rel tiene errores de sintaxis JSON"
        }
    }
}

# 3. Revision de codificacion (mojibake UTF-8 usando escapes Unicode puros)
Write-Host "`n3. Codificacion de caracteres (UTF-8):" -ForegroundColor White
$patronMojibake = '\u00C3[\u00A1\u00A9\u00AD\u00B3\u00BA\u00B1\u201C]|\u00E2\u0153\u2026|\u00F0\u0178'
$codigoFiles = Get-ChildItem -Path $root -Recurse -Include *.ts,*.tsx,*.css,*.html,*.sql |
    Where-Object { $_.FullName -notmatch "\\node_modules\\|\\dist\\" }

$conMojibake = @()
foreach ($f in $codigoFiles) {
    $texto = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
    if ($texto -match $patronMojibake) {
        $conMojibake += $f.FullName.Replace("$root\", "")
    }
}
if ($conMojibake.Count -eq 0) {
    Check-Ok "Sin errores de codificacion UTF-8 en $($codigoFiles.Count) archivos"
} else {
    foreach ($m in $conMojibake) { Check-Warn "Posible mojibake en $m" }
}

# 4. Comprobacion de TypeScript (Backend)
Write-Host "`n4. TypeScript Backend (server):" -ForegroundColor White
Push-Location (Join-Path $root "server")
$tscServer = npx tsc --noEmit 2>&1
if ($LASTEXITCODE -eq 0) {
    Check-Ok "server compila sin errores de tipos"
} else {
    Check-Fail "Errores de TypeScript en server:"
    $tscServer | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkRed }
}
Pop-Location

# 5. Comprobacion de TypeScript (Frontend)
Write-Host "`n5. TypeScript Frontend (client):" -ForegroundColor White
Push-Location (Join-Path $root "client")
$tscClient = npx tsc --noEmit 2>&1
if ($LASTEXITCODE -eq 0) {
    Check-Ok "client compila sin errores de tipos"
} else {
    Check-Fail "Errores de TypeScript en client:"
    $tscClient | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkRed }
}
Pop-Location

# 6. Base de datos SQLite
Write-Host "`n6. Base de datos SQLite:" -ForegroundColor White
$dbPath = Join-Path $root "data\db\opo_core.sqlite"
if (Test-Path $dbPath) {
    $sizeKB = [math]::Round((Get-Item $dbPath).Length / 1KB, 1)
    Check-Ok "data\db\opo_core.sqlite presente ($sizeKB KB)"
} else {
    Check-Warn "No existe data\db\opo_core.sqlite (ejecuta los scripts de seed/ingesta)"
}

# Resumen final
Write-Host "`n=========================================" -ForegroundColor Cyan
if ($fallos -eq 0) {
    Write-Host "RESULTADO: TODO CORRECTO (0 fallos)" -ForegroundColor Green
    exit 0
} else {
    Write-Host "RESULTADO: $fallos fallo(s) detectado(s)" -ForegroundColor Red
    exit 1
}
