[CmdletBinding()]
param(
    [ValidateSet('Calibrate', 'Compare')]
    [string]$Mode = 'Calibrate',
    [Parameter(Mandatory)]
    [string]$ResultsPath,
    [switch]$SkipGpu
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
    throw 'The run starts with the existing main.json profile and its current configured folder.'
}
$configDirectory = $cache.CustomConfigFolder
$existingConfig = Join-Path $configDirectory 'main.json'
$existingHash = (Get-FileHash -LiteralPath $existingConfig).Hash
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$baselineText = Get-Content -Raw -Encoding UTF8 -LiteralPath $existingConfig
$runStart = [Diagnostics.Stopwatch]::StartNew()
$runPrefix = 'fc-alpha3-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
$temporaryProfiles = [Collections.Generic.List[string]]::new()
$statusPath = $ResultsPath + '.status'
$hasSwitched = $false
$workloadExe = $null
$activeWorker = $null

function Write-Status([string]$Message) {
    Add-Content -LiteralPath $statusPath -Value ('{0:o} {1}' -f [DateTimeOffset]::Now, $Message) -Encoding UTF8
}

function Get-FanWindow {
    $process = Get-Process FanControl | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
    if (-not $process) { throw 'The Fan Control window is unavailable.' }
    [System.Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle)
}

function Read-TextValues($Window, [string]$ListId, [string]$Pattern, [int]$ExpectedCount) {
    $scope = [System.Windows.Automation.TreeScope]::Descendants
    $id = [System.Windows.Automation.AutomationElement]::AutomationIdProperty
    $kind = [System.Windows.Automation.AutomationElement]::ControlTypeProperty
    $list = $Window.FindFirst($scope, [System.Windows.Automation.PropertyCondition]::new($id, $ListId))
    if (-not $list) { throw "Fan Control does not expose the $ListId list. Keep the Home tab visible." }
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

function Assert-Safe($Sample) {
    $limits = @{cpu_c=90; gpu_edge_c=82; gpu_hotspot_c=95; gpu_vram_c=92; ssd_c=67; dimm1_c=70; dimm3_c=70}
    foreach ($key in $limits.Keys) {
        if ($Sample.$key -lt 1 -or $Sample.$key -ge $limits[$key]) {
            throw "$($Sample.stage): $key read $($Sample.$key). The test stops at $($limits[$key])."
        }
    }
    if ($Sample.pump_rpm -lt 1500) { throw "The pump reported $($Sample.pump_rpm) RPM." }
    if ($Mode -eq 'Compare') {
        foreach ($fan in 'rad_rpm','top_rpm','bottom_rpm') {
            if ($Sample.$fan -lt 150) { throw "$($Sample.stage) recorded $($Sample.$fan) for $fan." }
        }
    }
    if ($Mode -eq 'Calibrate' -and ($Sample.cpu_c -ge 77 -or $Sample.gpu_hotspot_c -ge 83 -or $Sample.ssd_c -ge 62)) {
        throw 'The system is too warm for a low-speed calibration step.'
    }
}

function Measure-Stage([string]$Stage, [double]$Seconds, [switch]$Quiet) {
    if (-not $Quiet) { Write-Status "Measuring $Stage for $Seconds seconds." }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $sample = Get-Snapshot $Stage
        $sample | Export-Csv -LiteralPath $ResultsPath -Encoding UTF8 -NoTypeInformation -Append
        Assert-Safe $sample
        $sample
        Start-Sleep -Milliseconds 850
    } while ($timer.Elapsed.TotalSeconds -lt $Seconds)
}

function Select-Profile([string]$Name) {
    $client = Start-Process -FilePath $fanControlPath -WorkingDirectory $fanControlDirectory -ArgumentList @('-c', $Name) -WindowStyle Hidden -PassThru
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        Start-Sleep -Milliseconds 200
        $title = (Get-FanWindow).Current.Name
        if ($title.EndsWith("($Name)", [StringComparison]::OrdinalIgnoreCase)) {
            Write-Status "Active profile $Name."
            return
        }
    } while ($timer.Elapsed.TotalSeconds -lt 12)
    throw "Fan Control did not show $Name after the profile switch request. Client process $($client.Id)."
}

function Wait-ForTelemetry([string]$Stage) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        try { Assert-Safe (Get-Snapshot $Stage); return }
        catch {
            if ($timer.Elapsed.TotalSeconds -ge 16) { throw }
            Start-Sleep -Milliseconds 500
        }
    } while ($true)
}

function New-TestProfile([string]$Stage, $Profile) {
    $fileName = "$runPrefix-$Stage.json"
    $path = Join-Path $configDirectory $fileName
    if (Test-Path -LiteralPath $path) { throw "Temporary profile already exists at $path." }
    $temporaryProfiles.Add($path)
    [IO.File]::WriteAllText($path, ($Profile | ConvertTo-Json -Depth 42), [Text.UTF8Encoding]::new($false))
    $fileName
}

function Measure-CalibrationStep([string]$Stage, [int[]]$Duty, [int]$Seconds) {
    $profile = $baselineText | ConvertFrom-Json
    $profile.Sensors.DisabledPlugins = @('HWInfo')
    $controls = @($profile.FanControl.Controls | Where-Object Enable)
    $expected = @('/lpc/it8696e/control/0','/lpc/it8696e/control/1','/lpc/it8696e/control/2','/lpc/it8696e/control/4')
    if (($controls.Identifier -join '|') -ne ($expected -join '|')) { throw 'The active fan mapping differs from the calibration plan.' }
    for ($index = 0; $index -lt $controls.Count; $index++) {
        $control = $controls[$index]
        $name = "Calibration duty $index"
        $profile.FanControl.FanCurves += [pscustomobject]@{
            Name=$name; IsHidden=$true; CommandMode=0; Percent=$Duty[$index]
        }
        $control.SelectedFanCurve = [pscustomobject]@{ Name=$name }
        $control.ManualControl = $false
        $control.MinimumPercent = if ($index -eq 3) { 75 } else { 0 }
        $control.SelectedStart = 0
        $control.SelectedStop = 0
        $control.SelectedCommandStepUp = 100
        $control.SelectedCommandStepDown = 100
    }
    if (@($Duty | Where-Object { $_ -eq 0 }).Count -gt 1 -or $Duty[3] -lt 75) {
        throw 'A calibration step may stop one fan group and must keep the pump at 75% or above.'
    }
    $script:hasSwitched = $true
    Select-Profile (New-TestProfile $Stage $profile)
    Wait-ForTelemetry $Stage
    $samples = @(Measure-Stage $Stage $Seconds)
    $last = $samples[-1]
    $actual = @($last.rad_pwm,$last.top_pwm,$last.bottom_pwm,$last.pump_pwm)
    for ($index = 0; $index -lt $Duty.Count; $index++) {
        if ([Math]::Abs($actual[$index] - $Duty[$index]) -gt 1) {
            throw "$Stage commanded $($Duty[$index])% but Fan Control reported $($actual[$index])%."
        }
    }
    $last
}

function Measure-Workload([string]$Stage, [string]$Kind, [int]$Seconds, [int]$Threads) {
    $stdout = $ResultsPath + ".$Stage.out"
    $stderr = $ResultsPath + ".$Stage.err"
    $launch = @{
        FilePath=$workloadExe; ArgumentList=@($Kind,$Seconds,$Threads); PassThru=$true
        WindowStyle='Hidden'; RedirectStandardOutput=$stdout; RedirectStandardError=$stderr
    }
    $script:activeWorker = Start-Process @launch
    Write-Status "Running $Stage for $Seconds seconds, CPU threads $Threads."
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        $sample = Get-Snapshot $Stage
        $sample | Export-Csv -LiteralPath $ResultsPath -Encoding UTF8 -NoTypeInformation -Append
        Assert-Safe $sample
        if ($timer.Elapsed.TotalSeconds -gt ($Seconds + 15)) { throw "$Stage workload exceeded its time limit." }
        Start-Sleep -Milliseconds 650
    } until ($activeWorker.HasExited)
    $activeWorker.WaitForExit()
    $summary = (Get-Content -LiteralPath $stdout) -join ' '
    $workerError = Get-Content -Raw -LiteralPath $stderr
    if (($null -ne $activeWorker.ExitCode -and $activeWorker.ExitCode -ne 0) -or
        $summary -notmatch 'Mode=\w+ CPU threads=\d+ D3D dispatches=\d+ elapsed=' -or $workerError) {
        throw "$Stage workload failed: $workerError"
    }
    Write-Status "Completed $Stage $summary"
    Remove-Item -LiteralPath $stdout,$stderr
    $script:activeWorker = $null
}

function Wait-ForCooldown([string]$Label, $Reference) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $recent = [Collections.Generic.Queue[object]]::new()
    Write-Status "Waiting for $Label starting temperatures."
    while ($timer.Elapsed.TotalSeconds -lt 210) {
        $sample = @(Measure-Stage "$Label-cooldown" 5 -Quiet)[-1]
        $recent.Enqueue($sample)
        if ($recent.Count -gt 3) { $recent.Dequeue() | Out-Null }
        if ($timer.Elapsed.TotalSeconds -lt 42 -or $recent.Count -lt 3) { continue }
        $ready = $sample.cpu_c -lt 68 -and $sample.gpu_hotspot_c -lt 68 -and $sample.ssd_c -lt 60
        foreach ($field in 'cpu_c','gpu_edge_c','gpu_vram_c') {
            $range = $recent | Measure-Object -Property $field -Minimum -Maximum
            if ($range.Maximum - $range.Minimum -gt 2) { $ready = $false }
        }
        if ($Reference) {
            $tolerances = @{cpu_c=2.5; gpu_edge_c=4; gpu_vram_c=5; ssd_c=4}
            foreach ($field in $tolerances.Keys) {
                if ([Math]::Abs($sample.$field - $Reference.$field) -gt $tolerances[$field]) { $ready = $false }
            }
        }
        if ($ready) {
            Write-Status "$Label starts at CPU $($sample.cpu_c) C, edge $($sample.gpu_edge_c) C, VRAM $($sample.gpu_vram_c) C, SSD $($sample.ssd_c) C."
            return $sample
        }
    }
    throw "$Label did not cool back into the starting temperature bands within 210 seconds."
}

try {
    Write-Status "Starting $Mode run."
    if (-not (Get-FanWindow).Current.Name.EndsWith('(main.json)')) { throw 'main.json must be visibly active.' }
    Measure-Stage 'baseline-idle' $(if ($Mode -eq 'Compare') {42} else {10}) | Out-Null
    if ($Mode -eq 'Calibrate') {
        foreach ($point in @(
            @{Name='p30-27-21-75'; Duty=@(30,27,21,75)},
            @{Name='p20-20-15-75'; Duty=@(20,20,15,75)},
            @{Name='p24-24-18-80'; Duty=@(24,24,18,80)},
            @{Name='p28-28-21-85'; Duty=@(28,28,21,85)},
            @{Name='p40-40-35-90'; Duty=@(40,40,35,90)},
            @{Name='p60-60-50-95'; Duty=@(60,60,50,95)},
            @{Name='p80-80-70-100'; Duty=@(80,80,70,100)},
            @{Name='p100-100-100-100'; Duty=@(100,100,100,100)}
        )) { Measure-CalibrationStep $point.Name $point.Duty 6 | Out-Null }

        for ($repeat = 1; $repeat -le 2; $repeat++) {
            Measure-CalibrationStep "rad-stop-$repeat" @(0,32,25,80) 4 | Out-Null
            Measure-CalibrationStep "rad-start-$repeat" @(24,32,25,80) 7 | Out-Null
            Measure-CalibrationStep "top-stop-$repeat" @(35,0,25,80) 4 | Out-Null
            Measure-CalibrationStep "top-start-$repeat" @(35,24,25,80) 7 | Out-Null
            Measure-CalibrationStep "bottom-stop-$repeat" @(35,32,0,80) 4 | Out-Null
            Measure-CalibrationStep "bottom-start-$repeat" @(35,32,18,80) 7 | Out-Null
        }
    } else {
        $candidatePath = Join-Path $repoRoot 'alpha\0.1.0-alpha.3\fancontrol-b4-matx.json'
        $candidate = Get-Content -Raw -Encoding UTF8 -LiteralPath $candidatePath | ConvertFrom-Json
        $candidateName = New-TestProfile 'candidate' $candidate
        Write-Status "Candidate SHA256 $((Get-FileHash -LiteralPath $candidatePath).Hash)."
        $workloadExe = Join-Path $env:TEMP "$runPrefix-workload.exe"
        $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        & $compiler /nologo /optimize+ /platform:x64 /target:exe "/out:$workloadExe" (Join-Path $PSScriptRoot 'workload.cs')
        if ($LASTEXITCODE -ne 0) { throw 'The reproducible workload failed to compile.' }

        foreach ($test in @(
            @{Kind='gpu'; Seconds=130; Threads=0; Order=@('candidate','baseline')},
            @{Kind='cpu'; Seconds=112; Threads=16; Order=@('baseline','candidate')},
            @{Kind='combined'; Seconds=112; Threads=8; Order=@('candidate','baseline')}
        )) {
            if ($SkipGpu -and $test.Kind -eq 'gpu') { continue }
            $reference = $null
            foreach ($profileType in $test.Order) {
                $label = "$profileType-$($test.Kind)"
                if ($profileType -eq 'candidate') {
                    $hasSwitched = $true
                    Select-Profile $candidateName
                } elseif (-not (Get-FanWindow).Current.Name.EndsWith('(main.json)')) {
                    Select-Profile 'main.json'
                }
                Wait-ForTelemetry $label
                $startReading = Wait-ForCooldown $label $reference
                if (-not $reference) { $reference = $startReading }
                Measure-Workload $label $test.Kind $test.Seconds $test.Threads
            }
        }
    }
    Write-Status 'Measurements finished.'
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
            Write-Status 'The original file fingerprint changed while Fan Control was running. Review its saved settings.'
        }
    }
    if ((Get-FanWindow).Current.Name.EndsWith('(main.json)')) {
        foreach ($path in $temporaryProfiles) { Remove-Item -LiteralPath $path -ErrorAction SilentlyContinue }
        Write-Status 'Confirmed main.json active and removed temporary profiles.'
    }
}
