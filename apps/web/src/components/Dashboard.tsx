"use client";

import React, { useState, useEffect } from 'react';
import { fetchRuns, fetchRun, fetchRunCases, startRun, resumeRun } from '@/lib/api';
import { Play, RotateCcw, ChevronRight, BarChart2, FileText, Code, AlertCircle, CheckCircle2, TrendingUp } from 'lucide-react';

export default function Dashboard() {
  const [view, setView] = useState<'list' | 'detail' | 'compare'>('list');
  const [runs, setRuns] = useState<any[]>([]);
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [cases, setCases] = useState<any[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadRuns();
  }, []);

  async function loadRuns() {
    const data = await fetchRuns();
    setRuns(data);
  }

  async function handleStartRun(strategy: string) {
    setLoading(true);
    await startRun(strategy, "claude-haiku-4-5-20251001");
    await loadRuns();
    setLoading(false);
  }

  async function handleViewDetail(run: any) {
    setSelectedRun(run);
    const caseData = await fetchRunCases(run.id);
    setCases(caseData);
    setView('detail');
  }

  function toggleCompare(id: string) {
    setCompareIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id].slice(-2)
    );
  }

  const handleCompare = () => {
    if (compareIds.length === 2) setView('compare');
  }

  if (view === 'list') {
    return (
      <div className="space-y-8 animate-in fade-in duration-500">
        <header className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">Evaluation Runs</h1>
            <p className="text-zinc-400">Track and compare LLM clinical extraction performance.</p>
          </div>
          <div className="flex gap-3">
            {compareIds.length === 2 && (
              <button
                onClick={handleCompare}
                className="bg-amber-600 hover:bg-amber-500 text-white px-6 py-2 rounded-lg transition-all font-bold flex items-center gap-2"
              >
                <TrendingUp size={18} />
                Compare Selected
              </button>
            )}
            {['zero_shot', 'few_shot', 'cot'].map(s => (
              <button
                key={s}
                onClick={() => handleStartRun(s)}
                disabled={loading}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg transition-all font-medium disabled:opacity-50"
              >
                <Play size={16} />
                {s.replace('_', ' ').toUpperCase()}
              </button>
            ))}
          </div>
        </header>

        <div className="grid gap-4">
          {runs.map(run => (
            <div 
              key={run.id}
              className={`group bg-zinc-900 border ${compareIds.includes(run.id) ? 'border-amber-500' : 'border-zinc-800'} p-5 rounded-xl hover:border-indigo-500/50 transition-all flex items-center justify-between`}
            >
              <div className="flex items-center gap-4">
                <input 
                  type="checkbox" 
                  checked={compareIds.includes(run.id)}
                  onChange={() => toggleCompare(run.id)}
                  className="w-5 h-5 rounded border-zinc-700 bg-zinc-800 text-indigo-600 focus:ring-indigo-500"
                />
                <div onClick={() => handleViewDetail(run)} className="flex items-center gap-6 cursor-pointer">
                  <div className={`p-3 rounded-full ${run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                    {run.status === 'completed' ? <CheckCircle2 size={24} /> : <RotateCcw size={24} className="animate-spin" />}
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-white capitalize">{run.strategy.replace('_', ' ')}</h3>
                    <p className="text-zinc-500 text-sm">{run.model} • {new Date(run.createdAt).toLocaleString()}</p>
                  </div>
                </div>
              </div>
              
              <div className="flex gap-12 items-center">
                <div className="text-center">
                  <div className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Aggregate F1</div>
                  <div className="text-xl font-mono text-white">{(run.aggregateF1 * 100).toFixed(1)}%</div>
                </div>
                <div className="text-center">
                  <div className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Cost</div>
                  <div className="text-xl font-mono text-white">${run.totalCostUsd.toFixed(3)}</div>
                </div>
                <ChevronRight className="text-zinc-700 group-hover:text-indigo-400 transition-colors" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (view === 'detail' && selectedRun) {
    return (
      <div className="space-y-8 animate-in slide-in-from-right duration-500">
        <button onClick={() => setView('list')} className="text-indigo-400 hover:text-indigo-300 flex items-center gap-2 mb-4">
          ← Back to Runs
        </button>

        <header className="flex justify-between items-end">
          <div>
            <h1 className="text-3xl font-bold text-white capitalize">{selectedRun.strategy.replace('_', ' ')} Run</h1>
            <p className="text-zinc-400">{selectedRun.id}</p>
          </div>
          <div className="flex gap-8 bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
             <Stat label="F1 Score" value={`${(selectedRun.aggregateF1 * 100).toFixed(1)}%`} />
             <Stat label="Hallucinations" value={selectedRun.hallucinationCount} color="text-rose-400" />
             <Stat label="Schema Fails" value={selectedRun.schemaFailureCount} color="text-amber-400" />
             <Stat label="Total Cost" value={`$${selectedRun.totalCostUsd.toFixed(4)}`} />
          </div>
        </header>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-950 text-zinc-500 text-xs uppercase tracking-wider">
                <th className="p-4 font-medium">Transcript ID</th>
                <th className="p-4 font-medium">Complaint</th>
                <th className="p-4 font-medium">Vitals</th>
                <th className="p-4 font-medium">Meds</th>
                <th className="p-4 font-medium">Diagnoses</th>
                <th className="p-4 font-medium">Overall</th>
                <th className="p-4 font-medium">Grounding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {cases.map(c => (
                <tr key={c.id} className="hover:bg-zinc-800/50 transition-colors cursor-pointer text-sm">
                  <td className="p-4 font-mono text-zinc-400">{c.transcriptId}</td>
                  <td className="p-4"><ScoreBadge score={c.scores.chief_complaint} /></td>
                  <td className="p-4"><ScoreBadge score={c.scores.vitals} /></td>
                  <td className="p-4"><ScoreBadge score={c.scores.medications.f1} /></td>
                  <td className="p-4"><ScoreBadge score={c.scores.diagnoses.f1} /></td>
                  <td className="p-4 font-bold text-white"><ScoreBadge score={c.scores.overall} large /></td>
                  <td className="p-4">
                    {c.hallucinations.length > 0 ? 
                      <span className="text-rose-400 flex items-center gap-1"><AlertCircle size={14}/> {c.hallucinations.length}</span> : 
                      <span className="text-emerald-500"><CheckCircle2 size={14}/></span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (view === 'compare') {
    const runA = runs.find(r => r.id === compareIds[0]);
    const runB = runs.find(r => r.id === compareIds[1]);

    const fields = ['chief_complaint', 'vitals', 'medications', 'diagnoses', 'plan', 'follow_up'];

    return (
      <div className="space-y-8 animate-in zoom-in-95 duration-500">
        <button onClick={() => setView('list')} className="text-indigo-400 hover:text-indigo-300 flex items-center gap-2">
          ← Back to List
        </button>

        <header className="grid grid-cols-2 gap-8">
           <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-800">
             <div className="text-zinc-500 text-xs uppercase tracking-widest mb-1">Baseline</div>
             <h2 className="text-2xl font-bold text-white capitalize">{runA.strategy.replace('_', ' ')}</h2>
             <div className="text-4xl font-mono mt-4">{(runA.aggregateF1 * 100).toFixed(1)}%</div>
           </div>
           <div className="bg-zinc-900 p-6 rounded-2xl border border-indigo-500/30">
             <div className="text-zinc-500 text-xs uppercase tracking-widest mb-1">Challenger</div>
             <h2 className="text-2xl font-bold text-white capitalize">{runB.strategy.replace('_', ' ')}</h2>
             <div className="text-4xl font-mono mt-4 text-indigo-400">{(runB.aggregateF1 * 100).toFixed(1)}%</div>
           </div>
        </header>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8">
          <h3 className="text-xl font-bold text-white mb-8">Per-Field Performance Delta</h3>
          <div className="space-y-6">
            {fields.map(field => {
              const scoreA = (runA as any).fieldScores?.[field] || 0;
              const scoreB = (runB as any).fieldScores?.[field] || 0;
              const delta = scoreB - scoreA;
              
              return (
                <div key={field} className="flex items-center justify-between group">
                  <div className="w-1/3">
                    <span className="text-zinc-400 capitalize">{field.replace('_', ' ')}</span>
                  </div>
                  <div className="flex-1 px-8">
                    <div className="h-2 bg-zinc-800 rounded-full overflow-hidden flex">
                      <div 
                        className={`h-full transition-all duration-1000 ${delta >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                        style={{ width: `${Math.min(100, Math.max(10, Math.abs(delta) * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div className={`w-24 text-right font-mono font-bold ${delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {delta >= 0 ? '+' : ''}{(delta * 100).toFixed(1)}%
                  </div>
                  <div className="w-32 text-right">
                     {delta > 0 ? <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Better</span> : 
                      delta < 0 ? <span className="bg-rose-500/10 text-rose-500 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Worse</span> :
                      <span className="text-zinc-600 text-xs uppercase">No Change</span>
                     }
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

function Stat({ label, value, color = "text-white" }: any) {
  return (
    <div className="text-center px-4">
      <div className="text-zinc-500 text-[10px] uppercase tracking-widest mb-1">{label}</div>
      <div className={`text-xl font-mono font-bold ${color}`}>{value}</div>
    </div>
  );
}

function ScoreBadge({ score, large = false }: any) {
  const color = score > 0.8 ? 'text-emerald-400' : score > 0.5 ? 'text-amber-400' : 'text-rose-400';
  return (
    <span className={`${color} ${large ? 'text-lg' : ''} font-mono`}>
      {(score * 100).toFixed(0)}%
    </span>
  );
}
