[CmdletBinding()]
param(
    [ValidateSet('StartupCheck', 'Balance', 'Compare', 'GamingLog')]
    [string]$Mode = 'Compare',
    [Parameter(Mandatory)]
    [string]$ResultsPath,
    [string[]]$Profiles = @('baseline', 'alpha3', 'alpha4'),
    [ValidateSet('all', 'light', 'gpu', 'cpu', 'combined')]
    [string]$Suite = 'all',
    [ValidateSet('baseline', 'alpha3', 'alpha4', 'profileAlpha')]
    [string]$GamingProfile = 'alpha4',
    [int]$GamingSeconds = 300,
    [switch]$Quick
)

$ErrorActionPreference = 'Stop'
$administrator = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $administrator.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Run from an elevated interactive Windows PowerShell session so the Fan Control window exposes telemetry.'
}

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$fanControlPath = 'C:\Program Files (x86)\FanControl\FanControl.exe'
$fanControlDirectory = Split-Path -Parent $fanControlPath
$cache = Get-Content -Raw -LiteralPath (Join-Path $fanControlDirectory 'Configurations\CACHE') | ConvertFrom-Json
if ($cache.CurrentConfigFileName -ne 'main.json' -or -not $cache.CustomConfigFolder) {
    throw 'The run starts with main.json active and its configured folder.'
}
$configDirectory = $cache.CustomConfigFolder
$existingConfig = Join-Path $configDirectory 'main.json'
$existingHash = (Get-FileHash -LiteralPath $existingConfig).Hash
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$baselineText = Get-Content -Raw -Encoding UTF8 -LiteralPath $existingConfig
$backupPath = Join-Path $PSScriptRoot 'backup-main.json'
if (-not (Test-Path -LiteralPath $backupPath)) {
    Copy-Item -LiteralPath $existingConfig -Destination $backupPath -Force
}
$runStart = [Diagnostics.Stopwatch]::StartNew()
$runPrefix = 'fc-alpha4-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
$temporaryProfiles = [Collections.Generic.List[string]]::new()
$statusPath = $ResultsPath + '.status'
$hasSwitched = $false
$workloadExe = $null
$activeWorker = $null

function Write-Status([string]$Message) {
    $line = '{0:o} {1}' -f [DateTimeOffset]::Now, $Message
    Add-Content -LiteralPath $statusPath -Value $line -Encoding UTF8
    Write-Host $line
}

function Log-Ambient {
    try {
        $zones = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop
        $vals = @($zones | ForEach-Object { [Math]::Round(($_.CurrentTemperature - 2732) / 10.0, 1) })
        Write-Status "ACPI thermal zones (C): $($vals -join ', ') (on-board sensor; room ambient thermometer unavailable)."
    } catch {
        Write-Status 'Ambient thermometer unavailable (no WMI thermal zone or dedicated room probe).'
    }
}

function Get-FanWindow {
    $process = Get-Process FanControl -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
    if (-not $process) {
        Start-Process -FilePath $fanControlPath -WorkingDirectory $fanControlDirectory -ArgumentList @('-w') -WindowStyle Normal | Out-Null
        $timer = [Diagnostics.Stopwatch]::StartNew()
        while ($timer.Elapsed.TotalSeconds -lt 8) {
            Start-Sleep -Milliseconds 300
            $process = Get-Process FanControl -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
            if ($process) { break }
        }
    }
    if (-not $process) { throw 'The Fan Control window is unavailable.' }
    [System.Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle)
}

function Read-TextValues($Window, [string]$ListId, [string]$Pattern, [int]$ExpectedCount) {
    $scope = [System.Windows.Automation.TreeScope]::Descendants
    $id = [System.Windows.Automation.AutomationElement]::AutomationIdProperty
    $kind = [System.Windows.Automation.AutomationElement]::ControlTypeProperty
    $list = $Window.FindFirst($scope, [System.Windows.Automation.PropertyCondition]::new($id, $ListId))
    if (-not $list) { throw "Fan Control does not expose $ListId. Keep the Home tab visible." }
    $condition = [System.Windows.Automation.PropertyCondition]::new($kind, [System.Windows.Automation.ControlType]::Text)
    $request = [System.Windows.Automation.CacheRequest]::new()
    $request.Add([System.Windows.Automation.AutomationElement]::NameProperty)
    $request.AutomationElementMode = [System.Windows.Automation.AutomationElementMode]::None
    $activation = $request.Activate()
    try {
        $values = @(
            foreach ($element in $list.FindAll($scope, $condition)) {
                if ($element.Cached.Name -match $Pattern) {
                    [double]::Parse($Matches[1].Replace(',', '.'), [Globalization.CultureInfo]::InvariantCulture)
                }
            }
        )
    } finally { $activation.Dispose() }
    if ($values.Count -ne $ExpectedCount) {
        throw "Expected $ExpectedCount numeric values in $ListId, got $($values.Count): $($values -join ',')."
    }
    $values
}

function Get-Snapshot([string]$Stage) {
    $window = Get-FanWindow
    $duty = Read-TextValues $window 'FanControlCards' '^\s*(\d+(?:[.,]\d+)?)\s*%\s*$' 4
    $rpm = Read-TextValues $window 'FanSensorCards' '^\s*(\d+(?:[.,]\d+)?)\s*RPM\s*$' 5
    $temp = Read-TextValues $window 'CustomSensors' '^\s*(\d+(?:[.,]\d+)?)\s*\u00b0C\s*$' 9
    [pscustomobject][ordered]@{
        stage = $Stage
        elapsed_s = [Math]::Round($runStart.Elapsed.TotalSeconds, 2)
        cpu_c = $temp[0]
        gpu_edge_c = $temp[1]
        gpu_hotspot_c = $temp[2]
        gpu_vram_c = $temp[3]
        ssd_c = $temp[4]
        dimm1_c = $temp[5]
        dimm3_c = $temp[6]
        rad_pwm = $duty[0]
        top_pwm = $duty[1]
        bottom_pwm = $duty[2]
        pump_pwm = $duty[3]
        rad_rpm = $rpm[0]
        top_rpm = $rpm[1]
        bottom_rpm = $rpm[2]
        pump_rpm = $rpm[3]
        gpu_rpm = $rpm[4]
    }
}

function Assert-Safe($Sample, [switch]$AllowZeroCaseFan) {
    $limits = @{cpu_c=90; gpu_edge_c=82; gpu_hotspot_c=95; gpu_vram_c=92; ssd_c=67; dimm1_c=70; dimm3_c=70}
    foreach ($key in $limits.Keys) {
        if ($Sample.$key -lt 1 -or $Sample.$key -ge $limits[$key]) {
            throw "$($Sample.stage): $key read $($Sample.$key). Stop limit $($limits[$key])."
        }
    }
    if ($Sample.pump_rpm -lt 1500) { throw "Pump read $($Sample.pump_rpm) RPM." }
    if (-not $AllowZeroCaseFan) {
        foreach ($fan in 'rad_rpm','top_rpm','bottom_rpm') {
            if ($Sample.$fan -lt 150) { throw "$($Sample.stage) recorded $($Sample.$fan) RPM for $fan." }
        }
    }
}

function Measure-Stage([string]$Stage, [double]$Seconds, [switch]$AllowZeroCaseFan, [switch]$Quiet) {
    if (-not $Quiet) { Write-Status "Measuring $Stage for $Seconds s." }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $sample = Get-Snapshot $Stage
        $sample | Export-Csv -LiteralPath $ResultsPath -Encoding UTF8 -NoTypeInformation -Append
        Assert-Safe $sample -AllowZeroCaseFan:$AllowZeroCaseFan
        $sample
        Start-Sleep -Milliseconds 850
    } while ($timer.Elapsed.TotalSeconds -lt $Seconds)
}

function Select-Profile([string]$Name) {
    $client = Start-Process -FilePath $fanControlPath -WorkingDirectory $fanControlDirectory -ArgumentList ('-c "{0}"' -f $Name) -WindowStyle Hidden -PassThru
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        Start-Sleep -Milliseconds 200
        $title = (Get-FanWindow).Current.Name
        if ($title.EndsWith("($Name)", [StringComparison]::OrdinalIgnoreCase)) {
            Write-Status "Active profile $Name."
            return
        }
    } while ($timer.Elapsed.TotalSeconds -lt 14)
    throw "Fan Control did not activate $Name within 14 s (client $($client.Id))."
}

function Wait-ForTelemetry([string]$Stage, [switch]$AllowZeroCaseFan) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        try { Assert-Safe (Get-Snapshot $Stage) -AllowZeroCaseFan:$AllowZeroCaseFan; return }
        catch {
            if ($timer.Elapsed.TotalSeconds -ge 16) { throw }
            Start-Sleep -Milliseconds 500
        }
    } while ($true)
}

function New-TestProfile([string]$Stage, $Profile) {
    $fileName = "$runPrefix-$Stage.json"
    $path = Join-Path $configDirectory $fileName
    if (Test-Path -LiteralPath $path) { throw "Temporary profile exists: $path" }
    $temporaryProfiles.Add($path)
    $json = if ($Profile -is [string]) { $Profile } else { $Profile | ConvertTo-Json -Depth 42 }
    [IO.File]::WriteAllText($path, $json, [Text.UTF8Encoding]::new($false))
    $fileName
}

function New-FixedDutyProfile([int[]]$Duty) {
    $profile = $baselineText | ConvertFrom-Json
    $profile.Sensors.DisabledPlugins = @('HWInfo')
    $controls = @($profile.FanControl.Controls | Where-Object Enable)
    for ($i = 0; $i -lt $controls.Count; $i++) {
        $name = "Fixed duty $i"
        $profile.FanControl.FanCurves += [pscustomobject]@{ Name=$name; IsHidden=$true; CommandMode=0; Percent=$Duty[$i] }
        $controls[$i].SelectedFanCurve = [pscustomobject]@{ Name=$name }
        $controls[$i].ManualControl = $false
        $controls[$i].MinimumPercent = if ($i -eq 3) { 75 } else { 0 }
        $controls[$i].SelectedStart = 0
        $controls[$i].SelectedStop = 0
        $controls[$i].SelectedCommandStepUp = 100
        $controls[$i].SelectedCommandStepDown = 100
    }
    $profile
}

function Invoke-Workload([string]$Stage, [string]$Kind, [int]$Seconds, [int]$Threads) {
    $stdout = $ResultsPath + ".$Stage.out"
    $stderr = $ResultsPath + ".$Stage.err"
    $launch = @{
        FilePath=$workloadExe; ArgumentList=@($Kind,$Seconds,$Threads); PassThru=$true
        WindowStyle='Hidden'; RedirectStandardOutput=$stdout; RedirectStandardError=$stderr
    }
    $script:activeWorker = Start-Process @launch
    Write-Status "Running $Stage ($Kind, $Seconds s, $Threads CPU threads)."
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $sample = Get-Snapshot $Stage
        $sample | Export-Csv -LiteralPath $ResultsPath -Encoding UTF8 -NoTypeInformation -Append
        Assert-Safe $sample
        if ($timer.Elapsed.TotalSeconds -gt ($Seconds + 20)) { throw "$Stage exceeded timeout." }
        Start-Sleep -Milliseconds 650
    } until ($activeWorker.HasExited)
    $activeWorker.WaitForExit()
    $summary = (Get-Content -LiteralPath $stdout) -join ' '
    $workerError = Get-Content -Raw -LiteralPath $stderr
    if (($null -ne $activeWorker.ExitCode -and $activeWorker.ExitCode -ne 0) -or
        $summary -notmatch 'Mode=[\w-]+ CPU threads=\d+ D3D dispatches=\d+ elapsed=' -or $workerError) {
        throw "$Stage failed: $workerError"
    }
    Write-Status "Completed $Stage $summary"
    Remove-Item -LiteralPath $stdout,$stderr
    $script:activeWorker = $null
}

function Reset-ThermalBaseline([string]$FlushName, [string]$TargetProfileName, [string]$StageLabel) {
    $script:hasSwitched = $true
    Select-Profile $FlushName
    $flushSeconds = if ($Quick) { 18 } else { 35 }
    $settleSeconds = if ($Quick) { 18 } else { 32 }
    $settleLimit = if ($Quick) { 75 } else { 140 }
    Start-Sleep -Seconds $flushSeconds
    Select-Profile $TargetProfileName
    Wait-ForTelemetry "$StageLabel-settle"
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $recent = [Collections.Generic.Queue[object]]::new()
    Write-Status "Settling $StageLabel baseline."
    while ($timer.Elapsed.TotalSeconds -lt $settleLimit) {
        $sample = @(Measure-Stage "$StageLabel-settle" 4 -Quiet)[-1]
        $recent.Enqueue($sample)
        if ($recent.Count -gt 4) { $recent.Dequeue() | Out-Null }
        if ($timer.Elapsed.TotalSeconds -lt $settleSeconds -or $recent.Count -lt 4) { continue }
        $stable = $sample.cpu_c -lt 66 -and $sample.gpu_hotspot_c -lt 64 -and $sample.ssd_c -lt 58
        foreach ($f in 'cpu_c','gpu_edge_c','gpu_vram_c') {
            $r = $recent | Measure-Object -Property $f -Minimum -Maximum
            if (($r.Maximum - $r.Minimum) -gt 1.8) { $stable = $false }
        }
        if ($stable) {
            Write-Status "$StageLabel start: CPU $($sample.cpu_c) C, edge $($sample.gpu_edge_c) C, hotspot $($sample.gpu_hotspot_c) C, VRAM $($sample.gpu_vram_c) C, SSD $($sample.ssd_c) C."
            return $sample
        }
    }
    Write-Status "$StageLabel settle hit max wait; starting at CPU $($sample.cpu_c) C, hotspot $($sample.gpu_hotspot_c) C."
    $sample
}

function Compile-Workload {
    $script:workloadExe = Join-Path $env:TEMP "$runPrefix-workload.exe"
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /optimize+ /platform:x64 /target:exe "/out:$workloadExe" (Join-Path $PSScriptRoot 'workload.cs')
    if ($LASTEXITCODE -ne 0) { throw 'workload.cs compilation failed.' }
}

try {
    Write-Status "Starting $Mode run."
    Log-Ambient
    if (-not (Get-FanWindow).Current.Name.EndsWith('(main.json)')) { throw 'main.json must be active.' }
    $flushName = New-TestProfile 'flush' (New-FixedDutyProfile @(75, 75, 60, 85))

    $alpha3Path = Join-Path $repoRoot 'alpha\0.1.0-alpha.3\fancontrol-b4-matx.json'
    $alpha4Path = Join-Path $repoRoot 'alpha\0.1.0-alpha.4\fancontrol-b4-matx.json'
    $alpha3 = Get-Content -Raw -Encoding UTF8 -LiteralPath $alpha3Path | ConvertFrom-Json
    $alpha4 = Get-Content -Raw -Encoding UTF8 -LiteralPath $alpha4Path | ConvertFrom-Json
    $alpha4Name = New-TestProfile 'alpha4' $alpha4
    Write-Status "alpha.4 SHA256 $((Get-FileHash -LiteralPath $alpha4Path).Hash)."
    if (($Mode -eq 'Compare' -and 'profileAlpha' -in $Profiles) -or ($Mode -eq 'GamingLog' -and $GamingProfile -eq 'profileAlpha')) {
        $betaPath = Join-Path $repoRoot 'beta\0.1.0-beta.1\fancontrol-b4-matx.json'
        $profileAlphaPath = if (Test-Path -LiteralPath $betaPath) { $betaPath } else { Join-Path $repoRoot 'profile alpha.json' }
        $profileAlphaName = New-TestProfile 'profile alpha' ([IO.File]::ReadAllText($profileAlphaPath))
        Write-Status "profile alpha SHA256 $((Get-FileHash -LiteralPath $profileAlphaPath).Hash) ($profileAlphaPath)."
    }

    if ($Mode -eq 'StartupCheck') {
        Compile-Workload
        Measure-Stage 'baseline-idle' 25 | Out-Null

        # 1) Direct switch to alpha.4 continuous floors (must never drop to 0 RPM)
        $script:hasSwitched = $true
        Select-Profile $alpha4Name
        Wait-ForTelemetry 'alpha4-startup'
        Measure-Stage 'alpha4-startup' 20 | Out-Null

        # 2) Explicit Start% > idle regression reproduction (3s), then immediate recovery to alpha.4
        $cutoff = Get-Content -Raw -Encoding UTF8 -LiteralPath $alpha4Path | ConvertFrom-Json
        foreach ($c in @($cutoff.FanControl.Controls | Where-Object { $_.Enable -and $_.Identifier -ne '/lpc/it8696e/control/4' })) {
            $c.SelectedStart = $c.MinimumPercent + 5
        }
        $cutoffName = New-TestProfile 'start-cutoff' $cutoff
        Select-Profile $cutoffName
        Measure-Stage 'start-cutoff-repro' 9 -AllowZeroCaseFan | Out-Null
        Select-Profile $alpha4Name
        Wait-ForTelemetry 'alpha4-recover-cutoff' -AllowZeroCaseFan
        Measure-Stage 'alpha4-recover-cutoff' 14 -AllowZeroCaseFan | Out-Null
        Assert-Safe (Get-Snapshot 'alpha4-recover-verify')

        # 3) Explicit 0% -> floor restart check on each case fan group
        foreach ($g in @(
            @{Name='rad'; Stop=@(0,32,25,80); Start=@(24,32,25,80)},
            @{Name='top'; Stop=@(35,0,25,80); Start=@(35,24,25,80)},
            @{Name='bottom'; Stop=@(35,32,0,80); Start=@(35,32,18,80)}
        )) {
            $stopN = New-TestProfile "$($g.Name)-stop" (New-FixedDutyProfile $g.Stop)
            $startN = New-TestProfile "$($g.Name)-start" (New-FixedDutyProfile $g.Start)
            Select-Profile $stopN
            Measure-Stage "$($g.Name)-stop" 6 -AllowZeroCaseFan | Out-Null
            Select-Profile $startN
            Measure-Stage "$($g.Name)-start" 12 -AllowZeroCaseFan | Out-Null
            Assert-Safe (Get-Snapshot "$($g.Name)-restart-verify")
        }

        # 4) Burst load test on alpha.4: 3-second heavy CPU spike, 15s post-burst settle
        Select-Profile $alpha4Name
        Wait-ForTelemetry 'alpha4-burst-pre'
        Measure-Stage 'alpha4-burst-pre' 10 | Out-Null
        Invoke-Workload 'alpha4-burst-3s' 'cpu-heavy' 3 16
        Measure-Stage 'alpha4-burst-post' 15 | Out-Null

        # 5) Safe 45-second sustained cpu-heavy probe to measure 9800X3D thermal headroom + 30s cooldown
        Invoke-Workload 'alpha4-cpu-probe45' 'cpu-heavy' 45 16
        Measure-Stage 'alpha4-cpu-probe45-cooldown' 30 | Out-Null
    }
    elseif ($Mode -eq 'Balance') {
        Compile-Workload
        $bottomHeavy = New-TestProfile 'bal-bottom' (New-FixedDutyProfile @(27, 38, 52, 75))
        $topSide = New-TestProfile 'bal-topside' (New-FixedDutyProfile @(38, 48, 34, 75))
        foreach ($arm in @(
            @{Label='balance-bottom-heavy'; Name=$bottomHeavy},
            @{Label='balance-top-side'; Name=$topSide}
        )) {
            Reset-ThermalBaseline $flushName $arm.Name $arm.Label | Out-Null
            Invoke-Workload $arm.Label 'gpu' 140 0
            Measure-Stage "$($arm.Label)-cooldown" 40 | Out-Null
        }
    }
    elseif ($Mode -eq 'GamingLog') {
        $targetName = switch ($GamingProfile) {
            'baseline' { 'main.json' }
            'alpha3' { $script:hasSwitched = $true; New-TestProfile 'gaming-alpha3' $alpha3 }
            'alpha4' { $script:hasSwitched = $true; $alpha4Name }
            'profileAlpha' { $script:hasSwitched = $true; $profileAlphaName }
        }
        if ($targetName -ne 'main.json') { Select-Profile $targetName }
        Wait-ForTelemetry "gaming-$GamingProfile"
        Write-Status "Start your game or GPU benchmark now. Logging $GamingProfile for $GamingSeconds s with live thermal/RPM safety limits."
        Measure-Stage "gaming-$GamingProfile" $GamingSeconds | Out-Null
    }
    else {
        Compile-Workload
        $profileMap = @{
            baseline = @{ Label='baseline'; Name='main.json' }
            alpha3 = @{ Label='alpha3'; Name=(New-TestProfile 'alpha3' $alpha3) }
            alpha4 = @{ Label='alpha4'; Name=$alpha4Name }
        }
        if ($profileAlphaName) { $profileMap.profileAlpha = @{ Label='profile-alpha'; Name=$profileAlphaName } }
        foreach ($name in $Profiles) {
            if (-not $profileMap.ContainsKey($name)) { throw "Unknown comparison profile $name." }
        }
        $selected = @($Profiles | ForEach-Object { $profileMap[$_] })

        # Idle comparison across selected profiles
        foreach ($p in $selected) {
            if ($p.Name -ne 'main.json') { $script:hasSwitched = $true }
            Select-Profile $p.Name
            Wait-ForTelemetry "$($p.Label)-idle"
            $idleSettleSeconds = if ($Quick) { 8 } else { 15 }
            Start-Sleep -Seconds $idleSettleSeconds
            Measure-Stage "$($p.Label)-idle" 30 | Out-Null
        }

        $tests = if ($Quick) {
            @(
                @{Kind='light'; Arg='cpu'; Seconds=38; Threads=3},
                @{Kind='gpu'; Arg='gpu'; Seconds=85; Threads=0},
                @{Kind='cpu'; Arg='cpu-heavy'; Seconds=95; Threads=16},
                @{Kind='combined'; Arg='combined-heavy'; Seconds=95; Threads=14}
            )
        } else { @(
            @{Kind='gpu'; Arg='gpu'; Seconds=150; Threads=0},
            @{Kind='cpu'; Arg='cpu-heavy'; Seconds=120; Threads=16},
            @{Kind='combined'; Arg='combined-heavy'; Seconds=150; Threads=14}
        ) }
        if (-not $Quick -and $Suite -eq 'light') { throw 'The light workload is available with -Quick.' }
        $cooldownSeconds = if ($Quick) { 18 } else { 60 }
        foreach ($t in $tests) {
            if ($Suite -ne 'all' -and $Suite -ne $t.Kind) { continue }
            foreach ($p in $selected) {
                $stage = "$($p.Label)-$($t.Kind)"
                if ($p.Name -ne 'main.json') { $script:hasSwitched = $true }
                Reset-ThermalBaseline $flushName $p.Name $stage | Out-Null
                Invoke-Workload $stage $t.Arg $t.Seconds $t.Threads
                Measure-Stage "$stage-cooldown" $cooldownSeconds | Out-Null
            }
        }
    }
    Write-Status 'Run finished cleanly.'
} catch {
    Write-Status ('STOP ' + $_.Exception.Message)
    throw
} finally {
    if ($activeWorker -and -not $activeWorker.HasExited) {
        Stop-Process -Id $activeWorker.Id -ErrorAction SilentlyContinue
        $activeWorker.WaitForExit(4000) | Out-Null
    }
    if ($workloadExe -and (Test-Path -LiteralPath $workloadExe)) { Remove-Item -LiteralPath $workloadExe -ErrorAction SilentlyContinue }
    if ($hasSwitched) {
        Select-Profile 'main.json'
        if ((Get-FileHash -LiteralPath $existingConfig).Hash -ne $existingHash) {
            Write-Status 'Restoring main.json from backup because active file fingerprint changed.'
            Copy-Item -LiteralPath $backupPath -Destination $existingConfig -Force
            Select-Profile 'main.json'
        }
    }
    if ((Get-FanWindow).Current.Name.EndsWith('(main.json)')) {
        foreach ($path in $temporaryProfiles) { Remove-Item -LiteralPath $path -ErrorAction SilentlyContinue }
        Write-Status 'Confirmed main.json active and removed temporary profiles.'
    }
}
