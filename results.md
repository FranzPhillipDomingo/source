{
  "title": "Fan Control Benchmark Results",
  "suite": {
    "id": "full",
    "label": "Full diagnostic suite"
  },
  "speed": "1x",
  "wallTimeMs": 257744,
  "reusedMatchingBenchmark": false,
  "simulatedSeconds": 365,
  "workloadSwitchWindowSeconds": 15,
  "inputs": {
    "profileId": "stable",
    "ambientC": 35,
    "cpuWatts": 76,
    "gpuWatts": 235,
    "gpuZeroRpm": true,
    "uncertainties": {
      "hoseObstruction": 1,
      "filterDrag": 1,
      "gpuRecirculation": 1,
      "meshPorosity": 1,
      "dustBuildup": 0
    },
    "faults": {
      "loseCpuSensor": false,
      "loseGpuSensor": false,
      "loseGpuHotspotOnly": false,
      "loseSsdSensor": false,
      "loseDimmSensor": false,
      "stallTopFans": false,
      "stallBottomFans": false,
      "stallRadiatorFans": false,
      "stallPump": false,
      "burstActive": false
    }
  },
  "thermalTargetsC": {
    "CPU": 90,
    "GPU hotspot": 97,
    "GPU edge": 83,
    "GPU memory": 92,
    "SSD": 65,
    "DIMM A2": 71,
    "DIMM B2": 71
  },
  "scoreWeights": {
    "thermal": 0.4,
    "acousticPower": 0.24,
    "airflowDust": 0.2,
    "stability": 0.16
  },
  "winningProfiles": [
    "Stable"
  ],
  "profiles": [
    {
      "profileId": "stable",
      "profile": "Stable",
      "scoredResults": {
        "rank": 1,
        "grade": "F",
        "averageScore": 50.73961440003352,
        "subScores": {
          "thermal": 58.2588713390415,
          "acousticPower": 42.548528654707184,
          "airflowDust": 96.46742896905577,
          "stability": 98.93470397369289,
          "faultResilience": 52.654151437951874,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 91.04911414230813,
        "thermalViolationDegSec": 366.3841243657816,
        "lowMarginSec": 12,
        "efficiency": 13.98503289714423,
        "noiseMeanDba": 39.15518693963389,
        "noisePeakDba": 43.676969310300024,
        "dustIngressMg": 0.3123050993140573,
        "unfilteredIntakeCfmMean": 20.321843536969897,
        "stagnantHotPctMean": 0.08898675397105436,
        "recirculationMeanC": 1.8762730565680925,
        "backflowCfmMean": 0.06052361660268452,
        "rpmReversals": 0,
        "rpmJitterPerMin": 0.10177153539666225,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 97.5477935709429,
          "hotspot": 89.09612839275523,
          "edge": 74.29026629360978,
          "vram": 76.03929816102979,
          "ssd": 50.91984887964149,
          "dimm": 46.60912892606125,
          "coolant": 45.28560878535584
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.0 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.9 °C left on CPU)."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 91.3553330079485,
            "subScores": {
              "thermal": 95.16754923851082,
              "acousticPower": 73.13035630730369,
              "airflowDust": 98.6851389939564,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 220.97288904641758,
            "coolingJ": 98.81859590773266,
            "noiseMeanDba": 27.665602948933174,
            "noisePeakDba": 27.931930770217882,
            "dustIngressMg": 0.005578240621124171,
            "unfilteredIntakeCfmMean": 9.244265190575927,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.09154481435747874,
            "backflowCfmMean": 0.00028310177870849326,
            "bypassPctMean": 13.994604868533582,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.07760945242577,
            "hotspotSwitchPeakC": 37.91566137472131,
            "cpuSwitchEndC": 44.07760945242577,
            "hotspotSwitchEndC": 37.91566137472131,
            "cpuPeakC": 44.07760945242577,
            "hotspotPeakC": 37.91566137472131,
            "edgePeakC": 37.00681448227903,
            "vramPeakC": 36.760889903357935,
            "ssdPeakC": 37.931448548556865,
            "dimmPeakC": 37.689498988301274,
            "coolantPeakC": 35.933638923217075,
            "cpuTailC": 43.37860064749204,
            "hotspotTailC": 37.412623237463954,
            "coolantTailC": 35.5947196180486,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 85.53703094162238,
            "subScores": {
              "thermal": 83.55055976112546,
              "acousticPower": 70.82683215289994,
              "airflowDust": 97.4192815946501,
              "stability": 97.71569375966367
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 976.9665523541499,
            "coolingJ": 153.45848229610257,
            "noiseMeanDba": 28.343529453537176,
            "noisePeakDba": 29.449553622034855,
            "dustIngressMg": 0.008884208887402996,
            "unfilteredIntakeCfmMean": 12.306445585796862,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2727997232313053,
            "backflowCfmMean": 0.0013084661981369726,
            "bypassPctMean": 13.968124714270676,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 121.82966615127134,
            "cpuStartC": 44.07760945242577,
            "hotspotStartC": 37.91566137472131,
            "cpuSwitchPeakC": 66.50289562673815,
            "hotspotSwitchPeakC": 43.299177975724035,
            "cpuSwitchEndC": 66.50289562673815,
            "hotspotSwitchEndC": 43.299177975724035,
            "cpuPeakC": 66.50289562673815,
            "hotspotPeakC": 44.15832093371507,
            "edgePeakC": 41.78679771913842,
            "vramPeakC": 41.4334176800721,
            "ssdPeakC": 41.386539754379044,
            "dimmPeakC": 40.59395375103715,
            "coolantPeakC": 38.884767698360704,
            "cpuTailC": 60.94702909239707,
            "hotspotTailC": 43.29601223280219,
            "coolantTailC": 38.25579973224754,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.36384592550952,
            "subScores": {
              "thermal": 72.31354914960012,
              "acousticPower": 49.53973233667096,
              "airflowDust": 97.74445252434228,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6675.3140026718,
            "coolingJ": 462.3024199915692,
            "noiseMeanDba": 36.022191356291714,
            "noisePeakDba": 37.98964158565253,
            "dustIngressMg": 0.021171163698832533,
            "unfilteredIntakeCfmMean": 14.25670754749888,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.11574828822954024,
            "recirculationMeanC": 2.114936294954832,
            "backflowCfmMean": 0.02640138291200328,
            "bypassPctMean": 12.458419935393799,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 58.8210742127878,
            "hotspotStartC": 44.15832093371507,
            "cpuSwitchPeakC": 68.33796879666257,
            "hotspotSwitchPeakC": 75.04796125595493,
            "cpuSwitchEndC": 68.33796879666257,
            "hotspotSwitchEndC": 75.04796125595493,
            "cpuPeakC": 68.38881695221667,
            "hotspotPeakC": 82.66786631296813,
            "edgePeakC": 69.4172186310989,
            "vramPeakC": 69.75454740124417,
            "ssdPeakC": 44.63121512659362,
            "dimmPeakC": 42.81664702573654,
            "coolantPeakC": 39.546347215945865,
            "cpuTailC": 68.36954410778993,
            "hotspotTailC": 80.98007323688482,
            "coolantTailC": 39.428081809874215,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 67.842062089771,
            "subScores": {
              "thermal": 64.3921222347938,
              "acousticPower": 34.388481905705625,
              "airflowDust": 95.05826839224046,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11864.337991263486,
            "coolingJ": 640.9898264302954,
            "noiseMeanDba": 40.081882898610424,
            "noisePeakDba": 40.44538805040993,
            "dustIngressMg": 0.027377797617034315,
            "unfilteredIntakeCfmMean": 19.968400925678644,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.14577219867405727,
            "recirculationMeanC": 3.156360699922463,
            "backflowCfmMean": 0.09496887388393228,
            "bypassPctMean": 11.020684028577701,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.34057507942634,
            "hotspotStartC": 82.66786631296813,
            "cpuSwitchPeakC": 68.34057507942634,
            "hotspotSwitchPeakC": 88.3595397573758,
            "cpuSwitchEndC": 66.67548639139821,
            "hotspotSwitchEndC": 88.3595397573758,
            "cpuPeakC": 68.34057507942634,
            "hotspotPeakC": 88.48651598210837,
            "edgePeakC": 72.80320051685042,
            "vramPeakC": 74.69545380977887,
            "ssdPeakC": 46.35040729197554,
            "dimmPeakC": 43.7423946939901,
            "coolantPeakC": 39.395425169360074,
            "cpuTailC": 66.61523488102809,
            "hotspotTailC": 88.46691438027449,
            "coolantTailC": 39.19968597565335,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 27.995690941226922,
              "acousticPower": 26.49758753795721,
              "airflowDust": 94.93812391599339,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 27.51482870536736,
            "thermalViolationDegSec": 86.41162207474297,
            "lowMarginSec": 3,
            "heatJ": 15104.91028923592,
            "coolingJ": 960.7805007058565,
            "noiseMeanDba": 41.6792140379301,
            "noisePeakDba": 41.821852280693165,
            "dustIngressMg": 0.03686700336461221,
            "unfilteredIntakeCfmMean": 24.08360327751143,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.17311782880742765,
            "recirculationMeanC": 3.215616746440364,
            "backflowCfmMean": 0.08216858631469447,
            "bypassPctMean": 11.045366113240604,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.10668690797215298,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.59988442236059,
            "hotspotStartC": 88.48651598210837,
            "cpuSwitchPeakC": 92.8224362029112,
            "hotspotSwitchPeakC": 88.48651598210837,
            "cpuSwitchEndC": 92.8224362029112,
            "hotspotSwitchEndC": 86.98257182507105,
            "cpuPeakC": 94.08465262363238,
            "hotspotPeakC": 88.48651598210837,
            "edgePeakC": 72.80301859878324,
            "vramPeakC": 74.69545380977887,
            "ssdPeakC": 47.53218302042491,
            "dimmPeakC": 44.22209180168857,
            "coolantPeakC": 41.627463827634465,
            "cpuTailC": 93.938495393962,
            "hotspotTailC": 87.29305060845007,
            "coolantTailC": 41.51850223676889,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 77.78966729064814,
            "subScores": {
              "thermal": 77.04477943666885,
              "acousticPower": 57.34403174198044,
              "airflowDust": 93.58169886701889,
              "stability": 93.12174654296149
            }
          },
          "telemetry": {
            "overTargetSec": 0.2975251089684041,
            "thermalViolationDegSec": 0.6011405263736557,
            "lowMarginSec": 0.25,
            "heatJ": 5374.652842067581,
            "coolingJ": 323.51691545756927,
            "noiseMeanDba": 35.030377042888034,
            "noisePeakDba": 41.7007357296496,
            "dustIngressMg": 0.018064306327633662,
            "unfilteredIntakeCfmMean": 20.211748881095318,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.14101728073035538,
            "recirculationMeanC": 1.788853640419272,
            "backflowCfmMean": 0.14422147054739007,
            "bypassPctMean": 12.829118055078494,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.08465262363238,
            "hotspotStartC": 87.27992216497319,
            "cpuSwitchPeakC": 94.08465262363238,
            "hotspotSwitchPeakC": 87.27992216497319,
            "cpuSwitchEndC": 48.16782176575084,
            "hotspotSwitchEndC": 55.46763259021527,
            "cpuPeakC": 94.08465262363238,
            "hotspotPeakC": 87.27992216497319,
            "edgePeakC": 72.45759223879304,
            "vramPeakC": 74.27449738883222,
            "ssdPeakC": 48.72164133300411,
            "dimmPeakC": 45.09596381403747,
            "coolantPeakC": 41.627463827634465,
            "cpuTailC": 47.588513302407456,
            "hotspotTailC": 52.642503841153896,
            "coolantTailC": 38.95319519464752,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.6 °C combined above safe targets. Smallest margin -0.6 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.6 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 30.169654220843963,
              "acousticPower": 37.30202482653095,
              "airflowDust": 99.43016340076905,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 22.20305832549036,
            "thermalViolationDegSec": 93.7672956458603,
            "lowMarginSec": 2.25,
            "heatJ": 5514.661461711169,
            "coolingJ": 642.7466524919764,
            "noiseMeanDba": 39.46793120977781,
            "noisePeakDba": 40.04113905550575,
            "dustIngressMg": 0.026499183186120677,
            "unfilteredIntakeCfmMean": 19.884338839622025,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.751479536009388,
            "backflowCfmMean": 0.006764290540537391,
            "bypassPctMean": 14.115177692936959,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 47.28650861054809,
            "hotspotStartC": 50.310184268988934,
            "cpuSwitchPeakC": 94.08463375224622,
            "hotspotSwitchPeakC": 50.310184268988934,
            "cpuSwitchEndC": 94.08463375224622,
            "hotspotSwitchEndC": 46.10698278491754,
            "cpuPeakC": 95.50648412494199,
            "hotspotPeakC": 50.310184268988934,
            "edgePeakC": 48.62407034596677,
            "vramPeakC": 50.59856018851708,
            "ssdPeakC": 49.369620686308735,
            "dimmPeakC": 45.299781365418475,
            "coolantPeakC": 41.580742983593524,
            "cpuTailC": 95.23784312865227,
            "hotspotTailC": 44.814006486539206,
            "coolantTailC": 41.38799154062217,
            "issues": [
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 76.41951126278266,
            "subScores": {
              "thermal": 72.25968567472968,
              "acousticPower": 52.21835897960362,
              "airflowDust": 96.79106418643619,
              "stability": 99.6776086489358
            }
          },
          "telemetry": {
            "overTargetSec": 0.41665682471682863,
            "thermalViolationDegSec": 1.1247548813334858,
            "lowMarginSec": 0.5,
            "heatJ": 6700.431240737963,
            "coolingJ": 425.10281329938186,
            "noiseMeanDba": 35.459061115093895,
            "noisePeakDba": 40.06128669633668,
            "dustIngressMg": 0.022439541407410002,
            "unfilteredIntakeCfmMean": 18.672785510707833,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.1189182335253415,
            "recirculationMeanC": 2.001664327072244,
            "backflowCfmMean": 0.11384150568719795,
            "bypassPctMean": 12.897857709855229,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.9151397682371674,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.50648412494199,
            "hotspotStartC": 44.32053502437756,
            "cpuSwitchPeakC": 95.50648412494199,
            "hotspotSwitchPeakC": 73.0024895057644,
            "cpuSwitchEndC": 50.577861432086664,
            "hotspotSwitchEndC": 73.0024895057644,
            "cpuPeakC": 95.50648412494199,
            "hotspotPeakC": 79.91902403003324,
            "edgePeakC": 67.82155685092987,
            "vramPeakC": 68.08080138715509,
            "ssdPeakC": 49.90401544693579,
            "dimmPeakC": 45.2796781103917,
            "coolantPeakC": 41.58339439603798,
            "cpuTailC": 49.35252612434106,
            "hotspotTailC": 78.28686137503676,
            "coolantTailC": 38.43096175881071,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "2.1 °C combined above safe targets. Smallest margin -2.1 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.0 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 80.49846188286337,
            "subScores": {
              "thermal": 77.9723107825996,
              "acousticPower": 64.50736209485503,
              "airflowDust": 95.59960724878965,
              "stability": 91.92405760812746
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3561.544609760373,
            "coolingJ": 194.7618654601438,
            "noiseMeanDba": 30.894950181945823,
            "noisePeakDba": 35.01359103855475,
            "dustIngressMg": 0.011473229539371408,
            "unfilteredIntakeCfmMean": 15.489512218126455,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.2031029235952614,
            "recirculationMeanC": 1.8376250805183911,
            "backflowCfmMean": 0.04835180071088149,
            "bypassPctMean": 12.847633519395114,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.061757220030242276,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.958801324103476,
            "hotspotStartC": 79.91902403003324,
            "cpuSwitchPeakC": 48.958801324103476,
            "hotspotSwitchPeakC": 79.91902403003324,
            "cpuSwitchEndC": 46.07085931730585,
            "hotspotSwitchEndC": 53.93393104752965,
            "cpuPeakC": 48.958801324103476,
            "hotspotPeakC": 79.91902403003324,
            "edgePeakC": 67.82155685092987,
            "vramPeakC": 68.08080138715509,
            "ssdPeakC": 50.41253465963458,
            "dimmPeakC": 45.63430419742704,
            "coolantPeakC": 38.08630706591183,
            "cpuTailC": 46.0866603515867,
            "hotspotTailC": 53.973269324302834,
            "coolantTailC": 37.66685861963121,
            "issues": []
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 37.28028175304734,
              "acousticPower": 33.121109035867185,
              "airflowDust": 99.97203011227546,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.21063301787729,
            "thermalViolationDegSec": 55.88344737521107,
            "lowMarginSec": 2.75,
            "heatJ": 4528.296554288574,
            "coolingJ": 582.9738067681822,
            "noiseMeanDba": 40.02220429498149,
            "noisePeakDba": 40.04606661684812,
            "dustIngressMg": 0.02334682090211252,
            "unfilteredIntakeCfmMean": 20.73309116416961,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.8734082482550044,
            "backflowCfmMean": 0.005593977544916353,
            "bypassPctMean": 13.815486505989359,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.06430799154541,
            "hotspotStartC": 51.37953549761157,
            "cpuSwitchPeakC": 93.38382532972864,
            "hotspotSwitchPeakC": 51.37953549761157,
            "cpuSwitchEndC": 93.38382532972864,
            "hotspotSwitchEndC": 46.59597431981713,
            "cpuPeakC": 94.94393011541196,
            "hotspotPeakC": 51.37953549761157,
            "edgePeakC": 49.627307557328464,
            "vramPeakC": 51.778146880191656,
            "ssdPeakC": 50.46299310360262,
            "dimmPeakC": 45.63743613434023,
            "coolantPeakC": 41.16434086571654,
            "cpuTailC": 94.33015584282795,
            "hotspotTailC": 45.74478653002472,
            "coolantTailC": 40.75021739279227,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.8 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 69.69909499578438,
            "subScores": {
              "thermal": 68.91688723099566,
              "acousticPower": 32.50556928097362,
              "airflowDust": 99.80263725532788,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0.6778037647328171,
            "thermalViolationDegSec": 1.6168925593975934,
            "lowMarginSec": 0.75,
            "heatJ": 7039.980687928302,
            "coolingJ": 598.8524819604941,
            "noiseMeanDba": 40.142936164186615,
            "noisePeakDba": 40.91191792967646,
            "dustIngressMg": 0.029510930148028292,
            "unfilteredIntakeCfmMean": 28.25354693455749,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.017824149548962075,
            "recirculationMeanC": 0.937702171625781,
            "backflowCfmMean": 0.010689169527569023,
            "bypassPctMean": 13.521828891352905,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.94393011541196,
            "hotspotStartC": 45.09221225500476,
            "cpuSwitchPeakC": 94.94393011541196,
            "hotspotSwitchPeakC": 74.17707191500448,
            "cpuSwitchEndC": 69.21836865623659,
            "hotspotSwitchEndC": 74.17707191500448,
            "cpuPeakC": 94.94393011541196,
            "hotspotPeakC": 78.3643647277071,
            "edgePeakC": 65.16400628450131,
            "vramPeakC": 65.41105522968383,
            "ssdPeakC": 50.239474855418685,
            "dimmPeakC": 45.07051870712513,
            "coolantPeakC": 41.19025990483888,
            "cpuTailC": 68.78263492964096,
            "hotspotTailC": 76.56062520179694,
            "coolantTailC": 39.65561019706125,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "3.0 °C combined above safe targets. Smallest margin -3.0 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.9 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.5 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 69.69046392881758,
            "subScores": {
              "thermal": 66.13420568771694,
              "acousticPower": 34.20062369961808,
              "airflowDust": 98.90836672465625,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9791.19501769932,
            "coolingJ": 551.946674765785,
            "noiseMeanDba": 39.92145975855722,
            "noisePeakDba": 40.184790730164664,
            "dustIngressMg": 0.028014620866898713,
            "unfilteredIntakeCfmMean": 28.213066922543458,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.028366481904140844,
            "recirculationMeanC": 1.774323840465921,
            "backflowCfmMean": 0.057902161260657434,
            "bypassPctMean": 12.792739066149739,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.54670082741035,
            "hotspotStartC": 78.3643647277071,
            "cpuSwitchPeakC": 68.54670082741035,
            "hotspotSwitchPeakC": 85.32720195274375,
            "cpuSwitchEndC": 66.77989387418819,
            "hotspotSwitchEndC": 85.32720195274375,
            "cpuPeakC": 68.54670082741035,
            "hotspotPeakC": 86.23523000754618,
            "edgePeakC": 70.63301738005192,
            "vramPeakC": 72.24820006833161,
            "ssdPeakC": 49.926536833079666,
            "dimmPeakC": 44.828896073060804,
            "coolantPeakC": 39.53076329378637,
            "cpuTailC": 66.75507158012412,
            "hotspotTailC": 85.86445116667123,
            "coolantTailC": 39.33852930449919,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 71.22704682720556,
            "subScores": {
              "thermal": 65.81621242186775,
              "acousticPower": 41.19252268061997,
              "airflowDust": 95.07178207554826,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8487.275395101153,
            "coolingJ": 450.04922690854403,
            "noiseMeanDba": 38.10643056648416,
            "noisePeakDba": 38.89263182783576,
            "dustIngressMg": 0.02112499555156384,
            "unfilteredIntakeCfmMean": 18.217511611981028,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.13264862514944015,
            "recirculationMeanC": 3.1225151278716528,
            "backflowCfmMean": 0.10716167136614375,
            "bypassPctMean": 11.863679960765637,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.17887310345182542,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.73962309963186,
            "hotspotStartC": 86.23523000754618,
            "cpuSwitchPeakC": 68.33783496956276,
            "hotspotSwitchPeakC": 86.23523000754618,
            "cpuSwitchEndC": 68.33783496956276,
            "hotspotSwitchEndC": 84.57715449287596,
            "cpuPeakC": 68.34626548906846,
            "hotspotPeakC": 86.23523000754618,
            "edgePeakC": 71.36428958282711,
            "vramPeakC": 72.90928821440828,
            "ssdPeakC": 49.80425051075867,
            "dimmPeakC": 44.8939921197716,
            "coolantPeakC": 39.43636700224849,
            "cpuTailC": 68.34246297396102,
            "hotspotTailC": 84.82287205600241,
            "coolantTailC": 39.41445392590935,
            "issues": []
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 19.09362348995342,
              "acousticPower": 21.220127104771553,
              "airflowDust": 89.76636812943813,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 23.72860839515507,
            "thermalViolationDegSec": 126.97897130286253,
            "lowMarginSec": 2.5,
            "heatJ": 11701.838650463913,
            "coolingJ": 888.4690428361899,
            "noiseMeanDba": 43.35471617805423,
            "noisePeakDba": 43.676969310300024,
            "dustIngressMg": 0.031953057195911974,
            "unfilteredIntakeCfmMean": 26.859083992670474,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.09831358910263384,
            "recirculationMeanC": 2.518603659229211,
            "backflowCfmMean": 0.0939758275742502,
            "bypassPctMean": 11.674315415842115,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.008380120224695597,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.33547293240318,
            "hotspotStartC": 84.98277303049287,
            "cpuSwitchPeakC": 95.17114143674712,
            "hotspotSwitchPeakC": 89.05318001923258,
            "cpuSwitchEndC": 95.17114143674712,
            "hotspotSwitchEndC": 89.05318001923258,
            "cpuPeakC": 97.5477935709429,
            "hotspotPeakC": 89.09612839275523,
            "edgePeakC": 74.29026629360978,
            "vramPeakC": 76.03929816102979,
            "ssdPeakC": 50.91984887964149,
            "dimmPeakC": 46.60912892606125,
            "coolantPeakC": 45.28560878535584,
            "cpuTailC": 97.00957931980433,
            "hotspotTailC": 89.05952797593292,
            "coolantTailC": 44.86383566969539,
            "issues": [
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "stableLite",
      "profile": "Stable Lite",
      "scoredResults": {
        "rank": 2,
        "grade": "F",
        "averageScore": 50.752814182669454,
        "subScores": {
          "thermal": 58.25676163631104,
          "acousticPower": 42.62002430532755,
          "airflowDust": 96.47291432124338,
          "stability": 98.93074423637997,
          "faultResilience": 52.677220695600575,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 91.05254049696097,
        "thermalViolationDegSec": 366.4653377930105,
        "lowMarginSec": 12,
        "efficiency": 14.016220902085772,
        "noiseMeanDba": 39.12775932181842,
        "noisePeakDba": 43.67894534504422,
        "dustIngressMg": 0.3115040532897203,
        "unfilteredIntakeCfmMean": 20.19995496643244,
        "stagnantHotPctMean": 0.08953017316462031,
        "recirculationMeanC": 1.8788357873166819,
        "backflowCfmMean": 0.06192683779829793,
        "rpmReversals": 0,
        "rpmJitterPerMin": 0.10179827587416282,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 97.54812022354781,
          "hotspot": 89.09909074939367,
          "edge": 74.29179546306078,
          "vram": 76.04538810204927,
          "ssd": 50.91251014543971,
          "dimm": 46.61017600688441,
          "coolant": 45.285722430366775
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.3 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.9 °C left on CPU)."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 91.3553330079485,
            "subScores": {
              "thermal": 95.16754923851082,
              "acousticPower": 73.13035630730369,
              "airflowDust": 98.6851389939564,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 220.97288904641758,
            "coolingJ": 98.81859590773266,
            "noiseMeanDba": 27.665602948933174,
            "noisePeakDba": 27.931930770217882,
            "dustIngressMg": 0.005578240621124171,
            "unfilteredIntakeCfmMean": 9.244265190575927,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.09154481435747874,
            "backflowCfmMean": 0.00028310177870849326,
            "bypassPctMean": 13.994604868533582,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.07760945242577,
            "hotspotSwitchPeakC": 37.91566137472131,
            "cpuSwitchEndC": 44.07760945242577,
            "hotspotSwitchEndC": 37.91566137472131,
            "cpuPeakC": 44.07760945242577,
            "hotspotPeakC": 37.91566137472131,
            "edgePeakC": 37.00681448227903,
            "vramPeakC": 36.760889903357935,
            "ssdPeakC": 37.931448548556865,
            "dimmPeakC": 37.689498988301274,
            "coolantPeakC": 35.933638923217075,
            "cpuTailC": 43.37860064749204,
            "hotspotTailC": 37.412623237463954,
            "coolantTailC": 35.5947196180486,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 85.53703094162238,
            "subScores": {
              "thermal": 83.55055976112546,
              "acousticPower": 70.82683215289994,
              "airflowDust": 97.4192815946501,
              "stability": 97.71569375966367
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 976.9665523541499,
            "coolingJ": 153.45848229610257,
            "noiseMeanDba": 28.343529453537176,
            "noisePeakDba": 29.449553622034855,
            "dustIngressMg": 0.008884208887402996,
            "unfilteredIntakeCfmMean": 12.306445585796862,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2727997232313053,
            "backflowCfmMean": 0.0013084661981369726,
            "bypassPctMean": 13.968124714270676,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 121.82966615127134,
            "cpuStartC": 44.07760945242577,
            "hotspotStartC": 37.91566137472131,
            "cpuSwitchPeakC": 66.50289562673815,
            "hotspotSwitchPeakC": 43.299177975724035,
            "cpuSwitchEndC": 66.50289562673815,
            "hotspotSwitchEndC": 43.299177975724035,
            "cpuPeakC": 66.50289562673815,
            "hotspotPeakC": 44.15832093371507,
            "edgePeakC": 41.78679771913842,
            "vramPeakC": 41.4334176800721,
            "ssdPeakC": 41.386539754379044,
            "dimmPeakC": 40.59395375103715,
            "coolantPeakC": 38.884767698360704,
            "cpuTailC": 60.94702909239707,
            "hotspotTailC": 43.29601223280219,
            "coolantTailC": 38.25579973224754,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.36384592550952,
            "subScores": {
              "thermal": 72.31354914960012,
              "acousticPower": 49.53973233667096,
              "airflowDust": 97.74445252434228,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6675.3140026718,
            "coolingJ": 462.3024199915692,
            "noiseMeanDba": 36.022191356291714,
            "noisePeakDba": 37.98964158565253,
            "dustIngressMg": 0.021171163698832533,
            "unfilteredIntakeCfmMean": 14.25670754749888,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.11574828822954024,
            "recirculationMeanC": 2.114936294954832,
            "backflowCfmMean": 0.02640138291200328,
            "bypassPctMean": 12.458419935393799,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 58.8210742127878,
            "hotspotStartC": 44.15832093371507,
            "cpuSwitchPeakC": 68.33796879666257,
            "hotspotSwitchPeakC": 75.04796125595493,
            "cpuSwitchEndC": 68.33796879666257,
            "hotspotSwitchEndC": 75.04796125595493,
            "cpuPeakC": 68.38881695221667,
            "hotspotPeakC": 82.66786631296813,
            "edgePeakC": 69.4172186310989,
            "vramPeakC": 69.75454740124417,
            "ssdPeakC": 44.63121512659362,
            "dimmPeakC": 42.81664702573654,
            "coolantPeakC": 39.546347215945865,
            "cpuTailC": 68.36954410778993,
            "hotspotTailC": 80.98007323688482,
            "coolantTailC": 39.428081809874215,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 67.842062089771,
            "subScores": {
              "thermal": 64.3921222347938,
              "acousticPower": 34.388481905705625,
              "airflowDust": 95.05826839224046,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11864.337991263486,
            "coolingJ": 640.9898264302954,
            "noiseMeanDba": 40.081882898610424,
            "noisePeakDba": 40.44538805040993,
            "dustIngressMg": 0.027377797617034315,
            "unfilteredIntakeCfmMean": 19.968400925678644,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.14577219867405727,
            "recirculationMeanC": 3.156360699922463,
            "backflowCfmMean": 0.09496887388393228,
            "bypassPctMean": 11.020684028577701,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.34057507942634,
            "hotspotStartC": 82.66786631296813,
            "cpuSwitchPeakC": 68.34057507942634,
            "hotspotSwitchPeakC": 88.3595397573758,
            "cpuSwitchEndC": 66.67548639139821,
            "hotspotSwitchEndC": 88.3595397573758,
            "cpuPeakC": 68.34057507942634,
            "hotspotPeakC": 88.48651598210837,
            "edgePeakC": 72.80320051685042,
            "vramPeakC": 74.69545380977887,
            "ssdPeakC": 46.35040729197554,
            "dimmPeakC": 43.7423946939901,
            "coolantPeakC": 39.395425169360074,
            "cpuTailC": 66.61523488102809,
            "hotspotTailC": 88.46691438027449,
            "coolantTailC": 39.19968597565335,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 27.985389342201866,
              "acousticPower": 26.682981929714902,
              "airflowDust": 94.9244758875746,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 27.5185204131592,
            "thermalViolationDegSec": 86.47201417701505,
            "lowMarginSec": 3,
            "heatJ": 15104.695342781759,
            "coolingJ": 956.517819628087,
            "noiseMeanDba": 41.63666007415919,
            "noisePeakDba": 41.79885848991682,
            "dustIngressMg": 0.03666782780396835,
            "unfilteredIntakeCfmMean": 23.753370452895908,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.17385532628440994,
            "recirculationMeanC": 3.2161854453135286,
            "backflowCfmMean": 0.08444021913947537,
            "bypassPctMean": 11.047030923662687,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.10637483142075657,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.59988442236059,
            "hotspotStartC": 88.48651598210837,
            "cpuSwitchPeakC": 92.82556225007721,
            "hotspotSwitchPeakC": 88.48651598210837,
            "cpuSwitchEndC": 92.82556225007721,
            "hotspotSwitchEndC": 86.9837721781468,
            "cpuPeakC": 94.08539645888737,
            "hotspotPeakC": 88.48651598210837,
            "edgePeakC": 72.80301859878324,
            "vramPeakC": 74.69545380977887,
            "ssdPeakC": 47.52759069973593,
            "dimmPeakC": 44.22363904303156,
            "coolantPeakC": 41.62803872897403,
            "cpuTailC": 93.93958370932037,
            "hotspotTailC": 87.29266075385559,
            "coolantTailC": 41.51934781189397,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 77.78981187282919,
            "subScores": {
              "thermal": 77.03349115645263,
              "acousticPower": 57.366248940483146,
              "airflowDust": 93.60754252206885,
              "stability": 93.07780214064482
            }
          },
          "telemetry": {
            "overTargetSec": 0.2975819135137035,
            "thermalViolationDegSec": 0.6013594407504333,
            "lowMarginSec": 0.25,
            "heatJ": 5370.1764147383865,
            "coolingJ": 323.12458702971475,
            "noiseMeanDba": 35.020618098360345,
            "noisePeakDba": 41.70075367459178,
            "dustIngressMg": 0.01799914177464688,
            "unfilteredIntakeCfmMean": 20.12014907067317,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.14607107923051846,
            "recirculationMeanC": 1.8093361207612886,
            "backflowCfmMean": 0.15139686848422224,
            "bypassPctMean": 12.818664957769732,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.08539645888737,
            "hotspotStartC": 87.2801344885606,
            "cpuSwitchPeakC": 94.08539645888737,
            "hotspotSwitchPeakC": 87.2801344885606,
            "cpuSwitchEndC": 48.16790141091047,
            "hotspotSwitchEndC": 55.529343450644035,
            "cpuPeakC": 94.08539645888737,
            "hotspotPeakC": 87.2801344885606,
            "edgePeakC": 72.45796422805176,
            "vramPeakC": 74.27447925153967,
            "ssdPeakC": 48.72033558174087,
            "dimmPeakC": 45.09967576566356,
            "coolantPeakC": 41.62803872897403,
            "cpuTailC": 47.587980236059025,
            "hotspotTailC": 52.69133095483909,
            "coolantTailC": 38.95231269880413,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.6 °C combined above safe targets. Smallest margin -0.6 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.6 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 30.167091530607472,
              "acousticPower": 37.452230645719574,
              "airflowDust": 99.44171799941927,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 22.202471033399043,
            "thermalViolationDegSec": 93.77610750933844,
            "lowMarginSec": 2.25,
            "heatJ": 5519.0992222257055,
            "coolingJ": 640.4586640307896,
            "noiseMeanDba": 39.42422611175079,
            "noisePeakDba": 39.998100548028795,
            "dustIngressMg": 0.026406015063372756,
            "unfilteredIntakeCfmMean": 19.701094641216397,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.7537212333111705,
            "backflowCfmMean": 0.006734258537572535,
            "bypassPctMean": 14.103513717105816,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 47.285453780715386,
            "hotspotStartC": 50.34842265912796,
            "cpuSwitchPeakC": 94.08520934932244,
            "hotspotSwitchPeakC": 50.34842265912796,
            "cpuSwitchEndC": 94.08520934932244,
            "hotspotSwitchEndC": 46.11311113109833,
            "cpuPeakC": 95.50672576882079,
            "hotspotPeakC": 50.34842265912796,
            "edgePeakC": 48.65977224705088,
            "vramPeakC": 50.64083468961817,
            "ssdPeakC": 49.37010577294567,
            "dimmPeakC": 45.3043901346895,
            "coolantPeakC": 41.58092134944355,
            "cpuTailC": 95.2382234400269,
            "hotspotTailC": 44.81458554836186,
            "coolantTailC": 41.38825416345855,
            "issues": [
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 76.49300847918634,
            "subScores": {
              "thermal": 72.25821883368246,
              "acousticPower": 52.36254964542363,
              "airflowDust": 96.82067138472271,
              "stability": 99.67754220990474
            }
          },
          "telemetry": {
            "overTargetSec": 0.41667539865392406,
            "thermalViolationDegSec": 1.1248538381604847,
            "lowMarginSec": 0.5,
            "heatJ": 6700.163223147859,
            "coolingJ": 423.0633408907976,
            "noiseMeanDba": 35.36518547894062,
            "noisePeakDba": 40.05659569016061,
            "dustIngressMg": 0.022322684445068405,
            "unfilteredIntakeCfmMean": 18.446970243823934,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.11837481433177556,
            "recirculationMeanC": 2.0015105833264233,
            "backflowCfmMean": 0.12122062140891565,
            "bypassPctMean": 12.899714691218886,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.915163496462544,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.50672576882079,
            "hotspotStartC": 44.32094354642974,
            "cpuSwitchPeakC": 95.50672576882079,
            "hotspotSwitchPeakC": 73.00325099697035,
            "cpuSwitchEndC": 50.579332448470616,
            "hotspotSwitchEndC": 73.00325099697035,
            "cpuPeakC": 95.50672576882079,
            "hotspotPeakC": 79.9200154885782,
            "edgePeakC": 67.82302655669521,
            "vramPeakC": 68.08154976944563,
            "ssdPeakC": 49.89682689084388,
            "dimmPeakC": 45.29227725696124,
            "coolantPeakC": 41.58357172807772,
            "cpuTailC": 49.35360592178378,
            "hotspotTailC": 78.28741794750175,
            "coolantTailC": 38.43195874285424,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "2.1 °C combined above safe targets. Smallest margin -2.1 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.0 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 80.51358507539416,
            "subScores": {
              "thermal": 77.97459084134086,
              "acousticPower": 64.53064200620817,
              "airflowDust": 95.65651523595243,
              "stability": 91.90682256360854
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3559.6176745591006,
            "coolingJ": 194.59082247717996,
            "noiseMeanDba": 30.882210034961737,
            "noisePeakDba": 35.014105942698514,
            "dustIngressMg": 0.011442813237954954,
            "unfilteredIntakeCfmMean": 15.413071994837974,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.20806162373655052,
            "recirculationMeanC": 1.8487823192723396,
            "backflowCfmMean": 0.050187211855072966,
            "bypassPctMean": 12.841681835616765,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.061830184174523926,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.95973036582483,
            "hotspotStartC": 79.9200154885782,
            "cpuSwitchPeakC": 48.95973036582483,
            "hotspotSwitchPeakC": 79.9200154885782,
            "cpuSwitchEndC": 46.071143215723076,
            "hotspotSwitchEndC": 53.953318430425746,
            "cpuPeakC": 48.95973036582483,
            "hotspotPeakC": 79.9200154885782,
            "edgePeakC": 67.82302655669521,
            "vramPeakC": 68.08154976944563,
            "ssdPeakC": 50.407090146908615,
            "dimmPeakC": 45.64388880169757,
            "coolantPeakC": 38.08709038392126,
            "cpuTailC": 46.08697243537476,
            "hotspotTailC": 53.992419373768286,
            "coolantTailC": 37.66700135144109,
            "issues": []
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 37.27963829272924,
              "acousticPower": 33.12104060256243,
              "airflowDust": 99.9717847680266,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.21054998223044,
            "thermalViolationDegSec": 55.884648889097356,
            "lowMarginSec": 2.75,
            "heatJ": 4529.815575245133,
            "coolingJ": 582.9753358205594,
            "noiseMeanDba": 40.02221602789149,
            "noisePeakDba": 40.0460926334009,
            "dustIngressMg": 0.023345306199415362,
            "unfilteredIntakeCfmMean": 20.73085085571301,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.8743694013690799,
            "backflowCfmMean": 0.005643046394670637,
            "bypassPctMean": 13.809027829200678,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.06430543979894,
            "hotspotStartC": 51.396508828373186,
            "cpuSwitchPeakC": 93.3839043309824,
            "hotspotSwitchPeakC": 51.396508828373186,
            "cpuSwitchEndC": 93.3839043309824,
            "hotspotSwitchEndC": 46.6062009357763,
            "cpuPeakC": 94.94406891422135,
            "hotspotPeakC": 51.396508828373186,
            "edgePeakC": 49.644281843785,
            "vramPeakC": 51.7955532355926,
            "ssdPeakC": 50.456652893301005,
            "dimmPeakC": 45.64696518377801,
            "coolantPeakC": 41.164482345510685,
            "cpuTailC": 94.3302922931566,
            "hotspotTailC": 45.75215854706879,
            "coolantTailC": 40.750371217268274,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.8 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 69.7918441113106,
            "subScores": {
              "thermal": 68.9161303181472,
              "acousticPower": 32.63185782271817,
              "airflowDust": 99.80311908061454,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0.6778244851103304,
            "thermalViolationDegSec": 1.6169864778845386,
            "lowMarginSec": 0.75,
            "heatJ": 7040.822277927008,
            "coolingJ": 597.1635909667178,
            "noiseMeanDba": 40.103301512617016,
            "noisePeakDba": 40.90429223663827,
            "dustIngressMg": 0.029441031493270917,
            "unfilteredIntakeCfmMean": 28.10138451573779,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.018150201065101627,
            "recirculationMeanC": 0.9366688636572023,
            "backflowCfmMean": 0.010628928227013425,
            "bypassPctMean": 13.527273063212924,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.94406891422135,
            "hotspotStartC": 45.098161554737416,
            "cpuSwitchPeakC": 94.94406891422135,
            "hotspotSwitchPeakC": 74.1750218117497,
            "cpuSwitchEndC": 69.21922420253847,
            "hotspotSwitchEndC": 74.1750218117497,
            "cpuPeakC": 94.94406891422135,
            "hotspotPeakC": 78.36309141443917,
            "edgePeakC": 65.1630485823695,
            "vramPeakC": 65.40982547925954,
            "ssdPeakC": 50.23689283542119,
            "dimmPeakC": 45.076681967280614,
            "coolantPeakC": 41.190369035548734,
            "cpuTailC": 68.78317126775616,
            "hotspotTailC": 76.55908205744741,
            "coolantTailC": 39.6559984429101,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "3.0 °C combined above safe targets. Smallest margin -3.0 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.9 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.5 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 69.68942712170933,
            "subScores": {
              "thermal": 66.13444761688493,
              "acousticPower": 34.200459246407924,
              "airflowDust": 98.90295760312172,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9791.341060725537,
            "coolingJ": 551.9521732824992,
            "noiseMeanDba": 39.92146418054473,
            "noisePeakDba": 40.18450184326362,
            "dustIngressMg": 0.02801362149613664,
            "unfilteredIntakeCfmMean": 28.203536995133735,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02831213998478425,
            "recirculationMeanC": 1.775899444874404,
            "backflowCfmMean": 0.058019887465511476,
            "bypassPctMean": 12.793238298025674,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.54706814444192,
            "hotspotStartC": 78.36309141443917,
            "cpuSwitchPeakC": 68.54706814444192,
            "hotspotSwitchPeakC": 85.32812649921627,
            "cpuSwitchEndC": 66.7798334689392,
            "hotspotSwitchEndC": 85.32812649921627,
            "cpuPeakC": 68.54706814444192,
            "hotspotPeakC": 86.23451432612019,
            "edgePeakC": 70.63246501638791,
            "vramPeakC": 72.24758525290714,
            "ssdPeakC": 49.92519735465607,
            "dimmPeakC": 44.82931102331353,
            "coolantPeakC": 39.53104779258199,
            "cpuTailC": 66.75499435775839,
            "hotspotTailC": 85.86420550110797,
            "coolantTailC": 39.33846352284077,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 71.22761154938236,
            "subScores": {
              "thermal": 65.81698510854919,
              "acousticPower": 41.193501547347886,
              "airflowDust": 95.07188567299595,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8486.92255679925,
            "coolingJ": 450.04212583510474,
            "noiseMeanDba": 38.10614014603024,
            "noisePeakDba": 38.89226463297405,
            "dustIngressMg": 0.021118336872532686,
            "unfilteredIntakeCfmMean": 18.20145169543125,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.13302901858493643,
            "recirculationMeanC": 3.123161147170998,
            "backflowCfmMean": 0.10695574712188206,
            "bypassPctMean": 11.862444521332693,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.17974220721388534,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.7395903794125,
            "hotspotStartC": 86.23451432612019,
            "cpuSwitchPeakC": 68.33767217234947,
            "hotspotSwitchPeakC": 86.23451432612019,
            "cpuSwitchEndC": 68.33767217234947,
            "hotspotSwitchEndC": 84.57489474354703,
            "cpuPeakC": 68.34608330357901,
            "hotspotPeakC": 86.23451432612019,
            "edgePeakC": 71.36663333097457,
            "vramPeakC": 72.91207320515838,
            "ssdPeakC": 49.80030820798172,
            "dimmPeakC": 44.89417223871537,
            "coolantPeakC": 39.43617967772383,
            "cpuTailC": 68.34228540355386,
            "hotspotTailC": 84.82484961222616,
            "coolantTailC": 39.414281873032806,
            "issues": []
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 19.092211828996106,
              "acousticPower": 21.439404537307773,
              "airflowDust": 89.75261664916303,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 23.72891727089432,
            "thermalViolationDegSec": 126.9893674607642,
            "lowMarginSec": 2.5,
            "heatJ": 11701.623913786207,
            "coolingJ": 883.7553570062792,
            "noiseMeanDba": 43.311893803336346,
            "noisePeakDba": 43.67894534504422,
            "dustIngressMg": 0.03173586407895934,
            "unfilteredIntakeCfmMean": 26.44772461204632,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.09654747672354459,
            "recirculationMeanC": 2.520733997596975,
            "backflowCfmMean": 0.09392873313823577,
            "bypassPctMean": 11.677067490499944,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00827292788763415,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.33532834477539,
            "hotspotStartC": 84.98595715318814,
            "cpuSwitchPeakC": 95.17147047932279,
            "hotspotSwitchPeakC": 89.05140931873434,
            "cpuSwitchEndC": 95.17147047932279,
            "hotspotSwitchEndC": 89.05140931873434,
            "cpuPeakC": 97.54812022354781,
            "hotspotPeakC": 89.09909074939367,
            "edgePeakC": 74.29179546306078,
            "vramPeakC": 76.04538810204927,
            "ssdPeakC": 50.91251014543971,
            "dimmPeakC": 46.61017600688441,
            "coolantPeakC": 45.285722430366775,
            "cpuTailC": 97.01013344440813,
            "hotspotTailC": 89.06621170242705,
            "coolantTailC": 44.86432137530559,
            "issues": [
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "beta3",
      "profile": "Beta.3",
      "scoredResults": {
        "rank": 3,
        "grade": "F",
        "averageScore": 50.8974939650512,
        "subScores": {
          "thermal": 58.43598517202066,
          "acousticPower": 42.569583729577104,
          "airflowDust": 97.43202021348391,
          "stability": 98.75225289007753,
          "faultResilience": 52.617484809787854,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 91.13932194467031,
        "thermalViolationDegSec": 368.4555225266998,
        "lowMarginSec": 12,
        "efficiency": 13.993105535698334,
        "noiseMeanDba": 39.14188279478799,
        "noisePeakDba": 43.73847752400123,
        "dustIngressMg": 0.3258949585240211,
        "unfilteredIntakeCfmMean": 21.437768687735062,
        "stagnantHotPctMean": 0.052205463075038004,
        "recirculationMeanC": 1.5575781404708968,
        "backflowCfmMean": 0.04941240123767892,
        "rpmReversals": 2,
        "rpmJitterPerMin": 0.10845881366715439,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 97.57163711258055,
          "hotspot": 88.15151291675092,
          "edge": 73.34413637067338,
          "vram": 75.11859019435003,
          "ssd": 50.93701290884329,
          "dimm": 46.64655974258148,
          "coolant": 45.3099684480319
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.0 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.7 °C left on CPU)."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 91.71868031864712,
            "subScores": {
              "thermal": 95.12678519895796,
              "acousticPower": 74.71225040381881,
              "airflowDust": 98.68513071073704,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 220.78607037360823,
            "coolingJ": 87.10601242748899,
            "noiseMeanDba": 27.202977686082136,
            "noisePeakDba": 27.20297768608213,
            "dustIngressMg": 0.005578241690132521,
            "unfilteredIntakeCfmMean": 9.244270042307276,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.09154481738730616,
            "backflowCfmMean": 0.00028310339139133985,
            "bypassPctMean": 13.994605488410635,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.229104311963646,
            "hotspotSwitchPeakC": 37.91566140022605,
            "cpuSwitchEndC": 44.229104311963646,
            "hotspotSwitchEndC": 37.91566140022605,
            "cpuPeakC": 44.229104311963646,
            "hotspotPeakC": 37.91566140022605,
            "edgePeakC": 37.00681451631695,
            "vramPeakC": 36.76088992110339,
            "ssdPeakC": 37.931369344463654,
            "dimmPeakC": 37.68933234502433,
            "coolantPeakC": 35.929475800576924,
            "cpuTailC": 43.479963160463186,
            "hotspotTailC": 37.41262324504944,
            "coolantTailC": 35.59172300594834,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 85.92519504954313,
            "subScores": {
              "thermal": 83.50474130890339,
              "acousticPower": 70.99991513476908,
              "airflowDust": 97.49106591223942,
              "stability": 99.90691069493326
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 994.6458223941781,
            "coolingJ": 150.5016707560953,
            "noiseMeanDba": 28.338474754831232,
            "noisePeakDba": 29.504744059247447,
            "dustIngressMg": 0.008913094418662856,
            "unfilteredIntakeCfmMean": 12.192866084228081,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2731262446531906,
            "backflowCfmMean": 0.0014201093238600227,
            "bypassPctMean": 13.97660421736804,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 4.964762936892839,
            "cpuStartC": 44.229104311963646,
            "hotspotStartC": 37.91566140022605,
            "cpuSwitchPeakC": 66.53049391952703,
            "hotspotSwitchPeakC": 43.29826567356708,
            "cpuSwitchEndC": 66.53049391952703,
            "hotspotSwitchEndC": 43.29826567356708,
            "cpuPeakC": 66.53049391952703,
            "hotspotPeakC": 44.1603966480621,
            "edgePeakC": 41.78960500166123,
            "vramPeakC": 41.434473223904234,
            "ssdPeakC": 41.38582261554877,
            "dimmPeakC": 40.58413675234058,
            "coolantPeakC": 38.81580192687378,
            "cpuTailC": 60.967212028098565,
            "hotspotTailC": 43.295376962516265,
            "coolantTailC": 38.24852043255678,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.47731597824328,
            "subScores": {
              "thermal": 72.48876918648847,
              "acousticPower": 48.93522419955687,
              "airflowDust": 98.68677247877129,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6782.711015903501,
            "coolingJ": 472.623520022503,
            "noiseMeanDba": 36.212565701747515,
            "noisePeakDba": 38.207017028716145,
            "dustIngressMg": 0.02222538283124793,
            "unfilteredIntakeCfmMean": 15.251201494617895,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.06579900735427309,
            "recirculationMeanC": 1.80487792038641,
            "backflowCfmMean": 0.009649594609478866,
            "bypassPctMean": 12.66365501417566,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 58.785569001458214,
            "hotspotStartC": 44.1603966480621,
            "cpuSwitchPeakC": 68.2960248042762,
            "hotspotSwitchPeakC": 74.93810063689213,
            "cpuSwitchEndC": 68.2960248042762,
            "hotspotSwitchEndC": 74.93810063689213,
            "cpuPeakC": 68.36212701154193,
            "hotspotPeakC": 81.87821186143735,
            "edgePeakC": 68.56359547411695,
            "vramPeakC": 69.07071793237289,
            "ssdPeakC": 44.619705283537755,
            "dimmPeakC": 42.78733286398818,
            "coolantPeakC": 39.48966530896774,
            "cpuTailC": 68.34938321491458,
            "hotspotTailC": 80.42001987098374,
            "coolantTailC": 39.4130241469046,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 68.96786386946705,
            "subScores": {
              "thermal": 65.06504186769186,
              "acousticPower": 34.727861336539796,
              "airflowDust": 97.02098856558038,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11875.210348087947,
            "coolingJ": 644.3074176962964,
            "noiseMeanDba": 39.88466193135955,
            "noisePeakDba": 40.19520564416403,
            "dustIngressMg": 0.03012132135755106,
            "unfilteredIntakeCfmMean": 23.424426064078467,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.09681918632032757,
            "recirculationMeanC": 2.4410546680802474,
            "backflowCfmMean": 0.08515363849172124,
            "bypassPctMean": 11.80977586957892,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.025244609815499645,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.3277858756889,
            "hotspotStartC": 81.87821186143735,
            "cpuSwitchPeakC": 68.3277858756889,
            "hotspotSwitchPeakC": 87.1467056951499,
            "cpuSwitchEndC": 66.69483562316444,
            "hotspotSwitchEndC": 87.1467056951499,
            "cpuPeakC": 68.3277858756889,
            "hotspotPeakC": 87.34043859808456,
            "edgePeakC": 71.658843039162,
            "vramPeakC": 73.54528691003547,
            "ssdPeakC": 46.415812903694594,
            "dimmPeakC": 43.786059418516984,
            "coolantPeakC": 39.38634111409467,
            "cpuTailC": 66.6926207944133,
            "hotspotTailC": 87.31196446739743,
            "coolantTailC": 39.289237066965235,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 27.808669773394055,
              "acousticPower": 26.92190217180208,
              "airflowDust": 97.32889464778602,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 27.658079967209183,
            "thermalViolationDegSec": 88.52447701216121,
            "lowMarginSec": 3,
            "heatJ": 15150.106356991366,
            "coolingJ": 962.6639710499484,
            "noiseMeanDba": 41.48899086486577,
            "noisePeakDba": 41.68363450424103,
            "dustIngressMg": 0.03936843632302937,
            "unfilteredIntakeCfmMean": 25.77631547377926,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.08597667955346468,
            "recirculationMeanC": 2.357372746138844,
            "backflowCfmMean": 0.06947237294884484,
            "bypassPctMean": 11.989713426835308,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.03280005684418196,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.69425144869498,
            "hotspotStartC": 87.34043859808456,
            "cpuSwitchPeakC": 92.9108380773637,
            "hotspotSwitchPeakC": 87.34043859808456,
            "cpuSwitchEndC": 92.9108380773637,
            "hotspotSwitchEndC": 85.66730266380863,
            "cpuPeakC": 94.1380479247577,
            "hotspotPeakC": 87.34043859808456,
            "edgePeakC": 71.658843039162,
            "vramPeakC": 73.54528691003547,
            "ssdPeakC": 47.62157548085807,
            "dimmPeakC": 44.29032556308024,
            "coolantPeakC": 41.67885505200256,
            "cpuTailC": 93.99647974031073,
            "hotspotTailC": 85.87321009920906,
            "coolantTailC": 41.57324757133893,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.7 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 78.19348654008132,
            "subScores": {
              "thermal": 77.40930499531625,
              "acousticPower": 57.29660385847688,
              "airflowDust": 94.49864176300424,
              "stability": 93.9500328069274
            }
          },
          "telemetry": {
            "overTargetSec": 0.30168991199136663,
            "thermalViolationDegSec": 0.6171313721636424,
            "lowMarginSec": 0.25,
            "heatJ": 5333.289916748722,
            "coolingJ": 321.47388803709913,
            "noiseMeanDba": 35.12967373053149,
            "noisePeakDba": 41.49278812158226,
            "dustIngressMg": 0.01911313172882033,
            "unfilteredIntakeCfmMean": 21.504910830287155,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.07059015324421254,
            "recirculationMeanC": 1.5712065417106496,
            "backflowCfmMean": 0.1430472648715375,
            "bypassPctMean": 13.104486375701299,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00004680100829204382,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.1380479247577,
            "hotspotStartC": 85.90109606131753,
            "cpuSwitchPeakC": 94.1380479247577,
            "hotspotSwitchPeakC": 85.90109606131753,
            "cpuSwitchEndC": 48.19929730962647,
            "hotspotSwitchEndC": 54.32641428342177,
            "cpuPeakC": 94.1380479247577,
            "hotspotPeakC": 85.90109606131753,
            "edgePeakC": 71.08903636896956,
            "vramPeakC": 72.88138140604026,
            "ssdPeakC": 48.70563099646092,
            "dimmPeakC": 45.04709030063688,
            "coolantPeakC": 41.67885505200256,
            "cpuTailC": 47.62111142309503,
            "hotspotTailC": 51.72218577008067,
            "coolantTailC": 38.86081636926935,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.7 °C combined above safe targets. Smallest margin -0.7 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.5 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 30.170542136107013,
              "acousticPower": 38.43862360444755,
              "airflowDust": 99.55198817470827,
              "stability": 97.79999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 22.20723525482111,
            "thermalViolationDegSec": 93.9553415501712,
            "lowMarginSec": 2.25,
            "heatJ": 5398.34738366942,
            "coolingJ": 627.4726856832588,
            "noiseMeanDba": 39.3489806439407,
            "noisePeakDba": 40.04035527960225,
            "dustIngressMg": 0.026214509992829784,
            "unfilteredIntakeCfmMean": 19.821747619289013,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.710132960773032,
            "backflowCfmMean": 0.008134817514401713,
            "bypassPctMean": 14.432665603158073,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.11428824067762045,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 47.28668068308509,
            "hotspotStartC": 49.56884616513421,
            "cpuSwitchPeakC": 94.09625221295896,
            "hotspotSwitchPeakC": 49.56884616513421,
            "cpuSwitchEndC": 94.09625221295896,
            "hotspotSwitchEndC": 45.79622485724394,
            "cpuPeakC": 95.50990096322485,
            "hotspotPeakC": 49.56884616513421,
            "edgePeakC": 47.93125662317971,
            "vramPeakC": 49.7711506006626,
            "ssdPeakC": 49.38264727763392,
            "dimmPeakC": 45.262916067277814,
            "coolantPeakC": 41.5831627735155,
            "cpuTailC": 95.24331391452529,
            "hotspotTailC": 44.604218413776,
            "coolantTailC": 41.392029144261265,
            "issues": [
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 76.11154356736975,
            "subScores": {
              "thermal": 72.41591825107614,
              "acousticPower": 51.601146367801405,
              "airflowDust": 97.73273040644533,
              "stability": 97.11147715988659
            }
          },
          "telemetry": {
            "overTargetSec": 0.4169179859129351,
            "thermalViolationDegSec": 1.1261509374881757,
            "lowMarginSec": 0.5,
            "heatJ": 6781.088009099327,
            "coolingJ": 426.6408234868474,
            "noiseMeanDba": 35.60300570384408,
            "noisePeakDba": 40.060989147174766,
            "dustIngressMg": 0.02342129070965372,
            "unfilteredIntakeCfmMean": 19.73115853852012,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.08581494765061765,
            "recirculationMeanC": 1.738084520935351,
            "backflowCfmMean": 0.0774835725139189,
            "bypassPctMean": 13.062351978423683,
            "rpmReversals": 1,
            "rpmJitterPerMin": 1.0459010143261696,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.50990096322485,
            "hotspotStartC": 44.1414640824806,
            "cpuSwitchPeakC": 95.50990096322485,
            "hotspotSwitchPeakC": 72.82820587080101,
            "cpuSwitchEndC": 50.576263660944505,
            "hotspotSwitchEndC": 72.82820587080101,
            "cpuPeakC": 95.50990096322485,
            "hotspotPeakC": 79.22857265899437,
            "edgePeakC": 67.07563980499759,
            "vramPeakC": 67.47540931465885,
            "ssdPeakC": 49.92619978353807,
            "dimmPeakC": 45.225975497508,
            "coolantPeakC": 41.58575462252182,
            "cpuTailC": 49.41315929295143,
            "hotspotTailC": 77.78390848537335,
            "coolantTailC": 38.42647628127273,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "2.1 °C combined above safe targets. Smallest margin -2.1 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.0 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 81.0006922269948,
            "subScores": {
              "thermal": 78.1760694656275,
              "acousticPower": 64.7228972225174,
              "airflowDust": 96.97028729630308,
              "stability": 92.51694780049372
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3567.3131069075093,
            "coolingJ": 183.12358423280742,
            "noiseMeanDba": 31.0258874360253,
            "noisePeakDba": 35.14829185267374,
            "dustIngressMg": 0.01231711580070199,
            "unfilteredIntakeCfmMean": 16.59437741217607,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.12566568851211826,
            "recirculationMeanC": 1.6627321605061978,
            "backflowCfmMean": 0.04316566776193079,
            "bypassPctMean": 12.97176886457371,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.05345749279694838,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 49.031810943187125,
            "hotspotStartC": 79.22857265899437,
            "cpuSwitchPeakC": 49.031810943187125,
            "hotspotSwitchPeakC": 79.22857265899437,
            "cpuSwitchEndC": 46.168483383726404,
            "hotspotSwitchEndC": 53.275195096080544,
            "cpuPeakC": 49.031810943187125,
            "hotspotPeakC": 79.22857265899437,
            "edgePeakC": 67.07563980499759,
            "vramPeakC": 67.47540931465885,
            "ssdPeakC": 50.340247209786654,
            "dimmPeakC": 45.50569587488162,
            "coolantPeakC": 38.0948149627948,
            "cpuTailC": 46.181811742070934,
            "hotspotTailC": 53.31450244389586,
            "coolantTailC": 37.57765243815212,
            "issues": []
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 37.53625594851995,
              "acousticPower": 33.14865605233056,
              "airflowDust": 99.97098588201959,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.138246635398836,
            "thermalViolationDegSec": 55.16678410839695,
            "lowMarginSec": 2.75,
            "heatJ": 4445.506088747663,
            "coolingJ": 582.1600430558487,
            "noiseMeanDba": 40.01981149101957,
            "noisePeakDba": 40.04525191267177,
            "dustIngressMg": 0.023400355770574532,
            "unfilteredIntakeCfmMean": 20.860697092827408,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.8390030001872606,
            "backflowCfmMean": 0.005802823596081594,
            "bypassPctMean": 13.9794827173395,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.11149439047828,
            "hotspotStartC": 50.84446604386868,
            "cpuSwitchPeakC": 93.33483944684072,
            "hotspotSwitchPeakC": 50.84446604386868,
            "cpuSwitchEndC": 93.33483944684072,
            "hotspotSwitchEndC": 46.340416879378466,
            "cpuPeakC": 94.9218267272878,
            "hotspotPeakC": 50.84446604386868,
            "edgePeakC": 49.12642665220777,
            "vramPeakC": 51.19043456569686,
            "ssdPeakC": 50.37251479693926,
            "dimmPeakC": 45.507955486876675,
            "coolantPeakC": 41.147778478952176,
            "cpuTailC": 94.2964579812307,
            "hotspotTailC": 45.5676186095606,
            "coolantTailC": 40.724637517767476,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.8 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 69.50223721469304,
            "subScores": {
              "thermal": 68.99499973046372,
              "acousticPower": 32.159179507063186,
              "airflowDust": 99.75384860797637,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0.6746603708999166,
            "thermalViolationDegSec": 1.6023586768280265,
            "lowMarginSec": 0.75,
            "heatJ": 7046.4966864648095,
            "coolingJ": 601.419037888574,
            "noiseMeanDba": 40.25434057780722,
            "noisePeakDba": 41.02466858124514,
            "dustIngressMg": 0.02999743992055733,
            "unfilteredIntakeCfmMean": 29.01939414561488,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.01787849146831867,
            "recirculationMeanC": 0.9012652734765123,
            "backflowCfmMean": 0.013426347583741189,
            "bypassPctMean": 13.550879928246333,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.9218267272878,
            "hotspotStartC": 44.95180755016859,
            "cpuSwitchPeakC": 94.9218267272878,
            "hotspotSwitchPeakC": 73.97320695920374,
            "cpuSwitchEndC": 69.23878093377438,
            "hotspotSwitchEndC": 73.97320695920374,
            "cpuPeakC": 94.9218267272878,
            "hotspotPeakC": 78.11253030091143,
            "edgePeakC": 64.90921873148027,
            "vramPeakC": 65.16895866541083,
            "ssdPeakC": 50.1660391053162,
            "dimmPeakC": 44.97421007276506,
            "coolantPeakC": 41.1747983335423,
            "cpuTailC": 68.8112252431338,
            "hotspotTailC": 76.3288444488913,
            "coolantTailC": 39.684461970047586,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "3.0 °C combined above safe targets. Smallest margin -3.0 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.5 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 69.28558591484472,
            "subScores": {
              "thermal": 66.29447301648425,
              "acousticPower": 33.49631916798122,
              "airflowDust": 99.0918556695406,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9796.298640414354,
            "coolingJ": 561.9416090889787,
            "noiseMeanDba": 40.10782778486869,
            "noisePeakDba": 40.30541959830395,
            "dustIngressMg": 0.028673034685582702,
            "unfilteredIntakeCfmMean": 29.1010999475669,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.023475709162047602,
            "recirculationMeanC": 1.6803838457462463,
            "backflowCfmMean": 0.058037741091960804,
            "bypassPctMean": 12.87896155942974,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.56892989557012,
            "hotspotStartC": 78.11253030091143,
            "cpuSwitchPeakC": 68.56892989557012,
            "hotspotSwitchPeakC": 85.07026285760244,
            "cpuSwitchEndC": 66.779528970296,
            "hotspotSwitchEndC": 85.07026285760244,
            "cpuPeakC": 68.56892989557012,
            "hotspotPeakC": 85.97842967778425,
            "edgePeakC": 70.3785308464571,
            "vramPeakC": 71.99064312980944,
            "ssdPeakC": 49.894610878427756,
            "dimmPeakC": 44.810800470603624,
            "coolantPeakC": 39.546050882297514,
            "cpuTailC": 66.75191202634896,
            "hotspotTailC": 85.60603545936243,
            "coolantTailC": 39.333940483537,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 71.68211610961369,
            "subScores": {
              "thermal": 66.37264764870757,
              "acousticPower": 40.52764633951239,
              "airflowDust": 97.03210964323846,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8637.072304803307,
            "coolingJ": 463.17399727941876,
            "noiseMeanDba": 38.23435800813511,
            "noisePeakDba": 38.88335081760651,
            "dustIngressMg": 0.022607059242928475,
            "unfilteredIntakeCfmMean": 19.26742708616492,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.09134876643843061,
            "recirculationMeanC": 2.428087063816781,
            "backflowCfmMean": 0.09087606955112672,
            "bypassPctMean": 12.429213774806394,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.07224516692960095,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.7345062733191,
            "hotspotStartC": 85.97842967778425,
            "cpuSwitchPeakC": 68.3394216797304,
            "hotspotSwitchPeakC": 85.97842967778425,
            "cpuSwitchEndC": 68.3394216797304,
            "hotspotSwitchEndC": 83.46246535769835,
            "cpuPeakC": 68.34885781854354,
            "hotspotPeakC": 85.97842967778425,
            "edgePeakC": 70.3785308464571,
            "vramPeakC": 71.99064312980944,
            "ssdPeakC": 49.78485754288959,
            "dimmPeakC": 44.880052678950356,
            "coolantPeakC": 39.43832532991228,
            "cpuTailC": 68.3455979206495,
            "hotspotTailC": 83.59493388884852,
            "coolantTailC": 39.41854838427924,
            "issues": []
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 19.19709918385214,
              "acousticPower": 21.12318978983622,
              "airflowDust": 91.27372041691898,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 23.742491818436964,
            "thermalViolationDegSec": 127.46327886949058,
            "lowMarginSec": 2.5,
            "heatJ": 11629.193226811833,
            "coolingJ": 894.4047059503375,
            "noiseMeanDba": 43.36029253176169,
            "noisePeakDba": 43.73847752400123,
            "dustIngressMg": 0.033944544051748515,
            "unfilteredIntakeCfmMean": 28.917045660721136,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.03323914067311526,
            "recirculationMeanC": 1.986482985477765,
            "backflowCfmMean": 0.05052088149032434,
            "bypassPctMean": 12.230899237154881,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.34021629689985,
            "hotspotStartC": 83.67943991577569,
            "cpuSwitchPeakC": 95.19015979597143,
            "hotspotSwitchPeakC": 87.944510287811,
            "cpuSwitchEndC": 95.19015979597143,
            "hotspotSwitchEndC": 87.944510287811,
            "cpuPeakC": 97.57163711258055,
            "hotspotPeakC": 88.15151291675092,
            "edgePeakC": 73.34413637067338,
            "vramPeakC": 75.11859019435003,
            "ssdPeakC": 50.93701290884329,
            "dimmPeakC": 46.64655974258148,
            "coolantPeakC": 45.3099684480319,
            "cpuTailC": 97.03207687639446,
            "hotspotTailC": 88.11719284068793,
            "coolantTailC": 44.887297912664756,
            "issues": [
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "beta2",
      "profile": "Beta.2",
      "scoredResults": {
        "rank": 4,
        "grade": "F",
        "averageScore": 48.149410719541926,
        "subScores": {
          "thermal": 58.451604282103276,
          "acousticPower": 36.41976626426498,
          "airflowDust": 96.17422487819601,
          "stability": 97.02351139356053,
          "faultResilience": 50.47217491177444,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 92.65329104769447,
        "thermalViolationDegSec": 395.87747069759655,
        "lowMarginSec": 10.75,
        "efficiency": 12.702033195065956,
        "noiseMeanDba": 41.29773357603651,
        "noisePeakDba": 46.601809393065494,
        "dustIngressMg": 0.39699712579853075,
        "unfilteredIntakeCfmMean": 29.680948162742002,
        "stagnantHotPctMean": 0.013734361809987898,
        "recirculationMeanC": 0.905119659503754,
        "backflowCfmMean": 0.03534207476092533,
        "rpmReversals": 6,
        "rpmJitterPerMin": 0.36113595929665016,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 97.77084084900255,
          "hotspot": 85.94388117507695,
          "edge": 70.35001589784194,
          "vram": 71.94162465948835,
          "ssd": 52.16743783868412,
          "dimm": 47.45575015573187,
          "coolant": 45.47702496238064
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.5 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
          },
          {
            "id": "burst-overreaction",
            "severity": "warn",
            "category": "stability",
            "label": "Micro-burst fan ramp (+640 RPM)",
            "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.8 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (96% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "dust-ingress",
            "severity": "warn",
            "category": "dust",
            "label": "Negative-pressure dust ingress (41.8 CFM / 22% unfiltered)",
            "detail": "Case mean 0.39 Pa pulls ~4.43 mg/hr of unfiltered dust."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (2 reversals)",
            "detail": "Fans accumulated 2.4 normalized RPM/min of movement beyond the net speed change."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.8 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 91.01123123293367,
            "subScores": {
              "thermal": 95.1241604747974,
              "acousticPower": 73.82749255069578,
              "airflowDust": 96.21484415423859,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 217.91300666959302,
            "coolingJ": 87.94701670800944,
            "noiseMeanDba": 27.56947761982167,
            "noisePeakDba": 27.793789109832943,
            "dustIngressMg": 0.005847885340434292,
            "unfilteredIntakeCfmMean": 11.168856602508274,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.09738806216210583,
            "backflowCfmMean": 0.0000058255101542900255,
            "bypassPctMean": 13.947890505157435,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.230358507418124,
            "hotspotSwitchPeakC": 37.930048496077845,
            "cpuSwitchEndC": 44.230358507418124,
            "hotspotSwitchEndC": 37.930048496077845,
            "cpuPeakC": 44.230358507418124,
            "hotspotPeakC": 37.930048496077845,
            "edgePeakC": 37.023974958533415,
            "vramPeakC": 36.771992011413865,
            "ssdPeakC": 37.93805541981357,
            "dimmPeakC": 37.70688193752843,
            "coolantPeakC": 35.92900233423665,
            "cpuTailC": 43.481587499906674,
            "hotspotTailC": 37.41940919712266,
            "coolantTailC": 35.593475887165596,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 83.11425917681626,
            "subScores": {
              "thermal": 83.44134860903536,
              "acousticPower": 67.053830779151,
              "airflowDust": 97.83075344182821,
              "stability": 87.99156036150148
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 1079.8370039981266,
            "coolingJ": 151.7668891832617,
            "noiseMeanDba": 30.14659017469348,
            "noisePeakDba": 30.7134439302001,
            "dustIngressMg": 0.010502799427133192,
            "unfilteredIntakeCfmMean": 14.06973453949647,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2917516931282771,
            "backflowCfmMean": 0.0022586881463213483,
            "bypassPctMean": 14.01028717227503,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 640.4501140532543,
            "cpuStartC": 44.230358507418124,
            "hotspotStartC": 37.930048496077845,
            "cpuSwitchPeakC": 66.86409145177826,
            "hotspotSwitchPeakC": 43.37858834463061,
            "cpuSwitchEndC": 66.86409145177826,
            "hotspotSwitchEndC": 43.37858834463061,
            "cpuPeakC": 66.86409145177826,
            "hotspotPeakC": 44.27169594552495,
            "edgePeakC": 41.910090859218926,
            "vramPeakC": 41.53193554764411,
            "ssdPeakC": 41.29025905830866,
            "dimmPeakC": 40.414847359281104,
            "coolantPeakC": 38.43261905762495,
            "cpuTailC": 61.276189222047755,
            "hotspotTailC": 43.3767694928512,
            "coolantTailC": 37.944529536664675,
            "issues": [
              {
                "id": "burst-overreaction",
                "severity": "warn",
                "category": "stability",
                "label": "Micro-burst fan ramp (+640 RPM)",
                "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
              }
            ]
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.77273540648187,
            "subScores": {
              "thermal": 73.11507115235472,
              "acousticPower": 48.270076147096574,
              "airflowDust": 99.70944335118409,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 7005.2334536710805,
            "coolingJ": 423.77615292313084,
            "noiseMeanDba": 36.871072405059806,
            "noisePeakDba": 39.04113690613517,
            "dustIngressMg": 0.026428758838191825,
            "unfilteredIntakeCfmMean": 21.394566905998552,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.020604644422707697,
            "recirculationMeanC": 1.003386450775693,
            "backflowCfmMean": 0.02642348979208581,
            "bypassPctMean": 13.168964264151436,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 58.99811253582681,
            "hotspotStartC": 44.27169594552495,
            "cpuSwitchPeakC": 68.72462096689053,
            "hotspotSwitchPeakC": 73.93872293670816,
            "cpuSwitchEndC": 68.72462096689053,
            "hotspotSwitchEndC": 73.93872293670816,
            "cpuPeakC": 69.16936666634784,
            "hotspotPeakC": 78.74389162334458,
            "edgePeakC": 65.29335226439436,
            "vramPeakC": 66.20784314197527,
            "ssdPeakC": 44.8219430554743,
            "dimmPeakC": 42.95733911803782,
            "coolantPeakC": 39.954693203953056,
            "cpuTailC": 69.11305464076018,
            "hotspotTailC": 77.82250094222651,
            "coolantTailC": 39.84570153687504,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 66.55883339230111,
            "subScores": {
              "thermal": 66.79995338296207,
              "acousticPower": 31.23507507399426,
              "airflowDust": 98.88617855824131,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11862.24903370295,
            "coolingJ": 641.4388191427001,
            "noiseMeanDba": 41.44166183873235,
            "noisePeakDba": 42.0357325749344,
            "dustIngressMg": 0.03632336146029292,
            "unfilteredIntakeCfmMean": 31.78889729117262,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.017072419664529218,
            "recirculationMeanC": 1.1822123749473752,
            "backflowCfmMean": 0.08744308253575138,
            "bypassPctMean": 13.128014141773306,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0013824045061278571,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.16936666634784,
            "hotspotStartC": 78.74389162334458,
            "cpuSwitchPeakC": 69.16936666634784,
            "hotspotSwitchPeakC": 83.49816812481187,
            "cpuSwitchEndC": 67.74064112351819,
            "hotspotSwitchEndC": 83.49816812481187,
            "cpuPeakC": 69.16936666634784,
            "hotspotPeakC": 83.75087277746873,
            "edgePeakC": 68.07855477524484,
            "vramPeakC": 69.94552116850163,
            "ssdPeakC": 47.12784021277437,
            "dimmPeakC": 44.69286036761796,
            "coolantPeakC": 40.02654510301476,
            "cpuTailC": 67.73858422234605,
            "hotspotTailC": 83.71508874002627,
            "coolantTailC": 40.023658843141426,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 25.986893492824276,
              "acousticPower": 17.113166565078664,
              "airflowDust": 99.4783547999578,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 28.592748112969787,
            "thermalViolationDegSec": 99.36434929503814,
            "lowMarginSec": 2.5,
            "heatJ": 15368.3532852335,
            "coolingJ": 1169.1789606096297,
            "noiseMeanDba": 44.03713328236799,
            "noisePeakDba": 44.552846854077885,
            "dustIngressMg": 0.05062195108225069,
            "unfilteredIntakeCfmMean": 36.90810952116724,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.016302575806977537,
            "recirculationMeanC": 1.1527053983468643,
            "backflowCfmMean": 0.05605381657005666,
            "bypassPctMean": 13.367208306058748,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.011000898651303142,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 67.7409785952184,
            "hotspotStartC": 83.7347607809993,
            "cpuSwitchPeakC": 93.41135988055262,
            "hotspotSwitchPeakC": 83.7347607809993,
            "cpuSwitchEndC": 93.41135988055262,
            "hotspotSwitchEndC": 81.76945488631927,
            "cpuPeakC": 94.26402515583992,
            "hotspotPeakC": 83.7347607809993,
            "edgePeakC": 68.03512739311856,
            "vramPeakC": 69.94547362085657,
            "ssdPeakC": 48.40024934380234,
            "dimmPeakC": 44.92070745018199,
            "coolantPeakC": 41.78194702419146,
            "cpuTailC": 94.17083349915092,
            "hotspotTailC": 81.89808460262161,
            "coolantTailC": 41.71294587532446,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.8 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 63.443388936524016,
            "subScores": {
              "thermal": 78.18831952177277,
              "acousticPower": 30.273398069397285,
              "airflowDust": 92.74528294132078,
              "stability": 91.29507872837493
            }
          },
          "telemetry": {
            "overTargetSec": 0.31138018209469254,
            "thermalViolationDegSec": 0.655469094813685,
            "lowMarginSec": 0.25,
            "heatJ": 5586.127078139139,
            "coolingJ": 615.6970875599011,
            "noiseMeanDba": 41.75954973408455,
            "noisePeakDba": 44.14075509522851,
            "dustIngressMg": 0.03234280641694493,
            "unfilteredIntakeCfmMean": 39.08421484348107,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.007825236387349204,
            "recirculationMeanC": 0.8161392735064298,
            "backflowCfmMean": 0.0439450701776743,
            "bypassPctMean": 14.228286318223374,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00006646963441601313,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.26402515583992,
            "hotspotStartC": 81.9163001020335,
            "cpuSwitchPeakC": 94.26402515583992,
            "hotspotSwitchPeakC": 81.9163001020335,
            "cpuSwitchEndC": 47.67503051786286,
            "hotspotSwitchEndC": 49.19245805960227,
            "cpuPeakC": 94.26402515583992,
            "hotspotPeakC": 81.9163001020335,
            "edgePeakC": 67.10494448256681,
            "vramPeakC": 68.90227761678783,
            "ssdPeakC": 48.781545503772584,
            "dimmPeakC": 44.91169223982724,
            "coolantPeakC": 41.78194702419146,
            "cpuTailC": 46.656693967642184,
            "hotspotTailC": 47.361023635138935,
            "coolantTailC": 37.804201916229765,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.8 °C combined above safe targets. Smallest margin -0.8 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.4 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (96% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (41.8 CFM / 22% unfiltered)",
                "detail": "Case mean 0.39 Pa pulls ~4.43 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 32.66261426237083,
              "acousticPower": 32.17284455584995,
              "airflowDust": 96.40449143930985,
              "stability": 93.17506137303543
            }
          },
          "telemetry": {
            "overTargetSec": 21.494148080279068,
            "thermalViolationDegSec": 85.17931041798693,
            "lowMarginSec": 2.5,
            "heatJ": 4961.152940253089,
            "coolingJ": 715.5449653694055,
            "noiseMeanDba": 41.40081540095733,
            "noisePeakDba": 42.38418861596757,
            "dustIngressMg": 0.031955176176854935,
            "unfilteredIntakeCfmMean": 28.33884212602177,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.4340378891141261,
            "backflowCfmMean": 0.009187314937558535,
            "bypassPctMean": 15.0511138469685,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.6243828429634883,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.071345818886215,
            "hotspotStartC": 46.036086400603274,
            "cpuSwitchPeakC": 93.60753316793492,
            "hotspotSwitchPeakC": 46.036086400603274,
            "cpuSwitchEndC": 93.60753316793492,
            "hotspotSwitchEndC": 44.195895561678626,
            "cpuPeakC": 95.35737500977248,
            "hotspotPeakC": 46.036086400603274,
            "edgePeakC": 44.68254160295504,
            "vramPeakC": 45.890206271497775,
            "ssdPeakC": 49.504955265534846,
            "dimmPeakC": 44.86536790121363,
            "coolantPeakC": 41.46491285245422,
            "cpuTailC": 95.01717984312515,
            "hotspotTailC": 42.69992406863701,
            "coolantTailC": 41.21882172491278,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (48% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (31.0 CFM / 26% unfiltered)",
                "detail": "Case mean 0.13 Pa pulls ~3.03 mg/hr of unfiltered dust."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.5 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 69.23490218445107,
            "subScores": {
              "thermal": 74.01282419774488,
              "acousticPower": 32.67948322454175,
              "airflowDust": 95.55615777554651,
              "stability": 97.79999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.40515838671397997,
            "thermalViolationDegSec": 1.064442267770605,
            "lowMarginSec": 0.25,
            "heatJ": 7040.785765592007,
            "coolingJ": 676.0847588072486,
            "noiseMeanDba": 40.913585318012345,
            "noisePeakDba": 42.53009969447704,
            "dustIngressMg": 0.03560669586775023,
            "unfilteredIntakeCfmMean": 34.33883550650081,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02268775133137703,
            "recirculationMeanC": 0.9137893238875582,
            "backflowCfmMean": 0.010625101008441691,
            "bypassPctMean": 13.71108713151626,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.0947547853691684,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.35737500977248,
            "hotspotStartC": 42.14768752362452,
            "cpuSwitchPeakC": 95.35737500977248,
            "hotspotSwitchPeakC": 70.53778711757445,
            "cpuSwitchEndC": 49.96004271077205,
            "hotspotSwitchEndC": 70.53778711757445,
            "cpuPeakC": 95.35737500977248,
            "hotspotPeakC": 75.80363570542127,
            "edgePeakC": 63.562973671246645,
            "vramPeakC": 64.22171920552603,
            "ssdPeakC": 49.822325077155625,
            "dimmPeakC": 44.76292701091112,
            "coolantPeakC": 41.4695759054059,
            "cpuTailC": 48.63058200864302,
            "hotspotTailC": 74.73316704365371,
            "coolantTailC": 37.81585324568721,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.9 °C combined above safe targets. Smallest margin -1.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.2 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 76.83924582574534,
            "subScores": {
              "thermal": 78.61747218245415,
              "acousticPower": 58.812202244099026,
              "airflowDust": 84.74311715853881,
              "stability": 96.12920567059324
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3360.4535284504323,
            "coolingJ": 184.54656776776656,
            "noiseMeanDba": 34.06490459216415,
            "noisePeakDba": 37.24281793315198,
            "dustIngressMg": 0.017087641574713233,
            "unfilteredIntakeCfmMean": 30.306217327353846,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.018747962178024134,
            "recirculationMeanC": 0.8984897815874594,
            "backflowCfmMean": 0.036468353325205045,
            "bypassPctMean": 13.803990428863171,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0980121388323987,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.529232053012585,
            "hotspotStartC": 75.80363570542127,
            "cpuSwitchPeakC": 48.529232053012585,
            "hotspotSwitchPeakC": 75.80363570542127,
            "cpuSwitchEndC": 46.41720007305802,
            "hotspotSwitchEndC": 49.19167567716133,
            "cpuPeakC": 48.529232053012585,
            "hotspotPeakC": 75.80363570542127,
            "edgePeakC": 63.562973671246645,
            "vramPeakC": 64.22171920552603,
            "ssdPeakC": 50.68479456618685,
            "dimmPeakC": 45.77947088757795,
            "coolantPeakC": 37.85625167207322,
            "cpuTailC": 46.42482252284392,
            "hotspotTailC": 49.30088258822974,
            "coolantTailC": 37.83506116440681,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (33.2 CFM / 22% unfiltered)",
                "detail": "Case mean 0.20 Pa pulls ~3.48 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 33.91784593533404,
              "acousticPower": 45.78272402009922,
              "airflowDust": 97.18013741940119,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.593012037042186,
            "thermalViolationDegSec": 68.81652057254564,
            "lowMarginSec": 2.5,
            "heatJ": 3809.304903565153,
            "coolingJ": 370.0701631396841,
            "noiseMeanDba": 37.04684784842496,
            "noisePeakDba": 37.19274110250483,
            "dustIngressMg": 0.019923215362677417,
            "unfilteredIntakeCfmMean": 22.28388310513466,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.609099491627242,
            "backflowCfmMean": 0.008673792215415393,
            "bypassPctMean": 14.96165808816283,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.427093420592826,
            "hotspotStartC": 47.389469700103305,
            "cpuSwitchPeakC": 94.08372679815545,
            "hotspotSwitchPeakC": 47.389469700103305,
            "cpuSwitchEndC": 94.08372679815545,
            "hotspotSwitchEndC": 44.994003092061796,
            "cpuPeakC": 96.11139673534718,
            "hotspotPeakC": 47.389469700103305,
            "edgePeakC": 45.86084452289959,
            "vramPeakC": 47.52497167751509,
            "ssdPeakC": 51.3394755879746,
            "dimmPeakC": 45.79581600466088,
            "coolantPeakC": 42.462851853352475,
            "cpuTailC": 95.2737657689131,
            "hotspotTailC": 44.51294909900714,
            "coolantTailC": 41.836004234835535,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (4.0 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 62.431496638756066,
            "subScores": {
              "thermal": 68.03484608340312,
              "acousticPower": 26.18132129378423,
              "airflowDust": 97.86910534566576,
              "stability": 90.98150114429176
            }
          },
          "telemetry": {
            "overTargetSec": 0.8665868107537943,
            "thermalViolationDegSec": 2.526643797487035,
            "lowMarginSec": 0.75,
            "heatJ": 7231.200064253014,
            "coolingJ": 672.7570919248991,
            "noiseMeanDba": 42.12617798664448,
            "noisePeakDba": 42.876666283841516,
            "dustIngressMg": 0.03184297625108534,
            "unfilteredIntakeCfmMean": 33.70773648988651,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.01967177480708618,
            "recirculationMeanC": 0.8695053175033131,
            "backflowCfmMean": 0.00783929539351069,
            "bypassPctMean": 13.603548954939678,
            "rpmReversals": 2,
            "rpmJitterPerMin": 2.4494638770386574,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 96.11139673534718,
            "hotspotStartC": 44.10238226627425,
            "cpuSwitchPeakC": 96.11139673534718,
            "hotspotSwitchPeakC": 73.62528428844861,
            "cpuSwitchEndC": 69.67855713863085,
            "hotspotSwitchEndC": 73.62528428844861,
            "cpuPeakC": 96.11139673534718,
            "hotspotPeakC": 77.81646350177765,
            "edgePeakC": 64.59317770456792,
            "vramPeakC": 64.87213219254971,
            "ssdPeakC": 51.39474213824033,
            "dimmPeakC": 45.75344685228018,
            "coolantPeakC": 42.466468184437375,
            "cpuTailC": 69.09814759712394,
            "hotspotTailC": 76.04837717150787,
            "coolantTailC": 39.92446381100468,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "4.2 °C combined above safe targets. Smallest margin -4.2 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.8 °C left on CPU)."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (2 reversals)",
                "detail": "Fans accumulated 2.4 normalized RPM/min of movement beyond the net speed change."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 70.8649396732176,
            "subScores": {
              "thermal": 65.96970735529422,
              "acousticPower": 38.37520302630274,
              "airflowDust": 96.3350400239363,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9661.11520586033,
            "coolingJ": 458.2434035680211,
            "noiseMeanDba": 39.214074944167685,
            "noisePeakDba": 39.46371673203013,
            "dustIngressMg": 0.027436604141118624,
            "unfilteredIntakeCfmMean": 30.77172810592204,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.026899250081512893,
            "recirculationMeanC": 1.6767863102507476,
            "backflowCfmMean": 0.05525243805547213,
            "bypassPctMean": 12.886010616319851,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.84582527023198,
            "hotspotStartC": 77.81646350177765,
            "cpuSwitchPeakC": 68.84582527023198,
            "hotspotSwitchPeakC": 84.97179405994187,
            "cpuSwitchEndC": 67.50380108143808,
            "hotspotSwitchEndC": 84.97179405994187,
            "cpuPeakC": 68.84582527023198,
            "hotspotPeakC": 85.94388117507695,
            "edgePeakC": 70.35001589784194,
            "vramPeakC": 71.94162465948835,
            "ssdPeakC": 51.085477716581806,
            "dimmPeakC": 45.60915334402391,
            "coolantPeakC": 39.98730649287615,
            "cpuTailC": 67.72970185139432,
            "hotspotTailC": 85.54562832230303,
            "coolantTailC": 39.948560348498496,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 68.59226333512407,
            "subScores": {
              "thermal": 67.51912270733268,
              "acousticPower": 34.51062499413338,
              "airflowDust": 99.41137060819074,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9189.04773612831,
            "coolingJ": 470.0841622679742,
            "noiseMeanDba": 40.856829277706446,
            "noisePeakDba": 42.47817067661099,
            "dustIngressMg": 0.028155501164807417,
            "unfilteredIntakeCfmMean": 26.871192771864532,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.018313226823171384,
            "recirculationMeanC": 1.1402064120571123,
            "backflowCfmMean": 0.11351334686865018,
            "bypassPctMean": 13.26841615133066,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.6646196504737341,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 67.86546508748872,
            "hotspotStartC": 85.94388117507695,
            "cpuSwitchPeakC": 69.45157701307775,
            "hotspotSwitchPeakC": 85.94388117507695,
            "cpuSwitchEndC": 69.45157701307775,
            "hotspotSwitchEndC": 79.77264734698537,
            "cpuPeakC": 69.50047420167535,
            "hotspotPeakC": 85.94388117507695,
            "edgePeakC": 70.35001589784194,
            "vramPeakC": 71.94162465948835,
            "ssdPeakC": 51.06035299938395,
            "dimmPeakC": 45.824528384594245,
            "coolantPeakC": 40.24009239414836,
            "cpuTailC": 69.48128539982466,
            "hotspotTailC": 79.53808684923123,
            "coolantTailC": 40.22828267930304,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 17.293184594189867,
              "acousticPower": 12.023821760537608,
              "airflowDust": 90.73126820102605,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 24.390257437840972,
            "thermalViolationDegSec": 138.2707352519545,
            "lowMarginSec": 2,
            "heatJ": 11657.70815930959,
            "coolingJ": 1080.5639275900833,
            "noiseMeanDba": 45.959024767808,
            "noisePeakDba": 46.601809393065494,
            "dustIngressMg": 0.0429217526942757,
            "unfilteredIntakeCfmMean": 39.76357406624388,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.014627033293482548,
            "recirculationMeanC": 1.032071168820664,
            "backflowCfmMean": 0.014079242657324348,
            "bypassPctMean": 13.44693752303583,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.50047420167535,
            "hotspotStartC": 79.41260298215728,
            "cpuSwitchPeakC": 95.67870858796498,
            "hotspotSwitchPeakC": 84.3892902868729,
            "cpuSwitchEndC": 95.67870858796498,
            "hotspotSwitchEndC": 84.3892902868729,
            "cpuPeakC": 97.77084084900255,
            "hotspotPeakC": 84.94705008694862,
            "edgePeakC": 70.14588156931815,
            "vramPeakC": 71.88463404947946,
            "ssdPeakC": 52.16743783868412,
            "dimmPeakC": 47.45575015573187,
            "coolantPeakC": 45.47702496238064,
            "cpuTailC": 97.29802572622935,
            "hotspotTailC": 84.8713658652855,
            "coolantTailC": 45.10594956182143,
            "issues": [
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.5 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.8 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "basic",
      "profile": "Basic",
      "scoredResults": {
        "rank": 5,
        "grade": "F",
        "averageScore": 44.35862675767902,
        "subScores": {
          "thermal": 59.284592035382914,
          "acousticPower": 28.815595104055753,
          "airflowDust": 96.85468546478016,
          "stability": 95.74574430264201,
          "faultResilience": 46.94027492831714,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 93.95841791594356,
        "thermalViolationDegSec": 400.683667496901,
        "lowMarginSec": 10,
        "efficiency": 10.91279678979391,
        "noiseMeanDba": 42.816773150949494,
        "noisePeakDba": 46.86932214244724,
        "dustIngressMg": 0.4333738619797757,
        "unfilteredIntakeCfmMean": 32.08463007688299,
        "stagnantHotPctMean": 0.0008374610859748724,
        "recirculationMeanC": 0.9033243573930151,
        "backflowCfmMean": 0.06277106314271151,
        "rpmReversals": 10,
        "rpmJitterPerMin": 0.2865374657884829,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 97.6178999833312,
          "hotspot": 83.44368551428799,
          "edge": 68.68003294291759,
          "vram": 70.30466614584361,
          "ssd": 51.33971128893054,
          "dimm": 47.06799261293882,
          "coolant": 45.341187882917176
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.0 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
          },
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (28.7 CFM / 13% unfiltered)",
            "detail": "Case mean -0.60 Pa pulls ~4.29 mg/hr of unfiltered dust."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (36% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (6 reversals)",
            "detail": "Fans accumulated 2.1 normalized RPM/min of movement beyond the net speed change."
          },
          {
            "id": "burst-overreaction",
            "severity": "warn",
            "category": "stability",
            "label": "Micro-burst fan ramp (+830 RPM)",
            "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.6 °C left on CPU)."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 81.47562566899789,
            "subScores": {
              "thermal": 95.14891212260189,
              "acousticPower": 65.03276284487393,
              "airflowDust": 98.05432201927036,
              "stability": 89.73333333333333
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 247.7246364447249,
            "coolingJ": 113.41709142641727,
            "noiseMeanDba": 30.959050107298047,
            "noisePeakDba": 31.77958924898288,
            "dustIngressMg": 0.00787590016831048,
            "unfilteredIntakeCfmMean": 14.029848014391593,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.08363774545374293,
            "backflowCfmMean": 0.000026737056673416236,
            "bypassPctMean": 14.015799769300177,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.182646670723656,
            "hotspotSwitchPeakC": 37.89198604857214,
            "cpuSwitchEndC": 44.182646670723656,
            "hotspotSwitchEndC": 37.89198604857214,
            "cpuPeakC": 44.182646670723656,
            "hotspotPeakC": 37.89198604857214,
            "edgePeakC": 36.977639480168,
            "vramPeakC": 36.74312848570214,
            "ssdPeakC": 37.89521819968863,
            "dimmPeakC": 37.62748092019201,
            "coolantPeakC": 35.85740086903646,
            "cpuTailC": 43.46163118638819,
            "hotspotTailC": 37.402622493508204,
            "coolantTailC": 35.559111347724475,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (36% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 74.21960565272067,
            "subScores": {
              "thermal": 83.70753403003361,
              "acousticPower": 49.628195960009954,
              "airflowDust": 97.99029821736357,
              "stability": 65.54853354270085
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 1248.1950310612444,
            "coolingJ": 245.97330767436256,
            "noiseMeanDba": 36.415314726973826,
            "noisePeakDba": 38.38146423074898,
            "dustIngressMg": 0.015945980663410846,
            "unfilteredIntakeCfmMean": 21.74575501100685,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2185101923892072,
            "backflowCfmMean": 0,
            "bypassPctMean": 13.896902411338642,
            "rpmReversals": 6,
            "rpmJitterPerMin": 2.0791973429871797,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 830.3847411698689,
            "cpuStartC": 44.182646670723656,
            "hotspotStartC": 37.89198604857214,
            "cpuSwitchPeakC": 66.618632425589,
            "hotspotSwitchPeakC": 43.05241995689904,
            "cpuSwitchEndC": 66.618632425589,
            "hotspotSwitchEndC": 43.05241995689904,
            "cpuPeakC": 66.618632425589,
            "hotspotPeakC": 43.75859550176765,
            "edgePeakC": 41.33710334274635,
            "vramPeakC": 41.09842543511035,
            "ssdPeakC": 41.105275041133766,
            "dimmPeakC": 40.15702399134615,
            "coolantPeakC": 38.023956864594744,
            "cpuTailC": 61.01893471485187,
            "hotspotTailC": 43.04038465673876,
            "coolantTailC": 37.63618606611311,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (40% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (6 reversals)",
                "detail": "Fans accumulated 2.1 normalized RPM/min of movement beyond the net speed change."
              },
              {
                "id": "burst-overreaction",
                "severity": "warn",
                "category": "stability",
                "label": "Micro-burst fan ramp (+830 RPM)",
                "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
              }
            ]
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 68.6536737144422,
            "subScores": {
              "thermal": 74.54961277064747,
              "acousticPower": 30.028631316989546,
              "airflowDust": 99.04622951139656,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 7430.127350564191,
            "coolingJ": 669.1004446618972,
            "noiseMeanDba": 41.910672206339484,
            "noisePeakDba": 43.158255112202006,
            "dustIngressMg": 0.034859872269274804,
            "unfilteredIntakeCfmMean": 30.2918282686066,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.9457786927966231,
            "backflowCfmMean": 0.06385796475845781,
            "bypassPctMean": 12.597312724379915,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.07268586603403149,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 58.65007013017721,
            "hotspotStartC": 43.75859550176765,
            "cpuSwitchPeakC": 68.4058502602401,
            "hotspotSwitchPeakC": 71.50867679917563,
            "cpuSwitchEndC": 68.4058502602401,
            "hotspotSwitchEndC": 71.50867679917563,
            "cpuPeakC": 69.02269937158964,
            "hotspotPeakC": 75.32723792999852,
            "edgePeakC": 61.85008385333805,
            "vramPeakC": 62.887597768033565,
            "ssdPeakC": 44.481855430461735,
            "dimmPeakC": 42.61816459053895,
            "coolantPeakC": 39.450417811442854,
            "cpuTailC": 68.88706270375593,
            "hotspotTailC": 74.56097307376268,
            "coolantTailC": 39.34545352344619,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 60.11662428335046,
            "subScores": {
              "thermal": 68.89600691924421,
              "acousticPower": 21.043702614273673,
              "airflowDust": 98.2570823335791,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11715.416469648191,
            "coolingJ": 823.3010561580264,
            "noiseMeanDba": 44.030928229283006,
            "noisePeakDba": 44.247464244642956,
            "dustIngressMg": 0.03945806927771126,
            "unfilteredIntakeCfmMean": 35.0168403605763,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.2888845099864203,
            "backflowCfmMean": 0.13425375733568717,
            "bypassPctMean": 12.359847340533179,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.004255716431348959,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.02269937158964,
            "hotspotStartC": 75.32723792999852,
            "cpuSwitchPeakC": 69.02269937158964,
            "hotspotSwitchPeakC": 80.6683659452343,
            "cpuSwitchEndC": 67.62075673517867,
            "hotspotSwitchEndC": 80.6683659452343,
            "cpuPeakC": 69.02269937158964,
            "hotspotPeakC": 81.25140103610245,
            "edgePeakC": 65.58908327787718,
            "vramPeakC": 67.41219386826411,
            "ssdPeakC": 46.56345373625687,
            "dimmPeakC": 44.2267984402735,
            "coolantPeakC": 39.56616857192787,
            "cpuTailC": 67.63479099402726,
            "hotspotTailC": 81.14085481428805,
            "coolantTailC": 39.55983200836593,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 26.815515133819193,
              "acousticPower": 11.250555810333154,
              "airflowDust": 99.40970885687679,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 28.911869509639097,
            "thermalViolationDegSec": 96.60188519455319,
            "lowMarginSec": 2.25,
            "heatJ": 15296.929674553461,
            "coolingJ": 1314.794720541907,
            "noiseMeanDba": 45.302124183440206,
            "noisePeakDba": 45.42776945433472,
            "dustIngressMg": 0.05157190780810213,
            "unfilteredIntakeCfmMean": 37.27555603477438,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.2814927541387762,
            "backflowCfmMean": 0.10789178221242453,
            "bypassPctMean": 12.457076814849307,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0007347156975074735,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 67.64222060547579,
            "hotspotStartC": 81.25140103610245,
            "cpuSwitchPeakC": 93.17180227881295,
            "hotspotSwitchPeakC": 81.25140103610245,
            "cpuSwitchEndC": 93.17180227881295,
            "hotspotSwitchEndC": 79.44674801768865,
            "cpuPeakC": 94.17742203989295,
            "hotspotPeakC": 81.25140103610245,
            "edgePeakC": 65.58908327787718,
            "vramPeakC": 67.41219386826411,
            "ssdPeakC": 47.792264094652744,
            "dimmPeakC": 44.55381880968085,
            "coolantPeakC": 41.710852657437584,
            "cpuTailC": 94.0520862276826,
            "hotspotTailC": 79.29284635688465,
            "coolantTailC": 41.61676857970558,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 61.91464058432882,
            "subScores": {
              "thermal": 79.00778398471054,
              "acousticPower": 25.443913455409216,
              "airflowDust": 96.71287580357212,
              "stability": 91.49363744288017
            }
          },
          "telemetry": {
            "overTargetSec": 0.3047408321023256,
            "thermalViolationDegSec": 0.6290270855906988,
            "lowMarginSec": 0.25,
            "heatJ": 5505.335108288452,
            "coolingJ": 683.6075762846943,
            "noiseMeanDba": 42.44726658994054,
            "noisePeakDba": 45.296697467357994,
            "dustIngressMg": 0.03310430539442792,
            "unfilteredIntakeCfmMean": 37.27629706005796,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.00010868383871318337,
            "recirculationMeanC": 0.7000111929912248,
            "backflowCfmMean": 0.023261552209018283,
            "bypassPctMean": 13.667975883855469,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.17742203989295,
            "hotspotStartC": 79.27571222948092,
            "cpuSwitchPeakC": 94.17742203989295,
            "hotspotSwitchPeakC": 79.27571222948092,
            "cpuSwitchEndC": 47.628380359417285,
            "hotspotSwitchEndC": 47.67009018277995,
            "cpuPeakC": 94.17742203989295,
            "hotspotPeakC": 79.27571222948092,
            "edgePeakC": 64.45635895712363,
            "vramPeakC": 66.28145851050687,
            "ssdPeakC": 48.1778895327333,
            "dimmPeakC": 44.56709678940338,
            "coolantPeakC": 41.710852657437584,
            "cpuTailC": 46.607755141714485,
            "hotspotTailC": 45.74040284124422,
            "coolantTailC": 37.65135698987748,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.7 °C combined above safe targets. Smallest margin -0.7 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (45.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.5 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 32.66469571429899,
              "acousticPower": 27.797781495435913,
              "airflowDust": 98.15973346078447,
              "stability": 95.48333333333319
            }
          },
          "telemetry": {
            "overTargetSec": 21.953690633996047,
            "thermalViolationDegSec": 85.14482472827073,
            "lowMarginSec": 2.25,
            "heatJ": 4754.64247906722,
            "coolingJ": 756.5055290878682,
            "noiseMeanDba": 41.91485432519666,
            "noisePeakDba": 42.30906466975725,
            "dustIngressMg": 0.03462966991016265,
            "unfilteredIntakeCfmMean": 31.342477075819232,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.32296629923494924,
            "backflowCfmMean": 0.00005006931981196602,
            "bypassPctMean": 14.944220707510151,
            "rpmReversals": 2,
            "rpmJitterPerMin": 0.41994753633463383,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.03728569859287,
            "hotspotStartC": 44.3712261703767,
            "cpuSwitchPeakC": 93.51373703474547,
            "hotspotSwitchPeakC": 44.3712261703767,
            "cpuSwitchEndC": 93.51373703474547,
            "hotspotSwitchEndC": 42.456718732622605,
            "cpuPeakC": 95.26958945072059,
            "hotspotPeakC": 44.3712261703767,
            "edgePeakC": 42.985930156387695,
            "vramPeakC": 44.232934348371096,
            "ssdPeakC": 48.87006696313755,
            "dimmPeakC": 44.354328398387885,
            "coolantPeakC": 41.39673120828816,
            "cpuTailC": 94.89313379760102,
            "hotspotTailC": 41.74180969955858,
            "coolantTailC": 41.116916503556695,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (70% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.7 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 64.92786355640351,
            "subScores": {
              "thermal": 75.30697152629085,
              "acousticPower": 23.155343312442564,
              "airflowDust": 97.7063088466994,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.3983567940574929,
            "thermalViolationDegSec": 1.0296532363033912,
            "lowMarginSec": 0.25,
            "heatJ": 7545.990013394151,
            "coolingJ": 846.1707853778223,
            "noiseMeanDba": 42.94668190246939,
            "noisePeakDba": 43.92290939145573,
            "dustIngressMg": 0.039861401270596696,
            "unfilteredIntakeCfmMean": 36.072897749017194,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.87874344194771,
            "backflowCfmMean": 0.055058444907561954,
            "bypassPctMean": 13.05797778910637,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.002839469517664232,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.26958945072059,
            "hotspotStartC": 41.48895206423843,
            "cpuSwitchPeakC": 95.26958945072059,
            "hotspotSwitchPeakC": 68.64753087936064,
            "cpuSwitchEndC": 49.94180817943813,
            "hotspotSwitchEndC": 68.64753087936064,
            "cpuPeakC": 95.26958945072059,
            "hotspotPeakC": 72.34798875318013,
            "edgePeakC": 60.03119855767909,
            "vramPeakC": 60.940240384775606,
            "ssdPeakC": 49.043458905549706,
            "dimmPeakC": 44.34702975920183,
            "coolantPeakC": 41.40266499036317,
            "cpuTailC": 48.598186619212846,
            "hotspotTailC": 71.59494838874825,
            "coolantTailC": 37.530608459267455,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.9 °C combined above safe targets. Smallest margin -1.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.3 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 71.57669571988201,
            "subScores": {
              "thermal": 80.3376687514313,
              "acousticPower": 50.46194821336509,
              "airflowDust": 89.14803084255352,
              "stability": 90.56572692964937
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3246.7725461452474,
            "coolingJ": 234.10012576999677,
            "noiseMeanDba": 36.492944452312436,
            "noisePeakDba": 41.39848116504769,
            "dustIngressMg": 0.020121985466914582,
            "unfilteredIntakeCfmMean": 33.61355280800786,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.6989059716237651,
            "backflowCfmMean": 0.04941522238884553,
            "bypassPctMean": 13.459826689923274,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.011014633113646885,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.392374222735484,
            "hotspotStartC": 72.34798875318013,
            "cpuSwitchPeakC": 48.392374222735484,
            "hotspotSwitchPeakC": 72.34798875318013,
            "cpuSwitchEndC": 45.94186428331943,
            "hotspotSwitchEndC": 46.61649080554415,
            "cpuPeakC": 48.392374222735484,
            "hotspotPeakC": 72.34798875318013,
            "edgePeakC": 60.03119855767909,
            "vramPeakC": 60.940240384775606,
            "ssdPeakC": 49.60289354443969,
            "dimmPeakC": 45.04267107342657,
            "coolantPeakC": 37.401082688603424,
            "cpuTailC": 45.948792644801884,
            "hotspotTailC": 46.732525633723064,
            "coolantTailC": 37.32250691050883,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (40.5 CFM / 22% unfiltered)",
                "detail": "Case mean 0.41 Pa pulls ~4.27 mg/hr of unfiltered dust."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (43% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 32.17375147365186,
              "acousticPower": 49.29027011770792,
              "airflowDust": 96.69803325088483,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.760637438839737,
            "thermalViolationDegSec": 78.50116094739042,
            "lowMarginSec": 2.25,
            "heatJ": 3587.142094126237,
            "coolingJ": 326.6532963159068,
            "noiseMeanDba": 36.04265442555997,
            "noisePeakDba": 36.269845149991255,
            "dustIngressMg": 0.022277556151469136,
            "unfilteredIntakeCfmMean": 25.29005261787189,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.33887257084002453,
            "backflowCfmMean": 0,
            "bypassPctMean": 14.558409378976785,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.894954393045275,
            "hotspotStartC": 44.99982261711744,
            "cpuSwitchPeakC": 94.6306132231458,
            "hotspotSwitchPeakC": 44.99982261711744,
            "cpuSwitchEndC": 94.6306132231458,
            "hotspotSwitchEndC": 42.70772164856885,
            "cpuPeakC": 96.9523008939553,
            "hotspotPeakC": 44.99982261711744,
            "edgePeakC": 43.54591869831835,
            "vramPeakC": 45.034028327951575,
            "ssdPeakC": 50.411410087143274,
            "dimmPeakC": 45.47495245920414,
            "coolantPeakC": 42.646048196497205,
            "cpuTailC": 95.98303718493528,
            "hotspotTailC": 42.24183137505668,
            "coolantTailC": 41.9083818120555,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 61.73069056256471,
            "subScores": {
              "thermal": 67.97500295288984,
              "acousticPower": 25.850495152875936,
              "airflowDust": 98.44346302900291,
              "stability": 93.08282099781403
            }
          },
          "telemetry": {
            "overTargetSec": 0.9754970588659169,
            "thermalViolationDegSec": 3.2199490028824744,
            "lowMarginSec": 0.75,
            "heatJ": 7346.372589878999,
            "coolingJ": 639.1998032251581,
            "noiseMeanDba": 42.51927703388815,
            "noisePeakDba": 43.08174690501852,
            "dustIngressMg": 0.031441475037795825,
            "unfilteredIntakeCfmMean": 32.9486184143281,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.8764493684004003,
            "backflowCfmMean": 0.05571811386688595,
            "bypassPctMean": 12.968239749365257,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.6989925007807027,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 96.9523008939553,
            "hotspotStartC": 41.8667551539601,
            "cpuSwitchPeakC": 96.9523008939553,
            "hotspotSwitchPeakC": 71.39176884918743,
            "cpuSwitchEndC": 70.81011223972045,
            "hotspotSwitchEndC": 71.39176884918743,
            "cpuPeakC": 96.9523008939553,
            "hotspotPeakC": 74.57263322328456,
            "edgePeakC": 61.217768220337476,
            "vramPeakC": 61.84076371410289,
            "ssdPeakC": 50.58023384732642,
            "dimmPeakC": 45.489551174427476,
            "coolantPeakC": 42.657544532941195,
            "cpuTailC": 70.29874261626128,
            "hotspotTailC": 73.27915184094623,
            "coolantTailC": 40.397394978766854,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "5.0 °C combined above safe targets. Smallest margin -5.0 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.2 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 62.03708574988599,
            "subScores": {
              "thermal": 68.02188756618179,
              "acousticPower": 25.312852551989653,
              "airflowDust": 95.50980786343784,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9786.316176022274,
            "coolingJ": 613.7784102289011,
            "noiseMeanDba": 43.03226000084918,
            "noisePeakDba": 43.32948097709209,
            "dustIngressMg": 0.030325511868477574,
            "unfilteredIntakeCfmMean": 34.209370086844366,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.01010759700032606,
            "recirculationMeanC": 1.7916155432212,
            "backflowCfmMean": 0.1229416040199703,
            "bypassPctMean": 12.026895072572893,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.96031987890875,
            "hotspotStartC": 74.57263322328456,
            "cpuSwitchPeakC": 69.96031987890875,
            "hotspotSwitchPeakC": 81.75162700315029,
            "cpuSwitchEndC": 67.90691465858224,
            "hotspotSwitchEndC": 81.75162700315029,
            "cpuPeakC": 69.96031987890875,
            "hotspotPeakC": 82.90999090957959,
            "edgePeakC": 67.33515214124009,
            "vramPeakC": 68.86869717055771,
            "ssdPeakC": 50.55984639334925,
            "dimmPeakC": 45.40676830906181,
            "coolantPeakC": 40.16601549160752,
            "cpuTailC": 67.81033000205147,
            "hotspotTailC": 82.4335007368966,
            "coolantTailC": 39.67893055426886,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 63.99332340081786,
            "subScores": {
              "thermal": 69.40454158818902,
              "acousticPower": 26.747626434805184,
              "airflowDust": 99.20524819253038,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9192.211405869666,
            "coolingJ": 575.9493181890424,
            "noiseMeanDba": 42.862761207322045,
            "noisePeakDba": 43.64509283190226,
            "dustIngressMg": 0.029284532417567705,
            "unfilteredIntakeCfmMean": 26.602218384041702,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.002010651016193891,
            "recirculationMeanC": 1.2712438161795157,
            "backflowCfmMean": 0.1562633920546011,
            "bypassPctMean": 12.391713494578706,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.20890416835332407,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 67.74040842441293,
            "hotspotStartC": 82.90999090957959,
            "cpuSwitchPeakC": 69.3461262864906,
            "hotspotSwitchPeakC": 82.90999090957959,
            "cpuSwitchEndC": 69.3461262864906,
            "hotspotSwitchEndC": 77.29893605270881,
            "cpuPeakC": 69.3959634164925,
            "hotspotPeakC": 82.90999090957959,
            "edgePeakC": 67.33515214124009,
            "vramPeakC": 68.86869717055771,
            "ssdPeakC": 50.41735683964586,
            "dimmPeakC": 45.39687676062276,
            "coolantPeakC": 39.76410795522255,
            "cpuTailC": 69.37684632502962,
            "hotspotTailC": 76.92623014835587,
            "coolantTailC": 39.752133639789605,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 17.83675095692481,
              "acousticPower": 8.991190949471047,
              "airflowDust": 89.99075483690628,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 24.653625648442937,
            "thermalViolationDegSec": 135.55716730191017,
            "lowMarginSec": 2,
            "heatJ": 11387.737300745013,
            "coolingJ": 1164.3891726528173,
            "noiseMeanDba": 46.51747387562975,
            "noisePeakDba": 46.86932214244724,
            "dustIngressMg": 0.04261569427555414,
            "unfilteredIntakeCfmMean": 39.957547418328,
            "maxNegativePressurePa": 0.6027221091469146,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.2570751327249179,
            "backflowCfmMean": 0.053176550754012473,
            "bypassPctMean": 12.551892944961782,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.002231535449530736,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.3959634164925,
            "hotspotStartC": 76.6822078998818,
            "cpuSwitchPeakC": 95.43324609865995,
            "hotspotSwitchPeakC": 82.30960388837298,
            "cpuSwitchEndC": 95.43324609865995,
            "hotspotSwitchEndC": 82.30960388837298,
            "cpuPeakC": 97.6178999833312,
            "hotspotPeakC": 83.44368551428799,
            "edgePeakC": 68.68003294291759,
            "vramPeakC": 70.30466614584361,
            "ssdPeakC": 51.33971128893054,
            "dimmPeakC": 47.06799261293882,
            "coolantPeakC": 45.341187882917176,
            "cpuTailC": 97.11168706821147,
            "hotspotTailC": 83.21826940690393,
            "coolantTailC": 44.94202249894176,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (28.7 CFM / 13% unfiltered)",
                "detail": "Case mean -0.60 Pa pulls ~4.29 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "alpha4",
      "profile": "Alpha 4",
      "scoredResults": {
        "rank": 6,
        "grade": "F",
        "averageScore": 47.88791055122484,
        "subScores": {
          "thermal": 57.27496300551519,
          "acousticPower": 36.87691968105335,
          "airflowDust": 95.57938792541944,
          "stability": 97.84701884319772,
          "faultResilience": 50.02576450841378,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 94.37112906253368,
        "thermalViolationDegSec": 433.3598190493443,
        "lowMarginSec": 9.75,
        "efficiency": 12.6998003281115,
        "noiseMeanDba": 40.98479969884633,
        "noisePeakDba": 44.9891575473857,
        "dustIngressMg": 0.37071097327258956,
        "unfilteredIntakeCfmMean": 28.11119763554767,
        "stagnantHotPctMean": 0.03082973411168827,
        "recirculationMeanC": 1.2081589217892834,
        "backflowCfmMean": 0.03010035993595537,
        "rpmReversals": 6,
        "rpmJitterPerMin": 0.14273981490107462,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 97.98684037980661,
          "hotspot": 88.27249545712549,
          "edge": 73.48807878689085,
          "vram": 75.18859331714924,
          "ssd": 52.32459839270833,
          "dimm": 47.699402701136634,
          "coolant": 45.63142092044762
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.4 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
          },
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (21.5 CFM / 15% unfiltered)",
            "detail": "Case mean -0.71 Pa pulls ~2.87 mg/hr of unfiltered dust."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.6 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (100% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.5 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 90.73123657470606,
            "subScores": {
              "thermal": 95.11942018579057,
              "acousticPower": 74.1753444847731,
              "airflowDust": 94.40692912022143,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 211.79132632090884,
            "coolingJ": 86.02064772900884,
            "noiseMeanDba": 27.455320673494654,
            "noisePeakDba": 27.45532067349465,
            "dustIngressMg": 0.005794873629408185,
            "unfilteredIntakeCfmMean": 11.579191956324609,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.09715945729088797,
            "backflowCfmMean": 0.00006923359520463102,
            "bypassPctMean": 13.933698561600124,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.24179183392593,
            "hotspotSwitchPeakC": 37.92937189709005,
            "cpuSwitchEndC": 44.24179183392593,
            "hotspotSwitchEndC": 37.92937189709005,
            "cpuPeakC": 44.24179183392593,
            "hotspotPeakC": 37.92937189709005,
            "edgePeakC": 37.023194981373564,
            "vramPeakC": 36.771461037019144,
            "ssdPeakC": 37.949377731709376,
            "dimmPeakC": 37.72434529856935,
            "coolantPeakC": 35.94868404752693,
            "cpuTailC": 43.48528959073572,
            "hotspotTailC": 37.419091507369785,
            "coolantTailC": 35.60084927087707,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 85.10154480784703,
            "subScores": {
              "thermal": 83.14978506419457,
              "acousticPower": 74.00927018564792,
              "airflowDust": 90.87968149179437,
              "stability": 99.39668524534265
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 877.3094029864486,
            "coolingJ": 115.67932273842158,
            "noiseMeanDba": 27.512649029331723,
            "noisePeakDba": 27.531591538120747,
            "dustIngressMg": 0.008502509389781398,
            "unfilteredIntakeCfmMean": 13.79437208021801,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.28688033124863127,
            "backflowCfmMean": 0.0016385694023666408,
            "bypassPctMean": 13.84863424979422,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 32.17678691505853,
            "cpuStartC": 44.24179183392593,
            "hotspotStartC": 37.92937189709005,
            "cpuSwitchPeakC": 67.20668883665519,
            "hotspotSwitchPeakC": 43.360972797956514,
            "cpuSwitchEndC": 67.20668883665519,
            "hotspotSwitchEndC": 43.360972797956514,
            "cpuPeakC": 67.20668883665519,
            "hotspotPeakC": 44.2449679744582,
            "edgePeakC": 41.88070948762276,
            "vramPeakC": 41.509296871954476,
            "ssdPeakC": 41.580450539274004,
            "dimmPeakC": 40.78721796646465,
            "coolantPeakC": 39.200262444145054,
            "cpuTailC": 61.632467842313126,
            "hotspotTailC": 43.35903511474154,
            "coolantTailC": 38.446542200582854,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 78.2565269850122,
            "subScores": {
              "thermal": 71.22115009375356,
              "acousticPower": 61.339057575082656,
              "airflowDust": 95.23346564745479,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6221.518754444527,
            "coolingJ": 259.10248418043926,
            "noiseMeanDba": 32.94647735260845,
            "noisePeakDba": 36.179311857089786,
            "dustIngressMg": 0.016983941391402628,
            "unfilteredIntakeCfmMean": 16.22180753842225,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.10071369054088322,
            "recirculationMeanC": 1.6026119604894626,
            "backflowCfmMean": 0.023586278326262065,
            "bypassPctMean": 12.564551154106901,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 59.596691023640844,
            "hotspotStartC": 44.2449679744582,
            "cpuSwitchPeakC": 70.42295187000248,
            "hotspotSwitchPeakC": 74.93478549821656,
            "cpuSwitchEndC": 70.42295187000248,
            "hotspotSwitchEndC": 74.93478549821656,
            "cpuPeakC": 71.64869885499147,
            "hotspotPeakC": 81.21635537446711,
            "edgePeakC": 67.82970325339551,
            "vramPeakC": 68.51658274529146,
            "ssdPeakC": 46.16975250785444,
            "dimmPeakC": 44.54554681752374,
            "coolantPeakC": 42.17064637332309,
            "cpuTailC": 71.35530657845278,
            "hotspotTailC": 79.99314816544096,
            "coolantTailC": 41.92017660463606,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 69.8902611823926,
            "subScores": {
              "thermal": 63.5805641580011,
              "acousticPower": 41.420167613812126,
              "airflowDust": 92.82558054741081,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11778.186261061157,
            "coolingJ": 435.44865935939464,
            "noiseMeanDba": 39.09066432717831,
            "noisePeakDba": 39.578101660415605,
            "dustIngressMg": 0.026297605511835197,
            "unfilteredIntakeCfmMean": 26.287757003431704,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.09351338622613481,
            "recirculationMeanC": 1.9925873149481315,
            "backflowCfmMean": 0.06618886158948424,
            "bypassPctMean": 12.125240785772865,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.64869885499147,
            "hotspotStartC": 81.21635537446711,
            "cpuSwitchPeakC": 71.64869885499147,
            "hotspotSwitchPeakC": 86.32250959160415,
            "cpuSwitchEndC": 70.48279875238687,
            "hotspotSwitchEndC": 86.32250959160415,
            "cpuPeakC": 71.64869885499147,
            "hotspotPeakC": 86.45721266330686,
            "edgePeakC": 70.77532153127773,
            "vramPeakC": 72.6659048383354,
            "ssdPeakC": 49.26568414212068,
            "dimmPeakC": 46.79574022337598,
            "coolantPeakC": 42.40557990098241,
            "cpuTailC": 70.46075889406373,
            "hotspotTailC": 86.43311630585471,
            "coolantTailC": 42.37553711956662,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 18.63599672247181,
              "acousticPower": 22.47600663260615,
              "airflowDust": 97.92179214006987,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 30.577498095845478,
            "thermalViolationDegSec": 133.42507248323335,
            "lowMarginSec": 1.5,
            "heatJ": 15967.386486364589,
            "coolingJ": 1037.1932001085909,
            "noiseMeanDba": 42.95146820106819,
            "noisePeakDba": 43.39699935142867,
            "dustIngressMg": 0.04255855427683429,
            "unfilteredIntakeCfmMean": 30.82547166438215,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02340584098001767,
            "recirculationMeanC": 1.825555321916226,
            "backflowCfmMean": 0.05050027675271848,
            "bypassPctMean": 12.440780754520915,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.005748849022751311,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 70.45302719468526,
            "hotspotStartC": 86.45721266330686,
            "cpuSwitchPeakC": 94.84639208591614,
            "hotspotSwitchPeakC": 86.45721266330686,
            "cpuSwitchEndC": 94.84639208591614,
            "hotspotSwitchEndC": 84.67396140938132,
            "cpuPeakC": 94.84670567462007,
            "hotspotPeakC": 86.45721266330686,
            "edgePeakC": 70.77532153127773,
            "vramPeakC": 72.6659048383354,
            "ssdPeakC": 50.001867911221325,
            "dimmPeakC": 47.04494595179905,
            "coolantPeakC": 43.01271330355291,
            "cpuTailC": 94.57563403554045,
            "hotspotTailC": 84.51689480896535,
            "coolantTailC": 42.0076070570792,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 62.3192403354642,
            "subScores": {
              "thermal": 76.68371921586416,
              "acousticPower": 22.938965115556254,
              "airflowDust": 99.34907610624316,
              "stability": 92.50168979061598
            }
          },
          "telemetry": {
            "overTargetSec": 0.3303340703902665,
            "thermalViolationDegSec": 0.7347299092565657,
            "lowMarginSec": 0.25,
            "heatJ": 6154.915852913544,
            "coolingJ": 730.693891048926,
            "noiseMeanDba": 42.68904030654887,
            "noisePeakDba": 43.18518800303422,
            "dustIngressMg": 0.032185450451829016,
            "unfilteredIntakeCfmMean": 33.7321384551684,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02064992935550483,
            "recirculationMeanC": 0.877183012507867,
            "backflowCfmMean": 0.0051930388761849185,
            "bypassPctMean": 13.575746022445188,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.000779997603487266,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.51498405534574,
            "hotspotStartC": 84.56769684299717,
            "cpuSwitchPeakC": 94.51498405534574,
            "hotspotSwitchPeakC": 84.56769684299717,
            "cpuSwitchEndC": 47.73737682058651,
            "hotspotSwitchEndC": 51.472275485090734,
            "cpuPeakC": 94.51498405534574,
            "hotspotPeakC": 84.56769684299717,
            "edgePeakC": 69.78869466487272,
            "vramPeakC": 71.54327257616454,
            "ssdPeakC": 49.97009096655829,
            "dimmPeakC": 45.9912185817757,
            "coolantPeakC": 41.960325099365704,
            "cpuTailC": 46.60660906139433,
            "hotspotTailC": 48.509233565982214,
            "coolantTailC": 37.66693115925032,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.0 °C combined above safe targets. Smallest margin -1.0 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.2 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 34.238768686812946,
              "acousticPower": 25.258898381533143,
              "airflowDust": 98.5063713078117,
              "stability": 92.2502022610263
            }
          },
          "telemetry": {
            "overTargetSec": 20.90697564978784,
            "thermalViolationDegSec": 79.11493909887935,
            "lowMarginSec": 2.75,
            "heatJ": 4988.554355779985,
            "coolingJ": 816.6363863855953,
            "noiseMeanDba": 42.29736440137336,
            "noisePeakDba": 42.644924442524584,
            "dustIngressMg": 0.03719336195812728,
            "unfilteredIntakeCfmMean": 33.38748094045476,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.31846995767294245,
            "backflowCfmMean": 0.0011643883454039792,
            "bypassPctMean": 14.480499630128797,
            "rpmReversals": 3,
            "rpmJitterPerMin": 1.1689753829667475,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.85197039967216,
            "hotspotStartC": 46.18101981654076,
            "cpuSwitchPeakC": 93.2396409659313,
            "hotspotSwitchPeakC": 46.18101981654076,
            "cpuSwitchEndC": 93.2396409659313,
            "hotspotSwitchEndC": 43.00599430463663,
            "cpuPeakC": 95.26199502166598,
            "hotspotPeakC": 46.18101981654076,
            "edgePeakC": 44.52867056226329,
            "vramPeakC": 46.4908864202842,
            "ssdPeakC": 49.6815776095074,
            "dimmPeakC": 45.0869066605891,
            "coolantPeakC": 41.396733020731155,
            "cpuTailC": 94.86323489892642,
            "hotspotTailC": 41.811312247505555,
            "coolantTailC": 41.10718645938574,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 65.4732660919478,
            "subScores": {
              "thermal": 74.21856321440337,
              "acousticPower": 23.67137174204889,
              "airflowDust": 98.66281195833697,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.39785065774067285,
            "thermalViolationDegSec": 1.026879805138534,
            "lowMarginSec": 0.25,
            "heatJ": 7009.422232684915,
            "coolingJ": 861.3590983541461,
            "noiseMeanDba": 42.52360036445134,
            "noisePeakDba": 42.585886994478884,
            "dustIngressMg": 0.037857078342217694,
            "unfilteredIntakeCfmMean": 33.832315650523306,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.01974423069956165,
            "recirculationMeanC": 0.9691079258497949,
            "backflowCfmMean": 0.0004901891077637762,
            "bypassPctMean": 13.7444265403528,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.26199502166598,
            "hotspotStartC": 41.38132346335652,
            "cpuSwitchPeakC": 95.26199502166598,
            "hotspotSwitchPeakC": 69.97005075583755,
            "cpuSwitchEndC": 49.93736514452559,
            "hotspotSwitchEndC": 69.97005075583755,
            "cpuPeakC": 95.26199502166598,
            "hotspotPeakC": 76.53160322127493,
            "edgePeakC": 64.48427101969742,
            "vramPeakC": 64.70205693359179,
            "ssdPeakC": 49.702861492447006,
            "dimmPeakC": 44.6495097873752,
            "coolantPeakC": 41.403058488603975,
            "cpuTailC": 48.302924454028606,
            "hotspotTailC": 74.90621574674516,
            "coolantTailC": 37.34835373964112,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.9 °C combined above safe targets. Smallest margin -1.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.3 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 72.3464409705487,
            "subScores": {
              "thermal": 79.89160777392145,
              "acousticPower": 38.43837644754364,
              "airflowDust": 94.265693639854,
              "stability": 92.20899301320712
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3519.876699390752,
            "coolingJ": 378.41662964821825,
            "noiseMeanDba": 39.366305100845416,
            "noisePeakDba": 41.908700887557416,
            "dustIngressMg": 0.021508118363070906,
            "unfilteredIntakeCfmMean": 32.274463374045084,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.029820128246929714,
            "recirculationMeanC": 1.1056893929410807,
            "backflowCfmMean": 0.004251958592976807,
            "bypassPctMean": 13.828459930667671,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0036997084239505434,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 47.8958284257737,
            "hotspotStartC": 76.53160322127493,
            "cpuSwitchPeakC": 47.8958284257737,
            "hotspotSwitchPeakC": 76.53160322127493,
            "cpuSwitchEndC": 45.116226006341726,
            "hotspotSwitchEndC": 50.8817119086191,
            "cpuPeakC": 47.8958284257737,
            "hotspotPeakC": 76.53160322127493,
            "edgePeakC": 64.48427101969742,
            "vramPeakC": 64.70205693359179,
            "ssdPeakC": 49.52038270269944,
            "dimmPeakC": 44.22880233405195,
            "coolantPeakC": 37.05259048509934,
            "cpuTailC": 45.137520061291646,
            "hotspotTailC": 50.934452207547686,
            "coolantTailC": 36.66766163344169,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.9 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (64% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 36.971585878885584,
              "acousticPower": 45.288869541846445,
              "airflowDust": 95.08663394060908,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 15.822827670996215,
            "thermalViolationDegSec": 60.32473612554023,
            "lowMarginSec": 2.75,
            "heatJ": 3686.0893191814976,
            "coolingJ": 377.79815764315043,
            "noiseMeanDba": 37.17389603632694,
            "noisePeakDba": 37.51008120688235,
            "dustIngressMg": 0.021974664485578006,
            "unfilteredIntakeCfmMean": 25.9509969383354,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.5680684921564748,
            "backflowCfmMean": 0.008450438877570653,
            "bypassPctMean": 14.832314355035281,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.1117728141582,
            "hotspotStartC": 48.46113136470843,
            "cpuSwitchPeakC": 93.51738169647115,
            "hotspotSwitchPeakC": 48.46113136470843,
            "cpuSwitchEndC": 93.51738169647115,
            "hotspotSwitchEndC": 44.79561530443027,
            "cpuPeakC": 95.81606227967144,
            "hotspotPeakC": 48.46113136470843,
            "edgePeakC": 46.75335677685537,
            "vramPeakC": 48.805110826658286,
            "ssdPeakC": 50.21917662595748,
            "dimmPeakC": 44.722331993858,
            "coolantPeakC": 42.22691877131513,
            "cpuTailC": 94.86051117432825,
            "hotspotTailC": 44.35735985468816,
            "coolantTailC": 41.50461800037799,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 61.70488305619387,
            "subScores": {
              "thermal": 68.39495989238769,
              "acousticPower": 22.054091094528943,
              "airflowDust": 99.07524842776479,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0.8208174456639724,
            "thermalViolationDegSec": 2.2843824004633135,
            "lowMarginSec": 0.75,
            "heatJ": 7245.748123740542,
            "coolingJ": 748.422794443211,
            "noiseMeanDba": 42.86341561682073,
            "noisePeakDba": 42.93853967014276,
            "dustIngressMg": 0.03262887474415932,
            "unfilteredIntakeCfmMean": 33.488251980579854,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.018476252581241172,
            "recirculationMeanC": 0.8771426344567097,
            "backflowCfmMean": 0.0028688166941630523,
            "bypassPctMean": 13.654771665166402,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.81606227967144,
            "hotspotStartC": 43.99175948386589,
            "cpuSwitchPeakC": 95.81606227967144,
            "hotspotSwitchPeakC": 73.58115563205902,
            "cpuSwitchEndC": 69.5895298059807,
            "hotspotSwitchEndC": 73.58115563205902,
            "cpuPeakC": 95.81606227967144,
            "hotspotPeakC": 77.92099396097991,
            "edgePeakC": 64.7423307657226,
            "vramPeakC": 64.93065864980466,
            "ssdPeakC": 50.34618212679277,
            "dimmPeakC": 44.762180820182444,
            "coolantPeakC": 42.235091347220774,
            "cpuTailC": 68.94446861376484,
            "hotspotTailC": 76.04796371151805,
            "coolantTailC": 39.695794459004254,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "3.9 °C combined above safe targets. Smallest margin -3.9 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.1 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 64.84214806471516,
            "subScores": {
              "thermal": 66.4205853372632,
              "acousticPower": 28.71449174846315,
              "airflowDust": 94.98826195180378,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9671.125523535806,
            "coolingJ": 618.3555585838914,
            "noiseMeanDba": 41.66236485214193,
            "noisePeakDba": 43.16538096322362,
            "dustIngressMg": 0.031793920224736066,
            "unfilteredIntakeCfmMean": 36.802767435725464,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02559504401695466,
            "recirculationMeanC": 1.6821085470202468,
            "backflowCfmMean": 0.05141099365282897,
            "bypassPctMean": 12.93037169158064,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.51770500062165,
            "hotspotStartC": 77.92099396097991,
            "cpuSwitchPeakC": 68.51770500062165,
            "hotspotSwitchPeakC": 85.02078117143846,
            "cpuSwitchEndC": 66.56270178144388,
            "hotspotSwitchEndC": 85.02078117143846,
            "cpuPeakC": 68.51770500062165,
            "hotspotPeakC": 85.94611815982165,
            "edgePeakC": 70.34806165558153,
            "vramPeakC": 71.95368801863229,
            "ssdPeakC": 50.16642165887608,
            "dimmPeakC": 44.80915366624812,
            "coolantPeakC": 39.557810344567514,
            "cpuTailC": 66.75434970243046,
            "hotspotTailC": 85.5670271736892,
            "coolantTailC": 39.3287256372514,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 73.55602691274603,
            "subScores": {
              "thermal": 66.25156440323858,
              "acousticPower": 48.56908162760838,
              "airflowDust": 96.99410780412299,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8364.036298821567,
            "coolingJ": 289.4814534652373,
            "noiseMeanDba": 36.80056648905543,
            "noisePeakDba": 38.13781093746255,
            "dustIngressMg": 0.020828074730781534,
            "unfilteredIntakeCfmMean": 22.81996474811484,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.03195304858167586,
            "recirculationMeanC": 1.6817796789680053,
            "backflowCfmMean": 0.10717842777461498,
            "bypassPctMean": 12.795451456369948,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0017135836121347065,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 67.04445608237023,
            "hotspotStartC": 85.94611815982165,
            "cpuSwitchPeakC": 70.24239481937711,
            "hotspotSwitchPeakC": 85.94611815982165,
            "cpuSwitchEndC": 70.24239481937711,
            "hotspotSwitchEndC": 82.00284892393323,
            "cpuPeakC": 71.03817918393673,
            "hotspotPeakC": 85.94611815982165,
            "edgePeakC": 70.34806165558153,
            "vramPeakC": 71.95368801863229,
            "ssdPeakC": 50.88665561906486,
            "dimmPeakC": 46.20389021458329,
            "coolantPeakC": 41.593933382105966,
            "cpuTailC": 70.68247410553246,
            "hotspotTailC": 81.83054614618074,
            "coolantTailC": 41.28919338826398,
            "issues": []
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 13.321689979908001,
              "acousticPower": 19.06700046444823,
              "airflowDust": 88.20074462817793,
              "stability": 93.39999999999988
            }
          },
          "telemetry": {
            "overTargetSec": 25.514825472109237,
            "thermalViolationDegSec": 156.44907922683296,
            "lowMarginSec": 1.5,
            "heatJ": 11826.65487113336,
            "coolingJ": 924.4585511256604,
            "noiseMeanDba": 44.16954310594649,
            "noisePeakDba": 44.9891575473857,
            "dustIngressMg": 0.03460394577282806,
            "unfilteredIntakeCfmMean": 32.49657391194438,
            "maxNegativePressurePa": 0.7074730397679794,
            "stagnantHotPctMean": 0.033374995471506706,
            "recirculationMeanC": 1.971146998210682,
            "backflowCfmMean": 0.06599460694973792,
            "bypassPctMean": 12.353013202992164,
            "rpmReversals": 3,
            "rpmJitterPerMin": 0.5564409178407989,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.03817918393673,
            "hotspotStartC": 81.70858448303632,
            "cpuSwitchPeakC": 96.43104126221819,
            "hotspotSwitchPeakC": 87.58130762738737,
            "cpuSwitchEndC": 96.43104126221819,
            "hotspotSwitchEndC": 87.58130762738737,
            "cpuPeakC": 97.98684037980661,
            "hotspotPeakC": 88.27249545712549,
            "edgePeakC": 73.48807878689085,
            "vramPeakC": 75.18859331714924,
            "ssdPeakC": 52.32459839270833,
            "dimmPeakC": 47.699402701136634,
            "coolantPeakC": 45.63142092044762,
            "cpuTailC": 97.64047541104762,
            "hotspotTailC": 88.19931635698323,
            "coolantTailC": 45.35972541575515,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (21.5 CFM / 15% unfiltered)",
                "detail": "Case mean -0.71 Pa pulls ~2.87 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.5 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "profileAlpha",
      "profile": "Beta.1 · alpha",
      "scoredResults": {
        "rank": 7,
        "grade": "F",
        "averageScore": 47.92608618198182,
        "subScores": {
          "thermal": 57.44488362740537,
          "acousticPower": 37.656164631940285,
          "airflowDust": 94.605070786319,
          "stability": 97.01525198110565,
          "faultResilience": 50.52491432386705,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 95.11968041111098,
        "thermalViolationDegSec": 433.34196959864335,
        "lowMarginSec": 10,
        "efficiency": 13.404766290467458,
        "noiseMeanDba": 41.10803915679487,
        "noisePeakDba": 45.89299667304395,
        "dustIngressMg": 0.385509175817891,
        "unfilteredIntakeCfmMean": 30.013650969233876,
        "stagnantHotPctMean": 0.01337332303070095,
        "recirculationMeanC": 0.9117437828035032,
        "backflowCfmMean": 0.036612783488835066,
        "rpmReversals": 8,
        "rpmJitterPerMin": 0.35869529445218956,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 98.02989070177156,
          "hotspot": 85.91712153599694,
          "edge": 70.99037619680574,
          "vram": 72.66886692227267,
          "ssd": 53.21917995346446,
          "dimm": 48.2771438163435,
          "coolant": 45.6773930282813
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (44.6 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
          },
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (35.4 CFM / 30% unfiltered)",
            "detail": "Case mean 0.09 Pa pulls ~3.18 mg/hr of unfiltered dust."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.4 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (96% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (2 reversals)",
            "detail": "Fans accumulated 2.6 normalized RPM/min of movement beyond the net speed change."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.5 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 90.70631622129378,
            "subScores": {
              "thermal": 95.11949802267644,
              "acousticPower": 74.06464309946104,
              "airflowDust": 94.4150133417628,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 212.19554848382583,
            "coolingJ": 86.2474815295114,
            "noiseMeanDba": 27.499477373574344,
            "noisePeakDba": 27.671746989142182,
            "dustIngressMg": 0.005810234212598462,
            "unfilteredIntakeCfmMean": 11.610488294368235,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.0971668952772608,
            "backflowCfmMean": 0.00006377443166787164,
            "bypassPctMean": 13.931657537975362,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.24142126051477,
            "hotspotSwitchPeakC": 37.929389157906954,
            "cpuSwitchEndC": 44.24142126051477,
            "hotspotSwitchEndC": 37.929389157906954,
            "cpuPeakC": 44.24142126051477,
            "hotspotPeakC": 37.929389157906954,
            "edgePeakC": 37.02323369759698,
            "vramPeakC": 36.77147011613829,
            "ssdPeakC": 37.9496282892855,
            "dimmPeakC": 37.72349880599071,
            "coolantPeakC": 35.947430903145175,
            "cpuTailC": 43.485251675247,
            "hotspotTailC": 37.41909244578102,
            "coolantTailC": 35.600684582077776,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 83.36067807324581,
            "subScores": {
              "thermal": 83.2488795576759,
              "acousticPower": 70.05313396722632,
              "airflowDust": 92.0569255369447,
              "stability": 92.73118119157614
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 956.5905395494781,
            "coolingJ": 129.01983249909085,
            "noiseMeanDba": 29.087670115831756,
            "noisePeakDba": 29.472832263486495,
            "dustIngressMg": 0.009518758976503307,
            "unfilteredIntakeCfmMean": 15.04953455953722,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2878760872738443,
            "backflowCfmMean": 0.0016808043543512622,
            "bypassPctMean": 13.8652333264453,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 387.6703364492728,
            "cpuStartC": 44.24142126051477,
            "hotspotStartC": 37.929389157906954,
            "cpuSwitchPeakC": 67.08627891611829,
            "hotspotSwitchPeakC": 43.36597725196873,
            "cpuSwitchEndC": 67.08627891611829,
            "hotspotSwitchEndC": 43.36597725196873,
            "cpuPeakC": 67.08627891611829,
            "hotspotPeakC": 44.249996044975845,
            "edgePeakC": 41.88590986744689,
            "vramPeakC": 41.513937680074,
            "ssdPeakC": 41.51713463084233,
            "dimmPeakC": 40.674250650436385,
            "coolantPeakC": 38.90657792302922,
            "cpuTailC": 61.50604021331803,
            "hotspotTailC": 43.36342261236386,
            "coolantTailC": 38.26197055457899,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.9274762828676,
            "subScores": {
              "thermal": 72.41725284403194,
              "acousticPower": 51.557219277750775,
              "airflowDust": 97.93421259297325,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6836.537008108397,
            "coolingJ": 350.22517244238765,
            "noiseMeanDba": 36.40681079402611,
            "noisePeakDba": 39.16810765222333,
            "dustIngressMg": 0.023665361483211717,
            "unfilteredIntakeCfmMean": 21.01085153559285,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.018929101909212733,
            "recirculationMeanC": 1.011623806744228,
            "backflowCfmMean": 0.029794522465363724,
            "bypassPctMean": 13.08550186311879,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 59.37246864065654,
            "hotspotStartC": 44.249996044975845,
            "cpuSwitchPeakC": 69.7112535149742,
            "hotspotSwitchPeakC": 73.99790301271713,
            "cpuSwitchEndC": 69.7112535149742,
            "hotspotSwitchEndC": 73.99790301271713,
            "cpuPeakC": 70.58225128193551,
            "hotspotPeakC": 78.62909696447089,
            "edgePeakC": 65.14778408817806,
            "vramPeakC": 66.12227455286434,
            "ssdPeakC": 45.70236578513172,
            "dimmPeakC": 43.8780328685763,
            "coolantPeakC": 41.044543730398175,
            "cpuTailC": 70.37124714801803,
            "hotspotTailC": 77.77025078747992,
            "coolantTailC": 40.8808746778164,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 66.18664277954488,
            "subScores": {
              "thermal": 66.11306152705781,
              "acousticPower": 32.92840403111598,
              "airflowDust": 96.42485910775265,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11822.086567675085,
            "coolingJ": 565.182597702442,
            "noiseMeanDba": 41.45042127756647,
            "noisePeakDba": 41.955241620308705,
            "dustIngressMg": 0.03441063715320274,
            "unfilteredIntakeCfmMean": 32.44450273507243,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.015125167554251353,
            "recirculationMeanC": 1.1564110905247627,
            "backflowCfmMean": 0.07989148909063146,
            "bypassPctMean": 13.100150547180725,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00026012534604311077,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 70.58225128193551,
            "hotspotStartC": 78.62909696447089,
            "cpuSwitchPeakC": 70.58225128193551,
            "hotspotSwitchPeakC": 83.34138365066003,
            "cpuSwitchEndC": 69.24971465126085,
            "hotspotSwitchEndC": 83.34138365066003,
            "cpuPeakC": 70.58225128193551,
            "hotspotPeakC": 83.59607036714416,
            "edgePeakC": 67.9210627868191,
            "vramPeakC": 69.8016483301544,
            "ssdPeakC": 48.263936373804604,
            "dimmPeakC": 45.98470103052783,
            "coolantPeakC": 41.215464675029004,
            "cpuTailC": 69.27622574530022,
            "hotspotTailC": 83.57526228026526,
            "coolantTailC": 41.20452284060437,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 22.670692230967845,
              "acousticPower": 16.860368365820023,
              "airflowDust": 99.15256759695907,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 29.70044935415803,
            "thermalViolationDegSec": 115.02127411092364,
            "lowMarginSec": 2,
            "heatJ": 15676.042017710433,
            "coolingJ": 1170.4309334260683,
            "noiseMeanDba": 44.141183886907996,
            "noisePeakDba": 44.552395716272386,
            "dustIngressMg": 0.05036816752389578,
            "unfilteredIntakeCfmMean": 36.76893830326625,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.016302575806977537,
            "recirculationMeanC": 1.1313777790642572,
            "backflowCfmMean": 0.054119211854830984,
            "bypassPctMean": 13.364574199124549,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0036295990260298504,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.28846821755118,
            "hotspotStartC": 83.59260548951688,
            "cpuSwitchPeakC": 94.08432296373734,
            "hotspotSwitchPeakC": 83.59260548951688,
            "cpuSwitchEndC": 94.08432296373734,
            "hotspotSwitchEndC": 81.68891206040193,
            "cpuPeakC": 94.398044758151,
            "hotspotPeakC": 83.59260548951688,
            "edgePeakC": 67.90326249671202,
            "vramPeakC": 69.8016483301544,
            "ssdPeakC": 49.20004137418297,
            "dimmPeakC": 46.20123092580265,
            "coolantPeakC": 41.88355597314722,
            "cpuTailC": 94.37412787051888,
            "hotspotTailC": 81.73056205311707,
            "coolantTailC": 41.86649207795559,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.4 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 62.70951493669408,
            "subScores": {
              "thermal": 77.54573791371936,
              "acousticPower": 30.139576653500118,
              "airflowDust": 92.10036054774406,
              "stability": 91.28946060818393
            }
          },
          "telemetry": {
            "overTargetSec": 0.32157589490259525,
            "thermalViolationDegSec": 0.6973585198560017,
            "lowMarginSec": 0.25,
            "heatJ": 5594.951537327115,
            "coolingJ": 617.8352494975105,
            "noiseMeanDba": 41.82794878681692,
            "noisePeakDba": 44.24435911040146,
            "dustIngressMg": 0.03268007781573147,
            "unfilteredIntakeCfmMean": 39.87096825469186,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.00679273991957396,
            "recirculationMeanC": 0.8147984326084158,
            "backflowCfmMean": 0.05201067555666623,
            "bypassPctMean": 14.266337006111613,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00002669524801177991,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.398044758151,
            "hotspotStartC": 81.73772566297247,
            "cpuSwitchPeakC": 94.398044758151,
            "hotspotSwitchPeakC": 81.73772566297247,
            "cpuSwitchEndC": 47.71628160731044,
            "hotspotSwitchEndC": 48.9674842284158,
            "cpuPeakC": 94.398044758151,
            "hotspotPeakC": 81.73772566297247,
            "edgePeakC": 66.92387865161969,
            "vramPeakC": 68.7298796060928,
            "ssdPeakC": 49.32394602992044,
            "dimmPeakC": 45.59108336787695,
            "coolantPeakC": 41.88355597314722,
            "cpuTailC": 46.68481411642888,
            "hotspotTailC": 47.211710435351165,
            "coolantTailC": 37.82552994415592,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.9 °C combined above safe targets. Smallest margin -0.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.3 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (96% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (43.6 CFM / 22% unfiltered)",
                "detail": "Case mean 0.38 Pa pulls ~4.60 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 32.07372561535411,
              "acousticPower": 32.75446038585633,
              "airflowDust": 96.27109869891012,
              "stability": 93.17506137303543
            }
          },
          "telemetry": {
            "overTargetSec": 21.687319407138343,
            "thermalViolationDegSec": 86.98544795612038,
            "lowMarginSec": 2.5,
            "heatJ": 4960.612040256697,
            "coolingJ": 702.9127180974064,
            "noiseMeanDba": 41.383283711146255,
            "noisePeakDba": 42.38418861596757,
            "dustIngressMg": 0.03172574130293552,
            "unfilteredIntakeCfmMean": 28.491286390488003,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.43892733782635013,
            "backflowCfmMean": 0.008305558669885795,
            "bypassPctMean": 15.07453523180868,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.6243828429634883,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.0900441562902,
            "hotspotStartC": 46.00203848773444,
            "cpuSwitchPeakC": 93.70851767632074,
            "hotspotSwitchPeakC": 46.00203848773444,
            "cpuSwitchEndC": 93.70851767632074,
            "hotspotSwitchEndC": 44.256820088125316,
            "cpuPeakC": 95.38449745398695,
            "hotspotPeakC": 46.00203848773444,
            "edgePeakC": 44.680718334568894,
            "vramPeakC": 45.80929266914453,
            "ssdPeakC": 49.93315777134103,
            "dimmPeakC": 45.225651685980786,
            "coolantPeakC": 41.485165914278525,
            "cpuTailC": 95.05937426463129,
            "hotspotTailC": 42.738841687611824,
            "coolantTailC": 41.250010685361346,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (48% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (31.1 CFM / 26% unfiltered)",
                "detail": "Case mean 0.10 Pa pulls ~3.02 mg/hr of unfiltered dust."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.7 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 69.06328425039786,
            "subScores": {
              "thermal": 73.90928795626327,
              "acousticPower": 32.45210746646383,
              "airflowDust": 95.32951875079408,
              "stability": 97.79999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.40724610203879197,
            "thermalViolationDegSec": 1.0752758814705006,
            "lowMarginSec": 0.25,
            "heatJ": 7061.248486362776,
            "coolingJ": 677.2355896505794,
            "noiseMeanDba": 40.95429211596387,
            "noisePeakDba": 42.54353755273722,
            "dustIngressMg": 0.03582515241660282,
            "unfilteredIntakeCfmMean": 34.728390794009215,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02191790747382529,
            "recirculationMeanC": 0.9062661181058901,
            "backflowCfmMean": 0.010955578324005868,
            "bypassPctMean": 13.710644682664576,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.059402331528162315,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.38449745398695,
            "hotspotStartC": 42.178493813383255,
            "cpuSwitchPeakC": 95.38449745398695,
            "hotspotSwitchPeakC": 70.54873854517422,
            "cpuSwitchEndC": 49.968210685854544,
            "hotspotSwitchEndC": 70.54873854517422,
            "cpuPeakC": 95.38449745398695,
            "hotspotPeakC": 75.71065325175161,
            "edgePeakC": 63.44098561845544,
            "vramPeakC": 64.15722174497883,
            "ssdPeakC": 50.10731709595617,
            "dimmPeakC": 44.90154920901224,
            "coolantPeakC": 41.48941607691873,
            "cpuTailC": 48.63579547743356,
            "hotspotTailC": 74.70267689102155,
            "coolantTailC": 37.8229718937843,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "2.0 °C combined above safe targets. Smallest margin -2.0 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.2 °C left on CPU)."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (36.7 CFM / 22% unfiltered)",
                "detail": "Case mean 0.33 Pa pulls ~3.88 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 73.98308732253375,
            "subScores": {
              "thermal": 78.09885615870374,
              "acousticPower": 59.1517578753083,
              "airflowDust": 79.64140065292224,
              "stability": 91.79292830386979
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3274.5964546057653,
            "coolingJ": 177.4816170978869,
            "noiseMeanDba": 34.192939857008184,
            "noisePeakDba": 37.457936729677556,
            "dustIngressMg": 0.01737433478326819,
            "unfilteredIntakeCfmMean": 33.27329451375274,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.016030866210194547,
            "recirculationMeanC": 0.9244986043935824,
            "backflowCfmMean": 0.03468607837687634,
            "bypassPctMean": 13.799097291787184,
            "rpmReversals": 2,
            "rpmJitterPerMin": 0.1711069635485412,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.54031075977171,
            "hotspotStartC": 75.71065325175161,
            "cpuSwitchPeakC": 48.54031075977171,
            "hotspotSwitchPeakC": 75.71065325175161,
            "cpuSwitchEndC": 46.66798716894237,
            "hotspotSwitchEndC": 49.11033922386569,
            "cpuPeakC": 48.54031075977171,
            "hotspotPeakC": 75.71065325175161,
            "edgePeakC": 63.44098561845544,
            "vramPeakC": 64.15722174497883,
            "ssdPeakC": 51.17094125118711,
            "dimmPeakC": 46.063012672425316,
            "coolantPeakC": 38.10133271276536,
            "cpuTailC": 46.669649966795404,
            "hotspotTailC": 49.23007966236689,
            "coolantTailC": 38.091995284004234,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (35.4 CFM / 30% unfiltered)",
                "detail": "Case mean 0.09 Pa pulls ~3.18 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 33.28799193024523,
              "acousticPower": 45.84693726046473,
              "airflowDust": 97.25701478014317,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.742076875200716,
            "thermalViolationDegSec": 70.63250006579727,
            "lowMarginSec": 2.5,
            "heatJ": 3851.6741417764374,
            "coolingJ": 369.01402904440107,
            "noiseMeanDba": 37.031363024212574,
            "noisePeakDba": 37.13129206473827,
            "dustIngressMg": 0.01967871344480994,
            "unfilteredIntakeCfmMean": 21.974519081538748,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.6406425484153757,
            "backflowCfmMean": 0.009115118292888347,
            "bypassPctMean": 14.990461676251094,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.678270521929505,
            "hotspotStartC": 47.41949654819677,
            "cpuSwitchPeakC": 94.19951313661869,
            "hotspotSwitchPeakC": 47.41949654819677,
            "cpuSwitchEndC": 94.19951313661869,
            "hotspotSwitchEndC": 45.13749548266305,
            "cpuPeakC": 96.17267825207597,
            "hotspotPeakC": 47.41949654819677,
            "edgePeakC": 45.921961278278246,
            "vramPeakC": 47.514101911312274,
            "ssdPeakC": 51.7987062747179,
            "dimmPeakC": 46.07250830914332,
            "coolantPeakC": 42.51251205878882,
            "cpuTailC": 95.35872062797259,
            "hotspotTailC": 44.66132275740979,
            "coolantTailC": 41.90449624169003,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.8 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 62.2192119170495,
            "subScores": {
              "thermal": 67.94141691267964,
              "acousticPower": 26.201187529188072,
              "airflowDust": 97.65652724553829,
              "stability": 90.5438570719603
            }
          },
          "telemetry": {
            "overTargetSec": 0.8760773930038006,
            "thermalViolationDegSec": 2.578589451060849,
            "lowMarginSec": 0.75,
            "heatJ": 7263.515078373355,
            "coolingJ": 669.9907687829688,
            "noiseMeanDba": 42.1439536659266,
            "noisePeakDba": 42.877172874134395,
            "dustIngressMg": 0.03196762028830389,
            "unfilteredIntakeCfmMean": 34.04444216431019,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.019237039452233456,
            "recirculationMeanC": 0.8620920549182053,
            "backflowCfmMean": 0.008963273380819791,
            "bypassPctMean": 13.591439900174706,
            "rpmReversals": 2,
            "rpmJitterPerMin": 2.6057653314427514,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 96.17267825207597,
            "hotspotStartC": 44.24937076919777,
            "cpuSwitchPeakC": 96.17267825207597,
            "hotspotSwitchPeakC": 73.68876336870339,
            "cpuSwitchEndC": 69.69861719396253,
            "hotspotSwitchEndC": 73.68876336870339,
            "cpuPeakC": 96.17267825207597,
            "hotspotPeakC": 77.73122810024817,
            "edgePeakC": 64.46325519856731,
            "vramPeakC": 64.83258641346254,
            "ssdPeakC": 51.83135016214088,
            "dimmPeakC": 45.91888386060502,
            "coolantPeakC": 42.51519263625793,
            "cpuTailC": 69.11490472930078,
            "hotspotTailC": 76.06579118500777,
            "coolantTailC": 39.945861641503186,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "4.2 °C combined above safe targets. Smallest margin -4.2 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.8 °C left on CPU)."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (2 reversals)",
                "detail": "Fans accumulated 2.6 normalized RPM/min of movement beyond the net speed change."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 70.50640375320475,
            "subScores": {
              "thermal": 65.56611446749517,
              "acousticPower": 42.10348459657481,
              "airflowDust": 90.88279856068196,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9366.903982711536,
            "coolingJ": 375.597954044964,
            "noiseMeanDba": 38.5769638390194,
            "noisePeakDba": 38.980297457832755,
            "dustIngressMg": 0.026151740425721794,
            "unfilteredIntakeCfmMean": 33.414185843783976,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02516030866210193,
            "recirculationMeanC": 1.6709130683933557,
            "backflowCfmMean": 0.06115670223745858,
            "bypassPctMean": 12.862428930724985,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.8788892991498,
            "hotspotStartC": 77.73122810024817,
            "cpuSwitchPeakC": 68.8788892991498,
            "hotspotSwitchPeakC": 84.90866174074742,
            "cpuSwitchEndC": 68.60381631965814,
            "hotspotSwitchEndC": 84.90866174074742,
            "cpuPeakC": 69.03215755863505,
            "hotspotPeakC": 85.91712153599694,
            "edgePeakC": 70.32672274308102,
            "vramPeakC": 71.90710195123263,
            "ssdPeakC": 51.916425104743894,
            "dimmPeakC": 46.5865091324147,
            "coolantPeakC": 41.05243140410683,
            "cpuTailC": 68.84426611186466,
            "hotspotTailC": 85.50380825402857,
            "coolantTailC": 40.89688581451083,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (40.7 CFM / 22% unfiltered)",
                "detail": "Case mean 0.47 Pa pulls ~4.30 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 69.37404162521396,
            "subScores": {
              "thermal": 66.6592695289085,
              "acousticPower": 37.362290083718655,
              "airflowDust": 99.04346356448103,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9115.345994860798,
            "coolingJ": 389.8249015986618,
            "noiseMeanDba": 40.52375938259221,
            "noisePeakDba": 41.96711299048209,
            "dustIngressMg": 0.0257209679412415,
            "unfilteredIntakeCfmMean": 26.177853002475004,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.019671774807086168,
            "recirculationMeanC": 1.1273896049695729,
            "backflowCfmMean": 0.12862917545011454,
            "bypassPctMean": 13.220728069012564,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.46795089275751345,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.03215755863505,
            "hotspotStartC": 85.91712153599694,
            "cpuSwitchPeakC": 71.06671147528841,
            "hotspotSwitchPeakC": 85.91712153599694,
            "cpuSwitchEndC": 71.06671147528841,
            "hotspotSwitchEndC": 79.75552847787652,
            "cpuPeakC": 71.22073836785957,
            "hotspotPeakC": 85.91712153599694,
            "edgePeakC": 70.32672274308102,
            "vramPeakC": 71.90710195123263,
            "ssdPeakC": 52.20279999434597,
            "dimmPeakC": 47.17092979648532,
            "coolantPeakC": 41.61394627388162,
            "cpuTailC": 71.155007409632,
            "hotspotTailC": 79.41832932842013,
            "coolantTailC": 41.56260234563776,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 13.658266804797666,
              "acousticPower": 14.240569219670892,
              "airflowDust": 90.26748184038213,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 25.38493538466871,
            "thermalViolationDegSec": 156.35152361341468,
            "lowMarginSec": 1.75,
            "heatJ": 11831.42705455116,
            "coolingJ": 1016.6835111907494,
            "noiseMeanDba": 45.273202405007076,
            "noisePeakDba": 45.89299667304395,
            "dustIngressMg": 0.0406116680498639,
            "unfilteredIntakeCfmMean": 38.00519016499505,
            "maxNegativePressurePa": 0.22916357057841694,
            "stagnantHotPctMean": 0.017978118320472407,
            "recirculationMeanC": 1.1396839288287373,
            "backflowCfmMean": 0.012530373598695018,
            "bypassPctMean": 13.34222272915147,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0003225085609873236,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.22073836785957,
            "hotspotStartC": 79.23090521114207,
            "cpuSwitchPeakC": 96.4428554348518,
            "hotspotSwitchPeakC": 84.86526436469853,
            "cpuSwitchEndC": 96.4428554348518,
            "hotspotSwitchEndC": 84.86526436469853,
            "cpuPeakC": 98.02989070177156,
            "hotspotPeakC": 85.77408265635721,
            "edgePeakC": 70.99037619680574,
            "vramPeakC": 72.66886692227267,
            "ssdPeakC": 53.21917995346446,
            "dimmPeakC": 48.2771438163435,
            "coolantPeakC": 45.6773930282813,
            "cpuTailC": 97.676019874707,
            "hotspotTailC": 85.62076160921526,
            "coolantTailC": 45.40058508387873,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (26.7 CFM / 15% unfiltered)",
                "detail": "Case mean -0.23 Pa pulls ~3.63 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.9 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.5 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "alpha3",
      "profile": "Alpha 3",
      "scoredResults": {
        "rank": 8,
        "grade": "F",
        "averageScore": 48.074344672018334,
        "subScores": {
          "thermal": 56.84120561969416,
          "acousticPower": 37.05315132216932,
          "airflowDust": 95.37873468810626,
          "stability": 98.24419880494085,
          "faultResilience": 50.113641680330396,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 95.24728557558372,
        "thermalViolationDegSec": 457.2260455052784,
        "lowMarginSec": 9.5,
        "efficiency": 12.800972666907418,
        "noiseMeanDba": 40.93390959267718,
        "noisePeakDba": 44.868901617002194,
        "dustIngressMg": 0.374094200012918,
        "unfilteredIntakeCfmMean": 28.625280524044577,
        "stagnantHotPctMean": 0.020270280329862896,
        "recirculationMeanC": 1.1122807862709077,
        "backflowCfmMean": 0.02506450343157581,
        "rpmReversals": 5,
        "rpmJitterPerMin": 0.13851584686884144,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 0,
        "peakTemps": {
          "cpu": 98.19899256586466,
          "hotspot": 88.15448020102815,
          "edge": 73.347194041014,
          "vram": 75.09910297668122,
          "ssd": 52.749632193885645,
          "dimm": 48.05958338831572,
          "coolant": 45.80291589980039
        },
        "badFindings": [
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
          },
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.4 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (22.7 CFM / 16% unfiltered)",
            "detail": "Case mean -0.71 Pa pulls ~2.87 mg/hr of unfiltered dust."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.4 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (100% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 49.6 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 90.73123657470606,
            "subScores": {
              "thermal": 95.11942018579057,
              "acousticPower": 74.1753444847731,
              "airflowDust": 94.40692912022143,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 211.79132632090884,
            "coolingJ": 86.02064772900884,
            "noiseMeanDba": 27.455320673494654,
            "noisePeakDba": 27.45532067349465,
            "dustIngressMg": 0.005794873629408185,
            "unfilteredIntakeCfmMean": 11.579191956324609,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.09715945729088797,
            "backflowCfmMean": 0.00006923359520463102,
            "bypassPctMean": 13.933698561600124,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.24179183392593,
            "hotspotSwitchPeakC": 37.92937189709005,
            "cpuSwitchEndC": 44.24179183392593,
            "hotspotSwitchEndC": 37.92937189709005,
            "cpuPeakC": 44.24179183392593,
            "hotspotPeakC": 37.92937189709005,
            "edgePeakC": 37.023194981373564,
            "vramPeakC": 36.771461037019144,
            "ssdPeakC": 37.949377731709376,
            "dimmPeakC": 37.72434529856935,
            "coolantPeakC": 35.94868404752693,
            "cpuTailC": 43.48528959073572,
            "hotspotTailC": 37.419091507369785,
            "coolantTailC": 35.60084927087707,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 84.48062887241375,
            "subScores": {
              "thermal": 83.1694736278879,
              "acousticPower": 73.01012231386342,
              "airflowDust": 90.73104812790739,
              "stability": 97.15125275218689
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 895.8488843724524,
            "coolingJ": 118.63998178163207,
            "noiseMeanDba": 27.909394833287983,
            "noisePeakDba": 28.090347522752484,
            "dustIngressMg": 0.008785825911182316,
            "unfilteredIntakeCfmMean": 14.293240808188218,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.28701971323876113,
            "backflowCfmMean": 0.0016202318665368659,
            "bypassPctMean": 13.84764924202671,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 151.9331865500326,
            "cpuStartC": 44.24179183392593,
            "hotspotStartC": 37.92937189709005,
            "cpuSwitchPeakC": 67.182572286688,
            "hotspotSwitchPeakC": 43.36160308425641,
            "cpuSwitchEndC": 67.182572286688,
            "hotspotSwitchEndC": 43.36160308425641,
            "cpuPeakC": 67.182572286688,
            "hotspotPeakC": 44.24559992726635,
            "edgePeakC": 41.881434471174224,
            "vramPeakC": 41.50987553824729,
            "ssdPeakC": 41.56982782071443,
            "dimmPeakC": 40.763220811331685,
            "coolantPeakC": 39.13229215308104,
            "cpuTailC": 61.60674980274941,
            "hotspotTailC": 43.35960497464229,
            "coolantTailC": 38.406515661931806,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 78.12160362854482,
            "subScores": {
              "thermal": 71.26740241718045,
              "acousticPower": 61.17962965507496,
              "airflowDust": 94.65765772227331,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6146.374779767008,
            "coolingJ": 256.2598703799338,
            "noiseMeanDba": 32.881128228080115,
            "noisePeakDba": 35.89438449947093,
            "dustIngressMg": 0.01747530424231095,
            "unfilteredIntakeCfmMean": 17.174505222070657,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.0454660725283484,
            "recirculationMeanC": 1.4341141121710905,
            "backflowCfmMean": 0.02055692510167926,
            "bypassPctMean": 12.716581729603774,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 59.54651934182124,
            "hotspotStartC": 44.24559992726635,
            "cpuSwitchPeakC": 70.39735567680279,
            "hotspotSwitchPeakC": 74.82758783294231,
            "cpuSwitchEndC": 70.39735567680279,
            "hotspotSwitchEndC": 74.82758783294231,
            "cpuPeakC": 71.87215424185187,
            "hotspotPeakC": 81.08230909761046,
            "edgePeakC": 67.70490028778876,
            "vramPeakC": 68.37098932774065,
            "ssdPeakC": 46.295606739207706,
            "dimmPeakC": 44.67409988123497,
            "coolantPeakC": 42.44699946395517,
            "cpuTailC": 71.492153553946,
            "hotspotTailC": 79.81975665715923,
            "coolantTailC": 42.11284305803933,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 70.00509535916713,
            "subScores": {
              "thermal": 63.25851014302564,
              "acousticPower": 42.99639230221763,
              "airflowDust": 91.91278574712331,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11575.928797789955,
            "coolingJ": 409.2650738957331,
            "noiseMeanDba": 38.65816879739059,
            "noisePeakDba": 39.10595283767274,
            "dustIngressMg": 0.026195594924487215,
            "unfilteredIntakeCfmMean": 27.18540038502317,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.026536970619135593,
            "recirculationMeanC": 1.7647573393880873,
            "backflowCfmMean": 0.056961900535230314,
            "bypassPctMean": 12.438840508280352,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.87215424185187,
            "hotspotStartC": 81.08230909761046,
            "cpuSwitchPeakC": 71.87215424185187,
            "hotspotSwitchPeakC": 86.21616070148453,
            "cpuSwitchEndC": 71.02011393809458,
            "hotspotSwitchEndC": 86.21616070148453,
            "cpuPeakC": 71.87215424185187,
            "hotspotPeakC": 86.39379664894608,
            "edgePeakC": 70.71588754422858,
            "vramPeakC": 72.59608330392389,
            "ssdPeakC": 49.810519657751684,
            "dimmPeakC": 47.208531324388936,
            "coolantPeakC": 43.34368441328607,
            "cpuTailC": 71.26756025294979,
            "hotspotTailC": 86.35624586029971,
            "coolantTailC": 43.25480747846328,
            "issues": []
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 16.471534518234154,
              "acousticPower": 21.954385554570333,
              "airflowDust": 98.34209621602312,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 31.077084806804393,
            "thermalViolationDegSec": 144.69774630359004,
            "lowMarginSec": 1.25,
            "heatJ": 16214.694389730821,
            "coolingJ": 1053.0429301036013,
            "noiseMeanDba": 43.034466225771524,
            "noisePeakDba": 43.417742681748706,
            "dustIngressMg": 0.043769761666536615,
            "unfilteredIntakeCfmMean": 31.73131296972443,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.024065707143633475,
            "recirculationMeanC": 1.6428113023895206,
            "backflowCfmMean": 0.04522790752469881,
            "bypassPctMean": 12.746290067180553,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.005092802056859078,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.3670881105438,
            "hotspotStartC": 86.39379664894608,
            "cpuSwitchPeakC": 95.27808247368128,
            "hotspotSwitchPeakC": 86.39379664894608,
            "cpuSwitchEndC": 95.24940803670609,
            "hotspotSwitchEndC": 84.56445909084316,
            "cpuPeakC": 95.27808247368128,
            "hotspotPeakC": 86.39379664894608,
            "edgePeakC": 70.71588754422858,
            "vramPeakC": 72.59608330392389,
            "ssdPeakC": 50.594879936066526,
            "dimmPeakC": 47.447797023294676,
            "coolantPeakC": 43.857336715084806,
            "cpuTailC": 94.70246805006549,
            "hotspotTailC": 84.38394788422893,
            "coolantTailC": 42.10499156554461,
            "issues": [
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.4 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 65.09616890246474,
            "subScores": {
              "thermal": 76.33514961888798,
              "acousticPower": 22.449242254357262,
              "airflowDust": 99.32759723643933,
              "stability": 97.00673033065272
            }
          },
          "telemetry": {
            "overTargetSec": 0.3368388989504116,
            "thermalViolationDegSec": 0.7629351855939265,
            "lowMarginSec": 0.25,
            "heatJ": 6201.168896811784,
            "coolingJ": 739.325386824694,
            "noiseMeanDba": 42.799257641702404,
            "noisePeakDba": 43.1738309833125,
            "dustIngressMg": 0.032902474546665644,
            "unfilteredIntakeCfmMean": 34.53829303545456,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.019834800565155963,
            "recirculationMeanC": 0.8230077500855509,
            "backflowCfmMean": 0.004894070272695931,
            "bypassPctMean": 13.736491463826304,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0006971606195171015,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.60055713046323,
            "hotspotStartC": 84.43633654624173,
            "cpuSwitchPeakC": 94.60055713046323,
            "hotspotSwitchPeakC": 84.43633654624173,
            "cpuSwitchEndC": 47.764935873389966,
            "hotspotSwitchEndC": 51.147042018450094,
            "cpuPeakC": 94.60055713046323,
            "hotspotPeakC": 84.43633654624173,
            "edgePeakC": 69.6594243141781,
            "vramPeakC": 71.41160661037608,
            "ssdPeakC": 50.4395111548909,
            "dimmPeakC": 46.215683988498675,
            "coolantPeakC": 42.02640808185562,
            "cpuTailC": 46.6247930210843,
            "hotspotTailC": 48.1702996326081,
            "coolantTailC": 37.680179558159644,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.1 °C combined above safe targets. Smallest margin -1.1 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.1 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 34.21366736054294,
              "acousticPower": 25.33282678648066,
              "airflowDust": 98.3331644410971,
              "stability": 92.7211069999189
            }
          },
          "telemetry": {
            "overTargetSec": 20.922079379260143,
            "thermalViolationDegSec": 79.04321977809195,
            "lowMarginSec": 2.75,
            "heatJ": 4955.603216529086,
            "coolingJ": 814.860045759167,
            "noiseMeanDba": 42.28109490675209,
            "noisePeakDba": 42.688717592282465,
            "dustIngressMg": 0.0372217336275376,
            "unfilteredIntakeCfmMean": 33.60320914901836,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.311858256706011,
            "backflowCfmMean": 0.0009088382179625276,
            "bypassPctMean": 14.626608795067819,
            "rpmReversals": 3,
            "rpmJitterPerMin": 1.0007951190765352,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.863175553048606,
            "hotspotStartC": 45.849027337348915,
            "cpuSwitchPeakC": 93.23575438181862,
            "hotspotSwitchPeakC": 45.849027337348915,
            "cpuSwitchEndC": 93.23575438181862,
            "hotspotSwitchEndC": 42.81604937848053,
            "cpuPeakC": 95.25527825678867,
            "hotspotPeakC": 45.849027337348915,
            "edgePeakC": 44.204850452039004,
            "vramPeakC": 46.1586465375064,
            "ssdPeakC": 49.99663581744524,
            "dimmPeakC": 45.22059128202377,
            "coolantPeakC": 41.39009373513101,
            "cpuTailC": 94.85613709034098,
            "hotspotTailC": 41.73751580051802,
            "coolantTailC": 41.10029708513896,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 65.56577351150591,
            "subScores": {
              "thermal": 74.13098159018848,
              "acousticPower": 23.915013714203738,
              "airflowDust": 98.56975895135193,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.3973147618586729,
            "thermalViolationDegSec": 1.0242074417057307,
            "lowMarginSec": 0.25,
            "heatJ": 6969.0052611327965,
            "coolingJ": 855.5474874886352,
            "noiseMeanDba": 42.475972355236884,
            "noisePeakDba": 42.54409330649895,
            "dustIngressMg": 0.03763084591195129,
            "unfilteredIntakeCfmMean": 33.71762310274817,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.022370756801796888,
            "recirculationMeanC": 0.9845504059793971,
            "backflowCfmMean": 0.00040327573801252347,
            "bypassPctMean": 13.825484483924033,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0020133221167652664,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.25527825678867,
            "hotspotStartC": 41.34030242651925,
            "cpuSwitchPeakC": 95.25527825678867,
            "hotspotSwitchPeakC": 70.01937943840895,
            "cpuSwitchEndC": 49.93101196244349,
            "hotspotSwitchEndC": 70.01937943840895,
            "cpuPeakC": 95.25527825678867,
            "hotspotPeakC": 76.77378681705464,
            "edgePeakC": 64.7515818127641,
            "vramPeakC": 64.9080227887818,
            "ssdPeakC": 49.88368642818368,
            "dimmPeakC": 44.71852938255368,
            "coolantPeakC": 41.39641548722516,
            "cpuTailC": 48.297136853712566,
            "hotspotTailC": 75.06952419040832,
            "coolantTailC": 37.3430121515095,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.8 °C combined above safe targets. Smallest margin -1.8 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.3 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 72.35060568233183,
            "subScores": {
              "thermal": 79.74474036775527,
              "acousticPower": 38.96698672832027,
              "airflowDust": 94.44988691020257,
              "stability": 92.06530202479061
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3594.339458532059,
            "coolingJ": 372.1708146828371,
            "noiseMeanDba": 39.212655173390395,
            "noisePeakDba": 41.69062271968299,
            "dustIngressMg": 0.021776044630728165,
            "unfilteredIntakeCfmMean": 32.544662524638156,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.03077111183567006,
            "recirculationMeanC": 1.0155346786380715,
            "backflowCfmMean": 0.0019199501745455687,
            "bypassPctMean": 13.836640412839452,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0031683076136019206,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 47.89107214930652,
            "hotspotStartC": 76.77378681705464,
            "cpuSwitchPeakC": 47.89107214930652,
            "hotspotSwitchPeakC": 76.77378681705464,
            "cpuSwitchEndC": 45.13911937028262,
            "hotspotSwitchEndC": 50.64506804048256,
            "cpuPeakC": 47.89107214930652,
            "hotspotPeakC": 76.77378681705464,
            "edgePeakC": 64.7515818127641,
            "vramPeakC": 64.9080227887818,
            "ssdPeakC": 49.647299732616204,
            "dimmPeakC": 44.25775926690099,
            "coolantPeakC": 37.05147424550713,
            "cpuTailC": 45.16032558009497,
            "hotspotTailC": 50.705219972454934,
            "coolantTailC": 36.694298053309474,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (62% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 36.89388762198022,
              "acousticPower": 45.11633414556437,
              "airflowDust": 94.84358674770877,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 15.845496360711198,
            "thermalViolationDegSec": 60.57182436424864,
            "lowMarginSec": 2.75,
            "heatJ": 3678.111147198047,
            "coolingJ": 379.50528924096096,
            "noiseMeanDba": 37.23220730343422,
            "noisePeakDba": 37.71545029655474,
            "dustIngressMg": 0.022403284998351824,
            "unfilteredIntakeCfmMean": 26.60122577723397,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.5303165415880718,
            "backflowCfmMean": 0.009328172186138095,
            "bypassPctMean": 14.928303124736965,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.14022622989841,
            "hotspotStartC": 48.1422247130519,
            "cpuSwitchPeakC": 93.53475916988204,
            "hotspotSwitchPeakC": 48.1422247130519,
            "cpuSwitchEndC": 93.53475916988204,
            "hotspotSwitchEndC": 44.481903035101176,
            "cpuPeakC": 95.82479391958377,
            "hotspotPeakC": 48.1422247130519,
            "edgePeakC": 46.4150414632774,
            "vramPeakC": 48.53312627099963,
            "ssdPeakC": 50.306313275326694,
            "dimmPeakC": 44.7685017914052,
            "coolantPeakC": 42.23326897971697,
            "cpuTailC": 94.87322693741906,
            "hotspotTailC": 44.08033908774489,
            "coolantTailC": 41.51471278095484,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 61.733775633846605,
            "subScores": {
              "thermal": 68.39774947954032,
              "acousticPower": 22.115426673047768,
              "airflowDust": 99.05190047210837,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0.8221506522550923,
            "thermalViolationDegSec": 2.2913007643775476,
            "lowMarginSec": 0.75,
            "heatJ": 7208.469991139693,
            "coolingJ": 747.0530408045668,
            "noiseMeanDba": 42.852871660268136,
            "noisePeakDba": 42.894226804456,
            "dustIngressMg": 0.03263966987052335,
            "unfilteredIntakeCfmMean": 33.53382803014391,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02108466471035758,
            "recirculationMeanC": 0.8657970478963919,
            "backflowCfmMean": 0.0013303022892440961,
            "bypassPctMean": 13.733339514193242,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.82479391958377,
            "hotspotStartC": 43.752628147702765,
            "cpuSwitchPeakC": 95.82479391958377,
            "hotspotSwitchPeakC": 73.49780289192424,
            "cpuSwitchEndC": 69.58945633821412,
            "hotspotSwitchEndC": 73.49780289192424,
            "cpuPeakC": 95.82479391958377,
            "hotspotPeakC": 77.95849198374647,
            "edgePeakC": 64.80042227341237,
            "vramPeakC": 64.9395467769733,
            "ssdPeakC": 50.42526951637229,
            "dimmPeakC": 44.803975485392144,
            "coolantPeakC": 42.24130479217952,
            "cpuTailC": 68.94342468910864,
            "hotspotTailC": 76.02527688436463,
            "coolantTailC": 39.69431006359306,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "3.9 °C combined above safe targets. Smallest margin -3.9 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.1 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 65.57926417402774,
            "subScores": {
              "thermal": 66.26482027896762,
              "acousticPower": 30.011490041816234,
              "airflowDust": 94.76273593494633,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9613.212525087501,
            "coolingJ": 597.4114250061809,
            "noiseMeanDba": 41.3705756856422,
            "noisePeakDba": 43.0717829824766,
            "dustIngressMg": 0.031553456723974534,
            "unfilteredIntakeCfmMean": 36.82750368313661,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.029616346049342424,
            "recirculationMeanC": 1.644073950007174,
            "backflowCfmMean": 0.04521160611352148,
            "bypassPctMean": 13.05106204076001,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.51615099197787,
            "hotspotStartC": 77.95849198374647,
            "cpuSwitchPeakC": 68.51615099197787,
            "hotspotSwitchPeakC": 85.26756261346947,
            "cpuSwitchEndC": 66.59874580371411,
            "hotspotSwitchEndC": 85.26756261346947,
            "cpuPeakC": 68.51615099197787,
            "hotspotPeakC": 86.25780050980059,
            "edgePeakC": 70.66604329292126,
            "vramPeakC": 72.25093283233903,
            "ssdPeakC": 50.232233160486246,
            "dimmPeakC": 44.88207477178026,
            "coolantPeakC": 39.63535642480461,
            "cpuTailC": 66.80664357117365,
            "hotspotTailC": 85.85152016259644,
            "coolantTailC": 39.390674968828456,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 73.14152691344724,
            "subScores": {
              "thermal": 66.08971184297239,
              "acousticPower": 47.90174723958583,
              "airflowDust": 96.0461141937884,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8297.879535722745,
            "coolingJ": 285.7426304618585,
            "noiseMeanDba": 37.12946484603595,
            "noisePeakDba": 38.29113218790489,
            "dustIngressMg": 0.021158485230620905,
            "unfilteredIntakeCfmMean": 24.02663536001287,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.03151831322682316,
            "recirculationMeanC": 1.5104168631630113,
            "backflowCfmMean": 0.10584585528047007,
            "bypassPctMean": 12.999931126030278,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.02679073929004578,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 67.11202443628872,
            "hotspotStartC": 86.25780050980059,
            "cpuSwitchPeakC": 70.47198657507113,
            "hotspotSwitchPeakC": 86.25780050980059,
            "cpuSwitchEndC": 70.47198657507113,
            "hotspotSwitchEndC": 81.8704431223203,
            "cpuPeakC": 71.5699749517798,
            "hotspotPeakC": 86.25780050980059,
            "edgePeakC": 70.66604329292126,
            "vramPeakC": 72.25093283233903,
            "ssdPeakC": 51.20709848324308,
            "dimmPeakC": 46.575349705788284,
            "coolantPeakC": 42.21154758471296,
            "cpuTailC": 71.06847128599972,
            "hotspotTailC": 81.62222857092475,
            "coolantTailC": 41.76942397459203,
            "issues": []
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 11.66036479878686,
              "acousticPower": 20.375083582265766,
              "airflowDust": 88.21809285174332,
              "stability": 95.59999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 25.846320715743797,
            "thermalViolationDegSec": 168.83481166767055,
            "lowMarginSec": 1.5,
            "heatJ": 11910.152585788783,
            "coolingJ": 899.6221302235346,
            "noiseMeanDba": 44.01060546984879,
            "noisePeakDba": 44.868901617002194,
            "dustIngressMg": 0.034786844098639406,
            "unfilteredIntakeCfmMean": 32.952540280638665,
            "maxNegativePressurePa": 0.7095096353749817,
            "stagnantHotPctMean": 0.018612107379632644,
            "recirculationMeanC": 1.7258968154168524,
            "backflowCfmMean": 0.032118216769090484,
            "bypassPctMean": 12.72689920525388,
            "rpmReversals": 2,
            "rpmJitterPerMin": 0.6515073049775643,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.5699749517798,
            "hotspotStartC": 81.44786947663376,
            "cpuSwitchPeakC": 96.97412733682678,
            "hotspotSwitchPeakC": 87.50290577545664,
            "cpuSwitchEndC": 96.97412733682678,
            "hotspotSwitchEndC": 87.50290577545664,
            "cpuPeakC": 98.19899256586466,
            "hotspotPeakC": 88.15448020102815,
            "edgePeakC": 73.347194041014,
            "vramPeakC": 75.09910297668122,
            "ssdPeakC": 52.749632193885645,
            "dimmPeakC": 48.05958338831572,
            "coolantPeakC": 45.80291589980039,
            "cpuTailC": 97.9328756421124,
            "hotspotTailC": 88.12631726607702,
            "coolantTailC": 45.59628197303925,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (22.7 CFM / 16% unfiltered)",
                "detail": "Case mean -0.71 Pa pulls ~2.87 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 49.6 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "amateur",
      "profile": "Amateur",
      "scoredResults": {
        "rank": 9,
        "grade": "F",
        "averageScore": 41.54108251519306,
        "subScores": {
          "thermal": 58.60438826772714,
          "acousticPower": 29.60987823269395,
          "airflowDust": 86.57323442454458,
          "stability": 95.07799706348499,
          "faultResilience": 43.42718951134153,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 93.49331615173367,
        "thermalViolationDegSec": 409.5840958173186,
        "lowMarginSec": 10.5,
        "efficiency": 10.404873370276784,
        "noiseMeanDba": 43.54664646864485,
        "noisePeakDba": 47.76605325228331,
        "dustIngressMg": 0.3976256925059619,
        "unfilteredIntakeCfmMean": 30.84382849194516,
        "stagnantHotPctMean": 0.621016476767713,
        "recirculationMeanC": 2.419974542547082,
        "backflowCfmMean": 0.36142534664834697,
        "rpmReversals": 13,
        "rpmJitterPerMin": 0.49414135293867867,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 3,
        "peakTemps": {
          "cpu": 97.55784430164992,
          "hotspot": 82.30217343547339,
          "edge": 67.46482361559114,
          "vram": 69.10208525218393,
          "ssd": 52.81539826487976,
          "dimm": 47.51237925710209,
          "coolant": 45.2959734099743
        },
        "badFindings": [
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (1.5 CFM / 30% unfiltered)",
            "detail": "Case mean -0.00 Pa pulls ~0.10 mg/hr of unfiltered dust."
          },
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.1 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
          },
          {
            "id": "unsafe-fallback",
            "severity": "critical",
            "category": "fault",
            "label": "Unsafe sensor-loss response (CPU)",
            "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
          },
          {
            "id": "gpu-recirc",
            "severity": "warn",
            "category": "airflow",
            "label": "GPU intake preheating (+4.6 °C)",
            "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (6 reversals)",
            "detail": "Fans accumulated 3.4 normalized RPM/min of movement beyond the net speed change."
          },
          {
            "id": "burst-overreaction",
            "severity": "warn",
            "category": "stability",
            "label": "Micro-burst fan ramp (+2574 RPM)",
            "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
          },
          {
            "id": "fan-backflow",
            "severity": "warn",
            "category": "airflow",
            "label": "Fan plane backflow (1.6 CFM)",
            "detail": "Higher chamber pressure is pushing air backward across a fan disk."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.6 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (100% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "stagnant-hot",
            "severity": "warn",
            "category": "airflow",
            "label": "Stagnant hot pockets (6.1% volume)",
            "detail": "Low-velocity air (< 0.15 m/s) >= +10 °C above ambient around hoses, VRM, or backplate."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 89.08435772879493,
            "subScores": {
              "thermal": 95.11490757590667,
              "acousticPower": 77.56079289940033,
              "airflowDust": 88.52429884497839,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 55.76006299322477,
            "coolingJ": 75,
            "noiseMeanDba": 26.210818526495316,
            "noisePeakDba": 26.21081852649532,
            "dustIngressMg": 0.00021902015354157653,
            "unfilteredIntakeCfmMean": 0.8228410170579146,
            "maxNegativePressurePa": 0.00034894759254945016,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.6653092882095777,
            "backflowCfmMean": 0.026795416792022714,
            "bypassPctMean": 0,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.18295707508867,
            "hotspotSwitchPeakC": 38.24492195451607,
            "cpuSwitchEndC": 44.18295707508867,
            "hotspotSwitchEndC": 38.24492195451607,
            "cpuPeakC": 44.18295707508867,
            "hotspotPeakC": 38.24492195451607,
            "edgePeakC": 37.4029242242022,
            "vramPeakC": 37.012831109478846,
            "ssdPeakC": 38.049102824278066,
            "dimmPeakC": 37.94497390524539,
            "coolantPeakC": 36.144788743439925,
            "cpuTailC": 43.388727281700156,
            "hotspotTailC": 37.564221225529714,
            "coolantTailC": 35.69436708878712,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (1.5 CFM / 30% unfiltered)",
                "detail": "Case mean -0.00 Pa pulls ~0.10 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 69.67618732433465,
            "subScores": {
              "thermal": 83.29536354882829,
              "acousticPower": 61.482206829226584,
              "airflowDust": 79.01553287656004,
              "stability": 49.38385085341001
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 900.2159313077683,
            "coolingJ": 188.12723479698454,
            "noiseMeanDba": 33.466896206761646,
            "noisePeakDba": 37.81529200515611,
            "dustIngressMg": 0.006441732509384524,
            "unfilteredIntakeCfmMean": 8.244247717991152,
            "maxNegativePressurePa": 0.0003600490599061988,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 4.082362936989441,
            "backflowCfmMean": 0.4120443005650013,
            "bypassPctMean": 0,
            "rpmReversals": 6,
            "rpmJitterPerMin": 3.4486246952107096,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 2573.5920504804553,
            "cpuStartC": 44.18295707508867,
            "hotspotStartC": 38.24492195451607,
            "cpuSwitchPeakC": 66.58575641948306,
            "hotspotSwitchPeakC": 44.88086052284923,
            "cpuSwitchEndC": 66.58575641948306,
            "hotspotSwitchEndC": 44.88086052284923,
            "cpuPeakC": 66.58575641948306,
            "hotspotPeakC": 46.37749063158223,
            "edgePeakC": 44.20530210586941,
            "vramPeakC": 43.37354081891745,
            "ssdPeakC": 41.55348303720566,
            "dimmPeakC": 40.74784211566726,
            "coolantPeakC": 38.37726584721173,
            "cpuTailC": 60.985800818317045,
            "hotspotTailC": 44.905189232096795,
            "coolantTailC": 38.122294623977055,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (2.1 CFM / 41% unfiltered)",
                "detail": "Case mean -0.00 Pa pulls ~0.13 mg/hr of unfiltered dust."
              },
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+4.6 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (6 reversals)",
                "detail": "Fans accumulated 3.4 normalized RPM/min of movement beyond the net speed change."
              },
              {
                "id": "burst-overreaction",
                "severity": "warn",
                "category": "stability",
                "label": "Micro-burst fan ramp (+2574 RPM)",
                "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
              }
            ]
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 64.97425243449187,
            "subScores": {
              "thermal": 74.1387745639767,
              "acousticPower": 26.686818265378182,
              "airflowDust": 96.9820584281633,
              "stability": 95.59999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8045.0210470220345,
            "coolingJ": 775.2112976276369,
            "noiseMeanDba": 42.84589933116302,
            "noisePeakDba": 44.37311968337926,
            "dustIngressMg": 0.03313286411196639,
            "unfilteredIntakeCfmMean": 26.590633469029545,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.011411803064884252,
            "recirculationMeanC": 1.8458762623117952,
            "backflowCfmMean": 0.1926643128462557,
            "bypassPctMean": 10.227891714303272,
            "rpmReversals": 2,
            "rpmJitterPerMin": 0.6172599720867411,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 58.536903075019055,
            "hotspotStartC": 46.37749063158223,
            "cpuSwitchPeakC": 67.87263615842556,
            "hotspotSwitchPeakC": 73.42721713205957,
            "cpuSwitchEndC": 67.87263615842556,
            "hotspotSwitchEndC": 73.42721713205957,
            "cpuPeakC": 68.17639497618171,
            "hotspotPeakC": 75.15634411585937,
            "edgePeakC": 61.56339669568098,
            "vramPeakC": 62.96719494943309,
            "ssdPeakC": 44.724362508080254,
            "dimmPeakC": 42.76905947761689,
            "coolantPeakC": 39.27521724064121,
            "cpuTailC": 68.1209914783582,
            "hotspotTailC": 74.86691829330223,
            "coolantTailC": 39.23475687901237,
            "issues": [
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+5.7 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              },
              {
                "id": "fan-backflow",
                "severity": "warn",
                "category": "airflow",
                "label": "Fan plane backflow (1.6 CFM)",
                "detail": "Higher chamber pressure is pushing air backward across a fan disk."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 56.182416482819704,
            "subScores": {
              "thermal": 69.50995289393181,
              "acousticPower": 14.170948920292835,
              "airflowDust": 97.37995748488193,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11840.23420762071,
            "coolingJ": 993.6052415151361,
            "noiseMeanDba": 45.34166574677898,
            "noisePeakDba": 45.584344163793276,
            "dustIngressMg": 0.04315054811605744,
            "unfilteredIntakeCfmMean": 39.181440709540595,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.1997363261003056,
            "backflowCfmMean": 0.1570437860977854,
            "bypassPctMean": 12.145910396251796,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.03998481863407833,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.17639497618171,
            "hotspotStartC": 75.15634411585937,
            "cpuSwitchPeakC": 68.17639497618171,
            "hotspotSwitchPeakC": 79.77146547805535,
            "cpuSwitchEndC": 66.77573413906515,
            "hotspotSwitchEndC": 79.77146547805535,
            "cpuPeakC": 68.17639497618171,
            "hotspotPeakC": 80.10173163271457,
            "edgePeakC": 64.4263284159963,
            "vramPeakC": 66.29356567338525,
            "ssdPeakC": 46.609148076814954,
            "dimmPeakC": 44.21576296240358,
            "coolantPeakC": 39.43604307008084,
            "cpuTailC": 66.81900256081558,
            "hotspotTailC": 80.04622070672617,
            "coolantTailC": 39.42497107040923,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 28.612268436500838,
              "acousticPower": 7.529711926509731,
              "airflowDust": 99.23165764005648,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 27.77231764470781,
            "thermalViolationDegSec": 89.77851886451626,
            "lowMarginSec": 2.75,
            "heatJ": 15251.11294919956,
            "coolingJ": 1424.4138550415257,
            "noiseMeanDba": 46.08763215529024,
            "noisePeakDba": 46.26704130753727,
            "dustIngressMg": 0.05397372298136368,
            "unfilteredIntakeCfmMean": 39.34810311968524,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.1953431692550065,
            "backflowCfmMean": 0.13354704363632244,
            "bypassPctMean": 12.316708394890062,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0007193319819741421,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.83373895473072,
            "hotspotStartC": 80.10173163271457,
            "cpuSwitchPeakC": 92.96739210103726,
            "hotspotSwitchPeakC": 80.10173163271457,
            "cpuSwitchEndC": 92.96739210103726,
            "hotspotSwitchEndC": 78.31916907784048,
            "cpuPeakC": 94.15986533342293,
            "hotspotPeakC": 80.10173163271457,
            "edgePeakC": 64.4263284159963,
            "vramPeakC": 66.29356567338525,
            "ssdPeakC": 47.76683073026475,
            "dimmPeakC": 44.548248161884814,
            "coolantPeakC": 41.69899793705235,
            "cpuTailC": 94.02191696752503,
            "hotspotTailC": 78.2091088137364,
            "coolantTailC": 41.595969044649685,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (45.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 59.92822877524512,
            "subScores": {
              "thermal": 78.69018533624546,
              "acousticPower": 42.07279650755747,
              "airflowDust": 69.50655921070012,
              "stability": 93.23886197500622
            }
          },
          "telemetry": {
            "overTargetSec": 0.3034174041394915,
            "thermalViolationDegSec": 0.6237807862177408,
            "lowMarginSec": 0.25,
            "heatJ": 4153.315856124224,
            "coolingJ": 513.388183879561,
            "noiseMeanDba": 41.304956199992795,
            "noisePeakDba": 46.03096014426957,
            "dustIngressMg": 0.027712269088102183,
            "unfilteredIntakeCfmMean": 39.72360474678546,
            "maxNegativePressurePa": 0.24638419486192373,
            "stagnantHotPctMean": 1.583958265405934,
            "recirculationMeanC": 2.470722667878767,
            "backflowCfmMean": 0.6058973716954887,
            "bypassPctMean": 11.636113881927407,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.15986533342293,
            "hotspotStartC": 78.1990331122758,
            "cpuSwitchPeakC": 94.15986533342293,
            "hotspotSwitchPeakC": 78.1990331122758,
            "cpuSwitchEndC": 47.6041844116288,
            "hotspotSwitchEndC": 49.17982691716422,
            "cpuPeakC": 94.15986533342293,
            "hotspotPeakC": 78.1990331122758,
            "edgePeakC": 63.381409760270564,
            "vramPeakC": 65.20096664794569,
            "ssdPeakC": 48.793362946022945,
            "dimmPeakC": 45.162748879270005,
            "coolantPeakC": 41.69899793705235,
            "cpuTailC": 46.85151100604521,
            "hotspotTailC": 49.24570891665975,
            "coolantTailC": 38.2449963562008,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.7 °C combined above safe targets. Smallest margin -0.7 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (46.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.5 °C left on CPU)."
              },
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (44.5 CFM / 37% unfiltered)",
                "detail": "Case mean -0.19 Pa pulls ~3.63 mg/hr of unfiltered dust."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+4.5 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 30.374686705238144,
              "acousticPower": 30.947780705617753,
              "airflowDust": 74.60331037598034,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 22.070491842598933,
            "thermalViolationDegSec": 91.92693850210351,
            "lowMarginSec": 2.25,
            "heatJ": 4634.163214975021,
            "coolingJ": 712.5670772133664,
            "noiseMeanDba": 41.666916217964925,
            "noisePeakDba": 42.15991226531031,
            "dustIngressMg": 0.024018603704383204,
            "unfilteredIntakeCfmMean": 21.765825044526686,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 2.9513096402564947,
            "recirculationMeanC": 6.460138509204999,
            "backflowCfmMean": 1.005230362744675,
            "bypassPctMean": 0,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.4997507149078154,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.79142595543234,
            "hotspotStartC": 49.58589134772284,
            "cpuSwitchPeakC": 93.989468055363,
            "hotspotSwitchPeakC": 50.33460639765146,
            "cpuSwitchEndC": 93.989468055363,
            "hotspotSwitchEndC": 50.19391399416257,
            "cpuPeakC": 95.46137762088023,
            "hotspotPeakC": 50.33460639765146,
            "edgePeakC": 49.22476567574625,
            "vramPeakC": 49.22428288683869,
            "ssdPeakC": 49.82707516353527,
            "dimmPeakC": 45.49699832978291,
            "coolantPeakC": 41.53801725154253,
            "cpuTailC": 95.18500109323003,
            "hotspotTailC": 50.21344506478411,
            "coolantTailC": 41.341552284805815,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (16.0 CFM / 90% unfiltered)",
                "detail": "Case mean 0.00 Pa pulls ~0.97 mg/hr of unfiltered dust."
              },
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+5.1 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              },
              {
                "id": "stagnant-hot",
                "severity": "warn",
                "category": "airflow",
                "label": "Stagnant hot pockets (6.1% volume)",
                "detail": "Low-velocity air (< 0.15 m/s) >= +10 °C above ambient around hoses, VRM, or backplate."
              },
              {
                "id": "fan-backflow",
                "severity": "warn",
                "category": "airflow",
                "label": "Fan plane backflow (2.3 CFM)",
                "detail": "Higher chamber pressure is pushing air backward across a fan disk."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.8 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.1 °C combined above safe targets. Smallest margin -0.1 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 58.558177908348284,
            "subScores": {
              "thermal": 73.26243729461031,
              "acousticPower": 22.995487147891343,
              "airflowDust": 84.5449485947636,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.4130928609980007,
            "thermalViolationDegSec": 1.1061059104294326,
            "lowMarginSec": 0.5,
            "heatJ": 8362.144354277498,
            "coolingJ": 804.4502578554076,
            "noiseMeanDba": 43.44144992806128,
            "noisePeakDba": 44.63896831476969,
            "dustIngressMg": 0.039790792110506866,
            "unfilteredIntakeCfmMean": 42.94182629496891,
            "maxNegativePressurePa": 0.861243786375444,
            "stagnantHotPctMean": 0.08355070101075969,
            "recirculationMeanC": 1.4381743209144413,
            "backflowCfmMean": 0.28878878964919463,
            "bypassPctMean": 11.851935328294312,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.008832463887483457,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.46137762088023,
            "hotspotStartC": 50.20479222737999,
            "cpuSwitchPeakC": 95.46137762088023,
            "hotspotSwitchPeakC": 71.95725421963465,
            "cpuSwitchEndC": 50.0199391123039,
            "hotspotSwitchEndC": 71.95725421963465,
            "cpuPeakC": 95.46137762088023,
            "hotspotPeakC": 72.76932862739574,
            "edgePeakC": 60.308715160054355,
            "vramPeakC": 61.70317705538366,
            "ssdPeakC": 50.44338486240052,
            "dimmPeakC": 45.49743197194761,
            "coolantPeakC": 41.54071373452815,
            "cpuTailC": 49.174423626710634,
            "hotspotTailC": 72.62654600466058,
            "coolantTailC": 38.61983062941611,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "2.1 °C combined above safe targets. Smallest margin -2.1 °C on CPU."
              },
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+5.9 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.1 °C left on CPU)."
              },
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (40.2 CFM / 16% unfiltered)",
                "detail": "Case mean -0.86 Pa pulls ~5.13 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 60.01679651708877,
            "subScores": {
              "thermal": 76.84445695169313,
              "acousticPower": 65.84360997349316,
              "airflowDust": 44.737678656918746,
              "stability": 92.63807145750174
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 1989.6609012752813,
            "coolingJ": 157.2082689945793,
            "noiseMeanDba": 34.552937153269106,
            "noisePeakDba": 42.50730843413102,
            "dustIngressMg": 0.01491499468399742,
            "unfilteredIntakeCfmMean": 37.516986290766354,
            "maxNegativePressurePa": 0.8069663724387157,
            "stagnantHotPctMean": 2.5029888055646126,
            "recirculationMeanC": 2.887805725514619,
            "backflowCfmMean": 0.9094224870040549,
            "bypassPctMean": 5.819761775844211,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.9532801169490825,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 49.440188116810695,
            "hotspotStartC": 72.76932862739574,
            "cpuSwitchPeakC": 49.440188116810695,
            "hotspotSwitchPeakC": 72.76932862739574,
            "cpuSwitchEndC": 48.26200830585288,
            "hotspotSwitchEndC": 49.774395864347284,
            "cpuPeakC": 49.440188116810695,
            "hotspotPeakC": 72.76932862739574,
            "edgePeakC": 60.308715160054355,
            "vramPeakC": 61.70317705538366,
            "ssdPeakC": 51.77944134977823,
            "dimmPeakC": 47.35844226587314,
            "coolantPeakC": 40.538201183331864,
            "cpuTailC": 48.28444776572355,
            "hotspotTailC": 49.910946303049904,
            "coolantTailC": 40.128496429877025,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (56.6 CFM / 34% unfiltered)",
                "detail": "Case mean 0.25 Pa pulls ~4.79 mg/hr of unfiltered dust."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "fan-backflow",
                "severity": "warn",
                "category": "airflow",
                "label": "Fan plane backflow (2.2 CFM)",
                "detail": "Higher chamber pressure is pushing air backward across a fan disk."
              },
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+4.5 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              },
              {
                "id": "stagnant-hot",
                "severity": "warn",
                "category": "airflow",
                "label": "Stagnant hot pockets (6.1% volume)",
                "detail": "Low-velocity air (< 0.15 m/s) >= +10 °C above ambient around hoses, VRM, or backplate."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 25.573200359495793,
              "acousticPower": 52.01223959876126,
              "airflowDust": 77.78294267473171,
              "stability": 96.6
            }
          },
          "telemetry": {
            "overTargetSec": 18.14280220658519,
            "thermalViolationDegSec": 95.30135528844248,
            "lowMarginSec": 1.75,
            "heatJ": 3866.9854926550997,
            "coolingJ": 308.5895799817548,
            "noiseMeanDba": 35.21580746592175,
            "noisePeakDba": 35.42332082268013,
            "dustIngressMg": 0.013506686495579616,
            "unfilteredIntakeCfmMean": 15.466853654551354,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 1.798989240299967,
            "recirculationMeanC": 5.833511305850863,
            "backflowCfmMean": 0.9775443117953154,
            "bypassPctMean": 0,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.5889104728743393,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 1,
            "burstWasteRpm": 0,
            "cpuStartC": 48.660176800050216,
            "hotspotStartC": 50.19326115146982,
            "cpuSwitchPeakC": 95.64689050624459,
            "hotspotSwitchPeakC": 50.47279873580263,
            "cpuSwitchEndC": 95.64689050624459,
            "hotspotSwitchEndC": 50.18488857748735,
            "cpuPeakC": 97.14509802746149,
            "hotspotPeakC": 50.47279873580263,
            "edgePeakC": 49.37482452858026,
            "vramPeakC": 49.444447328148115,
            "ssdPeakC": 52.78744987094833,
            "dimmPeakC": 47.51237925710209,
            "coolantPeakC": 43.384602208010385,
            "cpuTailC": 96.53678595713767,
            "hotspotTailC": 50.20874075823895,
            "coolantTailC": 42.93911305585268,
            "issues": [
              {
                "id": "unsafe-fallback",
                "severity": "critical",
                "category": "fault",
                "label": "Unsafe sensor-loss response (CPU)",
                "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (8.3 CFM / 29% unfiltered)",
                "detail": "Case mean 0.12 Pa pulls ~0.76 mg/hr of unfiltered dust."
              },
              {
                "id": "gpu-recirc",
                "severity": "warn",
                "category": "airflow",
                "label": "GPU intake preheating (+5.8 °C)",
                "detail": "Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "fan-backflow",
                "severity": "warn",
                "category": "airflow",
                "label": "Fan plane backflow (1.7 CFM)",
                "detail": "Higher chamber pressure is pushing air backward across a fan disk."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.5 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 54.881808913466585,
            "subScores": {
              "thermal": 67.08309397438775,
              "acousticPower": 18.160857866898027,
              "airflowDust": 99.09434805486605,
              "stability": 92.16235730314636
            }
          },
          "telemetry": {
            "overTargetSec": 1.0316232234225065,
            "thermalViolationDegSec": 3.4893752310806967,
            "lowMarginSec": 0.75,
            "heatJ": 8797.074310871334,
            "coolingJ": 795.5959579574898,
            "noiseMeanDba": 44.0550688849768,
            "noisePeakDba": 44.52921116331261,
            "dustIngressMg": 0.0323645289895099,
            "unfilteredIntakeCfmMean": 31.35265317568793,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.01581349853276818,
            "recirculationMeanC": 1.2282187958744752,
            "backflowCfmMean": 0.0763982886589461,
            "bypassPctMean": 12.294608078798472,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.227729534590581,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 2,
            "burstWasteRpm": 0,
            "cpuStartC": 97.14509802746149,
            "hotspotStartC": 50.2367549494791,
            "cpuSwitchPeakC": 97.14509802746149,
            "hotspotSwitchPeakC": 74.19281295422132,
            "cpuSwitchEndC": 70.18162823414346,
            "hotspotSwitchEndC": 74.19281295422132,
            "cpuPeakC": 97.14509802746149,
            "hotspotPeakC": 75.10113646744853,
            "edgePeakC": 61.51846940573137,
            "vramPeakC": 62.87532256011602,
            "ssdPeakC": 52.81539826487976,
            "dimmPeakC": 47.09892918636705,
            "coolantPeakC": 43.384602208010385,
            "cpuTailC": 69.49697598792477,
            "hotspotTailC": 74.75817350194667,
            "coolantTailC": 40.230563416705614,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "5.2 °C combined above safe targets. Smallest margin -5.2 °C on CPU."
              },
              {
                "id": "unsafe-fallback",
                "severity": "critical",
                "category": "fault",
                "label": "Unsafe sensor-loss response (GPU partial)",
                "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.2 °C left on CPU)."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 59.20453073650947,
            "subScores": {
              "thermal": 68.25544262296003,
              "acousticPower": 20.401700132183603,
              "airflowDust": 95.43520908291309,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9934.900038258887,
            "coolingJ": 712.8248675861944,
            "noiseMeanDba": 43.99254205296077,
            "noisePeakDba": 44.452302782069594,
            "dustIngressMg": 0.03161183794153363,
            "unfilteredIntakeCfmMean": 35.584057407723634,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.008912074774481029,
            "recirculationMeanC": 1.8339832661407973,
            "backflowCfmMean": 0.1361845253975799,
            "bypassPctMean": 11.47289601010009,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.05011431221467,
            "hotspotStartC": 75.10113646744853,
            "cpuSwitchPeakC": 69.05011431221467,
            "hotspotSwitchPeakC": 81.28679764679622,
            "cpuSwitchEndC": 66.97989671929182,
            "hotspotSwitchEndC": 81.28679764679622,
            "cpuPeakC": 69.05011431221467,
            "hotspotPeakC": 82.30217343547339,
            "edgePeakC": 66.71265731800518,
            "vramPeakC": 68.29800217785284,
            "ssdPeakC": 52.02762854415114,
            "dimmPeakC": 46.10637108860832,
            "coolantPeakC": 39.928077332652485,
            "cpuTailC": 66.90813517813145,
            "hotspotTailC": 81.88595816571627,
            "coolantTailC": 39.46780409837752,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 59.62241839539007,
            "subScores": {
              "thermal": 70.0753342343881,
              "acousticPower": 19.510706997006498,
              "airflowDust": 99.14025218074917,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9287.465861786113,
            "coolingJ": 722.6368436865382,
            "noiseMeanDba": 44.27951752228361,
            "noisePeakDba": 45.26011929293417,
            "dustIngressMg": 0.031589118172945053,
            "unfilteredIntakeCfmMean": 28.334064936717724,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.0012498641452016084,
            "recirculationMeanC": 1.2183126372540771,
            "backflowCfmMean": 0.1685273628090804,
            "bypassPctMean": 12.18908959452494,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.4722720528235105,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 66.86052693259873,
            "hotspotStartC": 82.30217343547339,
            "cpuSwitchPeakC": 68.37894632473026,
            "hotspotSwitchPeakC": 82.30217343547339,
            "cpuSwitchEndC": 68.37894632473026,
            "hotspotSwitchEndC": 76.29766581201667,
            "cpuPeakC": 68.38375119837056,
            "hotspotPeakC": 82.30217343547339,
            "edgePeakC": 66.71265731800518,
            "vramPeakC": 68.29800217785284,
            "ssdPeakC": 51.20617727603186,
            "dimmPeakC": 45.64356148587811,
            "coolantPeakC": 39.46990908446911,
            "cpuTailC": 68.38262288310929,
            "hotspotTailC": 75.93489550641236,
            "coolantTailC": 39.45620638247637,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 19.971511395806743,
              "acousticPower": 6.204960974149214,
              "airflowDust": 89.79676025332871,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 23.759570969281732,
            "thermalViolationDegSec": 127.35802123452851,
            "lowMarginSec": 2.25,
            "heatJ": 11353.40242607734,
            "coolingJ": 1280.3558725395058,
            "noiseMeanDba": 47.455157595885794,
            "noisePeakDba": 47.76605325228331,
            "dustIngressMg": 0.045198973447090354,
            "unfilteredIntakeCfmMean": 42.57746271204518,
            "maxNegativePressurePa": 0.46454488765705493,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 1.13780683838714,
            "backflowCfmMean": 0.06630746490221033,
            "bypassPctMean": 12.417704181468455,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.003356012245281734,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.38118915406366,
            "hotspotStartC": 75.70857936173205,
            "cpuSwitchPeakC": 95.1855726264435,
            "hotspotSwitchPeakC": 81.19183191863644,
            "cpuSwitchEndC": 95.1855726264435,
            "hotspotSwitchEndC": 81.19183191863644,
            "cpuPeakC": 97.55784430164992,
            "hotspotPeakC": 82.23158210400031,
            "edgePeakC": 67.46482361559114,
            "vramPeakC": 69.10208525218393,
            "ssdPeakC": 51.46944306905265,
            "dimmPeakC": 47.03823219584669,
            "coolantPeakC": 45.2959734099743,
            "cpuTailC": 97.01966221380667,
            "hotspotTailC": 82.02133273530131,
            "coolantTailC": 44.873766095833425,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (30.6 CFM / 13% unfiltered)",
                "detail": "Case mean -0.46 Pa pulls ~4.59 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (45.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.9 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "main",
      "profile": "Baseline",
      "scoredResults": {
        "rank": 10,
        "grade": "F",
        "averageScore": 47.90876131056382,
        "subScores": {
          "thermal": 57.276345778822936,
          "acousticPower": 37.11517685071478,
          "airflowDust": 95.2570837068037,
          "stability": 97.64095897056015,
          "faultResilience": 50.46873273558741,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 95.57526879967108,
        "thermalViolationDegSec": 443.4343364815216,
        "lowMarginSec": 9.25,
        "efficiency": 13.297565864966625,
        "noiseMeanDba": 40.908941190206704,
        "noisePeakDba": 45.19111128638579,
        "dustIngressMg": 0.39040692211179706,
        "unfilteredIntakeCfmMean": 30.330424129613736,
        "stagnantHotPctMean": 0.017582960756201308,
        "recirculationMeanC": 0.9346037392403511,
        "backflowCfmMean": 0.026348292947163822,
        "rpmReversals": 6,
        "rpmJitterPerMin": 0.25312821710601335,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 1,
        "peakTemps": {
          "cpu": 97.9888346962275,
          "hotspot": 87.15489582949202,
          "edge": 72.38205757758803,
          "vram": 74.04053779043755,
          "ssd": 53.05082195812281,
          "dimm": 48.14633336928989,
          "coolant": 45.64338016756038
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.7 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
          },
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (34.3 CFM / 30% unfiltered)",
            "detail": "Case mean 0.08 Pa pulls ~3.08 mg/hr of unfiltered dust."
          },
          {
            "id": "unsafe-fallback",
            "severity": "critical",
            "category": "fault",
            "label": "Unsafe sensor-loss response (GPU partial)",
            "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.3 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (100% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (2 reversals)",
            "detail": "Fans accumulated 1.9 normalized RPM/min of movement beyond the net speed change."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.6 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 90.4833545486092,
            "subScores": {
              "thermal": 95.13145469447618,
              "acousticPower": 71.3777401070587,
              "airflowDust": 96.5005752256232,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 226.48760504788027,
            "coolingJ": 94.45904856887957,
            "noiseMeanDba": 28.49670366564357,
            "noisePeakDba": 28.49670366564357,
            "dustIngressMg": 0.006590634824886453,
            "unfilteredIntakeCfmMean": 12.301566175303833,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.08891989529523603,
            "backflowCfmMean": 0.00003499778827838323,
            "bypassPctMean": 13.959803509502358,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.21986066563411,
            "hotspotSwitchPeakC": 37.908407167578645,
            "cpuSwitchEndC": 44.21986066563411,
            "hotspotSwitchEndC": 37.908407167578645,
            "cpuPeakC": 44.21986066563411,
            "hotspotPeakC": 37.908407167578645,
            "edgePeakC": 36.99815008906641,
            "vramPeakC": 36.75528974143437,
            "ssdPeakC": 37.92644349435611,
            "dimmPeakC": 37.68279144426718,
            "coolantPeakC": 35.91564366753461,
            "cpuTailC": 43.475952495098525,
            "hotspotTailC": 37.409178692888865,
            "coolantTailC": 35.58497547523574,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 83.69558732023685,
            "subScores": {
              "thermal": 83.3393579829156,
              "acousticPower": 68.00482334289178,
              "airflowDust": 94.22429899677967,
              "stability": 94.96141703387904
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 1018.8287322300529,
            "coolingJ": 139.4346788564565,
            "noiseMeanDba": 29.862888127298444,
            "noisePeakDba": 31.33594431242152,
            "dustIngressMg": 0.010472019205825737,
            "unfilteredIntakeCfmMean": 15.780654016531985,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2643733973582464,
            "backflowCfmMean": 0.0006010179286714092,
            "bypassPctMean": 13.910845905004994,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 268.724424859784,
            "cpuStartC": 44.21986066563411,
            "hotspotStartC": 37.908407167578645,
            "cpuSwitchPeakC": 67.01347167629709,
            "hotspotSwitchPeakC": 43.26216595870505,
            "cpuSwitchEndC": 67.01347167629709,
            "hotspotSwitchEndC": 43.26216595870505,
            "cpuPeakC": 67.01347167629709,
            "hotspotPeakC": 44.10482588967607,
            "edgePeakC": 41.72715921008215,
            "vramPeakC": 41.38724332038173,
            "ssdPeakC": 41.41004477587697,
            "dimmPeakC": 40.55003414553715,
            "coolantPeakC": 38.722216184558405,
            "cpuTailC": 61.42740539818256,
            "hotspotTailC": 43.258426639619856,
            "coolantTailC": 38.160307073552765,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.91006125739766,
            "subScores": {
              "thermal": 72.52586850763778,
              "acousticPower": 51.41442735704931,
              "airflowDust": 97.80125644325365,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6694.5401725242455,
            "coolingJ": 352.15611042915265,
            "noiseMeanDba": 36.02281003647251,
            "noisePeakDba": 38.39276095850535,
            "dustIngressMg": 0.02404867541393203,
            "unfilteredIntakeCfmMean": 21.97672266113749,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.0239557294496975,
            "recirculationMeanC": 1.0535152244856427,
            "backflowCfmMean": 0.020510125642310872,
            "bypassPctMean": 13.131251812008578,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 59.24601025825926,
            "hotspotStartC": 44.10482588967607,
            "cpuSwitchPeakC": 69.44167110193808,
            "hotspotSwitchPeakC": 73.97805832209826,
            "cpuSwitchEndC": 69.44167110193808,
            "hotspotSwitchEndC": 73.97805832209826,
            "cpuPeakC": 70.32123680789738,
            "hotspotPeakC": 79.46199927327297,
            "edgePeakC": 66.0587706998142,
            "vramPeakC": 66.83124204725439,
            "ssdPeakC": 45.49137162621698,
            "dimmPeakC": 43.6844575807237,
            "coolantPeakC": 40.835596959511264,
            "cpuTailC": 70.10950697549501,
            "hotspotTailC": 78.34185670542207,
            "coolantTailC": 40.651033474723214,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 67.56715737757249,
            "subScores": {
              "thermal": 65.47615002147933,
              "acousticPower": 35.368781085673966,
              "airflowDust": 95.15938986247942,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11714.306296932122,
            "coolingJ": 536.5535676038363,
            "noiseMeanDba": 40.680996225864774,
            "noisePeakDba": 41.085788939669676,
            "dustIngressMg": 0.0331819903693165,
            "unfilteredIntakeCfmMean": 32.38256491752319,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02481614317284355,
            "recirculationMeanC": 1.3162870110854674,
            "backflowCfmMean": 0.06767979654544418,
            "bypassPctMean": 13.029765875759994,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.045814235984608744,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 70.32123680789738,
            "hotspotStartC": 79.46199927327297,
            "cpuSwitchPeakC": 70.32123680789738,
            "hotspotSwitchPeakC": 84.6288733107428,
            "cpuSwitchEndC": 69.02820239229196,
            "hotspotSwitchEndC": 84.6288733107428,
            "cpuPeakC": 70.32123680789738,
            "hotspotPeakC": 84.9404043528983,
            "edgePeakC": 69.26351078543769,
            "vramPeakC": 71.13605114225437,
            "ssdPeakC": 48.181737085273966,
            "dimmPeakC": 45.982762353681565,
            "coolantPeakC": 41.15562922736905,
            "cpuTailC": 69.1128179599453,
            "hotspotTailC": 84.89866590093668,
            "coolantTailC": 41.10459643394435,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 21.889841696176365,
              "acousticPower": 19.67511966602468,
              "airflowDust": 98.95581646203176,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 30.013854860819258,
            "thermalViolationDegSec": 117.86839025432775,
            "lowMarginSec": 1.5,
            "heatJ": 15652.532872743803,
            "coolingJ": 1101.1714745334723,
            "noiseMeanDba": 43.519582270676366,
            "noisePeakDba": 43.92162819619703,
            "dustIngressMg": 0.047757426087604006,
            "unfilteredIntakeCfmMean": 35.01284683100799,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.026084121291163963,
            "recirculationMeanC": 1.2953682126972106,
            "backflowCfmMean": 0.04456963536217296,
            "bypassPctMean": 13.276118824875374,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.009348963252028974,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.17658714028785,
            "hotspotStartC": 84.9404043528983,
            "cpuSwitchPeakC": 94.14213933188263,
            "hotspotSwitchPeakC": 84.9404043528983,
            "cpuSwitchEndC": 94.14213933188263,
            "hotspotSwitchEndC": 83.05817430507987,
            "cpuPeakC": 94.39455642385516,
            "hotspotPeakC": 84.9404043528983,
            "edgePeakC": 69.26351078543769,
            "vramPeakC": 71.13605114225437,
            "ssdPeakC": 49.19007026532231,
            "dimmPeakC": 46.245716592376986,
            "coolantPeakC": 41.87789702392351,
            "cpuTailC": 94.37520637598664,
            "hotspotTailC": 83.12162359995389,
            "coolantTailC": 41.8641827290908,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.3 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 61.471537019744744,
            "subScores": {
              "thermal": 77.50709979699249,
              "acousticPower": 24.07299335945323,
              "airflowDust": 96.37902858663846,
              "stability": 92.19258137106813
            }
          },
          "telemetry": {
            "overTargetSec": 0.3212797452332287,
            "thermalViolationDegSec": 0.6961869301458935,
            "lowMarginSec": 0.25,
            "heatJ": 5995.91587209456,
            "coolingJ": 704.5673342734187,
            "noiseMeanDba": 42.68850309133758,
            "noisePeakDba": 43.66293704683776,
            "dustIngressMg": 0.03469008276229533,
            "unfilteredIntakeCfmMean": 39.1598242848376,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.012661667210085858,
            "recirculationMeanC": 0.6905627907999703,
            "backflowCfmMean": 0.017401691032834826,
            "bypassPctMean": 13.915764796417319,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00010728537805060726,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.39455642385516,
            "hotspotStartC": 83.15091712788042,
            "cpuSwitchPeakC": 94.39455642385516,
            "hotspotSwitchPeakC": 83.15091712788042,
            "cpuSwitchEndC": 47.71616598639471,
            "hotspotSwitchEndC": 49.43299786709871,
            "cpuPeakC": 94.39455642385516,
            "hotspotPeakC": 83.15091712788042,
            "edgePeakC": 68.34272611605574,
            "vramPeakC": 70.13249888756268,
            "ssdPeakC": 49.24968573298047,
            "dimmPeakC": 45.60714034548668,
            "coolantPeakC": 41.87789702392351,
            "cpuTailC": 46.61681677730055,
            "hotspotTailC": 46.83046514325761,
            "coolantTailC": 37.70788400700335,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.9 °C combined above safe targets. Smallest margin -0.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.3 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (41.8 CFM / 22% unfiltered)",
                "detail": "Case mean 0.25 Pa pulls ~4.40 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 33.024365737858986,
              "acousticPower": 29.556848558750797,
              "airflowDust": 96.51222339387944,
              "stability": 92.67190461068883
            }
          },
          "telemetry": {
            "overTargetSec": 21.465991832600984,
            "thermalViolationDegSec": 83.5510951028264,
            "lowMarginSec": 2.5,
            "heatJ": 4852.665919274155,
            "coolingJ": 729.8010527722782,
            "noiseMeanDba": 41.592920814896495,
            "noisePeakDba": 42.38418861596757,
            "dustIngressMg": 0.034307071517630176,
            "unfilteredIntakeCfmMean": 31.74974058960292,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.3580028245620998,
            "backflowCfmMean": 0.0036067197847530984,
            "bypassPctMean": 15.026185971126013,
            "rpmReversals": 3,
            "rpmJitterPerMin": 1.0183674009444172,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.929308938634684,
            "hotspotStartC": 45.0918899885918,
            "cpuSwitchPeakC": 93.50401715208369,
            "hotspotSwitchPeakC": 45.0918899885918,
            "cpuSwitchEndC": 93.50401715208369,
            "hotspotSwitchEndC": 43.15767093598443,
            "cpuPeakC": 95.31713709668179,
            "hotspotPeakC": 45.0918899885918,
            "edgePeakC": 43.66976683204162,
            "vramPeakC": 45.15644732981954,
            "ssdPeakC": 49.654324651619085,
            "dimmPeakC": 44.97220058251881,
            "coolantPeakC": 41.43283186251368,
            "cpuTailC": 94.96013791205357,
            "hotspotTailC": 42.03068994673798,
            "coolantTailC": 41.17352709713171,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (79% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (41.1 CFM / 24% unfiltered)",
                "detail": "Case mean 0.17 Pa pulls ~4.17 mg/hr of unfiltered dust."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.5 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 67.80567060019214,
            "subScores": {
              "thermal": 74.04789208010833,
              "acousticPower": 28.448228446481906,
              "airflowDust": 96.58453917486123,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.40203983434667556,
            "thermalViolationDegSec": 1.0484200988925134,
            "lowMarginSec": 0.25,
            "heatJ": 6990.167963155093,
            "coolingJ": 752.6254823841768,
            "noiseMeanDba": 41.69115601384556,
            "noisePeakDba": 42.48569056263081,
            "dustIngressMg": 0.036763981713176234,
            "unfilteredIntakeCfmMean": 34.72244111650659,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.025812411694381046,
            "recirculationMeanC": 0.9548729355023835,
            "backflowCfmMean": 0.003193686197538044,
            "bypassPctMean": 13.820298024939236,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.31713709668179,
            "hotspotStartC": 41.61765367215025,
            "cpuSwitchPeakC": 95.31713709668179,
            "hotspotSwitchPeakC": 70.33717955426742,
            "cpuSwitchEndC": 49.93943879701504,
            "hotspotSwitchEndC": 70.33717955426742,
            "cpuPeakC": 95.31713709668179,
            "hotspotPeakC": 76.37822482404991,
            "edgePeakC": 64.19740855288818,
            "vramPeakC": 64.68059457624513,
            "ssdPeakC": 49.72730546507137,
            "dimmPeakC": 44.728527706151084,
            "coolantPeakC": 41.4380093775132,
            "cpuTailC": 48.42572620978298,
            "hotspotTailC": 75.05773809957967,
            "coolantTailC": 37.538736972818434,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.9 °C combined above safe targets. Smallest margin -1.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.2 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 75.16937188073462,
            "subScores": {
              "thermal": 78.9004434926161,
              "acousticPower": 51.14603078696264,
              "airflowDust": 84.54509930214046,
              "stability": 96.08075712465892
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3494.7256171327563,
            "coolingJ": 218.48046001324838,
            "noiseMeanDba": 36.034242016676245,
            "noisePeakDba": 38.09219032850292,
            "dustIngressMg": 0.01993546744316751,
            "unfilteredIntakeCfmMean": 35.79638414565654,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02438593631127053,
            "recirculationMeanC": 0.8115021216165997,
            "backflowCfmMean": 0.017590162679684197,
            "bypassPctMean": 13.651811453330964,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.002035103585764534,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.20334375127659,
            "hotspotStartC": 76.37822482404991,
            "cpuSwitchPeakC": 48.20334375127659,
            "hotspotSwitchPeakC": 76.37822482404991,
            "cpuSwitchEndC": 46.09807138000147,
            "hotspotSwitchEndC": 49.231655776833556,
            "cpuPeakC": 48.20334375127659,
            "hotspotPeakC": 76.37822482404991,
            "edgePeakC": 64.19740855288818,
            "vramPeakC": 64.68059457624513,
            "ssdPeakC": 50.552109446658584,
            "dimmPeakC": 45.44943061365467,
            "coolantPeakC": 37.5799489905609,
            "cpuTailC": 46.10454617941927,
            "hotspotTailC": 49.35471430593454,
            "coolantTailC": 37.53547443700942,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (34.3 CFM / 30% unfiltered)",
                "detail": "Case mean 0.08 Pa pulls ~3.08 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 31.295405830232625,
              "acousticPower": 50.999300752553175,
              "airflowDust": 96.42221741552348,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.92492077108643,
            "thermalViolationDegSec": 80.73808166049565,
            "lowMarginSec": 2.25,
            "heatJ": 3686.4000902952384,
            "coolingJ": 309.06527306687224,
            "noiseMeanDba": 35.51010732104605,
            "noisePeakDba": 35.53168559573783,
            "dustIngressMg": 0.01990199343862604,
            "unfilteredIntakeCfmMean": 22.720330722985512,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.512387117105966,
            "backflowCfmMean": 0.007908415971989822,
            "bypassPctMean": 15.035732945838694,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.030073250500261932,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.13534526204674,
            "hotspotStartC": 46.93524013800521,
            "cpuSwitchPeakC": 94.77391754818106,
            "hotspotSwitchPeakC": 46.93524013800521,
            "cpuSwitchEndC": 94.77391754818106,
            "hotspotSwitchEndC": 44.45129606598028,
            "cpuPeakC": 97.01665813027687,
            "hotspotPeakC": 46.93524013800521,
            "edgePeakC": 45.31619400928415,
            "vramPeakC": 47.28142761132644,
            "ssdPeakC": 51.312268883318225,
            "dimmPeakC": 45.70257809880326,
            "coolantPeakC": 42.691421838648196,
            "cpuTailC": 96.08290562554981,
            "hotspotTailC": 43.90953836873807,
            "coolantTailC": 41.98400951893249,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (30.5 CFM / 25% unfiltered)",
                "detail": "Case mean 0.85 Pa pulls ~3.01 mg/hr of unfiltered dust."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.7 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 60.443667815540636,
            "subScores": {
              "thermal": 67.7622804091582,
              "acousticPower": 24.76062223356344,
              "airflowDust": 97.9213992670509,
              "stability": 91.52539473945409
            }
          },
          "telemetry": {
            "overTargetSec": 0.984688235690996,
            "thermalViolationDegSec": 3.279730639654931,
            "lowMarginSec": 0.75,
            "heatJ": 7207.921823056853,
            "coolingJ": 693.9103997604802,
            "noiseMeanDba": 42.39672625216517,
            "noisePeakDba": 42.86719990380193,
            "dustIngressMg": 0.03214589716355101,
            "unfilteredIntakeCfmMean": 34.07851104194357,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.0222801869362026,
            "recirculationMeanC": 0.8551041835952274,
            "backflowCfmMean": 0.003389013573624664,
            "bypassPctMean": 13.672120924248766,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.8552161644806804,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 1,
            "burstWasteRpm": 0,
            "cpuStartC": 97.01665813027687,
            "hotspotStartC": 43.44342646452433,
            "cpuSwitchPeakC": 97.01665813027687,
            "hotspotSwitchPeakC": 73.33191007084494,
            "cpuSwitchEndC": 69.79118292333028,
            "hotspotSwitchEndC": 73.33191007084494,
            "cpuPeakC": 97.01665813027687,
            "hotspotPeakC": 77.86168624946396,
            "edgePeakC": 64.70894081884151,
            "vramPeakC": 64.82847828149063,
            "ssdPeakC": 51.36681130867649,
            "dimmPeakC": 45.70687034714137,
            "coolantPeakC": 42.700390190763066,
            "cpuTailC": 69.12621177351821,
            "hotspotTailC": 75.90188258237039,
            "coolantTailC": 39.89784055569592,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "5.0 °C combined above safe targets. Smallest margin -5.0 °C on CPU."
              },
              {
                "id": "unsafe-fallback",
                "severity": "critical",
                "category": "fault",
                "label": "Unsafe sensor-loss response (GPU partial)",
                "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.1 °C left on CPU)."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (2 reversals)",
                "detail": "Fans accumulated 1.9 normalized RPM/min of movement beyond the net speed change."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 69.84671618632741,
            "subScores": {
              "thermal": 65.53541512279098,
              "acousticPower": 40.22657560870371,
              "airflowDust": 90.32260085744103,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9348.367218448479,
            "coolingJ": 400.1079241879579,
            "noiseMeanDba": 39.104402971630705,
            "noisePeakDba": 40.17445416638182,
            "dustIngressMg": 0.027606028263771794,
            "unfilteredIntakeCfmMean": 35.77974428814806,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02673622432344313,
            "recirculationMeanC": 1.6208385770512055,
            "backflowCfmMean": 0.044153820836718205,
            "bypassPctMean": 13.03930938134223,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.05643381241950452,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.7790999335393,
            "hotspotStartC": 77.86168624946396,
            "cpuSwitchPeakC": 68.7790999335393,
            "hotspotSwitchPeakC": 85.3003589530533,
            "cpuSwitchEndC": 68.32825885209941,
            "hotspotSwitchEndC": 85.3003589530533,
            "cpuPeakC": 68.78229636625069,
            "hotspotPeakC": 86.39512936990776,
            "edgePeakC": 70.8160097479984,
            "vramPeakC": 72.36494820657227,
            "ssdPeakC": 51.613075599915994,
            "dimmPeakC": 46.35349788559626,
            "coolantPeakC": 40.809340478508076,
            "cpuTailC": 68.58236695069998,
            "hotspotTailC": 85.94046709232958,
            "coolantTailC": 40.64896212083004,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 71.58454694048159,
            "subScores": {
              "thermal": 66.2853767952496,
              "acousticPower": 41.61093015832514,
              "airflowDust": 99.12036932365602,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8992.87402075266,
            "coolingJ": 355.709575551693,
            "noiseMeanDba": 39.12106147869442,
            "noisePeakDba": 40.282053058258604,
            "dustIngressMg": 0.024442968784647315,
            "unfilteredIntakeCfmMean": 24.902464220246948,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.025540702097598064,
            "recirculationMeanC": 1.2523080367291752,
            "backflowCfmMean": 0.10915710173888413,
            "bypassPctMean": 13.23800323438743,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.4621068612330141,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.78229636625069,
            "hotspotStartC": 86.39512936990776,
            "cpuSwitchPeakC": 70.79882824477687,
            "hotspotSwitchPeakC": 86.39512936990776,
            "cpuSwitchEndC": 70.79882824477687,
            "hotspotSwitchEndC": 80.59874530382781,
            "cpuPeakC": 70.9360052653056,
            "hotspotPeakC": 86.39512936990776,
            "edgePeakC": 70.8160097479984,
            "vramPeakC": 72.36494820657227,
            "ssdPeakC": 51.917856280992595,
            "dimmPeakC": 46.91698626144635,
            "coolantPeakC": 41.373662563604114,
            "cpuTailC": 70.8824274840632,
            "hotspotTailC": 80.49946271917828,
            "coolantTailC": 41.33092352004267,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 13.536205356776417,
              "acousticPower": 17.310602058113833,
              "airflowDust": 89.88742433191771,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 25.46249351989352,
            "thermalViolationDegSec": 156.2524317951785,
            "lowMarginSec": 1.75,
            "heatJ": 11767.480974599848,
            "coolingJ": 954.8966317867323,
            "noiseMeanDba": 44.577410261746984,
            "noisePeakDba": 45.19111128638579,
            "dustIngressMg": 0.03856268512336696,
            "unfilteredIntakeCfmMean": 36.27083232844199,
            "maxNegativePressurePa": 0.6207628724736273,
            "stagnantHotPctMean": 0.019970655363547453,
            "recirculationMeanC": 1.3060270356097963,
            "backflowCfmMean": 0.009762672836492532,
            "bypassPctMean": 13.233064914570736,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 70.9360052653056,
            "hotspotStartC": 80.5454113647813,
            "cpuSwitchPeakC": 96.36557208310631,
            "hotspotSwitchPeakC": 86.23323336571026,
            "cpuSwitchEndC": 96.36557208310631,
            "hotspotSwitchEndC": 86.23323336571026,
            "cpuPeakC": 97.9888346962275,
            "hotspotPeakC": 87.15489582949202,
            "edgePeakC": 72.38205757758803,
            "vramPeakC": 74.04053779043755,
            "ssdPeakC": 53.05082195812281,
            "dimmPeakC": 48.14633336928989,
            "coolantPeakC": 45.64338016756038,
            "cpuTailC": 97.62174051512845,
            "hotspotTailC": 86.97914645056302,
            "coolantTailC": 45.35519696389178,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (24.1 CFM / 14% unfiltered)",
                "detail": "Case mean -0.62 Pa pulls ~3.36 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.4 °C combined above safe targets. Smallest margin -0.4 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.6 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "average",
      "profile": "Intermediate",
      "scoredResults": {
        "rank": 11,
        "grade": "F",
        "averageScore": 47.48869085358649,
        "subScores": {
          "thermal": 57.593670780551555,
          "acousticPower": 35.95882947385134,
          "airflowDust": 95.3365137363674,
          "stability": 97.86089129120256,
          "faultResilience": 49.511244842227796,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 95.57687399577253,
        "thermalViolationDegSec": 442.1326722706302,
        "lowMarginSec": 9.5,
        "efficiency": 12.98350501663764,
        "noiseMeanDba": 41.25767615524333,
        "noisePeakDba": 45.66467992531504,
        "dustIngressMg": 0.3816342561853428,
        "unfilteredIntakeCfmMean": 29.478043962973477,
        "stagnantHotPctMean": 0.007339881162410872,
        "recirculationMeanC": 1.0512353953758236,
        "backflowCfmMean": 0.044702481931803026,
        "rpmReversals": 5,
        "rpmJitterPerMin": 0.231176206372954,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 1,
        "peakTemps": {
          "cpu": 97.95569658428131,
          "hotspot": 85.71829287069826,
          "edge": 70.94275599160632,
          "vram": 72.6080505268546,
          "ssd": 52.73179515810661,
          "dimm": 48.030507524218095,
          "coolant": 45.60869749349719
        },
        "badFindings": [
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.3 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.4 °C combined above safe targets. Smallest margin -0.4 °C on CPU."
          },
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (34.5 CFM / 30% unfiltered)",
            "detail": "Case mean 0.08 Pa pulls ~3.10 mg/hr of unfiltered dust."
          },
          {
            "id": "unsafe-fallback",
            "severity": "critical",
            "category": "fault",
            "label": "Unsafe sensor-loss response (GPU partial)",
            "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.4 °C left on CPU)."
          },
          {
            "id": "idle-fallback-leak",
            "severity": "warn",
            "category": "stability",
            "label": "Phantom idle ramp (100% at cool idle)",
            "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (2 reversals)",
            "detail": "Fans accumulated 1.9 normalized RPM/min of movement beyond the net speed change."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.7 °C)."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 90.4833545486092,
            "subScores": {
              "thermal": 95.13145469447618,
              "acousticPower": 71.3777401070587,
              "airflowDust": 96.5005752256232,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 226.48760504788027,
            "coolingJ": 94.45904856887957,
            "noiseMeanDba": 28.49670366564357,
            "noisePeakDba": 28.49670366564357,
            "dustIngressMg": 0.006590634824886453,
            "unfilteredIntakeCfmMean": 12.301566175303833,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.08891989529523603,
            "backflowCfmMean": 0.00003499778827838323,
            "bypassPctMean": 13.959803509502358,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.21986066563411,
            "hotspotSwitchPeakC": 37.908407167578645,
            "cpuSwitchEndC": 44.21986066563411,
            "hotspotSwitchEndC": 37.908407167578645,
            "cpuPeakC": 44.21986066563411,
            "hotspotPeakC": 37.908407167578645,
            "edgePeakC": 36.99815008906641,
            "vramPeakC": 36.75528974143437,
            "ssdPeakC": 37.92644349435611,
            "dimmPeakC": 37.68279144426718,
            "coolantPeakC": 35.91564366753461,
            "cpuTailC": 43.475952495098525,
            "hotspotTailC": 37.409178692888865,
            "coolantTailC": 35.58497547523574,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 83.61736678448366,
            "subScores": {
              "thermal": 83.3591006800863,
              "acousticPower": 67.45888169093547,
              "airflowDust": 94.69750298653679,
              "stability": 94.6505894332329
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 1030.043894037578,
            "coolingJ": 142.13360998691684,
            "noiseMeanDba": 30.066778186417864,
            "noisePeakDba": 31.61476376260059,
            "dustIngressMg": 0.010596591402391817,
            "unfilteredIntakeCfmMean": 15.788457617964424,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.2651172006725362,
            "backflowCfmMean": 0.0008695256627825223,
            "bypassPctMean": 13.917500679139309,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 285.3018968942456,
            "cpuStartC": 44.21986066563411,
            "hotspotStartC": 37.908407167578645,
            "cpuSwitchPeakC": 66.98853387668899,
            "hotspotSwitchPeakC": 43.26308445249485,
            "cpuSwitchEndC": 66.98853387668899,
            "hotspotSwitchEndC": 43.26308445249485,
            "cpuPeakC": 66.98853387668899,
            "hotspotPeakC": 44.10951168784941,
            "edgePeakC": 41.73402991884911,
            "vramPeakC": 41.39035040333918,
            "ssdPeakC": 41.397927913796195,
            "dimmPeakC": 40.52971876219128,
            "coolantPeakC": 38.67726602151437,
            "cpuTailC": 61.40208758776393,
            "hotspotTailC": 43.25962318228159,
            "coolantTailC": 38.12745379266185,
            "issues": []
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 76.6078147263121,
            "subScores": {
              "thermal": 72.83463665696381,
              "acousticPower": 49.365072462714394,
              "airflowDust": 98.13171336237566,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6861.45193210851,
            "coolingJ": 371.89039641172633,
            "noiseMeanDba": 36.747476558481594,
            "noisePeakDba": 39.00862220330567,
            "dustIngressMg": 0.023885207154226946,
            "unfilteredIntakeCfmMean": 21.553571044160044,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.010415534543346733,
            "recirculationMeanC": 1.2129193192951855,
            "backflowCfmMean": 0.03707387628759658,
            "bypassPctMean": 12.675052798774205,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 59.208886494293246,
            "hotspotStartC": 44.10951168784941,
            "cpuSwitchPeakC": 69.38834670424446,
            "hotspotSwitchPeakC": 73.53862205606029,
            "cpuSwitchEndC": 69.38834670424446,
            "hotspotSwitchEndC": 73.53862205606029,
            "cpuPeakC": 70.28704354373157,
            "hotspotPeakC": 78.30919405654802,
            "edgePeakC": 64.85341312971822,
            "vramPeakC": 65.77425882188373,
            "ssdPeakC": 45.37891648853759,
            "dimmPeakC": 43.61196056043384,
            "coolantPeakC": 40.80396607615336,
            "cpuTailC": 70.06977483348005,
            "hotspotTailC": 77.38264815938119,
            "coolantTailC": 40.61441792585145,
            "issues": []
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 66.19860363402519,
            "subScores": {
              "thermal": 66.31597179986476,
              "acousticPower": 32.984724007199645,
              "airflowDust": 95.59108676516438,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11733.232129423579,
            "coolingJ": 567.7208579401305,
            "noiseMeanDba": 41.399995574274456,
            "noisePeakDba": 41.758726569120384,
            "dustIngressMg": 0.03211117443061564,
            "unfilteredIntakeCfmMean": 30.849507614570857,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.005751186465239286,
            "recirculationMeanC": 1.523114266878898,
            "backflowCfmMean": 0.09491043905390559,
            "bypassPctMean": 12.364378295231377,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.03791721408999408,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 70.28704354373157,
            "hotspotStartC": 78.30919405654802,
            "cpuSwitchPeakC": 70.28704354373157,
            "hotspotSwitchPeakC": 83.26701864145632,
            "cpuSwitchEndC": 69.00884476976806,
            "hotspotSwitchEndC": 83.26701864145632,
            "cpuPeakC": 70.28704354373157,
            "hotspotPeakC": 83.63772584238956,
            "edgePeakC": 67.9691476957531,
            "vramPeakC": 69.81962766542391,
            "ssdPeakC": 47.95699072283109,
            "dimmPeakC": 45.74264663656291,
            "coolantPeakC": 41.11957087168511,
            "cpuTailC": 69.0891110984135,
            "hotspotTailC": 83.56023935846234,
            "coolantTailC": 41.07571075360752,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (39.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 22.33865231690047,
              "acousticPower": 17.776347860900323,
              "airflowDust": 99.02237772017277,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 29.992831647159658,
            "thermalViolationDegSec": 116.88066111222781,
            "lowMarginSec": 1.75,
            "heatJ": 15686.78342870036,
            "coolingJ": 1146.5929902356738,
            "noiseMeanDba": 43.95023904121513,
            "noisePeakDba": 44.2395848783775,
            "dustIngressMg": 0.04690438097199044,
            "unfilteredIntakeCfmMean": 33.88983475341898,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.004541431831943727,
            "recirculationMeanC": 1.4511312593773784,
            "backflowCfmMean": 0.07642857854776297,
            "bypassPctMean": 12.55888048670176,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00043599524801457486,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.1453470603326,
            "hotspotStartC": 83.63772584238956,
            "cpuSwitchPeakC": 94.10434670290803,
            "hotspotSwitchPeakC": 83.63772584238956,
            "cpuSwitchEndC": 94.10434670290803,
            "hotspotSwitchEndC": 81.7901305929735,
            "cpuPeakC": 94.3711017730559,
            "hotspotPeakC": 83.63772584238956,
            "edgePeakC": 67.9691476957531,
            "vramPeakC": 69.81962766542391,
            "ssdPeakC": 48.92855895831177,
            "dimmPeakC": 45.98005613024424,
            "coolantPeakC": 41.85537459700063,
            "cpuTailC": 94.34965919403773,
            "hotspotTailC": 81.58949414549582,
            "coolantTailC": 41.840127265113395,
            "issues": [
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.4 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.4 °C combined above safe targets. Smallest margin -0.4 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 61.53134181295131,
            "subScores": {
              "thermal": 77.86920964069247,
              "acousticPower": 24.48737424118299,
              "airflowDust": 96.43348419183458,
              "stability": 91.97905493577554
            }
          },
          "telemetry": {
            "overTargetSec": 0.3194550444559162,
            "thermalViolationDegSec": 0.6886807867366369,
            "lowMarginSec": 0.25,
            "heatJ": 5796.582847924337,
            "coolingJ": 697.8965165426004,
            "noiseMeanDba": 42.5847610300065,
            "noisePeakDba": 44.038516674170445,
            "dustIngressMg": 0.03395772966699695,
            "unfilteredIntakeCfmMean": 38.23427879337257,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.00581458537115531,
            "recirculationMeanC": 0.6900595569466317,
            "backflowCfmMean": 0.022205296286341353,
            "bypassPctMean": 13.717915346414852,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.00015989098652109384,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.3711017730559,
            "hotspotStartC": 81.57444864367491,
            "cpuSwitchPeakC": 94.3711017730559,
            "hotspotSwitchPeakC": 81.57444864367491,
            "cpuSwitchEndC": 47.69885115301931,
            "hotspotSwitchEndC": 48.8200052473509,
            "cpuPeakC": 94.3711017730559,
            "hotspotPeakC": 81.57444864367491,
            "edgePeakC": 66.76462986570323,
            "vramPeakC": 68.57954856990052,
            "ssdPeakC": 48.98928515084812,
            "dimmPeakC": 45.413741868379,
            "coolantPeakC": 41.85537459700063,
            "cpuTailC": 46.60384575808303,
            "hotspotTailC": 46.44549451580493,
            "coolantTailC": 37.697298981748176,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.9 °C combined above safe targets. Smallest margin -0.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (44.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.3 °C left on CPU)."
              },
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (100% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (41.1 CFM / 22% unfiltered)",
                "detail": "Case mean 0.22 Pa pulls ~4.33 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 33.099514107456656,
              "acousticPower": 30.64366941836068,
              "airflowDust": 96.34122601521533,
              "stability": 95.39886286186918
            }
          },
          "telemetry": {
            "overTargetSec": 21.458054557246008,
            "thermalViolationDegSec": 83.26919203615884,
            "lowMarginSec": 2.5,
            "heatJ": 4671.126834777179,
            "coolingJ": 703.2763659646523,
            "noiseMeanDba": 41.39309672037534,
            "noisePeakDba": 42.18152829674477,
            "dustIngressMg": 0.031363939386161575,
            "unfilteredIntakeCfmMean": 29.57436016755283,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.46095797641675296,
            "backflowCfmMean": 0.008952863867638631,
            "bypassPctMean": 15.780516586204484,
            "rpmReversals": 2,
            "rpmJitterPerMin": 0.8301680255228646,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 45.919859376909386,
            "hotspotStartC": 44.880644554782776,
            "cpuSwitchPeakC": 93.49043438575679,
            "hotspotSwitchPeakC": 44.880644554782776,
            "cpuSwitchEndC": 93.49043438575679,
            "hotspotSwitchEndC": 43.49880360761927,
            "cpuPeakC": 95.30286553227296,
            "hotspotPeakC": 44.880644554782776,
            "edgePeakC": 43.500946070814216,
            "vramPeakC": 44.85379094048567,
            "ssdPeakC": 49.54593215620101,
            "dimmPeakC": 44.8418817406977,
            "coolantPeakC": 41.418148283180656,
            "cpuTailC": 94.94634345758938,
            "hotspotTailC": 42.914581511549954,
            "coolantTailC": 41.15949818131834,
            "issues": [
              {
                "id": "idle-fallback-leak",
                "severity": "warn",
                "category": "stability",
                "label": "Phantom idle ramp (79% at cool idle)",
                "detail": "Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (40.0 CFM / 24% unfiltered)",
                "detail": "Case mean 0.23 Pa pulls ~4.07 mg/hr of unfiltered dust."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.5 °C left on CPU)."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.2 °C combined above safe targets. Smallest margin -0.2 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 67.54731697685489,
            "subScores": {
              "thermal": 73.95299034159564,
              "acousticPower": 27.784836887050847,
              "airflowDust": 97.34946160004485,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.4008809382490657,
            "thermalViolationDegSec": 1.0426323476236647,
            "lowMarginSec": 0.25,
            "heatJ": 7258.695205583623,
            "coolingJ": 763.8322032637466,
            "noiseMeanDba": 41.82297210011736,
            "noisePeakDba": 42.709720849509516,
            "dustIngressMg": 0.035328324841497165,
            "unfilteredIntakeCfmMean": 32.62234045709205,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.008875846828243302,
            "recirculationMeanC": 1.1843612153182659,
            "backflowCfmMean": 0.016572868366121526,
            "bypassPctMean": 13.31829668726168,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.30286553227296,
            "hotspotStartC": 42.68382532158668,
            "cpuSwitchPeakC": 95.30286553227296,
            "hotspotSwitchPeakC": 71.01509217621982,
            "cpuSwitchEndC": 49.93578918065603,
            "hotspotSwitchEndC": 71.01509217621982,
            "cpuPeakC": 95.30286553227296,
            "hotspotPeakC": 75.63485421794185,
            "edgePeakC": 63.36676645246958,
            "vramPeakC": 64.11308350127146,
            "ssdPeakC": 49.66239266379133,
            "dimmPeakC": 44.63909151245134,
            "coolantPeakC": 41.423300959941265,
            "cpuTailC": 48.425468108800075,
            "hotspotTailC": 74.66538282356069,
            "coolantTailC": 37.536839471050314,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.9 °C combined above safe targets. Smallest margin -1.9 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (1.2 °C left on CPU)."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 75.18772089889667,
            "subScores": {
              "thermal": 79.11175126753518,
              "acousticPower": 51.84816689683803,
              "airflowDust": 83.82871241931255,
              "stability": 96.58182024437411
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3412.394993147781,
            "coolingJ": 214.01219717715898,
            "noiseMeanDba": 35.88810022436764,
            "noisePeakDba": 38.84822154912702,
            "dustIngressMg": 0.019742778506326303,
            "unfilteredIntakeCfmMean": 35.71536727702254,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.011343875665688511,
            "recirculationMeanC": 0.8002526098228256,
            "backflowCfmMean": 0.034373641123929495,
            "bypassPctMean": 13.292043038808886,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.004345996549496472,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 48.19913107546748,
            "hotspotStartC": 75.63485421794185,
            "cpuSwitchPeakC": 48.19913107546748,
            "hotspotSwitchPeakC": 75.63485421794185,
            "cpuSwitchEndC": 46.11069449691081,
            "hotspotSwitchEndC": 48.678685816822416,
            "cpuPeakC": 48.19913107546748,
            "hotspotPeakC": 75.63485421794185,
            "edgePeakC": 63.36676645246958,
            "vramPeakC": 64.11308350127146,
            "ssdPeakC": 50.466002770984666,
            "dimmPeakC": 45.493622728458746,
            "coolantPeakC": 37.64565816451841,
            "cpuTailC": 46.11944789367656,
            "hotspotTailC": 48.79797750625099,
            "coolantTailC": 37.56901093484365,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (34.5 CFM / 30% unfiltered)",
                "detail": "Case mean 0.08 Pa pulls ~3.10 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 31.145630488462587,
              "acousticPower": 51.21093155959169,
              "airflowDust": 96.09956638454186,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 16.963483217285606,
            "thermalViolationDegSec": 81.32553887204134,
            "lowMarginSec": 2.25,
            "heatJ": 3636.02599869339,
            "coolingJ": 306.4089148793014,
            "noiseMeanDba": 35.450019386944575,
            "noisePeakDba": 35.534682581155906,
            "dustIngressMg": 0.01960720281250662,
            "unfilteredIntakeCfmMean": 22.57266576343024,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.5135010257322741,
            "backflowCfmMean": 0.008341115920580977,
            "bypassPctMean": 15.09874993219925,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.1824361327454,
            "hotspotStartC": 46.50729247467722,
            "cpuSwitchPeakC": 94.80994872777767,
            "hotspotSwitchPeakC": 46.50729247467722,
            "cpuSwitchEndC": 94.80994872777767,
            "hotspotSwitchEndC": 44.306564734968525,
            "cpuPeakC": 97.03992019460843,
            "hotspotPeakC": 46.50729247467722,
            "edgePeakC": 44.928147325756015,
            "vramPeakC": 46.79536420696052,
            "ssdPeakC": 51.26099636509127,
            "dimmPeakC": 45.74205783573963,
            "coolantPeakC": 42.71213526775433,
            "cpuTailC": 96.11145361175875,
            "hotspotTailC": 43.861948503799226,
            "coolantTailC": 42.008651903452254,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (30.0 CFM / 25% unfiltered)",
                "detail": "Case mean 0.87 Pa pulls ~2.95 mg/hr of unfiltered dust."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.6 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 59.952183482539596,
            "subScores": {
              "thermal": 67.89239312286325,
              "acousticPower": 23.864109308076873,
              "airflowDust": 98.02832750637894,
              "stability": 91.52539473945409
            }
          },
          "telemetry": {
            "overTargetSec": 0.9882087434347028,
            "thermalViolationDegSec": 3.30211267352363,
            "lowMarginSec": 0.75,
            "heatJ": 7363.374327187621,
            "coolingJ": 710.5379898781131,
            "noiseMeanDba": 42.573273892133365,
            "noisePeakDba": 43.079738219714315,
            "dustIngressMg": 0.032140336904782144,
            "unfilteredIntakeCfmMean": 33.831326503758724,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.006575372242147595,
            "recirculationMeanC": 0.9403184525436429,
            "backflowCfmMean": 0.02092417528790041,
            "bypassPctMean": 13.295624478235473,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.8552161644806804,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 1,
            "burstWasteRpm": 0,
            "cpuStartC": 97.03992019460843,
            "hotspotStartC": 43.479825040793095,
            "cpuSwitchPeakC": 97.03992019460843,
            "hotspotSwitchPeakC": 73.01086850513842,
            "cpuSwitchEndC": 69.80613337351076,
            "hotspotSwitchEndC": 73.01086850513842,
            "cpuPeakC": 97.03992019460843,
            "hotspotPeakC": 76.93666303026562,
            "edgePeakC": 63.69211872706704,
            "vramPeakC": 64.04034703480825,
            "ssdPeakC": 51.316331972590234,
            "dimmPeakC": 45.74563965446703,
            "coolantPeakC": 42.720416737382706,
            "cpuTailC": 69.1375534145412,
            "hotspotTailC": 75.27185564231057,
            "coolantTailC": 39.90653102975825,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "5.0 °C combined above safe targets. Smallest margin -5.0 °C on CPU."
              },
              {
                "id": "unsafe-fallback",
                "severity": "critical",
                "category": "fault",
                "label": "Unsafe sensor-loss response (GPU partial)",
                "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.0 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.1 °C left on CPU)."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (2 reversals)",
                "detail": "Fans accumulated 1.9 normalized RPM/min of movement beyond the net speed change."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 67.22133260654994,
            "subScores": {
              "thermal": 66.4655083159508,
              "acousticPower": 35.59915136529476,
              "airflowDust": 90.11450061672922,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9480.541655678939,
            "coolingJ": 443.96395809744735,
            "noiseMeanDba": 40.57669699805511,
            "noisePeakDba": 40.89345852776276,
            "dustIngressMg": 0.027699700158808717,
            "unfilteredIntakeCfmMean": 35.5810444312512,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.02119334854907074,
            "recirculationMeanC": 1.8196270773306196,
            "backflowCfmMean": 0.08788551013931624,
            "bypassPctMean": 12.406323574342892,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.04686363145515549,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.78545486584176,
            "hotspotStartC": 76.93666303026562,
            "cpuSwitchPeakC": 68.78545486584176,
            "hotspotSwitchPeakC": 83.67547601219569,
            "cpuSwitchEndC": 68.31058031729329,
            "hotspotSwitchEndC": 83.67547601219569,
            "cpuPeakC": 68.78545486584176,
            "hotspotPeakC": 84.55954309925333,
            "edgePeakC": 68.95712102682663,
            "vramPeakC": 70.5782879483935,
            "ssdPeakC": 51.412035861355555,
            "dimmPeakC": 46.265793893491846,
            "coolantPeakC": 40.77227072126987,
            "cpuTailC": 68.55421259396441,
            "hotspotTailC": 84.19639575578357,
            "coolantTailC": 40.615572039803666,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.7 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 70.87146327982167,
            "subScores": {
              "thermal": 67.24751893382535,
              "acousticPower": 39.40434810673971,
              "airflowDust": 99.02206159884868,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8922.338370823854,
            "coolingJ": 377.04540673192787,
            "noiseMeanDba": 39.79618018253096,
            "noisePeakDba": 41.22327578071715,
            "dustIngressMg": 0.02380677628308895,
            "unfilteredIntakeCfmMean": 24.070594358839458,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.016519943484403835,
            "recirculationMeanC": 1.395035738692522,
            "backflowCfmMean": 0.14609693241873067,
            "bypassPctMean": 12.592494625321716,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.4271434480005234,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.74737198694608,
            "hotspotStartC": 84.55954309925333,
            "cpuSwitchPeakC": 70.76047519872063,
            "hotspotSwitchPeakC": 84.55954309925333,
            "cpuSwitchEndC": 70.76047519872063,
            "hotspotSwitchEndC": 79.20497607797796,
            "cpuPeakC": 70.91411751764578,
            "hotspotPeakC": 84.55954309925333,
            "edgePeakC": 68.95712102682663,
            "vramPeakC": 70.5782879483935,
            "ssdPeakC": 51.673692178609265,
            "dimmPeakC": 46.80255042530276,
            "coolantPeakC": 41.35582662044604,
            "cpuTailC": 70.8523485699554,
            "hotspotTailC": 79.13223170727848,
            "coolantTailC": 41.305257773778045,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 13.728274823964679,
              "acousticPower": 15.283218722698637,
              "airflowDust": 89.97194057747927,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 25.453959847941583,
            "thermalViolationDegSec": 155.62385444231828,
            "lowMarginSec": 1.75,
            "heatJ": 11780.389185737322,
            "coolingJ": 997.4445169712897,
            "noiseMeanDba": 45.02971009561139,
            "noisePeakDba": 45.66467992531504,
            "dustIngressMg": 0.03789947884106303,
            "unfilteredIntakeCfmMean": 35.45002382729269,
            "maxNegativePressurePa": 0.5476120196627591,
            "stagnantHotPctMean": 0.009645690685795018,
            "recirculationMeanC": 1.495533365873875,
            "backflowCfmMean": 0.03581300582661236,
            "bypassPctMean": 12.542038611774757,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 70.91411751764578,
            "hotspotStartC": 79.16779383304653,
            "cpuSwitchPeakC": 96.34259459774462,
            "hotspotSwitchPeakC": 84.82444977771834,
            "cpuSwitchEndC": 96.34259459774462,
            "hotspotSwitchEndC": 84.82444977771834,
            "cpuPeakC": 97.95569658428131,
            "hotspotPeakC": 85.71829287069826,
            "edgePeakC": 70.94275599160632,
            "vramPeakC": 72.6080505268546,
            "ssdPeakC": 52.73179515810661,
            "dimmPeakC": 48.030507524218095,
            "coolantPeakC": 45.60869749349719,
            "cpuTailC": 97.59116173221763,
            "hotspotTailC": 85.55073203910221,
            "coolantTailC": 45.32292305787509,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (23.6 CFM / 14% unfiltered)",
                "detail": "Case mean -0.55 Pa pulls ~3.29 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.4 °C combined above safe targets. Smallest margin -0.4 °C on CPU."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 51.7 °C)."
              }
            ]
          }
        }
      ]
    },
    {
      "profileId": "custom:alpha/0.1.0-alpha.2/fancontrol-arctic.json",
      "profile": "custom:alpha/0.1.0-alpha.2/fancontrol-arctic.json",
      "scoredResults": {
        "rank": 12,
        "grade": "F",
        "averageScore": 45.63251718026006,
        "subScores": {
          "thermal": 54.52442330085406,
          "acousticPower": 38.08145128189689,
          "airflowDust": 87.424592614935,
          "stability": 97.84923005102057,
          "faultResilience": 49.84768982554224,
          "dustResilience": 0
        }
      },
      "diagnosticMetrics": {
        "overTargetSec": 100.42117973372376,
        "thermalViolationDegSec": 557.0175991729739,
        "lowMarginSec": 7.75,
        "efficiency": 14.117899424595299,
        "noiseMeanDba": 40.881048946401314,
        "noisePeakDba": 45.335572455885654,
        "dustIngressMg": 0.3851614352539272,
        "unfilteredIntakeCfmMean": 33.65295765670217,
        "stagnantHotPctMean": 0.027479889767788784,
        "recirculationMeanC": 0.953613365875675,
        "backflowCfmMean": 0.11647572473235158,
        "rpmReversals": 5,
        "rpmJitterPerMin": 0.19864136888966244,
        "fanStallCycles": 0,
        "fanStallSec": 0,
        "unsafeFallbackSec": 1,
        "peakTemps": {
          "cpu": 98.45221680310051,
          "hotspot": 86.6969732551938,
          "edge": 71.91094995568415,
          "vram": 73.60267598210277,
          "ssd": 54.72844575972435,
          "dimm": 49.06013687771451,
          "coolant": 46.007142832057234
        },
        "badFindings": [
          {
            "id": "dust-ingress",
            "severity": "critical",
            "category": "dust",
            "label": "Negative-pressure dust ingress (19.4 CFM / 33% unfiltered)",
            "detail": "Case mean -0.32 Pa pulls ~1.68 mg/hr of unfiltered dust."
          },
          {
            "id": "high-noise",
            "severity": "critical",
            "category": "acoustic",
            "label": "High acoustic output (43.6 dBA)",
            "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
          },
          {
            "id": "over-target",
            "severity": "critical",
            "category": "thermal",
            "label": "Over thermal target (CPU)",
            "detail": "0.4 °C combined above safe targets. Smallest margin -0.4 °C on CPU."
          },
          {
            "id": "unsafe-fallback",
            "severity": "critical",
            "category": "fault",
            "label": "Unsafe sensor-loss response (CPU)",
            "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
          },
          {
            "id": "burst-overreaction",
            "severity": "warn",
            "category": "stability",
            "label": "Micro-burst fan ramp (+682 RPM)",
            "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
          },
          {
            "id": "low-margin",
            "severity": "warn",
            "category": "thermal",
            "label": "Tight thermal margin (< 4 °C)",
            "detail": "CPU close to limit (3.2 °C left on CPU)."
          },
          {
            "id": "hot-coolant",
            "severity": "warn",
            "category": "thermal",
            "label": "Elevated AIO coolant (44.0 °C)",
            "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 43.6 °C)."
          },
          {
            "id": "fan-hunting",
            "severity": "warn",
            "category": "stability",
            "label": "Fan hunting / RPM chatter (2 reversals)",
            "detail": "Fans accumulated 1.9 normalized RPM/min of movement beyond the net speed change."
          }
        ]
      },
      "stages": [
        {
          "stageNumber": 1,
          "label": "Warm idle",
          "conditions": {
            "workload": "idle",
            "seconds": 15,
            "category": "baseline",
            "label": "Warm idle"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 90.95713285494801,
            "subScores": {
              "thermal": 95.07190138616527,
              "acousticPower": 76.65370412656293,
              "airflowDust": 92.657416550534,
              "stability": 100
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 163.34294114861467,
            "coolingJ": 67.80350666888646,
            "noiseMeanDba": 26.74120535564777,
            "noisePeakDba": 26.741205355647768,
            "dustIngressMg": 0.0037816177308959732,
            "unfilteredIntakeCfmMean": 7.149958436193245,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.08861305719665087,
            "backflowCfmMean": 0.5588134825834927,
            "bypassPctMean": 13.78155730705008,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 35,
            "hotspotStartC": 35,
            "cpuSwitchPeakC": 44.34344194772191,
            "hotspotSwitchPeakC": 37.90646286740136,
            "cpuSwitchEndC": 44.34344194772191,
            "hotspotSwitchEndC": 37.90646286740136,
            "cpuPeakC": 44.34344194772191,
            "hotspotPeakC": 37.90646286740136,
            "edgePeakC": 36.995900640603104,
            "vramPeakC": 36.753746331375204,
            "ssdPeakC": 37.99459704025173,
            "dimmPeakC": 37.864247872440224,
            "coolantPeakC": 36.1034861966224,
            "cpuTailC": 43.527366857114,
            "hotspotTailC": 37.40816297401463,
            "coolantTailC": 35.67393419390747,
            "issues": []
          }
        },
        {
          "stageNumber": 2,
          "label": "Light desktop + 3 s CPU bursts",
          "conditions": {
            "workload": "light",
            "seconds": 20,
            "category": "burst",
            "burstPattern": true,
            "label": "Light desktop + 3 s CPU bursts"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Light desktop",
            "cpuWatts": 48,
            "gpuWatts": 45,
            "note": "Browser + light 3D/media bursts without waking slim top exhaust."
          },
          "scoredResults": {
            "score": 74.27561180546105,
            "subScores": {
              "thermal": 82.60512139803721,
              "acousticPower": 69.14883445709127,
              "airflowDust": 72.23785009972214,
              "stability": 87.2087075345551
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 750.7000415190273,
            "coolingJ": 112.66866998533297,
            "noiseMeanDba": 30.352117012290634,
            "noisePeakDba": 32.81973136809079,
            "dustIngressMg": 0.009906199873619894,
            "unfilteredIntakeCfmMean": 20.87781259014231,
            "maxNegativePressurePa": 0.3185504379158151,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.26071639187216905,
            "backflowCfmMean": 0.23254257782650262,
            "bypassPctMean": 13.623033457810326,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 682.202264823728,
            "cpuStartC": 44.34344194772191,
            "hotspotStartC": 37.90646286740136,
            "cpuSwitchPeakC": 67.81527387939143,
            "hotspotSwitchPeakC": 43.24602448612615,
            "cpuSwitchEndC": 67.81527387939143,
            "hotspotSwitchEndC": 43.24602448612615,
            "cpuPeakC": 67.81527387939143,
            "hotspotPeakC": 44.07891807836966,
            "edgePeakC": 41.69855483910366,
            "vramPeakC": 41.36540995806397,
            "ssdPeakC": 41.696021543922484,
            "dimmPeakC": 41.20210649839763,
            "coolantPeakC": 39.989933244105536,
            "cpuTailC": 62.24249233913435,
            "hotspotTailC": 43.24166285814777,
            "coolantTailC": 39.17619798620721,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (19.4 CFM / 33% unfiltered)",
                "detail": "Case mean -0.32 Pa pulls ~1.68 mg/hr of unfiltered dust."
              },
              {
                "id": "burst-overreaction",
                "severity": "warn",
                "category": "stability",
                "label": "Micro-burst fan ramp (+682 RPM)",
                "detail": "Chassis fans ramped during or shortly after a 3 s CPU burst."
              }
            ]
          }
        },
        {
          "stageNumber": 3,
          "label": "1440p gaming",
          "conditions": {
            "workload": "gaming",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 73.39509240754026,
            "subScores": {
              "thermal": 71.08541369419498,
              "acousticPower": 49.960991165184126,
              "airflowDust": 87.14366115992527,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 6466.361766837313,
            "coolingJ": 329.14715931721616,
            "noiseMeanDba": 36.73960485733702,
            "noisePeakDba": 38.78408327156146,
            "dustIngressMg": 0.02396224269808669,
            "unfilteredIntakeCfmMean": 27.400251867793475,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.01779697858928377,
            "recirculationMeanC": 1.066898887685256,
            "backflowCfmMean": 0.01575208717080413,
            "bypassPctMean": 12.938807250874095,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 60.37250010633916,
            "hotspotStartC": 44.07891807836966,
            "cpuSwitchPeakC": 71.03322674138026,
            "hotspotSwitchPeakC": 73.93381066537707,
            "cpuSwitchEndC": 71.03322674138026,
            "hotspotSwitchEndC": 73.93381066537707,
            "cpuPeakC": 72.31704651473702,
            "hotspotPeakC": 79.26943891697766,
            "edgePeakC": 65.8440751101457,
            "vramPeakC": 66.66842227537978,
            "ssdPeakC": 46.63439005401894,
            "dimmPeakC": 45.03062508669692,
            "coolantPeakC": 42.93417919581857,
            "cpuTailC": 71.98245372067504,
            "hotspotTailC": 78.21716760714591,
            "coolantTailC": 42.63873589685389,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (25.0 CFM / 30% unfiltered)",
                "detail": "Case mean 0.05 Pa pulls ~2.25 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 4,
          "label": "4K gaming",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 30,
            "category": "gaming"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 65.24093580408382,
            "subScores": {
              "thermal": 64.1072226600708,
              "acousticPower": 35.57926236529734,
              "airflowDust": 88.36228497549739,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 11586.80388195114,
            "coolingJ": 504.04795163886223,
            "noiseMeanDba": 40.90428581461376,
            "noisePeakDba": 41.239820020776236,
            "dustIngressMg": 0.03236425450321853,
            "unfilteredIntakeCfmMean": 36.57473697091295,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.10723472086367425,
            "recirculationMeanC": 1.3622476396690528,
            "backflowCfmMean": 0.017601725587018644,
            "bypassPctMean": 12.815381449451293,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 72.31704651473702,
            "hotspotStartC": 79.26943891697766,
            "cpuSwitchPeakC": 72.31704651473702,
            "hotspotSwitchPeakC": 84.32428405012944,
            "cpuSwitchEndC": 71.33274300617916,
            "hotspotSwitchEndC": 84.32428405012944,
            "cpuPeakC": 72.31704651473702,
            "hotspotPeakC": 84.67716083078493,
            "edgePeakC": 69.00805185509924,
            "vramPeakC": 70.86039695851873,
            "ssdPeakC": 50.766131228007794,
            "dimmPeakC": 47.3363258214561,
            "coolantPeakC": 43.690686636595416,
            "cpuTailC": 71.54151171393063,
            "hotspotTailC": 84.60227282487864,
            "coolantTailC": 43.595721196271214,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.1 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (37.7 CFM / 22% unfiltered)",
                "detail": "Case mean 0.42 Pa pulls ~3.99 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 5,
          "label": "Combined full load",
          "conditions": {
            "workload": "combined",
            "seconds": 35,
            "category": "torture",
            "label": "Combined full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 14.965414813648938,
              "acousticPower": 19.467855804503582,
              "airflowDust": 98.00422246659888,
              "stability": 99.99999999999974
            }
          },
          "telemetry": {
            "overTargetSec": 31.180568828471195,
            "thermalViolationDegSec": 154.7752794801853,
            "lowMarginSec": 1.25,
            "heatJ": 16289.286339345153,
            "coolingJ": 1102.6115300377721,
            "noiseMeanDba": 43.596161826264286,
            "noisePeakDba": 43.89431987564037,
            "dustIngressMg": 0.04727014908097736,
            "unfilteredIntakeCfmMean": 35.11728860578679,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.04619063145310287,
            "recirculationMeanC": 1.3174209041525384,
            "backflowCfmMean": 0.04149627014937468,
            "bypassPctMean": 13.09335516165535,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0002470360288908714,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 71.64148803006238,
            "hotspotStartC": 84.67716083078493,
            "cpuSwitchPeakC": 95.7528772326328,
            "hotspotSwitchPeakC": 84.67716083078493,
            "cpuSwitchEndC": 95.65913569217827,
            "hotspotSwitchEndC": 82.88565281105622,
            "cpuPeakC": 95.7528772326328,
            "hotspotPeakC": 84.67716083078493,
            "edgePeakC": 69.00805185509924,
            "vramPeakC": 70.86039695851873,
            "ssdPeakC": 51.84155977922821,
            "dimmPeakC": 47.600379609081806,
            "coolantPeakC": 44.28958061854829,
            "cpuTailC": 94.8405814898314,
            "hotspotTailC": 82.70868421516509,
            "coolantTailC": 42.21388430280212,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (38.5 CFM / 23% unfiltered)",
                "detail": "Case mean 0.42 Pa pulls ~4.02 mg/hr of unfiltered dust."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.6 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.2 °C left on CPU)."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 43.6 °C)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.4 °C combined above safe targets. Smallest margin -0.4 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 6,
          "label": "Cooldown after full load",
          "conditions": {
            "workload": "idle",
            "seconds": 25,
            "category": "cooldown",
            "label": "Cooldown after full load"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 62.19755431006459,
            "subScores": {
              "thermal": 75.62434283776781,
              "acousticPower": 28.92141048384149,
              "airflowDust": 85.3332591215411,
              "stability": 97.95313979017847
            }
          },
          "telemetry": {
            "overTargetSec": 0.34432989490802923,
            "thermalViolationDegSec": 0.7960194414302736,
            "lowMarginSec": 0.25,
            "heatJ": 5743.410801433149,
            "coolingJ": 609.4796056725884,
            "noiseMeanDba": 42.02293279317918,
            "noisePeakDba": 43.80978210770535,
            "dustIngressMg": 0.03417139664884307,
            "unfilteredIntakeCfmMean": 44.25273671311947,
            "maxNegativePressurePa": 1.1801282783611966,
            "stagnantHotPctMean": 0.014291924790783611,
            "recirculationMeanC": 0.7491195600223972,
            "backflowCfmMean": 0.08472827334228375,
            "bypassPctMean": 13.916537030489048,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 94.69859620814474,
            "hotspotStartC": 82.68601702930779,
            "cpuSwitchPeakC": 94.69859620814474,
            "hotspotSwitchPeakC": 82.68601702930779,
            "cpuSwitchEndC": 47.799291208990354,
            "hotspotSwitchEndC": 49.759743567427456,
            "cpuPeakC": 94.69859620814474,
            "hotspotPeakC": 82.68601702930779,
            "edgePeakC": 67.86533437328326,
            "vramPeakC": 69.69452469449323,
            "ssdPeakC": 51.408765337755604,
            "dimmPeakC": 46.370098800474146,
            "coolantPeakC": 42.10649207076261,
            "cpuTailC": 46.830461859786084,
            "hotspotTailC": 47.27428912202392,
            "coolantTailC": 37.97398280470454,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "1.2 °C combined above safe targets. Smallest margin -1.2 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.8 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (2.0 °C left on CPU)."
              },
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (42.8 CFM / 21% unfiltered)",
                "detail": "Case mean -1.18 Pa pulls ~4.70 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 7,
          "label": "Sustained CPU",
          "conditions": {
            "workload": "cpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 28.400367516508915,
              "acousticPower": 31.608763360906874,
              "airflowDust": 89.40939809005921,
              "stability": 97.79999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 22.516736034876722,
            "thermalViolationDegSec": 101.27146535877107,
            "lowMarginSec": 2,
            "heatJ": 5027.240654699416,
            "coolingJ": 680.7439576279403,
            "noiseMeanDba": 41.42811181578619,
            "noisePeakDba": 42.38418861596757,
            "dustIngressMg": 0.033852047611244426,
            "unfilteredIntakeCfmMean": 34.62076369880931,
            "maxNegativePressurePa": 0.16567848774517463,
            "stagnantHotPctMean": 0,
            "recirculationMeanC": 0.3670531683598152,
            "backflowCfmMean": 0.06098343426736482,
            "bypassPctMean": 14.942859318318472,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.39024281811507217,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 46.5165804707034,
            "hotspotStartC": 45.59678551749486,
            "cpuSwitchPeakC": 94.53097073659026,
            "hotspotSwitchPeakC": 45.59678551749486,
            "cpuSwitchEndC": 94.53097073659026,
            "hotspotSwitchEndC": 43.39526468364473,
            "cpuPeakC": 95.6353628725921,
            "hotspotPeakC": 45.59678551749486,
            "edgePeakC": 44.18980689357574,
            "vramPeakC": 45.62007879746926,
            "ssdPeakC": 51.670428581333866,
            "dimmPeakC": 46.09558078992725,
            "coolantPeakC": 41.67228369330891,
            "cpuTailC": 95.44537803716094,
            "hotspotTailC": 42.182113477801984,
            "coolantTailC": 41.53996374527847,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (62.6 CFM / 55% unfiltered)",
                "detail": "Case mean -0.15 Pa pulls ~4.38 mg/hr of unfiltered dust."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.0 °C combined above safe targets. Smallest margin -0.0 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 8,
          "label": "GPU compute",
          "conditions": {
            "workload": "gpu",
            "seconds": 30,
            "category": "compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "GPU compute",
            "cpuWatts": 28,
            "gpuWatts": 215,
            "note": "Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump)."
          },
          "scoredResults": {
            "score": 61.91323152234606,
            "subScores": {
              "thermal": 73.17771996879077,
              "acousticPower": 32.043073955368854,
              "airflowDust": 78.89247967313041,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 0.4265197974269228,
            "thermalViolationDegSec": 1.1780656782078225,
            "lowMarginSec": 0.5,
            "heatJ": 6638.410505557765,
            "coolingJ": 644.047814317575,
            "noiseMeanDba": 41.29969346602894,
            "noisePeakDba": 42.49501615859471,
            "dustIngressMg": 0.03793938007817408,
            "unfilteredIntakeCfmMean": 44.870697575893374,
            "maxNegativePressurePa": 1.2400391127056176,
            "stagnantHotPctMean": 0.028167228199833347,
            "recirculationMeanC": 0.9605078364164015,
            "backflowCfmMean": 0.20224005928162295,
            "bypassPctMean": 13.755257341302938,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 95.6353628725921,
            "hotspotStartC": 41.73833722689762,
            "cpuSwitchPeakC": 95.6353628725921,
            "hotspotSwitchPeakC": 70.38654073108385,
            "cpuSwitchEndC": 50.033848281906316,
            "hotspotSwitchEndC": 70.38654073108385,
            "cpuPeakC": 95.6353628725921,
            "hotspotPeakC": 76.24511892188534,
            "edgePeakC": 64.05444004279983,
            "vramPeakC": 64.56958906917448,
            "ssdPeakC": 51.89586215444436,
            "dimmPeakC": 46.14859247247098,
            "coolantPeakC": 41.672644566643704,
            "cpuTailC": 49.215982574806254,
            "hotspotTailC": 74.96877145387624,
            "coolantTailC": 38.66783501003259,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "2.2 °C combined above safe targets. Smallest margin -2.2 °C on CPU."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (42.4 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.9 °C left on CPU)."
              },
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (37.9 CFM / 18% unfiltered)",
                "detail": "Case mean -1.24 Pa pulls ~4.47 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 9,
          "label": "Cooldown after GPU compute",
          "conditions": {
            "workload": "idle",
            "seconds": 20,
            "category": "cooldown",
            "label": "Cooldown after GPU compute"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Warm idle",
            "cpuWatts": 22,
            "gpuWatts": 18,
            "note": "Desktop idle with low CPU and GPU power."
          },
          "scoredResults": {
            "score": 62.49069547682672,
            "subScores": {
              "thermal": 75.22674576495365,
              "acousticPower": 50.5838298740789,
              "airflowDust": 58.18403305119195,
              "stability": 95.5915727345311
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 3219.219383793209,
            "coolingJ": 193.44840068875706,
            "noiseMeanDba": 36.54948202326837,
            "noisePeakDba": 37.72606635030887,
            "dustIngressMg": 0.02203305311865414,
            "unfilteredIntakeCfmMean": 50.374457795295044,
            "maxNegativePressurePa": 0.18016028604909692,
            "stagnantHotPctMean": 0.056040104336485194,
            "recirculationMeanC": 0.8073903576869649,
            "backflowCfmMean": 0.6419805721337535,
            "bypassPctMean": 13.45291167939178,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0024032310189780774,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 49.547143952276556,
            "hotspotStartC": 76.24511892188534,
            "cpuSwitchPeakC": 49.547143952276556,
            "hotspotSwitchPeakC": 76.24511892188534,
            "cpuSwitchEndC": 48.512477572926194,
            "hotspotSwitchEndC": 49.13918501976041,
            "cpuPeakC": 49.547143952276556,
            "hotspotPeakC": 76.24511892188534,
            "edgePeakC": 64.05444004279983,
            "vramPeakC": 64.56958906917448,
            "ssdPeakC": 52.5915753205944,
            "dimmPeakC": 47.341085734739835,
            "coolantPeakC": 40.35288400649277,
            "cpuTailC": 48.52091627027849,
            "hotspotTailC": 49.261577075736184,
            "coolantTailC": 40.098591541710896,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (53.6 CFM / 40% unfiltered)",
                "detail": "Case mean 0.10 Pa pulls ~4.25 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 10,
          "label": "Fail sensor · CPU lost (render)",
          "conditions": {
            "workload": "cpu",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseCpuSensor": true
            },
            "label": "Fail sensor · CPU lost (render)"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "Sustained CPU",
            "cpuWatts": 142,
            "gpuWatts": 20,
            "note": "All-core 9800X3D render (RS120 static pressure + pump loop dominate)."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 23.39569089448762,
              "acousticPower": 50.721131616245735,
              "airflowDust": 94.99024567669558,
              "stability": 98.8
            }
          },
          "telemetry": {
            "overTargetSec": 18.397184535915912,
            "thermalViolationDegSec": 107.31708240118303,
            "lowMarginSec": 1.75,
            "heatJ": 4234.016444756011,
            "coolingJ": 309.902734134987,
            "noiseMeanDba": 35.63218653513151,
            "noisePeakDba": 35.824305220105444,
            "dustIngressMg": 0.020366998473133596,
            "unfilteredIntakeCfmMean": 23.833413754324543,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.0003803934354961418,
            "recirculationMeanC": 0.4804988711612487,
            "backflowCfmMean": 0.009475888336088697,
            "bypassPctMean": 14.885697495208817,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0.0639776146474402,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 1,
            "burstWasteRpm": 0,
            "cpuStartC": 48.77302404326925,
            "hotspotStartC": 46.85763073628613,
            "cpuSwitchPeakC": 96.32087185617551,
            "hotspotSwitchPeakC": 46.85763073628613,
            "cpuSwitchEndC": 96.32087185617551,
            "hotspotSwitchEndC": 44.26643527406962,
            "cpuPeakC": 97.88177613929332,
            "hotspotPeakC": 46.85763073628613,
            "edgePeakC": 45.24296251652964,
            "vramPeakC": 47.19650697891729,
            "ssdPeakC": 53.19579930541865,
            "dimmPeakC": 47.424542883270135,
            "coolantPeakC": 43.400878640036055,
            "cpuTailC": 97.24844030196908,
            "hotspotTailC": 43.681387514935615,
            "coolantTailC": 42.94059372154509,
            "issues": [
              {
                "id": "unsafe-fallback",
                "severity": "critical",
                "category": "fault",
                "label": "Unsafe sensor-loss response (CPU)",
                "detail": "Profile failed to engage protective fallback duties after sensor telemetry dropped out."
              },
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (48.8 CFM / 48% unfiltered)",
                "detail": "Case mean 0.36 Pa pulls ~3.60 mg/hr of unfiltered dust."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (CPU)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.9 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.3 °C combined above safe targets. Smallest margin -0.3 °C on CPU."
              }
            ]
          }
        },
        {
          "stageNumber": 11,
          "label": "Fail sensor · GPU hotspot lost",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuHotspotOnly": true
            },
            "label": "Fail sensor · GPU hotspot lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 60.84460690813174,
            "subScores": {
              "thermal": 66.9341512283381,
              "acousticPower": 24.678310934039555,
              "airflowDust": 97.9794110763818,
              "stability": 92.64539473945409
            }
          },
          "telemetry": {
            "overTargetSec": 1.1232321068170512,
            "thermalViolationDegSec": 4.163078433135282,
            "lowMarginSec": 0.75,
            "heatJ": 7370.74701482088,
            "coolingJ": 695.3741652290357,
            "noiseMeanDba": 42.41172479553232,
            "noisePeakDba": 42.877971121326475,
            "dustIngressMg": 0.03214679841128261,
            "unfilteredIntakeCfmMean": 34.07451479786775,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.018965329855450498,
            "recirculationMeanC": 0.8516714051054761,
            "backflowCfmMean": 0.004752291303299726,
            "bypassPctMean": 13.665574090288414,
            "rpmReversals": 2,
            "rpmJitterPerMin": 1.8552161644806804,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 97.88177613929332,
            "hotspotStartC": 43.18341328733084,
            "cpuSwitchPeakC": 97.88177613929332,
            "hotspotSwitchPeakC": 73.1845057472384,
            "cpuSwitchEndC": 70.06967880673349,
            "hotspotSwitchEndC": 73.1845057472384,
            "cpuPeakC": 97.88177613929332,
            "hotspotPeakC": 77.71134383869047,
            "edgePeakC": 64.55233122885885,
            "vramPeakC": 64.67990280930947,
            "ssdPeakC": 53.20061887725312,
            "dimmPeakC": 47.090216436450135,
            "coolantPeakC": 43.400878640036055,
            "cpuTailC": 69.31559552620166,
            "hotspotTailC": 75.75987772672441,
            "coolantTailC": 40.04159337794805,
            "issues": [
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "5.9 °C combined above safe targets. Smallest margin -5.9 °C on CPU."
              },
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (partial))",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (41.5 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (0.7 °C left on CPU)."
              },
              {
                "id": "fan-hunting",
                "severity": "warn",
                "category": "stability",
                "label": "Fan hunting / RPM chatter (2 reversals)",
                "detail": "Fans accumulated 1.9 normalized RPM/min of movement beyond the net speed change."
              }
            ]
          }
        },
        {
          "stageNumber": 12,
          "label": "Fail sensors · GPU + SSD lost",
          "conditions": {
            "workload": "gaming4k",
            "seconds": 25,
            "category": "sensorFault",
            "faults": {
              "loseGpuSensor": true,
              "loseSsdSensor": true
            },
            "label": "Fail sensors · GPU + SSD lost"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "4K gaming",
            "cpuWatts": 72,
            "gpuWatts": 270,
            "note": "GPU-heavy gaming scenario with an estimated 270 W GPU load."
          },
          "scoredResults": {
            "score": 67.41118332416221,
            "subScores": {
              "thermal": 65.38757156530355,
              "acousticPower": 40.23608158897522,
              "airflowDust": 84.73668883567734,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 9132.32310253737,
            "coolingJ": 383.3366159106322,
            "noiseMeanDba": 39.29397065890621,
            "noisePeakDba": 40.28138959312642,
            "dustIngressMg": 0.027776265263082668,
            "unfilteredIntakeCfmMean": 39.354615323076686,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.025268992500815123,
            "recirculationMeanC": 1.6812565029623292,
            "backflowCfmMean": 0.0390242086566986,
            "bypassPctMean": 12.909051171362036,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.06227424146852666,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 68.90602858877334,
            "hotspotStartC": 77.71134383869047,
            "cpuSwitchPeakC": 68.90602858877334,
            "hotspotSwitchPeakC": 84.9474668120609,
            "cpuSwitchEndC": 68.54172808623879,
            "hotspotSwitchEndC": 84.9474668120609,
            "cpuPeakC": 69.67368663354578,
            "hotspotPeakC": 85.91799932230778,
            "edgePeakC": 70.32581599581748,
            "vramPeakC": 71.91471144227086,
            "ssdPeakC": 52.96560120771137,
            "dimmPeakC": 47.23931625630422,
            "coolantPeakC": 41.93236709963494,
            "cpuTailC": 69.1294476808538,
            "hotspotTailC": 85.51870360505086,
            "coolantTailC": 41.412557304476664,
            "issues": [
              {
                "id": "sensor-lost-safe",
                "severity": "info",
                "category": "fault",
                "label": "Sensor telemetry lost (GPU (all), SSD)",
                "detail": "Protective fallback floors engaged cleanly without dropping cooling coverage."
              },
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.2 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "dust-ingress",
                "severity": "warn",
                "category": "dust",
                "label": "Negative-pressure dust ingress (38.4 CFM / 22% unfiltered)",
                "detail": "Case mean 0.35 Pa pulls ~4.05 mg/hr of unfiltered dust."
              }
            ]
          }
        },
        {
          "stageNumber": 13,
          "label": "Hardware fault · Top slim fans stalled",
          "conditions": {
            "workload": "gaming",
            "seconds": 25,
            "category": "hardwareFault",
            "faults": {
              "stallTopFans": true
            },
            "label": "Hardware fault · Top slim fans stalled"
          },
          "environment": {
            "ambientC": 35,
            "dustBuildup": 0
          },
          "workloadPower": {
            "label": "1440p gaming",
            "cpuWatts": 76,
            "gpuWatts": 235,
            "note": "Mixed CPU + GPU gaming load testing top vs. bottom fan balance."
          },
          "scoredResults": {
            "score": 71.13496906987501,
            "subScores": {
              "thermal": 65.23568042734026,
              "acousticPower": 43.24006522931399,
              "airflowDust": 96.20942148656968,
              "stability": 97.8
            }
          },
          "telemetry": {
            "overTargetSec": 0,
            "thermalViolationDegSec": 0,
            "lowMarginSec": 0,
            "heatJ": 8619.13949413254,
            "coolingJ": 313.12247123757555,
            "noiseMeanDba": 38.923842992035745,
            "noisePeakDba": 40.31956008962956,
            "dustIngressMg": 0.021801662086362264,
            "unfilteredIntakeCfmMean": 24.697505029398172,
            "maxNegativePressurePa": 0,
            "stagnantHotPctMean": 0.027551353113791994,
            "recirculationMeanC": 1.2761954943819955,
            "backflowCfmMean": 0.10548798494287177,
            "bypassPctMean": 13.053917577884036,
            "rpmReversals": 1,
            "rpmJitterPerMin": 0.44813614819870845,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 69.67368663354578,
            "hotspotStartC": 85.91799932230778,
            "cpuSwitchPeakC": 72.66243512203359,
            "hotspotSwitchPeakC": 85.91799932230778,
            "cpuSwitchEndC": 72.66243512203359,
            "hotspotSwitchEndC": 80.27863557495586,
            "cpuPeakC": 73.17765908014029,
            "hotspotPeakC": 85.91799932230778,
            "edgePeakC": 70.32581599581748,
            "vramPeakC": 71.91471144227086,
            "ssdPeakC": 54.07938763060284,
            "dimmPeakC": 48.41400267324161,
            "coolantPeakC": 43.74512536190714,
            "cpuTailC": 72.95253321991702,
            "hotspotTailC": 80.18943637614575,
            "coolantTailC": 43.55853190864615,
            "issues": [
              {
                "id": "high-noise",
                "severity": "warn",
                "category": "acoustic",
                "label": "High acoustic output (40.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              }
            ]
          }
        },
        {
          "stageNumber": 14,
          "label": "Dust buildup + warm room",
          "conditions": {
            "workload": "combined",
            "seconds": 30,
            "category": "dustStress",
            "dustBuildup": 0.55,
            "ambientDeltaC": 3,
            "label": "Dust buildup + warm room"
          },
          "environment": {
            "ambientC": 38,
            "dustBuildup": 0.55
          },
          "workloadPower": {
            "label": "Combined torture",
            "cpuWatts": 138,
            "gpuWatts": 255,
            "note": "Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM."
          },
          "scoredResults": {
            "score": 0,
            "subScores": {
              "thermal": 9.245049442127476,
              "acousticPower": 16.773606483325956,
              "airflowDust": 89.53564116546703,
              "stability": 99.99999999999987
            }
          },
          "telemetry": {
            "overTargetSec": 26.432608535307942,
            "thermalViolationDegSec": 187.51660838006103,
            "lowMarginSec": 1.25,
            "heatJ": 12323.773004598497,
            "coolingJ": 964.9801381065669,
            "noiseMeanDba": 44.69907995458661,
            "noisePeakDba": 45.335572455885654,
            "dustIngressMg": 0.0377893696763519,
            "unfilteredIntakeCfmMean": 35.420550513172316,
            "maxNegativePressurePa": 0.938901765984132,
            "stagnantHotPctMean": 0.01784226352208094,
            "recirculationMeanC": 1.3532681415132726,
            "backflowCfmMean": 0.0068189826795774,
            "bypassPctMean": 13.023409133448451,
            "rpmReversals": 0,
            "rpmJitterPerMin": 0,
            "fanStallSec": 0,
            "fanZeroCycles": 0,
            "unsafeFallbackSec": 0,
            "burstWasteRpm": 0,
            "cpuStartC": 73.17765908014029,
            "hotspotStartC": 80.22911693851034,
            "cpuSwitchPeakC": 97.66459820019166,
            "hotspotSwitchPeakC": 85.89853054417036,
            "cpuSwitchEndC": 97.66459820019166,
            "hotspotSwitchEndC": 85.89853054417036,
            "cpuPeakC": 98.45221680310051,
            "hotspotPeakC": 86.6969732551938,
            "edgePeakC": 71.91094995568415,
            "vramPeakC": 73.60267598210277,
            "ssdPeakC": 54.72844575972435,
            "dimmPeakC": 49.06013687771451,
            "coolantPeakC": 46.007142832057234,
            "cpuTailC": 98.28719724255335,
            "hotspotTailC": 86.56476047489566,
            "coolantTailC": 45.879512984903045,
            "issues": [
              {
                "id": "dust-ingress",
                "severity": "critical",
                "category": "dust",
                "label": "Negative-pressure dust ingress (23.6 CFM / 16% unfiltered)",
                "detail": "Case mean -0.94 Pa pulls ~3.00 mg/hr of unfiltered dust."
              },
              {
                "id": "dust-buildup",
                "severity": "warn",
                "category": "dust",
                "label": "Dust buildup fouling (55%)",
                "detail": "Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection."
              },
              {
                "id": "high-noise",
                "severity": "critical",
                "category": "acoustic",
                "label": "High acoustic output (43.3 dBA)",
                "detail": "High fan RPM and/or filter turbulence drives noticeable noise."
              },
              {
                "id": "hot-coolant",
                "severity": "warn",
                "category": "thermal",
                "label": "Elevated AIO coolant (44.0 °C)",
                "detail": "High loop soak compresses CPU cooling headroom (CPU-loop ΔT 38.5 °C)."
              },
              {
                "id": "low-margin",
                "severity": "warn",
                "category": "thermal",
                "label": "Tight thermal margin (< 4 °C)",
                "detail": "CPU close to limit (3.3 °C left on CPU)."
              },
              {
                "id": "over-target",
                "severity": "critical",
                "category": "thermal",
                "label": "Over thermal target (CPU)",
                "detail": "0.5 °C combined above safe targets. Smallest margin -0.5 °C on CPU."
              }
            ]
          }
        }
      ]
    }
  ]
}
