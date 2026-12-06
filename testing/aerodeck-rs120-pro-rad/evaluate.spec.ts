import { describe, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { registerProfiles, type ProfileId } from '@/lib/fanProfiles';
import { BENCHMARK_SUITES, rankBenchmark, runBenchmark, type BenchmarkSuiteId } from '@/lib/physics/benchmark';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS } from '@/lib/physics/cfdSolver';

describe('AeroDeck Vertical (RS120 Deck · P12 Pro CO Rad) calibration & benchmark evaluation', { timeout: 360000 }, () => {
  const compareIds: ProfileId[] = [
    'stable110',
    'custom:test-profiles/1.1.0-arctic/fancontrol-b4-matx.json',
    'stable110Aerodeck',
    'custom:test-profiles/1.1.0-aerodeck-rs120-pro-rad/fancontrol-b4-matx.json',
    'stable110Lite',
    'custom:test-profiles/1.1.0-lite-arctic/fancontrol-b4-matx.json',
    'stable110LiteAerodeck',
    'custom:test-profiles/1.1.0-lite-aerodeck-rs120-pro-rad/fancontrol-b4-matx.json',
  ];

  async function ensureRegistered() {
    const res = await listProfiles();
    const data = await res.json();
    registerProfiles(data.profiles);
  }

  it('compares steady workloads across stock, arctic, original aerodeck, and swapped aerodeck', async () => {
    await ensureRegistered();

    console.log('\n=== Steady Workloads (Equilibrate 28s, 25C Room) ===');
    for (const wl of ['idle', 'gaming', 'gaming4k', 'cpu', 'combined'] as const) {
      const { cpuWatts, gpuWatts } = WORKLOAD_PRESETS[wl];
      console.log(`\n-- Workload: ${wl} (CPU ${cpuWatts}W / GPU ${gpuWatts}W) --`);
      for (const id of compareIds) {
        const solver = new B4CFDSolver({
          profileId: id,
          ambientC: 25,
          cpuWatts,
          gpuWatts,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        });
        const m = solver.equilibrate({
          profileId: id,
          ambientC: 25,
          cpuWatts,
          gpuWatts,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        }, 28);
        const f = m.flowsCfm;
        const t = m.physicalTemps;
        console.log(
          `${id.replace('custom:test-profiles/', '').replace('/fancontrol-b4-matx.json', '').padEnd(36)} | ` +
          `CPU=${t.cpu.toFixed(1)} HS=${t.hotspot.toFixed(1)} Edge=${t.edge.toFixed(1)} VRAM=${t.vram.toFixed(1)} SSD=${t.ssd.toFixed(1)} | ` +
          `dBA=${m.diagnostics.noiseDba.toFixed(1)} BalErr=${f.balanceErrorCfm.toFixed(4)} | ` +
          `Rad=${f.radiator.toFixed(1)} Top=${f.top.toFixed(1)} Bot=${(f.bottom ?? -1).toFixed(1)} AD=${(f.aerodeck ?? -1).toFixed(1)} NetIn=${f.netIntake.toFixed(1)} Unf=${m.diagnostics.unfilteredIntakeCfm.toFixed(2)} | ` +
          `PWM[R=${m.duties.radiator.toFixed(0)} T=${m.duties.top.toFixed(0)} B=${(m.duties.bottom ?? -1).toFixed(0)} AD=${(m.duties.aerodeck ?? -1).toFixed(0)}]`,
        );
      }
    }
  });

  it.each(['standard', 'gaming1080p', 'gamingMarathon', 'gamingMarathon1080p', 'environment', 'stress'] as BenchmarkSuiteId[])(
    'evaluates %s suite across all 8 profiles',
    async (suiteId) => {
      await ensureRegistered();
      const results = runBenchmark({
        inputs: {
          profileId: 'stable110',
          ambientC: 25,
          cpuWatts: 55,
          gpuWatts: 220,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        profiles: compareIds,
        suiteId,
      }, () => {}, BENCHMARK_SUITES[suiteId].stages);
      const ranked = rankBenchmark(results);
      console.log(`\n=== Suite: ${suiteId} ===`);
      for (const r of ranked) {
        const sub = r.subScores;
        console.log(
          `#${r.rank} [${r.grade}] ${r.profileId.replace('custom:test-profiles/', '').replace('/fancontrol-b4-matx.json', '').padEnd(36)} | ` +
          `Score=${r.averageScore.toFixed(2)} (Thm=${sub.thermal.toFixed(1)} Soak=${sub.heatSoak.toFixed(1)} Acu=${sub.acousticPower.toFixed(1)} Air=${sub.airflowDust.toFixed(1)} Stb=${sub.stability.toFixed(1)}` +
          `${sub.faultResilience !== null ? ` Flt=${sub.faultResilience.toFixed(1)}` : ''}${sub.dustResilience !== null ? ` Dst=${sub.dustResilience.toFixed(1)}` : ''}) | ` +
          `CPUmax=${r.peakTemps.cpu.toFixed(1)} HSmax=${r.peakTemps.hotspot.toFixed(1)} SSDmax=${r.peakTemps.ssd.toFixed(1)} Noise=${r.noiseMeanDba.toFixed(1)}dBA Dust=${r.dustIngressMg.toFixed(3)}mg Over=${r.overTargetSec.toFixed(2)}s`,
        );
        if (r.badFindings.length) {
          console.log(`   Findings: ${r.badFindings.map((f) => `${f.severity}:${f.id}`).join(', ')}`);
        }
        if (suiteId === 'stress' && r.profileId.includes('aerodeck-rs120-pro-rad')) {
          r.readings.forEach((st, idx) => {
            console.log(`   Stage[${idx}] score=${st.score.toFixed(1)} CPU=${st.cpuPeakC.toFixed(1)} HS=${st.hotspotPeakC.toFixed(1)} Noise=${st.noiseMeanDba.toFixed(1)}/${st.noisePeakDba.toFixed(1)} Issues=${st.issues.map((i) => `${i.severity}:${i.id}`).join(',')}`);
          });
        }
      }
    },
  );
});
