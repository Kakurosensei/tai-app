$ErrorActionPreference = "Continue"
$root = $PSScriptRoot
$fallos = 0
$avisos = 0

function Check-Ok($msg)   { Write-Host "  [OK]   $msg" -ForegroundColor Green }
function Check-Warn($msg) { Write-Host "  [WARN] $msg" -ForegroundColor Yellow; $script:avisos++ }
function Check-Fail($msg) { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:fallos++ }

Write-Host "`n=== AUDITORIA DE PROYECTO: tai-app / opo-saas-core ===" -ForegroundColor Cyan

# 1. Existencia de archivos clave
Write-Host "`n1. Estructura de archivos:" -ForegroundColor White
$archivos = @(
    "package.json",
    ".gitignore",
    ".github\workflows\deploy-pages.yml",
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
    "client\src\vite-env.d.ts",
    "client\src\services\api.ts",
    "client\public\data\tai-1188.json",
    "client\public\data\examenes\index.json"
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

# Scripts opcionales para importar examenes oficiales a SQLite local
foreach ($rel in @("server\scripts\migrate-oficiales.ts", "server\scripts\import-oficiales.ts")) {
    $full = Join-Path $root $rel
    if ((Test-Path $full) -and ((Get-Item $full).Length -gt 0)) {
        Check-Ok "$rel (local SQLite)"
    } else {
        Check-Warn "Aun no existe $rel (solo necesario para SQLite local)"
    }
}

# Archivos residuales/obsoletos del proyecto base
$obsoletos = @(
    "client\npm",
    "client\rm",
    "scripts\check-all.ps1",
    "server\src\services\boeIngest.ts",
    "server\scripts\seed-1616.ts",
    "server\scripts\seed-supuesto-demo.ts"
)
foreach ($rel in $obsoletos) {
    if (Test-Path (Join-Path $root $rel)) {
        Check-Warn "Archivo residual/obsoleto presente: $rel"
    }
}

# 2. Validacion de archivos JSON base y examenes oficiales
Write-Host "`n2. Validacion JSON y examenes TAI 1188:" -ForegroundColor White
$jsons = @(
    "package.json",
    "server\package.json",
    "server\tsconfig.json",
    "client\package.json",
    "client\tsconfig.json",
    "client\public\data\tai-1188.json",
    "client\public\data\examenes\index.json"
)
foreach ($rel in $jsons) {
    $full = Join-Path $root $rel
    if (Test-Path $full) {
        try {
            $raw = [System.IO.File]::ReadAllText($full, [System.Text.Encoding]::UTF8)
            $null = $raw | ConvertFrom-Json
            Check-Ok "$rel es JSON valido"
        } catch {
            Check-Fail "$rel tiene errores de sintaxis JSON: $($_.Exception.Message)"
        }
    }
}

$examenesDir = Join-Path $root "client\public\data\examenes"
$indexPath = Join-Path $examenesDir "index.json"
if (Test-Path $indexPath) {
    try {
        $manifestRaw = [System.IO.File]::ReadAllText($indexPath, [System.Text.Encoding]::UTF8)
        $manifestObj = $manifestRaw | ConvertFrom-Json
        $manifestList = if ($null -ne $manifestObj) { @($manifestObj) } else { @() }
        if ($manifestList.Count -eq 0) {
            Check-Warn "index.json no lista todavia ningun examen oficial"
        }
        foreach ($entry in $manifestList) {
            $exPath = Join-Path $examenesDir $entry.archivo
            if (-not (Test-Path $exPath)) {
                Check-Fail "index.json referencia '$($entry.archivo)' pero no existe"
                continue
            }
            try {
                $exRaw = [System.IO.File]::ReadAllText($exPath, [System.Text.Encoding]::UTF8)
                $ex = $exRaw | ConvertFrom-Json
                $p1 = if ($null -ne $ex.preguntas_parte1) { @($ex.preguntas_parte1) } else { @() }
                $sups = if ($null -ne $ex.supuestos) { @($ex.supuestos) } else { @() }
                $sinRespuesta = 0
                foreach ($q in $p1) {
                    if (-not $q.anulada -and ($q.correcta -cnotin @("A","B","C","D"))) { $sinRespuesta++ }
                }
                foreach ($s in $sups) {
                    $sPregs = if ($null -ne $s.preguntas) { @($s.preguntas) } else { @() }
                    foreach ($q in $sPregs) {
                        if (-not $q.anulada -and ($q.correcta -cnotin @("A","B","C","D"))) { $sinRespuesta++ }
                    }
                }
                if ($sinRespuesta -gt 0) {
                    Check-Fail "$($entry.archivo): $sinRespuesta pregunta(s) no anulada(s) sin respuesta A/B/C/D"
                } else {
                    Check-Ok "$($entry.archivo) valido ($($p1.Count) P1, $($sups.Count) supuestos)"
                }
            } catch {
                Check-Fail "$($entry.archivo) esta truncado o malformado: $($_.Exception.Message)"
            }
        }
    } catch {
        Check-Fail "No se pudo validar el contenido de index.json"
    }
}

# 3. Revision de codificacion (mojibake UTF-8 usando escapes Unicode puros)
Write-Host "`n3. Codificacion de caracteres (UTF-8):" -ForegroundColor White
$patronMojibake = '\u00C3[\u00A1\u00A9\u00AD\u00B3\u00BA\u00B1\u201C]|\u00E2\u0153\u2026|\u00F0\u0178'
$codigoFiles = Get-ChildItem -Path $root -Recurse -Include *.ts,*.tsx,*.css,*.html,*.sql,*.json,*.yml,*.yaml |
    Where-Object { $_.FullName -notmatch "\\node_modules\\|\\dist\\" -and $_.Name -ne "package-lock.json" }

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

# 4 y 5. Comprobacion de Node y TypeScript (sin falsos OK)
$nodeOk = $false
$nodeMsg = "desconocido"
try {
    $global:LASTEXITCODE = 1
    $nodeVer = & node -v 2>&1
    if ($? -and $LASTEXITCODE -eq 0 -and ("$nodeVer".Trim() -match '^v\d+')) {
        $nodeOk = $true
        $nodeMsg = "$nodeVer".Trim()
    } else {
        $nodeMsg = ("$nodeVer" -split "`n")[0].Trim()
    }
} catch {
    $nodeMsg = $_.Exception.Message
}

function Run-TscCheck($label, $subdir) {
    Write-Host "`n$label" -ForegroundColor White
    if (-not $nodeOk) {
        Check-Warn "node.exe bloqueado o no disponible ($nodeMsg); se omite tsc local"
        return
    }
    Push-Location (Join-Path $root $subdir)
    try {
        $global:LASTEXITCODE = 1
        $tscOut = & npx.cmd tsc --noEmit 2>&1
        $ok = ($? -and $LASTEXITCODE -eq 0)
    } catch {
        $tscOut = @($_.Exception.Message)
        $ok = $false
    }
    Pop-Location

    if ($ok) {
        Check-Ok "$subdir compila sin errores de tipos"
    } else {
        Check-Fail "Errores de TypeScript en ${subdir}:"
        $tscOut | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkRed }
    }
}

Run-TscCheck "4. TypeScript Backend (server):" "server"
Run-TscCheck "5. TypeScript Frontend (client):" "client"

# 6. Base de datos SQLite (solo necesaria en modo backend local)
Write-Host "`n6. Base de datos SQLite (local):" -ForegroundColor White
$dbPath = Join-Path $root "data\db\opo_core.sqlite"
if (Test-Path $dbPath) {
    $sizeKB = [math]::Round((Get-Item $dbPath).Length / 1KB, 1)
    Check-Ok "data\db\opo_core.sqlite presente ($sizeKB KB)"
} else {
    Check-Warn "No existe data\db\opo_core.sqlite (normal si solo usas GitHub Pages)"
}

# Resumen final
Write-Host "`n=========================================" -ForegroundColor Cyan
if ($fallos -eq 0) {
    Write-Host "RESULTADO: 0 fallos, $avisos aviso(s)" -ForegroundColor Green
    exit 0
} else {
    Write-Host "RESULTADO: $fallos fallo(s), $avisos aviso(s)" -ForegroundColor Red
    exit 1
}
