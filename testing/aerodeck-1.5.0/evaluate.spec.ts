import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { registerProfiles, type ProfileId } from '@/lib/fanProfiles';
import { BENCHMARK_SUITES, rankBenchmark, runBenchmark, type BenchmarkSuiteId } from '@/lib/physics/benchmark';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS } from '@/lib/physics/cfdSolver';

describe('1.5.0 AeroDeck Swapped-Radiator Evaluation (Target >= 65)', { timeout: 240000 }, () => {
  const candidates: ProfileId[] = ['stable150Aerodeck', 'stable150LiteAerodeck'];

  async function ensureRegistered() {
    const res = await listProfiles();
    const data = await res.json();
    registerProfiles(data.profiles);
  }

  it('keeps AeroDeck (RS120) RPM strictly ahead of Bottom (P12 Pro Reverse) across steady workloads', async () => {
    await ensureRegistered();
    console.log('\n=== Steady Workloads (Equilibrate 28s, 25C Room) ===');
    for (const wl of ['idle', 'light', 'valorant', 'dota2', 'tarkov', 'gaming', 'gaming4k', 'combined'] as const) {
      const { cpuWatts, gpuWatts } = WORKLOAD_PRESETS[wl];
      for (const id of candidates) {
        const inputs = {
          profileId: id,
          ambientC: 25,
          cpuWatts,
          gpuWatts,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        };
        const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
        const f = m.flowsCfm;
        const t = m.physicalTemps;
        const botRpm = Math.round(m.rpms.bottom ?? 0);
        const adRpm = Math.round(m.rpms.aerodeck ?? 0);
        const radRpm = Math.round(m.rpms.radiator);
        console.log(
          `${wl.padEnd(9)} | ${id.padEnd(21)} | CPU=${t.cpu.toFixed(1)} HS=${t.hotspot.toFixed(1)} | dBA=${m.diagnostics.noiseDba.toFixed(1)} P=${m.pressuresPa.gpuPlenum.toFixed(2)}Pa | RPM[Rad=${radRpm} B=${botRpm} AD=${adRpm} d=${adRpm - botRpm}]`,
        );
        expect(adRpm).toBeGreaterThan(botRpm);
        expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      }
    }
  });

  it.each(candidates)(
    'achieves >= 65 on 30C (5 pct dust) full benchmark for %s',
    async (profileId) => {
      await ensureRegistered();
      const [r] = runBenchmark({
        inputs: {
          profileId,
          ambientC: 30,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: 0.05 },
          faults: DEFAULT_FAULTS,
        },
        profiles: [profileId],
        suiteId: 'full',
      }, () => {}, BENCHMARK_SUITES.full.stages);

      const sub = r.subScores;
      console.log(
        `\nFULL[30C, dust=0.05] ${profileId}: Score=${r.averageScore.toFixed(2)} [${r.grade}] Over=${r.overTargetSec.toFixed(1)}s | ` +
        `Thm=${sub.thermal.toFixed(1)} Soak=${sub.heatSoak.toFixed(1)} Acu=${sub.acousticPower.toFixed(1)} Air=${sub.airflowDust.toFixed(1)} Stb=${sub.stability.toFixed(1)} ` +
        `Flt=${sub.faultResilience?.toFixed(1)} Dst=${sub.dustResilience?.toFixed(1)} | Noise=${r.noiseMeanDba.toFixed(1)}dBA CPUmax=${r.peakTemps.cpu.toFixed(1)} HSmax=${r.peakTemps.hotspot.toFixed(1)} SSDmax=${r.peakTemps.ssd.toFixed(1)}`,
      );
      r.readings.forEach((st, i) => {
        if (st.overTargetSec > 0 || st.score < 68) {
          console.log(
            `  st[${i}:${BENCHMARK_SUITES.full.stages[i].workload}] score=${st.score.toFixed(2)} cpu=${st.cpuPeakC.toFixed(1)} hs=${st.hotspotPeakC.toFixed(1)} cool=${st.coolantPeakC.toFixed(1)} over=${st.overTargetSec.toFixed(1)}s noise=${st.noiseMeanDba.toFixed(1)} acu=${st.subScores.acousticPower.toFixed(1)}`,
          );
        }
      });
      expect(r.averageScore).toBeGreaterThanOrEqual(65);
    },
  );

  it.each(['standard', 'gaming1080p', 'gamingMarathon', 'gamingMarathon1080p', 'environment', 'stress'] as BenchmarkSuiteId[])(
    'evaluates 25C focused suite %s (>= 65 target) against 1.1.5',
    async (suiteId) => {
      await ensureRegistered();
      const compareIds: ProfileId[] = ['stable150Aerodeck', 'stable150LiteAerodeck', 'stable115Aerodeck', 'stable115LiteAerodeck'];
      const results = runBenchmark({
        inputs: {
          profileId: 'stable150Aerodeck',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        profiles: compareIds,
        suiteId,
      }, () => {}, BENCHMARK_SUITES[suiteId].stages);
      const ranked = rankBenchmark(results);
      console.log(`\n=== Suite: ${suiteId} (25C) ===`);
      for (const r of ranked) {
        const sub = r.subScores;
        console.log(
          `#${r.rank} [${r.grade}] ${r.profileId.padEnd(22)} | Score=${r.averageScore.toFixed(2)} (Thm=${sub.thermal.toFixed(1)} Soak=${sub.heatSoak.toFixed(1)} Acu=${sub.acousticPower.toFixed(1)} Air=${sub.airflowDust.toFixed(1)} Stb=${sub.stability.toFixed(1)}) | CPU=${r.peakTemps.cpu.toFixed(1)} HS=${r.peakTemps.hotspot.toFixed(1)} SSD=${r.peakTemps.ssd.toFixed(1)} Noise=${r.noiseMeanDba.toFixed(1)} Over=${r.overTargetSec.toFixed(2)}s`,
        );
        if (r.badFindings.length) {
          console.log(`   Findings: ${r.badFindings.map((f) => `${f.severity}:${f.id}`).join(', ')}`);
        }
      }
      const byId = new Map(ranked.map((r) => [r.profileId, r]));
      expect(byId.get('stable150Aerodeck')!.averageScore).toBeGreaterThanOrEqual(65);
      expect(byId.get('stable150LiteAerodeck')!.averageScore).toBeGreaterThanOrEqual(65);
      if (suiteId === 'gamingMarathon1080p') {
        expect(byId.get('stable150LiteAerodeck')!.badFindings).toHaveLength(0);
        expect(byId.get('stable150LiteAerodeck')!.peakTemps.ssd).toBeLessThan(61);
      }
    },
  );
});
