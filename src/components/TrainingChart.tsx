import React from 'react';
import { EpochLog } from '../types';

interface TrainingChartProps {
  history: EpochLog[];
}

export const TrainingChart: React.FC<TrainingChartProps> = ({ history }) => {
  if (history.length === 0) {
    return (
      <div className="h-44 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400">
        Epoch loss &amp; accuracy curves will plot here during training.
      </div>
    );
  }

  const width = 520;
  const height = 180;
  const pad = { top: 18, right: 16, bottom: 26, left: 38 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxEpoch = Math.max(2, history.length);
  const xFor = (idx: number) => pad.left + (idx / Math.max(1, maxEpoch - 1)) * plotW;
  const yAcc = (v: number) => pad.top + (1 - Math.max(0, Math.min(1, v))) * plotH;

  const maxLoss = Math.max(1.0, ...history.map((h) => Math.max(h.loss, h.valLoss)));
  const yLoss = (v: number) => pad.top + (1 - Math.max(0, Math.min(1, v / maxLoss))) * plotH;

  const pathFor = (points: Array<[number, number]>) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');

  const trainAccPath = pathFor(history.map((h, i) => [xFor(i), yAcc(h.acc)]));
  const valAccPath = pathFor(history.map((h, i) => [xFor(i), yAcc(h.valAcc)]));
  const trainLossPath = pathFor(history.map((h, i) => [xFor(i), yLoss(h.loss)]));
  const valLossPath = pathFor(history.map((h, i) => [xFor(i), yLoss(h.valLoss)]));

  const renderChart = (
    title: string,
    line1: string,
    line2: string,
    color1: string,
    color2: string,
    topLabel: string,
    midLabel: string,
    latestText: string
  ) => (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
      <div className="flex items-center justify-between mb-1.5 px-1">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{title}</span>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {latestText}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36">
        {[0, 0.5, 1].map((t) => {
          const y = pad.top + t * plotH;
          return (
            <line
              key={t}
              x1={pad.left}
              x2={width - pad.right}
              y1={y}
              y2={y}
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-800"
              strokeDasharray="3 3"
            />
          );
        })}
        <text x={pad.left - 6} y={pad.top + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
          {topLabel}
        </text>
        <text x={pad.left - 6} y={pad.top + plotH / 2 + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
          {midLabel}
        </text>
        <text x={pad.left - 6} y={pad.top + plotH + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
          0
        </text>
        <text x={pad.left} y={height - 6} fontSize="10" fill="#94a3b8">
          E1
        </text>
        <text x={width - pad.right} y={height - 6} textAnchor="end" fontSize="10" fill="#94a3b8">
          E{history.length}
        </text>
        <path d={line1} fill="none" stroke={color1} strokeWidth="2.4" strokeLinecap="round" />
        <path
          d={line2}
          fill="none"
          stroke={color2}
          strokeWidth="2.2"
          strokeDasharray="5 3"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex items-center justify-end gap-4 px-1 text-[10px] font-semibold">
        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-3 h-0.5 rounded-full" style={{ backgroundColor: color1 }} />
          Train
        </span>
        <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-3 h-0.5 rounded-full border-t border-dashed" style={{ borderColor: color2 }} />
          Validation
        </span>
      </div>
    </div>
  );

  const last = history[history.length - 1];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {renderChart(
        'Accuracy',
        trainAccPath,
        valAccPath,
        '#10b981',
        '#38bdf8',
        '100%',
        '50%',
        `Train ${Math.round(last.acc * 100)}% · Val ${Math.round(last.valAcc * 100)}%`
      )}
      {renderChart(
        'Loss (Cross-Entropy)',
        trainLossPath,
        valLossPath,
        '#f59e0b',
        '#ec4899',
        maxLoss.toFixed(1),
        (maxLoss / 2).toFixed(1),
        `Train ${last.loss.toFixed(3)} · Val ${last.valLoss.toFixed(3)}`
      )}
    </div>
  );
};
