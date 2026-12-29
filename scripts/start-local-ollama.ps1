<#
.SYNOPSIS
    Launch portable Ollama strictly inside D:\Study\Project\TFT-Chatbox (zero C: writes).
.PARAMETER PullDefaults
    Pull lightweight local models (qwen3:4b + qwen3-embedding:0.6b, ~3.1 GB total).
#>
param(
    [switch]$PullDefaults
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$OllamaExe = Join-Path $RepoRoot ".tools\ollama\ollama.exe"
$ModelsDir = Join-Path $RepoRoot ".models"
$TmpDir = Join-Path $RepoRoot ".tmp"

New-Item -ItemType Directory -Force -Path $ModelsDir, $TmpDir | Out-Null

$env:OLLAMA_MODELS = $ModelsDir
$env:OLLAMA_KEEP_ALIVE = "5m"
$env:OLLAMA_MAX_LOADED_MODELS = "2"
$env:OLLAMA_NUM_PARALLEL = "1"
$env:TEMP = $TmpDir
$env:TMP = $TmpDir

if (-not (Test-Path $OllamaExe)) {
    Write-Host "Portable Ollama binary not found at: $OllamaExe" -ForegroundColor Yellow
    Write-Host "Download ollama-windows-amd64.zip from https://github.com/ollama/ollama/releases"
    Write-Host "Extract directly into: $RepoRoot\.tools\ollama"
    exit 1
}

if ($PullDefaults) {
    Write-Host "Pulling qwen3:4b and qwen3-embedding:0.6b into $ModelsDir ..." -ForegroundColor Cyan
    & $OllamaExe pull qwen3:4b
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & $OllamaExe pull qwen3-embedding:0.6b
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "Starting Ollama server (models: $ModelsDir, keep_alive: 5m, max_loaded: 2) ..." -ForegroundColor Green
& $OllamaExe serve
