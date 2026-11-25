[CmdletBinding()]
param(
    [switch]$Fast,
    [switch]$SkipBalance
)

$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$live = Join-Path $dir 'live.ps1'

Write-Host '=== Phase 1: Startup, cutoff regression, restart, burst, and 45s CPU probe ==='
& $live -Mode StartupCheck -ResultsPath (Join-Path $dir 'startup.csv')

if (-not $SkipBalance) {
    Write-Host '=== Phase 2: Fixed GPU load balance test (bottom-heavy vs top+side) ==='
    & $live -Mode Balance -ResultsPath (Join-Path $dir 'balance.csv')
}

Write-Host '=== Phase 3: Paired idle, GPU, CPU-heavy, combined-heavy, and cooldown comparisons ==='
$profiles = if ($Fast) { @('baseline', 'alpha4') } else { @('baseline', 'alpha3', 'alpha4') }
& $live -Mode Compare -Profiles $profiles -ResultsPath (Join-Path $dir 'comparison.csv')

Write-Host '=== Summarizing results ==='
foreach ($pair in @(
    @{Csv='startup.csv'; Status='startup.csv.status'},
    @{Csv='balance.csv'; Status='balance.csv.status'},
    @{Csv='comparison.csv'; Status='comparison.csv.status'}
)) {
    $c = Join-Path $dir $pair.Csv
    $s = Join-Path $dir $pair.Status
    if ((Test-Path -LiteralPath $c) -and (Test-Path -LiteralPath $s)) {
        Write-Host "`n--- $($pair.Csv) ---"
        node (Join-Path $dir 'summarize.mjs') $c $s
    }
}
