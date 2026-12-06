import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { registerProfiles, type ProfileId } from '@/lib/fanProfiles';
import { BENCHMARK_SUITES, rankBenchmark, runBenchmark, type BenchmarkSuiteId } from '@/lib/physics/benchmark';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS } from '@/lib/physics/cfdSolver';

describe('1.1.5 AeroDeck Series-Intake Calibration & Benchmark Evaluation', { timeout: 360000 }, () => {
  const compareIds: ProfileId[] = [
    'stable110Aerodeck',
    'stable115Aerodeck',
    'stable110LiteAerodeck',
    'stable115LiteAerodeck',
  ];

  async function ensureRegistered() {
    const res = await listProfiles();
    const data = await res.json();
    registerProfiles(data.profiles);
  }

  it('compares steady workloads and series RPM lead across 1.1.0 and 1.1.5 AeroDeck releases', async () => {
    await ensureRegistered();

    console.log('\n=== Steady Workloads (Equilibrate 28s, 25C Room) ===');
    for (const wl of ['idle', 'light', 'valorant', 'dota2', 'tarkov', 'gaming', 'gaming4k', 'combined'] as const) {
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
        const botRpm = Math.round(m.rpms.bottom ?? 0);
        const adRpm = Math.round(m.rpms.aerodeck ?? 0);
        console.log(
          `${id.padEnd(24)} | ` +
          `CPU=${t.cpu.toFixed(1)} HS=${t.hotspot.toFixed(1)} Edge=${t.edge.toFixed(1)} VRAM=${t.vram.toFixed(1)} SSD=${t.ssd.toFixed(1)} | ` +
          `dBA=${m.diagnostics.noiseDba.toFixed(1)} Plenum=${m.pressuresPa.gpuPlenum.toFixed(2)}Pa | ` +
          `Bot=${(f.bottom ?? -1).toFixed(1)} AD=${(f.aerodeck ?? -1).toFixed(1)} Unf=${m.diagnostics.unfilteredIntakeCfm.toFixed(2)} | ` +
          `RPM[B=${botRpm} AD=${adRpm} d=${adRpm - botRpm}] PWM[R=${m.duties.radiator.toFixed(0)} T=${m.duties.top.toFixed(0)} B=${(m.duties.bottom ?? -1).toFixed(0)} AD=${(m.duties.aerodeck ?? -1).toFixed(0)}]`,
        );
        if (id === 'stable115Aerodeck' || id === 'stable115LiteAerodeck') {
          expect(adRpm).toBeGreaterThan(botRpm);
          expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
          expect(m.diagnostics.noiseDba).toBeLessThan(41);
        }
      }
    }
  });

  it.each(['standard', 'gaming1080p', 'gamingMarathon', 'gamingMarathon1080p', 'environment', 'stress'] as BenchmarkSuiteId[])(
    'evaluates %s suite across 1.1.0 and 1.1.5 AeroDeck releases',
    async (suiteId) => {
      await ensureRegistered();
      const results = runBenchmark({
        inputs: {
          profileId: 'stable115Aerodeck',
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
          `#${r.rank} [${r.grade}] ${r.profileId.padEnd(24)} | ` +
          `Score=${r.averageScore.toFixed(2)} (Thm=${sub.thermal.toFixed(1)} Soak=${sub.heatSoak.toFixed(1)} Acu=${sub.acousticPower.toFixed(1)} Air=${sub.airflowDust.toFixed(1)} Stb=${sub.stability.toFixed(1)}` +
          `${sub.faultResilience !== null ? ` Flt=${sub.faultResilience.toFixed(1)}` : ''}${sub.dustResilience !== null ? ` Dst=${sub.dustResilience.toFixed(1)}` : ''}) | ` +
          `CPUmax=${r.peakTemps.cpu.toFixed(1)} HSmax=${r.peakTemps.hotspot.toFixed(1)} SSDmax=${r.peakTemps.ssd.toFixed(1)} Noise=${r.noiseMeanDba.toFixed(1)}dBA Dust=${r.dustIngressMg.toFixed(3)}mg Over=${r.overTargetSec.toFixed(2)}s`,
        );
        if (r.badFindings.length) {
          console.log(`   Findings: ${r.badFindings.map((f) => `${f.severity}:${f.id}`).join(', ')}`);
        }
        if (suiteId === 'environment' || suiteId === 'gamingMarathon1080p') {
          r.readings.forEach((st, idx) => {
            const name = BENCHMARK_SUITES[suiteId].stages[idx]?.label ?? BENCHMARK_SUITES[suiteId].stages[idx]?.workload ?? String(idx);
            console.log(`   Stage[${idx}:${name}] CPU=${st.cpuPeakC.toFixed(1)} HS=${st.hotspotPeakC.toFixed(1)} SSD=${st.ssdPeakC.toFixed(1)} Cool=${st.coolantPeakC.toFixed(1)} Noise=${st.noiseMeanDba.toFixed(1)} Over=${st.overTargetSec.toFixed(2)}s`);
          });
        }
      }

      const byId = new Map(ranked.map((r) => [r.profileId, r]));
      const ad110 = byId.get('stable110Aerodeck')!;
      const ad115 = byId.get('stable115Aerodeck')!;
      const lite110 = byId.get('stable110LiteAerodeck')!;
      const lite115 = byId.get('stable115LiteAerodeck')!;

      expect(ad115.subScores.airflowDust).toBeGreaterThan(ad110.subScores.airflowDust);
      expect(lite115.subScores.airflowDust).toBeGreaterThan(lite110.subScores.airflowDust);
      expect(ad115.noiseMeanDba).toBeLessThan(40.5);
      expect(ad115.badFindings.some((f) => f.severity === 'critical' && f.id === 'high-noise')).toBe(false);
      expect(lite115.badFindings.some((f) => f.severity === 'critical' && f.id === 'high-noise')).toBe(false);

      if (suiteId === 'gamingMarathon1080p') {
        expect(ad115.badFindings).toHaveLength(0);
        expect(lite115.badFindings).toHaveLength(0);
        expect(lite115.peakTemps.ssd).toBeLessThan(61);
      }
      if (suiteId === 'gaming1080p') {
        expect(ad115.averageScore).toBeGreaterThanOrEqual(ad110.averageScore);
      } else {
        expect(ad115.averageScore).toBeGreaterThanOrEqual(ad110.averageScore);
        expect(lite115.averageScore).toBeGreaterThanOrEqual(lite110.averageScore);
      }
    },
  );
});
