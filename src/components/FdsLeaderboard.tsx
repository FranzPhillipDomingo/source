'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  buildHistoryLeaderboard,
  buildLeaderboardCategoryChampions,
  buildLeaderboardComparisonMarkdown,
  CORE_SYSTEM_HARDWARE,
  formatPreciseMetric,
  isHistoryLeaderboardEntry,
  type BenchmarkHistoryLeaderboardRow,
  type BenchmarkHistoryProfileStats,
  type BenchmarkHistoryReport,
  type BenchmarkHistorySummary,
  type LeaderboardAchievement,
  type LeaderboardChampionEntry,
} from '@/lib/benchmarkHistory';
import { BenchmarkReportView } from './BenchmarkReportView';
import type { CurvePoint, ProfileId } from '@/lib/fanProfiles';
import { COOLING_COOLANT_LIMIT_C, COOLING_TARGETS, type ScoreGrade } from '@/lib/physics/coolingComparison';
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  AwardIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CompareIcon,
  CopyIcon,
  DustIcon,
  FaultIcon,
  GaugeIcon,
  HistoryIcon,
  RefreshIcon,
  ShieldCheckIcon,
  ThermometerIcon,
  TrophyIcon,
  VolumeIcon,
  WindIcon,
} from './Icons';

type LeaderboardSortKey = 'score' | 'cpu' | 'gpu' | 'noise' | 'dust' | 'efficiency' | 'overTarget';
type LeaderboardFilterMode = 'all' | 'crowns' | 'passing' | 'lowOverrun';
type LeaderboardTempMode = 'peak' | 'gaming';

const TARGET_BY_SENSOR = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm: COOLING_TARGETS[5][2],
  coolant: COOLING_COOLANT_LIMIT_C,
} as const;

function tempStatusClass(tempC: number, targetC: number): string {
  if (tempC >= targetC) return 'wb-disadvantage';
  if (targetC - tempC < 4) return 'wb-warn-text';
  return 'wb-advantage';
}

function headroomStatusClass(marginC: number): string {
  if (marginC < 0) return 'wb-disadvantage';
  if (marginC < 4) return 'wb-warn-text';
  return 'wb-advantage';
}

function formatRunnerUp(entry: LeaderboardChampionEntry, formatValue: (v: number) => string): string | null {
  if (entry.tiedCount === 1 && entry.runnerUp) {
    return `Tied w/ ${entry.runnerUp.profile}`;
  }
  if (entry.tiedCount >= 2) {
    return `+${entry.tiedCount} tied`;
  }
  if (entry.runnerUp && entry.runnerUpValue !== null) {
    return `#2 ${entry.runnerUp.profile} (${formatValue(entry.runnerUpValue)})`;
  }
  return null;
}

type ChampionTab = 'temps' | 'diagnostics' | 'scenarios' | 'all';

function ChampionCard({
  title,
  icon,
  entry,
  valueText,
  valueClass,
  subText,
  metaText,
  gradeOverride,
  compact = false,
  onSelect,
}: {
  title: string;
  icon: React.ReactNode;
  entry: LeaderboardChampionEntry;
  valueText: string;
  valueClass?: string;
  subText: string;
  metaText?: string | null;
  gradeOverride?: ScoreGrade;
  compact?: boolean;
  onSelect: (profileId: ProfileId) => void;
}) {
  return (
    <button
      type="button"
      className={compact ? 'wb-lb-cat-card wb-lb-cat-card-compact' : 'wb-lb-cat-card'}
      onClick={() => onSelect(entry.leader.profileId)}
    >
      <div className="wb-lb-cat-top">
        <span className="wb-lb-cat-label">
          {icon} {title}
        </span>
        <span className="wb-lb-cat-badges">
          <span className="wb-lb-rank-pill wb-lb-rank-sm" data-rank={entry.leader.rank}>
            #{entry.leader.rank}
          </span>
          <GradeBadge grade={gradeOverride ?? entry.leader.bestGrade} />
        </span>
      </div>
      <strong className="wb-lb-cat-profile" title={entry.leader.profile}>
        {entry.leader.profile}
      </strong>
      <span className={valueClass ? `wb-lb-cat-val ${valueClass}` : 'wb-lb-cat-val'}>
        {valueText}
      </span>
      <span className="wb-lb-cat-sub">{subText}</span>
      {metaText && (
        <span className="wb-lb-cat-meta" title={metaText}>
          {metaText}
        </span>
      )}
    </button>
  );
}

function formatRecordedTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatRecordedShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatWallDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)} s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}m ${rem}s`;
}

function formatSimDuration(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec)) return '—';
  if (sec >= 3600) return `${(sec / 3600).toFixed(1)} h (${sec.toLocaleString()} s)`;
  if (sec >= 60) return `${(sec / 60).toFixed(1)} m (${sec.toLocaleString()} s)`;
  return `${sec} s`;
}

function formatCurvePoints(points: readonly CurvePoint[]): string {
  return points.map(([t, p]) => `${t}°→${p}%`).join(' · ');
}

function GradeBadge({ grade }: { grade: ScoreGrade }) {
  return (
    <span className="wb-grade-badge" data-grade={grade} aria-label={`Grade ${grade}`}>
      {grade}
    </span>
  );
}

function AchievementPill({ achievement }: { achievement: LeaderboardAchievement }) {
  const Icon = achievement.tier === 'crown' ? AwardIcon : CheckCircleIcon;
  return (
    <span
      className="wb-lb-badge"
      data-tier={achievement.tier}
      title={achievement.detail}
    >
      <Icon size={11} />
      <span>{achievement.label}</span>
    </span>
  );
}

export function FdsStandingStrip({
  rows,
  activeProfileId,
  loading,
  onOpenLeaderboard,
}: {
  rows: readonly BenchmarkHistoryLeaderboardRow[];
  activeProfileId: ProfileId;
  loading: boolean;
  onOpenLeaderboard: (focusProfileId?: ProfileId) => void;
}) {
  const activeRow = useMemo(
    () => rows.find((r) => r.profileId === activeProfileId) ?? null,
    [rows, activeProfileId],
  );
  const leader = rows[0] ?? null;

  if (loading && rows.length === 0) {
    return (
      <div className="wb-fds-strip wb-fds-strip-muted" role="status">
        <span>Loading FDS rankings…</span>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="wb-fds-strip">
        <div className="wb-fds-strip-main">
          <TrophyIcon size={13} />
          <span className="wb-fds-strip-label">No FDS runs saved yet</span>
        </div>
        <button
          type="button"
          className="wb-link-btn"
          onClick={() => onOpenLeaderboard()}
        >
          Leaderboard <ArrowRightIcon size={11} />
        </button>
      </div>
    );
  }

  if (activeRow) {
    const stats = activeRow.bestStats;
    const topAch = activeRow.achievements[0];
    return (
      <div className="wb-fds-strip" aria-label="Active profile FDS standing">
        <div className="wb-fds-strip-main">
          <span className="wb-lb-rank-pill wb-lb-rank-sm" data-rank={activeRow.rank}>
            #{activeRow.rank}
          </span>
          <GradeBadge grade={activeRow.bestGrade} />
          <strong className="wb-fds-strip-score">{activeRow.bestScore.toFixed(2)}</strong>
          {stats && (
            <span className="wb-fds-strip-temps">
              CPU {stats.peakTemps.cpu.toFixed(0)}° · GPU {stats.peakTemps.hotspot.toFixed(0)}°
            </span>
          )}
          {topAch && (
            <span className="wb-lb-badge wb-lb-badge-compact" data-tier={topAch.tier} title={topAch.detail}>
              {topAch.tier === 'crown' ? <AwardIcon size={10} /> : <CheckCircleIcon size={10} />}
              <span>{topAch.label}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          className="wb-link-btn"
          onClick={() => onOpenLeaderboard(activeRow.profileId)}
        >
          Leaderboard <ArrowRightIcon size={11} />
        </button>
      </div>
    );
  }

  return (
    <div className="wb-fds-strip" aria-label="FDS leaderboard leader">
      <div className="wb-fds-strip-main">
        <TrophyIcon size={13} />
        <span className="wb-fds-strip-label">
          Unranked · #1 {leader.profile} ({leader.bestScore.toFixed(2)} {leader.bestGrade})
        </span>
      </div>
      <button
        type="button"
        className="wb-link-btn"
        onClick={() => onOpenLeaderboard(leader.profileId)}
      >
        Leaderboard <ArrowRightIcon size={11} />
      </button>
    </div>
  );
}

function LeaderboardTextComparison({
  allRows,
  visibleRows,
  selectedIds,
  onChangeSelectedIds,
  onClear,
}: {
  allRows: readonly BenchmarkHistoryLeaderboardRow[];
  visibleRows: readonly BenchmarkHistoryLeaderboardRow[];
  selectedIds: readonly ProfileId[];
  onChangeSelectedIds: (next: ProfileId[]) => void;
  onClear: () => void;
}) {
  const rows = useMemo(
    () =>
      selectedIds
        .map((id) => allRows.find((r) => r.profileId === id))
        .filter((r): r is BenchmarkHistoryLeaderboardRow => Boolean(r)),
    [selectedIds, allRows],
  );
  const unselectedRows = useMemo(
    () => allRows.filter((r) => !selectedIds.includes(r.profileId)),
    [allRows, selectedIds],
  );
  const crownWinners = useMemo(
    () => allRows.filter((r) => r.achievements.some((a) => a.tier === 'crown')),
    [allRows],
  );
  const passingRows = useMemo(
    () => allRows.filter((r) => ['S', 'A', 'B', 'C'].includes(r.bestGrade)),
    [allRows],
  );
  const [copyStatus, setCopyStatus] = useState('');
  const twoProfiles = rows.length === 2;
  const scores = rows.map((r) => r.bestScore);

  const setSlot = (slotIndex: 0 | 1, nextId: ProfileId) => {
    if (!twoProfiles || !nextId) return;
    const otherIndex = slotIndex === 0 ? 1 : 0;
    if (selectedIds[otherIndex] === nextId) {
      onChangeSelectedIds([selectedIds[1], selectedIds[0]]);
      return;
    }
    const next = [...selectedIds];
    next[slotIndex] = nextId;
    onChangeSelectedIds(next);
  };

  const removeProfile = (profileId: ProfileId) => {
    const next = selectedIds.filter((id) => id !== profileId);
    if (next.length < 2) onClear();
    else onChangeSelectedIds(next);
  };

  const allScenarioIds = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) {
      for (const sc of r.bestStats?.scenarioScores ?? []) {
        if (!seen.has(sc.id)) seen.set(sc.id, sc.label);
      }
    }
    return [...seen.entries()];
  }, [rows]);

  const allSuiteIds = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) {
      for (const s of r.bestSuites) {
        if (!seen.has(s.suiteId)) seen.set(s.suiteId, s.suiteLabel);
      }
    }
    return [...seen.entries()];
  }, [rows]);

  async function handleCopyMarkdown() {
    const md = buildLeaderboardComparisonMarkdown(rows);
    try {
      await navigator.clipboard.writeText(md);
      setCopyStatus('Markdown copied.');
    } catch {
      setCopyStatus('Copy failed (clipboard unavailable).');
    }
    setTimeout(() => setCopyStatus(''), 3000);
  }

  type CompareMetric = {
    label: string;
    values: string[];
    nums?: Array<number | null>;
    lowerBest?: boolean;
    unit?: string;
    highlightDiff?: boolean;
  };

  const renderSection = (title: string, metrics: CompareMetric[]) => (
    <div className="wb-lb-compare-section">
      <h4>{title}</h4>
      <div className="wb-benchmark-table-wrap" role="region" aria-label={title} tabIndex={0}>
        <table className="wb-benchmark-table wb-lb-compare-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {rows.map((r) => (
                <th scope="col" key={r.profileId}>
                  <span>
                    #{r.rank} {r.profile} <GradeBadge grade={r.bestGrade} />
                  </span>
                  {rows.length > 2 && (
                    <button
                      type="button"
                      className="wb-lb-col-remove"
                      aria-label={`Remove ${r.profile} from comparison`}
                      onClick={() => removeProfile(r.profileId)}
                      title={`Remove ${r.profile}`}
                    >
                      ×
                    </button>
                  )}
                </th>
              ))}
              {twoProfiles && <th scope="col">B vs A</th>}
            </tr>
          </thead>
          <tbody>
            {metrics.map((m) => {
              const validNums = (m.nums ?? []).filter((n): n is number => n !== null && Number.isFinite(n));
              const hasComparison = validNums.length >= 2 && Math.min(...validNums) !== Math.max(...validNums);
              const bestNum = hasComparison
                ? m.lowerBest
                  ? Math.min(...validNums)
                  : Math.max(...validNums)
                : null;
              const isDiff = m.highlightDiff && new Set(m.values).size > 1;

              let deltaText = '—';
              let deltaClass = '';
              if (twoProfiles && m.nums && m.nums[0] !== null && m.nums[1] !== null) {
                const diff = m.nums[1] - m.nums[0];
                if (Math.abs(diff) < 1e-4) {
                  deltaText = 'Same';
                } else {
                  deltaText = `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(Math.abs(diff) >= 10 ? 1 : 2)}${m.unit ? ` ${m.unit}` : ''}`;
                  const bBetter = m.lowerBest ? diff < 0 : diff > 0;
                  deltaClass = bBetter ? 'wb-advantage' : 'wb-disadvantage';
                }
              }

              return (
                <tr key={m.label}>
                  <th scope="row">
                    {m.label}
                    {isDiff && <span className="wb-lb-diff-tag">Diff</span>}
                  </th>
                  {m.values.map((val, idx) => {
                    const num = m.nums?.[idx] ?? null;
                    const isBest = bestNum !== null && num !== null && Math.abs(num - bestNum) < 1e-4;
                    return (
                      <td key={rows[idx].profileId} className={isBest ? 'wb-lb-compare-best' : undefined}>
                        {val}
                        {isBest && <span className="wb-lb-best-dot" title="Best in comparison">★</span>}
                      </td>
                    );
                  })}
                  {twoProfiles && <td className={`wb-lb-compare-delta ${deltaClass}`}>{deltaText}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  const bankSummary = (row: BenchmarkHistoryLeaderboardRow, bankKey: 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'pump') => {
    const b = row.bestHardware?.banks.find((x) => x.bank === bankKey);
    if (!b) return 'Not installed';
    if (b.bank === 'pump') {
      return `${b.minPercent}–${b.maxPercent}% PWM · ${b.curveName}`;
    }
    return `${b.count}× ${b.modelName} (${b.direction}) · ${b.minPercent}–${b.maxPercent}% PWM · ${b.ratedPowerW.toFixed(1)} W`;
  };

  return (
    <section className="wb-lb-compare-panel" aria-label="Text stats comparison">
      <div className="wb-lb-compare-head">
        <div>
          <h3>Text Stats Comparison ({rows.length} of {allRows.length} profiles)</h3>
          <p>Side-by-side FDS telemetry, best benchmark suite records, hardware configuration, and recording timestamps.</p>
        </div>
        <div className="wb-lb-compare-actions">
          {twoProfiles && (
            <button
              type="button"
              className="wb-btn"
              onClick={() => onChangeSelectedIds([selectedIds[1], selectedIds[0]])}
            >
              Swap A ↔ B
            </button>
          )}
          <button type="button" className="wb-btn" onClick={() => void handleCopyMarkdown()}>
            <CopyIcon size={13} />
            <span>Copy Markdown</span>
          </button>
          <button type="button" className="wb-btn" onClick={onClear}>
            Close
          </button>
          {copyStatus && <span role="status" className="wb-setup-hint" style={{ margin: 0 }}>{copyStatus}</span>}
        </div>
      </div>

      <div className="wb-lb-compare-presets" role="group" aria-label="Comparison presets">
        <button
          type="button"
          className="wb-link-btn"
          onClick={() => onChangeSelectedIds(allRows.slice(0, 2).map((r) => r.profileId))}
        >
          Top 2
        </button>
        {allRows.length >= 3 && (
          <button
            type="button"
            className="wb-link-btn"
            onClick={() => onChangeSelectedIds(allRows.slice(0, 3).map((r) => r.profileId))}
          >
            Top 3
          </button>
        )}
        {allRows.length >= 5 && (
          <button
            type="button"
            className="wb-link-btn"
            onClick={() => onChangeSelectedIds(allRows.slice(0, 5).map((r) => r.profileId))}
          >
            Top 5
          </button>
        )}
        {crownWinners.length >= 2 && (
          <button
            type="button"
            className="wb-link-btn"
            onClick={() => onChangeSelectedIds(crownWinners.map((r) => r.profileId))}
          >
            Award Winners ({crownWinners.length})
          </button>
        )}
        {passingRows.length >= 2 && (
          <button
            type="button"
            className="wb-link-btn"
            onClick={() => onChangeSelectedIds(passingRows.map((r) => r.profileId))}
          >
            Passing C+ ({passingRows.length})
          </button>
        )}
        {visibleRows.length >= 2 && visibleRows.length !== allRows.length && (
          <button
            type="button"
            className="wb-link-btn"
            onClick={() => onChangeSelectedIds(visibleRows.map((r) => r.profileId))}
          >
            Filtered ({visibleRows.length})
          </button>
        )}
        <button
          type="button"
          className="wb-link-btn"
          onClick={() => onChangeSelectedIds(allRows.map((r) => r.profileId))}
        >
          All ({allRows.length})
        </button>
      </div>

      <div className="wb-lb-compare-pickers">
        {twoProfiles ? (
          <>
            <label className="wb-lb-compare-picker-slot">
              <span>Profile A</span>
              <select
                className="wb-select"
                aria-label="Profile A to compare"
                value={selectedIds[0]}
                onChange={(e) => setSlot(0, e.target.value)}
              >
                {allRows.map((r) => (
                  <option key={r.profileId} value={r.profileId}>
                    #{r.rank} {r.profile} ({r.bestScore.toFixed(2)} {r.bestGrade})
                  </option>
                ))}
              </select>
            </label>
            <label className="wb-lb-compare-picker-slot">
              <span>Profile B</span>
              <select
                className="wb-select"
                aria-label="Profile B to compare"
                value={selectedIds[1]}
                onChange={(e) => setSlot(1, e.target.value)}
              >
                {allRows.map((r) => (
                  <option key={r.profileId} value={r.profileId}>
                    #{r.rank} {r.profile} ({r.bestScore.toFixed(2)} {r.bestGrade})
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <div className="wb-lb-compare-selected-pills">
            {rows.map((r) => (
              <span key={r.profileId} className="wb-lb-selected-pill">
                <span>#{r.rank} {r.profile}</span>
                <button
                  type="button"
                  aria-label={`Remove ${r.profile}`}
                  onClick={() => removeProfile(r.profileId)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {unselectedRows.length > 0 && (
          <label className="wb-lb-compare-picker-slot">
            <span>+ Add profile</span>
            <select
              className="wb-select"
              aria-label="Add a profile to comparison"
              value=""
              onChange={(e) => {
                if (e.target.value) onChangeSelectedIds([...selectedIds, e.target.value]);
              }}
            >
              <option value="">Choose profile ({unselectedRows.length} available)…</option>
              {unselectedRows.map((r) => (
                <option key={r.profileId} value={r.profileId}>
                  #{r.rank} {r.profile} ({r.bestScore.toFixed(2)} {r.bestGrade})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <details className="wb-lb-compare-all-picker">
        <summary>Pick any profiles ({rows.length}/{allRows.length} selected)</summary>
        <div className="wb-lb-compare-chip-grid">
          {allRows.map((r) => {
            const checked = selectedIds.includes(r.profileId);
            return (
              <label key={r.profileId} className={`wb-profile-chip ${checked ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    if (e.target.checked) onChangeSelectedIds([...selectedIds, r.profileId]);
                    else removeProfile(r.profileId);
                  }}
                />
                <span>#{r.rank} {r.profile} ({r.bestScore.toFixed(1)})</span>
              </label>
            );
          })}
        </div>
      </details>

      {renderSection('Overall FDS & Recording Provenance', [
        {
          label: 'FDS Score',
          values: rows.map((r) => `${formatPreciseMetric(r.bestScore, scores, 2, 5)} / 100 (${r.bestGrade})`),
          nums: rows.map((r) => r.bestScore),
          lowerBest: false,
          unit: 'pts',
        },
        {
          label: 'FDS Rank',
          values: rows.map((r) => `#${r.rank}`),
          nums: rows.map((r) => r.rank),
          lowerBest: true,
        },
        {
          label: 'FDS / Total Runs',
          values: rows.map((r) => `${r.runs} FDS / ${r.totalSavedRuns} total`),
        },
        {
          label: 'Best FDS Recorded',
          values: rows.map((r) => formatRecordedTime(r.bestAt)),
        },
        {
          label: 'Latest FDS Recorded',
          values: rows.map((r) => formatRecordedTime(r.latestAt)),
        },
        {
          label: 'Wall Time / Pace',
          values: rows.map((r) => `${formatWallDuration(r.bestRunMeta?.wallTimeMs)} · ${r.bestRunMeta?.speed ?? '—'}`),
        },
        {
          label: 'Simulated Duration',
          values: rows.map((r) => formatSimDuration(r.bestRunMeta?.simulatedSeconds)),
        },
        {
          label: 'Achievements',
          values: rows.map((r) => r.achievements.length ? r.achievements.map((a) => a.label).join(', ') : 'None'),
          nums: rows.map((r) => r.achievements.length),
          lowerBest: false,
        },
        {
          label: 'Detected Flaws',
          values: rows.map((r) => r.bestStats ? `${r.bestStats.flawCount} (${r.bestStats.criticalFlawCount} critical)` : '—'),
          nums: rows.map((r) => r.bestStats?.flawCount ?? null),
          lowerBest: true,
        },
      ])}

      {renderSection('FDS Sub-Scores (0–100)', [
        { label: 'Thermal protection', values: rows.map((r) => r.bestStats ? r.bestStats.subScores.thermal.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.thermal ?? null), lowerBest: false },
        { label: 'Heat-up soak', values: rows.map((r) => r.bestStats ? r.bestStats.subScores.heatSoak.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.heatSoak ?? null), lowerBest: false },
        { label: 'Acoustics & power', values: rows.map((r) => r.bestStats ? r.bestStats.subScores.acousticPower.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.acousticPower ?? null), lowerBest: false },
        { label: 'Airflow & dust', values: rows.map((r) => r.bestStats ? r.bestStats.subScores.airflowDust.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.airflowDust ?? null), lowerBest: false },
        { label: 'Control stability', values: rows.map((r) => r.bestStats ? r.bestStats.subScores.stability.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.stability ?? null), lowerBest: false },
        { label: 'Fault resilience', values: rows.map((r) => r.bestStats?.subScores.faultResilience != null ? r.bestStats.subScores.faultResilience.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.faultResilience ?? null), lowerBest: false },
        { label: 'Dust stress', values: rows.map((r) => r.bestStats?.subScores.dustResilience != null ? r.bestStats.subScores.dustResilience.toFixed(1) : '—'), nums: rows.map((r) => r.bestStats?.subScores.dustResilience ?? null), lowerBest: false },
      ])}

      {renderSection('FDS Peak & Clean Gaming Temperatures (°C)', [
        { label: 'CPU Tctl Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.cpu.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.cpu ?? null), lowerBest: true, unit: '°C' },
        { label: 'GPU Hotspot Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.hotspot.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.hotspot ?? null), lowerBest: true, unit: '°C' },
        { label: 'GPU Edge Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.edge.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.edge ?? null), lowerBest: true, unit: '°C' },
        { label: 'GPU VRAM Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.vram.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.vram ?? null), lowerBest: true, unit: '°C' },
        { label: 'SSD M2A Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.ssd.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.ssd ?? null), lowerBest: true, unit: '°C' },
        { label: 'DIMM Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.dimm.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.dimm ?? null), lowerBest: true, unit: '°C' },
        { label: 'Coolant Peak', values: rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.coolant.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.peakTemps.coolant ?? null), lowerBest: true, unit: '°C' },
        { label: 'Tightest Margin', values: rows.map((r) => r.bestStats ? `${r.bestStats.minHeadroomC >= 0 ? '+' : ''}${r.bestStats.minHeadroomC.toFixed(1)} °C (${r.bestStats.mostLimitedSensor})` : '—'), nums: rows.map((r) => r.bestStats?.minHeadroomC ?? null), lowerBest: false, unit: '°C' },
        ...(rows.some((r) => Boolean(r.bestStats?.gamingTemps))
          ? [
              { label: 'Clean Gaming CPU', values: rows.map((r) => r.bestStats?.gamingTemps ? `${r.bestStats.gamingTemps.cpuPeakC.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.gamingTemps?.cpuPeakC ?? null), lowerBest: true, unit: '°C' },
              { label: 'Clean Gaming GPU HS', values: rows.map((r) => r.bestStats?.gamingTemps ? `${r.bestStats.gamingTemps.hotspotPeakC.toFixed(1)} °C` : '—'), nums: rows.map((r) => r.bestStats?.gamingTemps?.hotspotPeakC ?? null), lowerBest: true, unit: '°C' },
            ]
          : []),
      ])}

      {renderSection('Acoustics, Dust, Efficiency & Stability', [
        { label: 'Mean / Peak Noise', values: rows.map((r) => r.bestStats ? `${r.bestStats.noiseMeanDba.toFixed(1)} / ${r.bestStats.noisePeakDba.toFixed(1)} dBA` : '—'), nums: rows.map((r) => r.bestStats?.noiseMeanDba ?? null), lowerBest: true, unit: 'dBA' },
        { label: 'Dust Ingress', values: rows.map((r) => r.bestStats ? `${r.bestStats.dustIngressMg.toFixed(2)} mg` : '—'), nums: rows.map((r) => r.bestStats?.dustIngressMg ?? null), lowerBest: true, unit: 'mg' },
        { label: 'Unfiltered Intake', values: rows.map((r) => r.bestStats ? `${r.bestStats.unfilteredIntakeCfmMean.toFixed(2)} CFM` : '—'), nums: rows.map((r) => r.bestStats?.unfilteredIntakeCfmMean ?? null), lowerBest: true, unit: 'CFM' },
        { label: 'Efficiency', values: rows.map((r) => r.bestStats?.efficiency != null ? `${r.bestStats.efficiency.toFixed(1)} J/J` : '—'), nums: rows.map((r) => r.bestStats?.efficiency ?? null), lowerBest: false, unit: 'J/J' },
        { label: 'Over-Target Time', values: rows.map((r) => r.bestStats ? `${r.bestStats.overTargetSec.toFixed(1)} s` : '—'), nums: rows.map((r) => r.bestStats?.overTargetSec ?? null), lowerBest: true, unit: 's' },
        { label: 'Violation Severity', values: rows.map((r) => r.bestStats ? `${r.bestStats.thermalViolationDegSec.toFixed(1)} °C·s` : '—'), nums: rows.map((r) => r.bestStats?.thermalViolationDegSec ?? null), lowerBest: true, unit: '°C·s' },
        { label: 'RPM Reversals', values: rows.map((r) => r.bestStats ? `${r.bestStats.rpmReversals}` : '—'), nums: rows.map((r) => r.bestStats?.rpmReversals ?? null), lowerBest: true },
        { label: 'Unsafe Fallback', values: rows.map((r) => r.bestStats ? `${r.bestStats.unsafeFallbackSec.toFixed(1)} s` : '—'), nums: rows.map((r) => r.bestStats?.unsafeFallbackSec ?? null), lowerBest: true, unit: 's' },
      ])}

      {allScenarioIds.length > 0 && renderSection('7 FDS Scenarios', allScenarioIds.map(([id, label]) => ({
        label,
        values: rows.map((r) => {
          const sc = r.bestStats?.scenarioScores?.find((s) => s.id === id);
          return sc ? `${sc.score.toFixed(1)} [${sc.grade}]` : '—';
        }),
        nums: rows.map((r) => r.bestStats?.scenarioScores?.find((s) => s.id === id)?.score ?? null),
        lowerBest: false,
      })))}

      {allSuiteIds.length > 0 && renderSection('Best Benchmark Suite Records (All Suites)', [
        {
          label: 'Overall Best Suite',
          values: rows.map((r) => r.bestOverallSuite
            ? `${r.bestOverallSuite.suiteLabel}: ${r.bestOverallSuite.score.toFixed(2)} [${r.bestOverallSuite.grade}] · ${r.bestOverallSuite.ambientC}°C/${r.bestOverallSuite.dustPct}% · ${formatRecordedShort(r.bestOverallSuite.savedAt)}`
            : '—'),
          nums: rows.map((r) => r.bestOverallSuite?.score ?? null),
          lowerBest: false,
        },
        ...allSuiteIds.map(([suiteId, suiteLabel]) => ({
          label: suiteLabel,
          values: rows.map((r) => {
            const rec = r.bestSuites.find((s) => s.suiteId === suiteId);
            return rec
              ? `${rec.score.toFixed(2)} [${rec.grade}] (${rec.ambientC}°C/${rec.dustPct}%) · ${formatRecordedShort(rec.savedAt)}`
              : '—';
          }),
          nums: rows.map((r) => r.bestSuites.find((s) => s.suiteId === suiteId)?.score ?? null),
          lowerBest: false,
        })),
      ])}

      {renderSection('Hardware & Fan Configuration', [
        { label: 'Orientation / Layout', values: rows.map((r) => r.bestHardware?.orientationLabel ?? '—'), highlightDiff: true },
        { label: 'Airflow Topology', values: rows.map((r) => r.bestHardware?.airflowTopology ?? '—'), highlightDiff: true },
        { label: 'Chassis Fans / Power', values: rows.map((r) => r.bestHardware ? `${r.bestHardware.totalChassisFans} fans · ${r.bestHardware.totalRatedPowerW.toFixed(1)} W` : '—'), highlightDiff: true },
        { label: 'Side Radiator Bank', values: rows.map((r) => bankSummary(r, 'radiator')), highlightDiff: true },
        { label: 'Top / Back Bank', values: rows.map((r) => bankSummary(r, 'top')), highlightDiff: true },
        { label: 'Inner Front / Bottom', values: rows.map((r) => bankSummary(r, 'bottom')), highlightDiff: true },
        { label: 'Vertical AeroDeck', values: rows.map((r) => bankSummary(r, 'aerodeck')), highlightDiff: true },
        { label: 'AIO Pump Control', values: rows.map((r) => bankSummary(r, 'pump')), highlightDiff: true },
        { label: 'Physical Mods & Filters', values: rows.map((r) => r.bestHardware?.mods.length ? r.bestHardware.mods.join(' · ') : 'Stock'), highlightDiff: true },
        { label: 'Fan Curves / GPU Curve', values: rows.map((r) => r.bestHardware ? `${r.bestHardware.curveCount} curves · ${formatCurvePoints(r.bestHardware.gpuAdrenalinCurve)}` : '—'), highlightDiff: true },
      ])}
    </section>
  );
}
function ThermalMetricRow({
  label,
  tempC,
  targetC,
}: {
  label: string;
  tempC: number;
  targetC: number;
}) {
  const margin = targetC - tempC;
  const pct = Math.max(0, Math.min(100, (tempC / targetC) * 100));
  const statusClass = tempStatusClass(tempC, targetC);
  return (
    <div className="wb-lb-thermal-row">
      <div className="wb-lb-thermal-head">
        <span>{label}</span>
        <span className={statusClass}>
          <strong>{tempC.toFixed(1)} °C</strong>
          <small>
            {' '}
            / {targetC} °C ({margin >= 0 ? '+' : ''}
            {margin.toFixed(1)} °C)
          </small>
        </span>
      </div>
      <div className="wb-lb-thermal-bar">
        <div
          className={statusClass}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

type InlineReportState =
  | { status: 'loading' }
  | { status: 'ready'; report: BenchmarkHistoryReport }
  | { status: 'error'; message: string };

const INLINE_REPORT_CACHE_LIMIT = 6;

export function FdsLeaderboard({
  entries,
  variant = 'page',
  loading = false,
  error = '',
  activeProfileId,
  availableProfileIds,
  currentProfileIds,
  initialExpandedProfileId = null,
  onSelectProfile,
  onCompareProfile,
  onRunFdsBenchmark,
  onRefresh,
}: {
  entries: ReadonlyArray<
    Pick<BenchmarkHistorySummary, 'savedAt' | 'profiles' | 'suiteId' | 'ambientC' | 'dustPct'> & { id?: string }
  >;
  variant?: 'page' | 'embedded';
  loading?: boolean;
  error?: string;
  activeProfileId?: ProfileId;
  availableProfileIds?: ReadonlySet<ProfileId>;
  currentProfileIds?: ReadonlySet<ProfileId>;
  initialExpandedProfileId?: ProfileId | null;
  onSelectProfile?: (profileId: ProfileId) => void;
  onCompareProfile?: (profileId: ProfileId) => void;
  onRunFdsBenchmark?: () => void;
  onRefresh?: () => void;
}) {
  const baseId = useId();
  const rowRefs = useRef<Map<ProfileId, HTMLElement>>(new Map());
  const rows = useMemo(() => buildHistoryLeaderboard(entries), [entries]);
  const champions = useMemo(() => buildLeaderboardCategoryChampions(rows), [rows]);
  const fullRunCount = useMemo(() => entries.filter(isHistoryLeaderboardEntry).length, [entries]);
  const bestScores = useMemo(() => rows.map((r) => r.bestScore), [rows]);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>('score');
  const [filterMode, setFilterMode] = useState<LeaderboardFilterMode>('all');
  const [tempMode, setTempMode] = useState<LeaderboardTempMode>('peak');
  const [championTab, setChampionTab] = useState<ChampionTab>('temps');
  const [comparedIds, setComparedIds] = useState<ProfileId[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<ProfileId>>(() =>
    initialExpandedProfileId ? new Set([initialExpandedProfileId]) : new Set(),
  );
  const [inlineReports, setInlineReports] = useState<Record<string, InlineReportState>>({});
  const [rowReportId, setRowReportId] = useState<Partial<Record<ProfileId, string>>>({});
  const inlineReportCacheRef = useRef<Map<string, InlineReportState>>(new Map());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const syncInlineReports = useCallback(() => {
    if (mountedRef.current) setInlineReports(Object.fromEntries(inlineReportCacheRef.current));
  }, []);

  const loadInlineReport = useCallback((reportId: string, force = false) => {
    if (!reportId) return;
    if (!force && inlineReportCacheRef.current.has(reportId)) return;
    inlineReportCacheRef.current.set(reportId, { status: 'loading' });
    syncInlineReports();
    fetch(`/api/benchmark-history?id=${encodeURIComponent(reportId)}`)
      .then(async (res) => {
        if (!res.ok) {
          let message = 'Could not load saved benchmark report.';
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload?.error) message = payload.error;
          } catch {
            // Keep the default message when the error body is not JSON.
          }
          throw new Error(message);
        }
        const payload = (await res.json()) as { entry?: BenchmarkHistoryReport };
        if (!payload?.entry) throw new Error('Saved benchmark report is invalid.');
        return payload.entry;
      })
      .then((report) => {
        inlineReportCacheRef.current.delete(reportId);
        inlineReportCacheRef.current.set(reportId, { status: 'ready', report });
        while (inlineReportCacheRef.current.size > INLINE_REPORT_CACHE_LIMIT) {
          const oldest = inlineReportCacheRef.current.keys().next().value as string | undefined;
          if (oldest === undefined || oldest === reportId) break;
          inlineReportCacheRef.current.delete(oldest);
        }
        syncInlineReports();
      })
      .catch((err) => {
        inlineReportCacheRef.current.set(reportId, {
          status: 'error',
          message: err instanceof Error ? err.message : 'Could not load saved benchmark report.',
        });
        syncInlineReports();
      });
  }, [syncInlineReports]);

  useEffect(() => {
    const valid = new Set(rows.map((r) => r.profileId));
    setComparedIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [rows]);

  const comparedRows = useMemo(
    () => comparedIds.map((id) => rows.find((r) => r.profileId === id)).filter((r): r is BenchmarkHistoryLeaderboardRow => Boolean(r)),
    [comparedIds, rows],
  );

  const toggleCompareId = (profileId: ProfileId) => {
    setComparedIds((prev) =>
      prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId],
    );
  };

  useEffect(() => {
    if (!initialExpandedProfileId) return;
    setExpandedIds((prev) => {
      if (prev.has(initialExpandedProfileId)) return prev;
      const next = new Set(prev);
      next.add(initialExpandedProfileId);
      return next;
    });
    if (variant === 'page') {
      const el = rowRefs.current.get(initialExpandedProfileId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [initialExpandedProfileId, variant]);

  useEffect(() => {
    if (!initialExpandedProfileId) return;
    const row = rows.find((r) => r.profileId === initialExpandedProfileId);
    if (row?.bestReportId) loadInlineReport(row.bestReportId);
  }, [initialExpandedProfileId, rows, loadInlineReport]);

  // Loads inline reports for any expanded row whose report was not loaded yet (including after cache eviction).
  useEffect(() => {
    for (const profileId of expandedIds) {
      const row = rows.find((r) => r.profileId === profileId);
      const reportId = rowReportId[profileId] ?? row?.bestReportId;
      if (reportId && !inlineReportCacheRef.current.has(reportId)) loadInlineReport(reportId);
    }
  }, [expandedIds, rowReportId, rows, loadInlineReport]);

  const hasGamingTemps = useMemo(
    () => rows.some((r) => Boolean(r.bestStats?.gamingTemps)),
    [rows],
  );

  const fieldBest = useMemo(() => {
    const withStats = rows.filter((r): r is BenchmarkHistoryLeaderboardRow & { bestStats: BenchmarkHistoryProfileStats } =>
      Boolean(r.bestStats),
    );
    if (withStats.length < 2) return null;
    const effs = withStats.map((r) => r.bestStats.efficiency).filter((v): v is number => v !== null);
    return {
      cpu: Math.min(...withStats.map((r) => r.bestStats.peakTemps.cpu)),
      gpu: Math.min(...withStats.map((r) => r.bestStats.peakTemps.hotspot)),
      noise: Math.min(...withStats.map((r) => r.bestStats.noiseMeanDba)),
      dust: Math.min(...withStats.map((r) => r.bestStats.dustIngressMg)),
      overTarget: Math.min(...withStats.map((r) => r.bestStats.overTargetSec)),
      efficiency: effs.length ? Math.max(...effs) : null,
    };
  }, [rows]);

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (q && !row.profile.toLowerCase().includes(q) && !row.profileId.toLowerCase().includes(q)) {
        return false;
      }
      if (filterMode === 'crowns' && !row.achievements.some((a) => a.tier === 'crown')) {
        return false;
      }
      if (filterMode === 'passing' && !['S', 'A', 'B', 'C'].includes(row.bestGrade)) {
        return false;
      }
      if (filterMode === 'lowOverrun' && (row.bestStats?.overTargetSec ?? Infinity) > 65) {
        return false;
      }
      return true;
    });

    if (sortBy === 'score') return filtered;
    return [...filtered].sort((a, b) => {
      const sa = a.bestStats;
      const sb = b.bestStats;
      if (!sa && !sb) return a.rank - b.rank;
      if (!sa) return 1;
      if (!sb) return -1;
      switch (sortBy) {
        case 'cpu':
          return sa.peakTemps.cpu - sb.peakTemps.cpu || a.rank - b.rank;
        case 'gpu':
          return sa.peakTemps.hotspot - sb.peakTemps.hotspot || a.rank - b.rank;
        case 'noise':
          return sa.noiseMeanDba - sb.noiseMeanDba || a.rank - b.rank;
        case 'dust':
          return sa.dustIngressMg - sb.dustIngressMg || a.rank - b.rank;
        case 'efficiency':
          return (sb.efficiency ?? -1) - (sa.efficiency ?? -1) || a.rank - b.rank;
        case 'overTarget':
          return sa.overTargetSec - sb.overTargetSec || a.rank - b.rank;
        default:
          return a.rank - b.rank;
      }
    });
  }, [rows, searchQuery, filterMode, sortBy]);

  const toggleExpand = (profileId: ProfileId) => {
    const willExpand = !expandedIds.has(profileId);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(profileId)) next.delete(profileId);
      else next.add(profileId);
      return next;
    });
    if (willExpand) {
      const row = rows.find((r) => r.profileId === profileId);
      const reportId = rowReportId[profileId] ?? row?.bestReportId;
      if (reportId) loadInlineReport(reportId);
    }
  };

  const openInlineReport = (profileId: ProfileId, reportId: string | undefined) => {
    setFilterMode('all');
    setSearchQuery('');
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(profileId);
      return next;
    });
    if (reportId) {
      setRowReportId((prev) => ({ ...prev, [profileId]: reportId }));
      loadInlineReport(reportId);
    }
    requestAnimationFrame(() => {
      rowRefs.current.get(profileId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const focusChampion = (profileId: ProfileId) => {
    setFilterMode('all');
    setSearchQuery('');
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(profileId);
      return next;
    });
    requestAnimationFrame(() => {
      rowRefs.current.get(profileId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  return (
    <div className={variant === 'page' ? 'wb-lb-container' : 'wb-lb-embedded'}>
      {variant === 'page' && (
        <header className="wb-lb-header">
          <div className="wb-lb-header-main">
            <span className="wb-lb-eyebrow">
              FDS STANDARD · 30 °C ROOM · 5% DUST · 7 SCENARIOS
            </span>
            <h2>Full Diagnostic Suite Leaderboard</h2>
            <p>
              {rows.length} ranked profile{rows.length === 1 ? '' : 's'} across {fullRunCount} saved FDS report{fullRunCount === 1 ? '' : 's'}. Best FDS run per profile, with temperatures, diagnostics, and achievement marks.
            </p>
            {rows.length > 0 && (
              <div className="wb-lb-header-summary" aria-label="Field summary">
                {(['S', 'A', 'B', 'C', 'D', 'F'] as const)
                  .filter((grade) => champions.fieldSummary.gradeCounts[grade] > 0)
                  .map((grade) => (
                    <span key={grade} className="wb-lb-summary-pill">
                      {champions.fieldSummary.gradeCounts[grade]} {grade}
                    </span>
                  ))}
                {champions.fieldSummary.withStatsCount > 0 && (
                  <span className="wb-lb-summary-pill">
                    {champions.fieldSummary.zeroOverrunCount} zero-overrun
                  </span>
                )}
                {champions.fieldSummary.averageScore !== null && (
                  <span className="wb-lb-summary-pill">
                    Avg {champions.fieldSummary.averageScore.toFixed(1)} / 100
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="wb-lb-header-actions">
            {onRefresh && (
              <button type="button" className="wb-btn" onClick={onRefresh} disabled={loading}>
                <RefreshIcon size={14} />
                <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
              </button>
            )}
            {onRunFdsBenchmark && (
              <button type="button" className="wb-btn wb-primary" onClick={onRunFdsBenchmark}>
                <GaugeIcon size={14} />
                <span>Run FDS Benchmark</span>
              </button>
            )}
          </div>
        </header>
      )}

      {error && (
        <div className="wb-bench-summary-bar" role="alert">
          <span className="wb-disadvantage">{error}</span>
          {onRefresh && (
            <button type="button" className="wb-btn" onClick={onRefresh}>
              Retry
            </button>
          )}
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="wb-lb-list" aria-label="Loading leaderboard">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="wb-lb-skeleton" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="wb-setup-block">
          <p style={{ margin: 0 }}>
            No Full Diagnostic Suite reports at 30 °C room / 5% dust saved yet. Run the Full Diagnostic Suite and save a report to populate the leaderboard.
          </p>
          {onRunFdsBenchmark && (
            <button type="button" className="wb-btn wb-primary" style={{ marginTop: 10 }} onClick={onRunFdsBenchmark}>
              <GaugeIcon size={14} />
              <span>Run Full Diagnostic Suite</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {variant === 'page' && champions.overall && (
            <section className="wb-lb-spotlight" aria-label="FDS leaders and category champions">
              <article className="wb-lb-hero">
                <div className="wb-lb-hero-top">
                  <span className="wb-winner-eyebrow">
                    <TrophyIcon size={14} /> #1 Overall FDS Leader
                  </span>
                  <GradeBadge grade={champions.overall.bestGrade} />
                </div>
                <div className="wb-lb-hero-name">{champions.overall.profile}</div>
                <div className="wb-lb-hero-score">
                  <strong>{formatPreciseMetric(champions.overall.bestScore, bestScores, 2, 5)}</strong>
                  <span>/ 100</span>
                </div>
                {champions.overall.bestStats && (
                  <div className="wb-lb-hero-metrics">
                    <span>CPU {champions.overall.bestStats.peakTemps.cpu.toFixed(1)} °C</span>
                    <span>GPU HS {champions.overall.bestStats.peakTemps.hotspot.toFixed(1)} °C</span>
                    <span>{champions.overall.bestStats.noiseMeanDba.toFixed(1)} dBA</span>
                    <span>{champions.overall.bestStats.dustIngressMg.toFixed(2)} mg</span>
                    <span>{champions.overall.bestStats.overTargetSec.toFixed(1)} s over</span>
                    {champions.overall.bestStats.efficiency !== null && (
                      <span>{champions.overall.bestStats.efficiency.toFixed(1)} J/J</span>
                    )}
                    <span className={headroomStatusClass(champions.overall.bestStats.minHeadroomC)}>
                      Margin {champions.overall.bestStats.minHeadroomC >= 0 ? '+' : ''}
                      {champions.overall.bestStats.minHeadroomC.toFixed(1)} °C ({champions.overall.bestStats.mostLimitedSensor})
                    </span>
                  </div>
                )}
                <div className="wb-lb-meta-line">
                  <span>Recorded <time dateTime={champions.overall.bestAt}>{formatRecordedTime(champions.overall.bestAt)}</time></span>
                  {champions.overall.bestRunMeta?.wallTimeMs != null && (
                    <span>· {formatWallDuration(champions.overall.bestRunMeta.wallTimeMs)} ({champions.overall.bestRunMeta.speed ?? '—'})</span>
                  )}
                  {champions.overall.bestHardware && (
                    <span>· {champions.overall.bestHardware.caseLayout === 'verticalAerodeck' ? 'Vertical AeroDeck' : 'Horizontal'} · {champions.overall.bestHardware.totalChassisFans} fans · {champions.overall.bestHardware.totalRatedPowerW.toFixed(1)} W</span>
                  )}
                </div>
                {champions.overall.achievements.length > 0 && (
                  <div className="wb-lb-badges">
                    {champions.overall.achievements.map((ach) => (
                      <AchievementPill key={ach.id} achievement={ach} />
                    ))}
                  </div>
                )}
                {champions.podium.length > 1 && (
                  <div className="wb-lb-hero-podium" aria-label="Overall runners-up">
                    {champions.podium.slice(1).map((runner) => {
                      const delta = runner.bestScore - champions.overall!.bestScore;
                      const deltaText =
                        Math.abs(delta) < 1e-4
                          ? 'Tied'
                          : `−${Math.abs(delta).toFixed(Math.abs(delta) < 0.05 ? 3 : 2)}`;
                      return (
                        <button
                          key={runner.profileId}
                          type="button"
                          className="wb-lb-podium-btn"
                          onClick={() => focusChampion(runner.profileId)}
                        >
                          <span className="wb-lb-rank-pill wb-lb-rank-sm" data-rank={runner.rank}>
                            #{runner.rank}
                          </span>
                          <span className="wb-lb-podium-name" title={runner.profile}>
                            {runner.profile}
                          </span>
                          <span className="wb-lb-podium-score">
                            {formatPreciseMetric(runner.bestScore, bestScores, 2, 4)} ({deltaText})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="wb-lb-hero-actions">
                  {onSelectProfile && (!availableProfileIds || availableProfileIds.has(champions.overall.profileId)) && (
                    <button
                      type="button"
                      className="wb-btn wb-primary"
                      onClick={() => onSelectProfile(champions.overall!.profileId)}
                    >
                      Load in 3D
                    </button>
                  )}
                  {champions.overall.bestReportId && (
                    <button
                      type="button"
                      className="wb-btn"
                      onClick={() => openInlineReport(champions.overall!.profileId, champions.overall!.bestReportId)}
                    >
                      <HistoryIcon size={13} />
                      <span>Inspect Report</span>
                    </button>
                  )}
                </div>
              </article>

              <div className="wb-lb-cat-grid">
                {[
                  champions.entries.cpuPeak && {
                    title: 'Coolest CPU',
                    icon: <ThermometerIcon size={13} />,
                    entry: champions.entries.cpuPeak,
                    valueText: `${champions.entries.cpuPeak.value.toFixed(1)} °C`,
                    valueClass: tempStatusClass(champions.entries.cpuPeak.value, TARGET_BY_SENSOR.cpu),
                    subText: (() => {
                      const s = champions.entries.cpuPeak.leader.bestStats!;
                      const margin = TARGET_BY_SENSOR.cpu - champions.entries.cpuPeak.value;
                      return `Coolant ${s.peakTemps.coolant.toFixed(1)} °C · ${margin >= 0 ? '+' : ''}${margin.toFixed(1)}° margin`;
                    })(),
                    metaText: [
                      formatRunnerUp(champions.entries.cpuPeak, (v) => `${v.toFixed(1)} °C`),
                      `avg ${champions.entries.cpuPeak.fieldAverage.toFixed(1)} °C`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                  champions.entries.gpuHotspot && {
                    title: 'Coolest GPU',
                    icon: <ThermometerIcon size={13} />,
                    entry: champions.entries.gpuHotspot,
                    valueText: `${champions.entries.gpuHotspot.value.toFixed(1)} °C`,
                    valueClass: tempStatusClass(champions.entries.gpuHotspot.value, TARGET_BY_SENSOR.hotspot),
                    subText: (() => {
                      const s = champions.entries.gpuHotspot.leader.bestStats!;
                      return `Edge ${s.peakTemps.edge.toFixed(1)} °C · VRAM ${s.peakTemps.vram.toFixed(1)} °C`;
                    })(),
                    metaText: [
                      formatRunnerUp(champions.entries.gpuHotspot, (v) => `${v.toFixed(1)} °C`),
                      `avg ${champions.entries.gpuHotspot.fieldAverage.toFixed(1)} °C`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                  champions.entries.quietestMean && {
                    title: 'Quietest Acoustics',
                    icon: <VolumeIcon size={13} />,
                    entry: champions.entries.quietestMean,
                    valueText: `${champions.entries.quietestMean.value.toFixed(1)} dBA`,
                    subText: `Peak ${champions.entries.quietestMean.leader.bestStats!.noisePeakDba.toFixed(1)} dBA`,
                    metaText: [
                      formatRunnerUp(champions.entries.quietestMean, (v) => `${v.toFixed(1)} dBA`),
                      `avg ${champions.entries.quietestMean.fieldAverage.toFixed(1)} dBA`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                  champions.entries.cleanestDust && {
                    title: 'Cleanest Dust',
                    icon: <DustIcon size={13} />,
                    entry: champions.entries.cleanestDust,
                    valueText: `${champions.entries.cleanestDust.value.toFixed(2)} mg`,
                    subText: `${champions.entries.cleanestDust.leader.bestStats!.unfilteredIntakeCfmMean.toFixed(1)} CFM unfilt`,
                    metaText: [
                      formatRunnerUp(champions.entries.cleanestDust, (v) => `${v.toFixed(2)} mg`),
                      `avg ${champions.entries.cleanestDust.fieldAverage.toFixed(2)} mg`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                  champions.entries.mostEfficient && {
                    title: 'Best Efficiency',
                    icon: <GaugeIcon size={13} />,
                    entry: champions.entries.mostEfficient,
                    valueText: `${champions.entries.mostEfficient.value.toFixed(1)} J/J`,
                    subText: (() => {
                      const s = champions.entries.mostEfficient.leader.bestStats!;
                      return `${s.noiseMeanDba.toFixed(1)} dBA · CPU ${s.peakTemps.cpu.toFixed(1)} °C`;
                    })(),
                    metaText: [
                      formatRunnerUp(champions.entries.mostEfficient, (v) => `${v.toFixed(1)} J/J`),
                      `avg ${champions.entries.mostEfficient.fieldAverage.toFixed(1)} J/J`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                  champions.entries.thermalHeadroom && {
                    title: 'Best Thermal Margin',
                    icon: <ShieldCheckIcon size={13} />,
                    entry: champions.entries.thermalHeadroom,
                    valueText: `${champions.entries.thermalHeadroom.value >= 0 ? '+' : ''}${champions.entries.thermalHeadroom.value.toFixed(1)} °C`,
                    valueClass: headroomStatusClass(champions.entries.thermalHeadroom.value),
                    subText: (() => {
                      const s = champions.entries.thermalHeadroom.leader.bestStats!;
                      return `Tightest: ${s.mostLimitedSensor} · ${s.overTargetSec.toFixed(1)} s over`;
                    })(),
                    metaText: [
                      formatRunnerUp(
                        champions.entries.thermalHeadroom,
                        (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} °C`,
                      ),
                      `avg ${champions.entries.thermalHeadroom.fieldAverage >= 0 ? '+' : ''}${champions.entries.thermalHeadroom.fieldAverage.toFixed(1)} °C`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                ]
                  .filter((card): card is NonNullable<typeof card> => Boolean(card))
                  .map((card) => (
                    <ChampionCard
                      key={card.title}
                      title={card.title}
                      icon={card.icon}
                      entry={card.entry}
                      valueText={card.valueText}
                      valueClass={card.valueClass}
                      subText={card.subText}
                      metaText={card.metaText}
                      onSelect={focusChampion}
                    />
                  ))}
              </div>
            </section>
          )}

          {variant === 'page' && champions.overall && (() => {
            const tempCards = [
              champions.entries.gamingCpu && {
                title: 'Clean Gaming CPU',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.gamingCpu,
                valueText: `${champions.entries.gamingCpu.value.toFixed(1)} °C`,
                valueClass: tempStatusClass(champions.entries.gamingCpu.value, TARGET_BY_SENSOR.cpu),
                subText: `FDS peak ${champions.entries.gamingCpu.leader.bestStats!.peakTemps.cpu.toFixed(1)} °C`,
                metaText: [
                  formatRunnerUp(champions.entries.gamingCpu, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.gamingCpu.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.gamingGpu && {
                title: 'Clean Gaming GPU HS',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.gamingGpu,
                valueText: `${champions.entries.gamingGpu.value.toFixed(1)} °C`,
                valueClass: tempStatusClass(champions.entries.gamingGpu.value, TARGET_BY_SENSOR.hotspot),
                subText: (() => {
                  const g = champions.entries.gamingGpu.leader.bestStats!.gamingTemps!;
                  return `Edge ${g.edgePeakC.toFixed(1)} °C · VRAM ${g.vramPeakC.toFixed(1)} °C`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.gamingGpu, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.gamingGpu.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.coolant && {
                title: 'Coolest Coolant',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.coolant,
                valueText: `${champions.entries.coolant.value.toFixed(1)} °C`,
                valueClass: tempStatusClass(champions.entries.coolant.value, TARGET_BY_SENSOR.coolant),
                subText: `Limit ${TARGET_BY_SENSOR.coolant} °C · CPU ${champions.entries.coolant.leader.bestStats!.peakTemps.cpu.toFixed(1)} °C`,
                metaText: [
                  formatRunnerUp(champions.entries.coolant, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.coolant.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.gpuVram && {
                title: 'Coolest GPU VRAM',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.gpuVram,
                valueText: `${champions.entries.gpuVram.value.toFixed(1)} °C`,
                valueClass: tempStatusClass(champions.entries.gpuVram.value, TARGET_BY_SENSOR.vram),
                subText: `Edge ${champions.entries.gpuVram.leader.bestStats!.peakTemps.edge.toFixed(1)} °C · Limit ${TARGET_BY_SENSOR.vram} °C`,
                metaText: [
                  formatRunnerUp(champions.entries.gpuVram, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.gpuVram.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.ssd && {
                title: 'Coolest SSD (NVMe)',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.ssd,
                valueText: `${champions.entries.ssd.value.toFixed(1)} °C`,
                valueClass: tempStatusClass(champions.entries.ssd.value, TARGET_BY_SENSOR.ssd),
                subText: (() => {
                  const margin = TARGET_BY_SENSOR.ssd - champions.entries.ssd.value;
                  return `Limit ${TARGET_BY_SENSOR.ssd} °C · ${margin >= 0 ? '+' : ''}${margin.toFixed(1)}° margin`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.ssd, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.ssd.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.dimm && {
                title: 'Coolest DIMM (RAM)',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.dimm,
                valueText: `${champions.entries.dimm.value.toFixed(1)} °C`,
                valueClass: tempStatusClass(champions.entries.dimm.value, TARGET_BY_SENSOR.dimm),
                subText: (() => {
                  const margin = TARGET_BY_SENSOR.dimm - champions.entries.dimm.value;
                  return `Limit ${TARGET_BY_SENSOR.dimm} °C · ${margin >= 0 ? '+' : ''}${margin.toFixed(1)}° margin`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.dimm, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.dimm.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.caseAir && {
                title: 'Coolest Case Air',
                icon: <WindIcon size={13} />,
                entry: champions.entries.caseAir,
                valueText: `${champions.entries.caseAir.value.toFixed(1)} °C`,
                subText: `Mean rise +${champions.entries.caseAir.leader.bestStats!.caseAirRiseMeanC.toFixed(1)} °C`,
                metaText: [
                  formatRunnerUp(champions.entries.caseAir, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.caseAir.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.psu && {
                title: 'Coolest PSU',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.psu,
                valueText: `${champions.entries.psu.value.toFixed(1)} °C`,
                subText: (() => {
                  const ca = champions.entries.psu.leader.bestStats!.peakTemps.caseAir;
                  return `Case air ${ca !== undefined ? `${ca.toFixed(1)} °C` : '—'}`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.psu, (v) => `${v.toFixed(1)} °C`),
                  `avg ${champions.entries.psu.fieldAverage.toFixed(1)} °C`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
            ].filter((c): c is NonNullable<typeof c> => Boolean(c));

            const diagnosticCards = [
              champions.entries.quietestPeak && {
                title: 'Quietest Peak Noise',
                icon: <VolumeIcon size={13} />,
                entry: champions.entries.quietestPeak,
                valueText: `${champions.entries.quietestPeak.value.toFixed(1)} dBA`,
                subText: `Mean ${champions.entries.quietestPeak.leader.bestStats!.noiseMeanDba.toFixed(1)} dBA`,
                metaText: [
                  formatRunnerUp(champions.entries.quietestPeak, (v) => `${v.toFixed(1)} dBA`),
                  `avg ${champions.entries.quietestPeak.fieldAverage.toFixed(1)} dBA`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.leastOverrun && {
                title: 'Least Overrun',
                icon: <ShieldCheckIcon size={13} />,
                entry: champions.entries.leastOverrun,
                valueText: `${champions.entries.leastOverrun.value.toFixed(1)} s`,
                valueClass:
                  champions.entries.leastOverrun.value === 0
                    ? 'wb-advantage'
                    : champions.entries.leastOverrun.value <= 65
                      ? 'wb-warn-text'
                      : 'wb-disadvantage',
                subText: `Violation ${champions.entries.leastOverrun.leader.bestStats!.thermalViolationDegSec.toFixed(1)} °C·s`,
                metaText: [
                  formatRunnerUp(champions.entries.leastOverrun, (v) => `${v.toFixed(1)} s`),
                  `avg ${champions.entries.leastOverrun.fieldAverage.toFixed(1)} s`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.bestThermalScore && {
                title: 'Best Thermal Score',
                icon: <GaugeIcon size={13} />,
                entry: champions.entries.bestThermalScore,
                valueText: `${champions.entries.bestThermalScore.value.toFixed(1)} / 100`,
                subText: (() => {
                  const s = champions.entries.bestThermalScore.leader.bestStats!;
                  return `CPU ${s.peakTemps.cpu.toFixed(1)} °C · GPU ${s.peakTemps.hotspot.toFixed(1)} °C`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.bestThermalScore, (v) => v.toFixed(1)),
                  `avg ${champions.entries.bestThermalScore.fieldAverage.toFixed(1)}`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.bestHeatSoak && {
                title: 'Best Heat-Soak',
                icon: <ThermometerIcon size={13} />,
                entry: champions.entries.bestHeatSoak,
                valueText: `${champions.entries.bestHeatSoak.value.toFixed(1)} / 100`,
                subText: `Soak climb +${champions.entries.bestHeatSoak.leader.bestStats!.heatSoakClimbC.toFixed(1)} °C`,
                metaText: [
                  formatRunnerUp(champions.entries.bestHeatSoak, (v) => v.toFixed(1)),
                  `avg ${champions.entries.bestHeatSoak.fieldAverage.toFixed(1)}`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.bestFaultGuard && {
                title: 'Best Fault Guard',
                icon: <FaultIcon size={13} />,
                entry: champions.entries.bestFaultGuard,
                valueText: `${champions.entries.bestFaultGuard.value.toFixed(1)} / 100`,
                subText: (() => {
                  const s = champions.entries.bestFaultGuard.leader.bestStats!;
                  return `${s.unsafeFallbackSec.toFixed(1)} s unsafe · ${s.fanStallSec.toFixed(1)} s stall`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.bestFaultGuard, (v) => v.toFixed(1)),
                  `avg ${champions.entries.bestFaultGuard.fieldAverage.toFixed(1)}`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.bestDustStress && {
                title: 'Best Dust Stress',
                icon: <DustIcon size={13} />,
                entry: champions.entries.bestDustStress,
                valueText: `${champions.entries.bestDustStress.value.toFixed(1)} / 100`,
                subText: `Dust ${champions.entries.bestDustStress.leader.bestStats!.dustIngressMg.toFixed(2)} mg`,
                metaText: [
                  formatRunnerUp(champions.entries.bestDustStress, (v) => v.toFixed(1)),
                  `avg ${champions.entries.bestDustStress.fieldAverage.toFixed(1)}`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.mostStable && {
                title: 'Most Stable Control',
                icon: <ActivityIcon size={13} />,
                entry: champions.entries.mostStable,
                valueText: `${champions.entries.mostStable.value.toFixed(1)} / 100`,
                subText: (() => {
                  const s = champions.entries.mostStable.leader.bestStats!;
                  return `${s.rpmReversals} reversals · ${s.rpmJitterPerMin.toFixed(2)}/m jitter`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.mostStable, (v) => v.toFixed(1)),
                  `avg ${champions.entries.mostStable.fieldAverage.toFixed(1)}`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
              champions.entries.lowestUnfiltered && {
                title: 'Lowest Unfiltered Air',
                icon: <WindIcon size={13} />,
                entry: champions.entries.lowestUnfiltered,
                valueText: `${champions.entries.lowestUnfiltered.value.toFixed(2)} CFM`,
                subText: (() => {
                  const s = champions.entries.lowestUnfiltered.leader.bestStats!;
                  return `Dust ${s.dustIngressMg.toFixed(2)} mg · Airflow ${s.subScores.airflowDust.toFixed(1)}`;
                })(),
                metaText: [
                  formatRunnerUp(champions.entries.lowestUnfiltered, (v) => `${v.toFixed(2)} CFM`),
                  `avg ${champions.entries.lowestUnfiltered.fieldAverage.toFixed(2)} CFM`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              },
            ].filter((c): c is NonNullable<typeof c> => Boolean(c));

            const scenarioCount = champions.scenarios.length;
            const totalExtendedCount = tempCards.length + diagnosticCards.length + scenarioCount;
            if (totalExtendedCount === 0) return null;

            const effectiveTab: ChampionTab =
              championTab === 'temps' && tempCards.length === 0
                ? diagnosticCards.length > 0
                  ? 'diagnostics'
                  : 'scenarios'
                : championTab === 'diagnostics' && diagnosticCards.length === 0
                  ? tempCards.length > 0
                    ? 'temps'
                    : 'scenarios'
                  : championTab === 'scenarios' && scenarioCount === 0
                    ? tempCards.length > 0
                      ? 'temps'
                      : 'diagnostics'
                    : championTab;

            return (
              <section className="wb-lb-champions-board" aria-label="Additional FDS sensor and diagnostic leaders">
                <div className="wb-lb-champions-head">
                  <div>
                    <h3>More Category &amp; Sensor Leaders</h3>
                    <p>Click any champion card to jump to that profile&apos;s full telemetry row.</p>
                  </div>
                  <div className="wb-segmented" role="group" aria-label="Category leader groups">
                    {tempCards.length > 0 && (
                      <button
                        type="button"
                        aria-pressed={effectiveTab === 'temps'}
                        className={`wb-btn ${effectiveTab === 'temps' ? 'active' : ''}`}
                        onClick={() => setChampionTab('temps')}
                      >
                        Temperatures ({tempCards.length})
                      </button>
                    )}
                    {diagnosticCards.length > 0 && (
                      <button
                        type="button"
                        aria-pressed={effectiveTab === 'diagnostics'}
                        className={`wb-btn ${effectiveTab === 'diagnostics' ? 'active' : ''}`}
                        onClick={() => setChampionTab('diagnostics')}
                      >
                        Diagnostics ({diagnosticCards.length})
                      </button>
                    )}
                    {scenarioCount > 0 && (
                      <button
                        type="button"
                        aria-pressed={effectiveTab === 'scenarios'}
                        className={`wb-btn ${effectiveTab === 'scenarios' ? 'active' : ''}`}
                        onClick={() => setChampionTab('scenarios')}
                      >
                        {scenarioCount} Scenarios ({scenarioCount})
                      </button>
                    )}
                    <button
                      type="button"
                      aria-pressed={effectiveTab === 'all'}
                      className={`wb-btn ${effectiveTab === 'all' ? 'active' : ''}`}
                      onClick={() => setChampionTab('all')}
                    >
                      All ({totalExtendedCount})
                    </button>
                  </div>
                </div>

                {(effectiveTab === 'temps' || effectiveTab === 'all') && tempCards.length > 0 && (
                  <div className="wb-lb-champions-group">
                    {effectiveTab === 'all' && <h4>Temperatures &amp; Sensors</h4>}
                    <div className="wb-lb-mini-cat-grid">
                      {tempCards.map((card) => (
                        <ChampionCard
                          key={card.title}
                          title={card.title}
                          icon={card.icon}
                          entry={card.entry}
                          valueText={card.valueText}
                          valueClass={card.valueClass}
                          subText={card.subText}
                          metaText={card.metaText}
                          compact
                          onSelect={focusChampion}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {(effectiveTab === 'diagnostics' || effectiveTab === 'all') && diagnosticCards.length > 0 && (
                  <div className="wb-lb-champions-group">
                    {effectiveTab === 'all' && <h4>Diagnostics &amp; Resilience</h4>}
                    <div className="wb-lb-mini-cat-grid">
                      {diagnosticCards.map((card) => (
                        <ChampionCard
                          key={card.title}
                          title={card.title}
                          icon={card.icon}
                          entry={card.entry}
                          valueText={card.valueText}
                          valueClass={card.valueClass}
                          subText={card.subText}
                          metaText={card.metaText}
                          compact
                          onSelect={focusChampion}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {(effectiveTab === 'scenarios' || effectiveTab === 'all') && scenarioCount > 0 && (
                  <div className="wb-lb-champions-group">
                    {effectiveTab === 'all' && <h4>{scenarioCount} FDS Scenarios</h4>}
                    <div className="wb-lb-mini-cat-grid">
                      {champions.scenarios.map((sc) => (
                        <ChampionCard
                          key={sc.scenarioId}
                          title={sc.scenarioLabel}
                          icon={<GaugeIcon size={13} />}
                          entry={sc}
                          gradeOverride={sc.leaderGrade}
                          valueText={`${sc.value.toFixed(1)} / 100`}
                          subText={`Overall #${sc.leader.rank} (${sc.leader.bestGrade})`}
                          metaText={[
                            formatRunnerUp(sc, (v) => v.toFixed(1)),
                            `avg ${sc.fieldAverage.toFixed(1)}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          compact
                          onSelect={focusChampion}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          <div className="wb-lb-controls">
            <div className="wb-lb-control-group">
              <label htmlFor={`${baseId}-search`} className="wb-lb-control-label">
                Filter
              </label>
              <input
                id={`${baseId}-search`}
                type="search"
                className="wb-input wb-lb-search"
                placeholder="Search profiles…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="wb-lb-control-group">
              <label htmlFor={`${baseId}-sort`} className="wb-lb-control-label">
                Sort
              </label>
              <select
                id={`${baseId}-sort`}
                className="wb-select wb-lb-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as LeaderboardSortKey)}
              >
                <option value="score">Overall FDS Score</option>
                <option value="cpu">Coolest CPU Peak</option>
                <option value="gpu">Coolest GPU Hotspot</option>
                <option value="noise">Quietest Mean (dBA)</option>
                <option value="dust">Cleanest Dust (mg)</option>
                <option value="efficiency">Best Efficiency (J/J)</option>
                <option value="overTarget">Least Over-Target (s)</option>
              </select>
            </div>

            <div className="wb-lb-filter-row" role="group" aria-label="Filter leaderboard">
              {(
                [
                  ['all', 'All'],
                  ['crowns', 'Award Winners'],
                  ['passing', 'Passing (C+)'],
                  ['lowOverrun', 'Low Overrun (<= 65 s)'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={filterMode === mode}
                  className={`wb-btn ${filterMode === mode ? 'active' : ''}`}
                  onClick={() => setFilterMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>

            {hasGamingTemps && (
              <div className="wb-segmented" role="group" aria-label="Temperature view">
                <button
                  type="button"
                  aria-pressed={tempMode === 'peak'}
                  className={`wb-btn ${tempMode === 'peak' ? 'active' : ''}`}
                  onClick={() => setTempMode('peak')}
                >
                  FDS Peak
                </button>
                <button
                  type="button"
                  aria-pressed={tempMode === 'gaming'}
                  className={`wb-btn ${tempMode === 'gaming' ? 'active' : ''}`}
                  onClick={() => setTempMode('gaming')}
                >
                  Clean Gaming
                </button>
              </div>
            )}

            {rows.length >= 2 && (
              <div className="wb-lb-control-group">
                {comparedIds.length === 0 ? (
                  <button
                    type="button"
                    className="wb-btn"
                    onClick={() => setComparedIds([rows[0].profileId, rows[1].profileId])}
                  >
                    <CompareIcon size={13} />
                    <span>Compare profiles</span>
                  </button>
                ) : (
                  <>
                    <span className="wb-run-time-pill">Comparing {comparedIds.length} of {rows.length}</span>
                    <button type="button" className="wb-btn" onClick={() => setComparedIds([])}>
                      Clear
                    </button>
                  </>
                )}
              </div>
            )}

            <span className="wb-lb-status" role="status" aria-atomic="true">
              Showing {visibleRows.length} of {rows.length} profile{rows.length === 1 ? '' : 's'}
            </span>
          </div>

          {comparedRows.length === 1 && (
            <div className="wb-lb-compare-bar" role="status">
              <span>
                Selected <strong>{comparedRows[0].profile}</strong>. Pick another profile to compare:
              </span>
              <div className="wb-lb-compare-actions">
                <select
                  className="wb-select"
                  aria-label="Add a profile to compare"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) toggleCompareId(e.target.value);
                  }}
                >
                  <option value="">Choose second profile…</option>
                  {rows
                    .filter((r) => r.profileId !== comparedRows[0].profileId)
                    .map((r) => (
                      <option key={r.profileId} value={r.profileId}>
                        #{r.rank} {r.profile} ({r.bestScore.toFixed(2)} {r.bestGrade})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  className="wb-btn"
                  onClick={() => setComparedIds(rows.map((r) => r.profileId))}
                >
                  Compare all ({rows.length})
                </button>
                <button type="button" className="wb-btn" onClick={() => setComparedIds([])}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {comparedRows.length >= 2 && (
            <LeaderboardTextComparison
              allRows={rows}
              visibleRows={visibleRows}
              selectedIds={comparedIds}
              onChangeSelectedIds={setComparedIds}
              onClear={() => setComparedIds([])}
            />
          )}

          {visibleRows.length === 0 ? (
            <div className="wb-setup-block">
              <p style={{ margin: 0 }}>No profiles match the current filter.</p>
              <button
                type="button"
                className="wb-btn"
                style={{ marginTop: 8 }}
                onClick={() => {
                  setSearchQuery('');
                  setFilterMode('all');
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="wb-lb-list" role="list" aria-label="FDS profile rankings">
              {visibleRows.map((row) => {
                const stats = row.bestStats;
                const isExpanded = expandedIds.has(row.profileId);
                const detailId = `${baseId}-detail-${row.profileId}`;
                const canLoad = Boolean(onSelectProfile) && (!availableProfileIds || availableProfileIds.has(row.profileId));
                const canCompare = Boolean(onCompareProfile) && (!availableProfileIds || availableProfileIds.has(row.profileId)) && row.profileId !== activeProfileId;
                const isActive = row.profileId === activeProfileId;
                const isThisRun = currentProfileIds?.has(row.profileId);
                const showGaming = tempMode === 'gaming' && Boolean(stats?.gamingTemps);
                const cpuVal = showGaming ? stats!.gamingTemps!.cpuPeakC : stats?.peakTemps.cpu;
                const gpuVal = showGaming ? stats!.gamingTemps!.hotspotPeakC : stats?.peakTemps.hotspot;
                const ssdVal = showGaming ? stats!.gamingTemps!.ssdPeakC : stats?.peakTemps.ssd;
                const fourthLabel = showGaming ? 'VRAM' : 'Coolant';
                const fourthVal = showGaming ? stats!.gamingTemps!.vramPeakC : stats?.peakTemps.coolant;
                const fourthTarget = showGaming ? TARGET_BY_SENSOR.vram : TARGET_BY_SENSOR.coolant;

                const activeReportId = rowReportId[row.profileId] ?? row.bestReportId;
                const inlineReportState = activeReportId ? inlineReports[activeReportId] : undefined;
                const isCompared = comparedIds.includes(row.profileId);
                const hw = row.bestHardware;
                const bestSuite = row.bestOverallSuite;
                const showBestSuitePill = bestSuite && (bestSuite.suiteId !== 'full' || Math.abs(bestSuite.score - row.bestScore) >= 0.05);

                return (
                  <article
                    key={row.profileId}
                    ref={(el) => {
                      if (el) rowRefs.current.set(row.profileId, el);
                      else rowRefs.current.delete(row.profileId);
                    }}
                    role="listitem"
                    className="wb-lb-row"
                    data-rank={row.rank}
                    data-expanded={isExpanded ? 'true' : 'false'}
                  >
                    <div className="wb-lb-row-main">
                      <div className="wb-lb-rank-col">
                        <span className="wb-lb-rank-pill" data-rank={row.rank}>
                          #{row.rank}
                        </span>
                      </div>

                      <div className="wb-lb-id-col">
                        <div className="wb-lb-name-line">
                          <strong>{row.profile}</strong>
                          {isActive && <span className="wb-run-time-pill">Active in 3D</span>}
                          {isThisRun && <span className="wb-run-time-pill">This run</span>}
                        </div>
                        <div className="wb-lb-meta-line">
                          <span>{row.runs} FDS{row.totalSavedRuns > row.runs ? ` (${row.totalSavedRuns} total)` : ''}</span>
                          <span>
                            · Recorded <time dateTime={row.bestAt} title={row.bestAt}>{formatRecordedShort(row.bestAt)}</time>
                          </span>
                          {Math.abs(row.latestScore - row.bestScore) >= 0.05 && (
                            <span>· Latest {row.latestScore.toFixed(2)} ({row.latestGrade})</span>
                          )}
                          {hw && (
                            <span className="wb-lb-hw-chip">
                              {hw.caseLayout === 'verticalAerodeck' ? 'Vertical AeroDeck' : 'Horizontal'} · {hw.totalChassisFans} fans
                            </span>
                          )}
                          {showBestSuitePill && (
                            <span className="wb-lb-suite-pill" title={`Best suite: ${bestSuite.suiteLabel} at ${bestSuite.ambientC}°C / ${bestSuite.dustPct}% dust`}>
                              Best suite: {bestSuite.suiteLabel} {bestSuite.score.toFixed(1)} [{bestSuite.grade}]
                            </span>
                          )}
                        </div>
                        {row.achievements.length > 0 && (
                          <div className="wb-lb-badges">
                            {row.achievements.map((ach) => (
                              <AchievementPill key={ach.id} achievement={ach} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="wb-lb-score-col">
                        <div className="wb-lb-score-top">
                          <strong title={`${row.bestScore.toFixed(5)} / 100`}>
                            {formatPreciseMetric(row.bestScore, bestScores, 2, 5)}
                          </strong>
                          <GradeBadge grade={row.bestGrade} />
                        </div>
                        <div className="wb-lb-score-bar" aria-hidden="true">
                          <div style={{ width: `${Math.max(0, Math.min(100, row.bestScore))}%` }} />
                        </div>
                      </div>

                      <div className="wb-lb-temps-grid" aria-label={showGaming ? 'Clean gaming temperatures' : 'FDS peak temperatures'}>
                        {stats && cpuVal !== undefined && gpuVal !== undefined && ssdVal !== undefined && fourthVal !== undefined ? (
                          <>
                            <div className="wb-lb-cell">
                              <span>CPU</span>
                              <strong className={tempStatusClass(cpuVal, TARGET_BY_SENSOR.cpu)}>
                                {cpuVal.toFixed(1)}°
                                {fieldBest && !showGaming && Math.abs(cpuVal - fieldBest.cpu) <= 0.15 && (
                                  <span className="wb-lb-best-dot" title="Field best CPU">★</span>
                                )}
                              </strong>
                            </div>
                            <div className="wb-lb-cell">
                              <span>GPU HS</span>
                              <strong className={tempStatusClass(gpuVal, TARGET_BY_SENSOR.hotspot)}>
                                {gpuVal.toFixed(1)}°
                                {fieldBest && !showGaming && Math.abs(gpuVal - fieldBest.gpu) <= 0.15 && (
                                  <span className="wb-lb-best-dot" title="Field best GPU">★</span>
                                )}
                              </strong>
                            </div>
                            <div className="wb-lb-cell">
                              <span>SSD</span>
                              <strong className={tempStatusClass(ssdVal, TARGET_BY_SENSOR.ssd)}>
                                {ssdVal.toFixed(0)}°
                              </strong>
                            </div>
                            <div className="wb-lb-cell">
                              <span>{fourthLabel}</span>
                              <strong className={tempStatusClass(fourthVal, fourthTarget)}>
                                {fourthVal.toFixed(1)}°
                              </strong>
                            </div>
                          </>
                        ) : (
                          <div className="wb-lb-cell-empty">No telemetry</div>
                        )}
                      </div>

                      <div className="wb-lb-stats-grid" aria-label="FDS diagnostics">
                        {stats ? (
                          <>
                            <div className="wb-lb-cell">
                              <span>Noise</span>
                              <strong className={fieldBest && Math.abs(stats.noiseMeanDba - fieldBest.noise) <= 0.15 ? 'wb-lb-best-val' : undefined}>
                                {stats.noiseMeanDba.toFixed(1)} dBA
                              </strong>
                            </div>
                            <div className="wb-lb-cell">
                              <span>Dust</span>
                              <strong className={fieldBest && Math.abs(stats.dustIngressMg - fieldBest.dust) <= 0.25 ? 'wb-lb-best-val' : undefined}>
                                {stats.dustIngressMg.toFixed(1)} mg
                              </strong>
                            </div>
                            <div className="wb-lb-cell">
                              <span>Over-T</span>
                              <strong className={stats.overTargetSec === 0 ? 'wb-advantage' : stats.overTargetSec <= 65 ? 'wb-warn-text' : 'wb-disadvantage'}>
                                {stats.overTargetSec.toFixed(1)} s
                              </strong>
                            </div>
                            <div className="wb-lb-cell">
                              <span>Eff</span>
                              <strong className={fieldBest && fieldBest.efficiency !== null && stats.efficiency !== null && Math.abs(stats.efficiency - fieldBest.efficiency) <= 0.2 ? 'wb-lb-best-val' : undefined}>
                                {stats.efficiency !== null ? `${stats.efficiency.toFixed(1)} J/J` : '—'}
                              </strong>
                            </div>
                          </>
                        ) : (
                          <div className="wb-lb-cell-empty">Summary only</div>
                        )}
                      </div>

                      <div className="wb-lb-actions">
                        {canLoad && (
                          <button
                            type="button"
                            className="wb-btn"
                            onClick={() => onSelectProfile!(row.profileId)}
                            title={`Load ${row.profile} in 3D Workbench`}
                          >
                            Load
                          </button>
                        )}
                        <button
                          type="button"
                          className={`wb-btn ${isCompared ? 'active' : ''}`}
                          aria-pressed={isCompared}
                          onClick={() => toggleCompareId(row.profileId)}
                          title={isCompared ? `Remove ${row.profile} from text comparison` : `Add ${row.profile} to text comparison`}
                        >
                          <CompareIcon size={13} />
                          <span>{isCompared ? 'Compared' : 'Compare'}</span>
                        </button>
                        <button
                          type="button"
                          className="wb-btn wb-lb-expand-btn"
                          aria-expanded={isExpanded}
                          aria-controls={detailId}
                          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} details for ${row.profile}`}
                          onClick={() => toggleExpand(row.profileId)}
                        >
                          <ChevronDownIcon size={14} className="wb-lb-chevron" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div id={detailId} className="wb-lb-detail">
                        <div className="wb-lb-provenance" aria-label="Recording provenance">
                          <span>
                            Best FDS Recorded:{' '}
                            <strong>
                              <time dateTime={row.bestAt}>{formatRecordedTime(row.bestAt)}</time>
                            </strong>
                          </span>
                          {row.latestAt !== row.bestAt && (
                            <span>
                              Latest FDS:{' '}
                              <strong>
                                <time dateTime={row.latestAt}>{formatRecordedTime(row.latestAt)}</time>
                              </strong>
                            </span>
                          )}
                          {row.bestRunMeta && (
                            <>
                              <span>
                                Wall / Pace:{' '}
                                <strong>
                                  {formatWallDuration(row.bestRunMeta.wallTimeMs)} · {row.bestRunMeta.speed ?? '—'}
                                  {row.bestRunMeta.reusedMatchingBenchmark ? ' (cached)' : ''}
                                </strong>
                              </span>
                              {row.bestRunMeta.simulatedSeconds !== undefined && (
                                <span>
                                  Simulated: <strong>{formatSimDuration(row.bestRunMeta.simulatedSeconds)}</strong>
                                </span>
                              )}
                              <span>
                                Conditions:{' '}
                                <strong>
                                  {row.bestRunMeta.ambientC} °C · {row.bestRunMeta.dustPct}% dust · GPU Zero RPM{' '}
                                  {row.bestRunMeta.gpuZeroRpm ? 'on' : 'off'}
                                </strong>
                              </span>
                            </>
                          )}
                          {row.bestReportId && (
                            <span>
                              Report: <strong>{row.bestReportId}</strong>
                            </span>
                          )}
                        </div>

                        {!stats ? (
                          <p className="wb-empty-note" style={{ margin: 0 }}>
                            Detailed FDS telemetry is not available for this legacy entry.
                          </p>
                        ) : (
                          <div className="wb-lb-detail-grid">
                            <section className="wb-lb-detail-col" aria-label="Full thermal profile">
                              <h4>FDS Peak Temperatures</h4>
                              <div className="wb-lb-thermal-list">
                                <ThermalMetricRow label="CPU Tctl" tempC={stats.peakTemps.cpu} targetC={TARGET_BY_SENSOR.cpu} />
                                <ThermalMetricRow label="GPU Hotspot" tempC={stats.peakTemps.hotspot} targetC={TARGET_BY_SENSOR.hotspot} />
                                <ThermalMetricRow label="GPU Edge" tempC={stats.peakTemps.edge} targetC={TARGET_BY_SENSOR.edge} />
                                <ThermalMetricRow label="GPU VRAM" tempC={stats.peakTemps.vram} targetC={TARGET_BY_SENSOR.vram} />
                                <ThermalMetricRow label="SSD M2A" tempC={stats.peakTemps.ssd} targetC={TARGET_BY_SENSOR.ssd} />
                                <ThermalMetricRow label="DIMM" tempC={stats.peakTemps.dimm} targetC={TARGET_BY_SENSOR.dimm} />
                                <ThermalMetricRow label="Coolant" tempC={stats.peakTemps.coolant} targetC={TARGET_BY_SENSOR.coolant} />
                              </div>
                              {(stats.peakTemps.caseAir !== undefined || stats.peakTemps.psu !== undefined) && (
                                <div className="wb-lb-mini-kv">
                                  {stats.peakTemps.caseAir !== undefined && (
                                    <span>Case Air <strong>{stats.peakTemps.caseAir.toFixed(1)} °C</strong></span>
                                  )}
                                  {stats.peakTemps.caseShell !== undefined && (
                                    <span>Shell <strong>{stats.peakTemps.caseShell.toFixed(1)} °C</strong></span>
                                  )}
                                  {stats.peakTemps.psu !== undefined && (
                                    <span>PSU <strong>{stats.peakTemps.psu.toFixed(1)} °C</strong></span>
                                  )}
                                </div>
                              )}
                              {stats.gamingTemps && (
                                <div className="wb-lb-gaming-box">
                                  <h5>Clean Gaming Peaks</h5>
                                  <div className="wb-lb-mini-kv">
                                    <span>CPU <strong>{stats.gamingTemps.cpuPeakC.toFixed(1)} °C</strong></span>
                                    <span>GPU HS <strong>{stats.gamingTemps.hotspotPeakC.toFixed(1)} °C</strong></span>
                                    <span>Edge <strong>{stats.gamingTemps.edgePeakC.toFixed(1)} °C</strong></span>
                                    <span>VRAM <strong>{stats.gamingTemps.vramPeakC.toFixed(1)} °C</strong></span>
                                    <span>SSD <strong>{stats.gamingTemps.ssdPeakC.toFixed(1)} °C</strong></span>
                                  </div>
                                </div>
                              )}
                            </section>

                            <section className="wb-lb-detail-col" aria-label="Sub-scores and scenarios">
                              <h4>FDS Sub-Scores</h4>
                              <div className="wb-subscore-list">
                                {[
                                  ['Thermal protection', stats.subScores.thermal, '#ffffff'],
                                  ['Heat-up soak', stats.subScores.heatSoak, '#d4d4d4'],
                                  ['Acoustics & power', stats.subScores.acousticPower, '#e5e5e5'],
                                  ['Airflow & dust', stats.subScores.airflowDust, '#a3a3a3'],
                                  ['Control stability', stats.subScores.stability, '#737373'],
                                  ...(stats.subScores.faultResilience !== null
                                    ? [['Fault resilience', stats.subScores.faultResilience, '#f5f5f5'] as const]
                                    : []),
                                  ...(stats.subScores.dustResilience !== null
                                    ? [['Dust stress', stats.subScores.dustResilience, '#a3a3a3'] as const]
                                    : []),
                                ].map(([label, val, color]) => (
                                  <div className="wb-subscore-row" key={String(label)}>
                                    <span>{label}</span>
                                    <div className="wb-subscore-bar">
                                      <div style={{ width: `${Number(val)}%`, background: String(color) }} />
                                    </div>
                                    <span>{Number(val).toFixed(0)}</span>
                                  </div>
                                ))}
                              </div>

                              {stats.scenarioScores && stats.scenarioScores.length > 0 && (
                                <>
                                  <h4>7 FDS Scenarios</h4>
                                  <div className="wb-lb-scenario-grid">
                                    {stats.scenarioScores.map((sc) => (
                                      <div className="wb-lb-scenario-chip" key={sc.id}>
                                        <span>{sc.label}</span>
                                        <span className="wb-scenario-pill">
                                          <strong>{sc.score.toFixed(1)}</strong>
                                          <GradeBadge grade={sc.grade} />
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </>
                              )}
                            </section>

                            <section className="wb-lb-detail-col" aria-label="Achievements and diagnostics">
                              <h4>What It Achieved Well</h4>
                              {row.achievements.length > 0 ? (
                                <ul className="wb-lb-ach-list">
                                  {row.achievements.map((ach) => (
                                    <li key={ach.id} data-tier={ach.tier}>
                                      {ach.tier === 'crown' ? <AwardIcon size={13} /> : <CheckCircleIcon size={13} />}
                                      <div>
                                        <strong>{ach.label}</strong>
                                        <span>{ach.detail}</span>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="wb-empty-note" style={{ marginTop: 0 }}>
                                  No special category awards on this run.
                                </p>
                              )}

                              <h4>FDS Telemetry &amp; Flaws</h4>
                              <div className="wb-lb-mini-kv">
                                <span>Peak Noise <strong>{stats.noisePeakDba.toFixed(1)} dBA</strong></span>
                                <span>Unfiltered <strong>{stats.unfilteredIntakeCfmMean.toFixed(2)} CFM</strong></span>
                                <span>Tightest Margin <strong>{stats.minHeadroomC >= 0 ? '+' : ''}{stats.minHeadroomC.toFixed(1)} °C ({stats.mostLimitedSensor})</strong></span>
                                <span>Violation <strong>{stats.thermalViolationDegSec.toFixed(1)} °C·s</strong></span>
                                <span>Air Rise / Soak <strong>+{stats.caseAirRiseMeanC.toFixed(1)} / +{stats.heatSoakClimbC.toFixed(1)} °C</strong></span>
                                <span>Stagnant Hot <strong>{stats.stagnantHotPctMean.toFixed(1)}%</strong></span>
                                <span>GPU Preheat <strong>+{stats.recirculationMeanC.toFixed(1)} °C</strong></span>
                                <span>Backflow <strong>{stats.backflowCfmMean.toFixed(2)} CFM</strong></span>
                                <span>Reversals <strong>{stats.rpmReversals}</strong></span>
                                <span>Unsafe Fallback <strong>{stats.unsafeFallbackSec.toFixed(1)} s</strong></span>
                              </div>

                              {stats.flawCount > 0 ? (
                                <div className="wb-lb-flaws">
                                  <AlertTriangleIcon size={13} />
                                  <span>
                                    {stats.flawCount} flaw{stats.flawCount === 1 ? '' : 's'} ({stats.criticalFlawCount} critical):{' '}
                                    {stats.flawTitles.join(' · ')}
                                  </span>
                                </div>
                              ) : (
                                <div className="wb-rank-clean">
                                  <ShieldCheckIcon size={14} /> No major thermal, dust, hunting, or fallback flaws.
                                </div>
                              )}

                              <div className="wb-lb-detail-actions">
                                {canLoad && (
                                  <button type="button" className="wb-btn wb-primary" onClick={() => onSelectProfile!(row.profileId)}>
                                    Load in 3D Workbench
                                  </button>
                                )}
                                {canCompare && (
                                  <button type="button" className="wb-btn" onClick={() => onCompareProfile!(row.profileId)}>
                                    <CompareIcon size={13} />
                                    <span>Compare in 3D</span>
                                  </button>
                                )}
                                {row.bestReportId && (
                                  <button type="button" className="wb-btn" onClick={() => openInlineReport(row.profileId, row.bestReportId)}>
                                    <HistoryIcon size={13} />
                                    <span>Open Full Report</span>
                                  </button>
                                )}
                              </div>
                            </section>
                          </div>
                        )}

                        {row.bestSuites.length > 0 && (
                          <section className="wb-lb-suites-section" aria-label="Best benchmark suite records">
                            <h4>Best Benchmark Suite Records ({row.bestSuites.length} suite{row.bestSuites.length === 1 ? '' : 's'})</h4>
                            {row.bestOverallSuite && (
                              <div className="wb-lb-suite-hero">
                                <div>
                                  <span className="wb-lb-control-label">Highest Scoring Suite</span>
                                  <strong>
                                    {row.bestOverallSuite.suiteLabel} · {row.bestOverallSuite.score.toFixed(2)} / 100{' '}
                                    <GradeBadge grade={row.bestOverallSuite.grade} />
                                  </strong>
                                  <span>
                                    {row.bestOverallSuite.ambientC} °C · {row.bestOverallSuite.dustPct}% dust · Recorded{' '}
                                    <time dateTime={row.bestOverallSuite.savedAt}>
                                      {formatRecordedTime(row.bestOverallSuite.savedAt)}
                                    </time>
                                  </span>
                                </div>
                                {row.bestOverallSuite.reportId && (
                                  <button
                                    type="button"
                                    className="wb-btn"
                                    onClick={() => openInlineReport(row.profileId, row.bestOverallSuite!.reportId)}
                                  >
                                    <HistoryIcon size={13} />
                                    <span>Open Suite Report</span>
                                  </button>
                                )}
                              </div>
                            )}
                            <div className="wb-benchmark-table-wrap" role="region" aria-label="Best run per benchmark suite" tabIndex={0}>
                              <table className="wb-benchmark-table">
                                <thead>
                                  <tr>
                                    <th scope="col">Suite</th>
                                    <th scope="col">Score</th>
                                    <th scope="col">Conditions</th>
                                    <th scope="col">Peak CPU / GPU HS / SSD</th>
                                    <th scope="col">Noise / Dust / Over-T</th>
                                    <th scope="col">Recorded</th>
                                    <th scope="col">Report</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {row.bestSuites.map((s) => (
                                    <tr key={s.suiteId}>
                                      <th scope="row">{s.suiteLabel}</th>
                                      <td>
                                        <span className="wb-scenario-pill">
                                          <strong>{s.score.toFixed(2)}</strong>
                                          <GradeBadge grade={s.grade} />
                                        </span>
                                      </td>
                                      <td>{s.ambientC} °C · {s.dustPct}% dust</td>
                                      <td>
                                        {s.stats
                                          ? `${s.stats.peakTemps.cpu.toFixed(1)} / ${s.stats.peakTemps.hotspot.toFixed(1)} / ${s.stats.peakTemps.ssd.toFixed(0)} °C`
                                          : '—'}
                                      </td>
                                      <td>
                                        {s.stats
                                          ? `${s.stats.noiseMeanDba.toFixed(1)} dBA · ${s.stats.dustIngressMg.toFixed(2)} mg · ${s.stats.overTargetSec.toFixed(1)} s`
                                          : '—'}
                                      </td>
                                      <td>
                                        <time dateTime={s.savedAt}>{formatRecordedTime(s.savedAt)}</time>
                                      </td>
                                      <td>
                                        {s.reportId ? (
                                          <button
                                            type="button"
                                            className="wb-link-btn"
                                            onClick={() => openInlineReport(row.profileId, s.reportId)}
                                          >
                                            Open
                                          </button>
                                        ) : '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        )}

                        {hw && (
                          <section className="wb-lb-hw-section" aria-label="Hardware and fan configuration">
                            <h4>Hardware &amp; Fan Configuration</h4>
                            <div className="wb-lb-hw-summary">
                              <div><span>Case &amp; Orientation</span><strong>{hw.caseModel} · {hw.orientationLabel}</strong></div>
                              <div><span>Airflow Topology</span><strong>{hw.airflowTopology}</strong></div>
                              <div><span>Active Cooling</span><strong>{hw.totalChassisFans} chassis fans + 1 pump · {hw.totalRatedPowerW.toFixed(1)} W rated · {hw.curveCount} Fan Control curves</strong></div>
                              <div><span>GPU Adrenalin Curve</span><strong>{formatCurvePoints(hw.gpuAdrenalinCurve)}</strong></div>
                            </div>

                            {hw.mods.length > 0 && (
                              <div className="wb-lb-hw-mods">
                                {hw.mods.map((mod) => (
                                  <span key={mod} className="wb-run-time-pill">{mod}</span>
                                ))}
                              </div>
                            )}

                            <div className="wb-lb-hw-rig-grid">
                              <span>CPU: <strong>{CORE_SYSTEM_HARDWARE.cpu}</strong></span>
                              <span>AIO: <strong>{CORE_SYSTEM_HARDWARE.aio}</strong></span>
                              <span>GPU: <strong>{CORE_SYSTEM_HARDWARE.gpu}</strong></span>
                              <span>Board: <strong>{CORE_SYSTEM_HARDWARE.motherboard}</strong></span>
                              <span>RAM: <strong>{CORE_SYSTEM_HARDWARE.memory}</strong></span>
                              <span>SSD: <strong>{CORE_SYSTEM_HARDWARE.storage}</strong></span>
                              <span>PSU: <strong>{CORE_SYSTEM_HARDWARE.psu}</strong></span>
                            </div>

                            <div className="wb-benchmark-table-wrap" role="region" aria-label="Fan banks and PWM controls" tabIndex={0}>
                              <table className="wb-benchmark-table wb-lb-hw-table">
                                <thead>
                                  <tr>
                                    <th scope="col">Bank</th>
                                    <th scope="col">Model &amp; Qty</th>
                                    <th scope="col">Dir</th>
                                    <th scope="col">Rated Specs</th>
                                    <th scope="col">PWM Range &amp; Steps</th>
                                    <th scope="col">Active Curve</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {hw.banks.map((b) => (
                                    <tr key={b.bank}>
                                      <th scope="row">{b.label}</th>
                                      <td>{b.count}× {b.modelName}</td>
                                      <td>{b.direction}</td>
                                      <td>
                                        {b.maxRpm} RPM · {b.ratedPowerW.toFixed(1)} W
                                        {b.maxCfm !== null ? ` · ${b.maxCfm} CFM` : ''}
                                        {b.maxPressureMmH2o !== null ? ` · ${b.maxPressureMmH2o} mmH₂O` : ''}
                                        {b.minSpinPwm > 0 ? ` · min ${b.minSpinPwm}%` : ''}
                                      </td>
                                      <td>
                                        {b.minPercent}–{b.maxPercent}% (start {b.startPercent}% / stop {b.stopPercent}%, step +{b.stepUp}/−{b.stepDown}%
                                        {b.offset !== 0 ? `, offset ${b.offset > 0 ? '+' : ''}${b.offset}%` : ''})
                                      </td>
                                      <td>{b.curveName}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        )}

                        {activeReportId ? (
                          <section className="wb-lb-inline-report" aria-label={`Full benchmark report for ${row.profile}`}>
                            <div className="wb-lb-inline-report-head">
                              <h4>Full Benchmark Report</h4>
                              <span>{activeReportId}</span>
                            </div>
                            {(!inlineReportState || inlineReportState.status === 'loading') && (
                              <p role="status" className="wb-empty-note" style={{ margin: 0 }}>Loading full benchmark report…</p>
                            )}
                            {inlineReportState?.status === 'error' && (
                              <div role="alert" className="wb-lb-inline-error">
                                <span>{inlineReportState.message}</span>
                                <button type="button" className="wb-btn" onClick={() => loadInlineReport(activeReportId, true)}>
                                  Retry
                                </button>
                              </div>
                            )}
                            {inlineReportState?.status === 'ready' && (
                              <BenchmarkReportView
                                results={inlineReportState.report.results}
                                suiteId={inlineReportState.report.suite.id}
                                inputs={inlineReportState.report.inputs}
                                speed={inlineReportState.report.speed}
                                wallMs={inlineReportState.report.wallTimeMs}
                                fromCache={inlineReportState.report.reusedMatchingBenchmark}
                                profiles={Object.values(inlineReportState.report.profileDefinitions ?? {})}
                                savedHistoryId={activeReportId}
                                stagesOverride={inlineReportState.report.profiles[0]?.stages.map((s) => s.conditions)}
                              />
                            )}
                          </section>
                        ) : (
                          <p className="wb-empty-note" style={{ margin: 0 }}>
                            This run has not been saved yet — save the report to view its full report inline.
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
