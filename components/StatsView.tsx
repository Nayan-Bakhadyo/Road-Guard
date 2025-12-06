import React, { useMemo } from 'react';
import { PotholeRecord, Severity } from '../types';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie
} from 'recharts';

interface StatsViewProps {
  records: PotholeRecord[];
  onBack: () => void;
}

const SEVERITY_COLORS = {
  [Severity.LOW]: '#22c55e', // Green
  [Severity.MEDIUM]: '#eab308', // Yellow
  [Severity.HIGH]: '#f97316', // Orange
  [Severity.CRITICAL]: '#ef4444', // Red
};

export const StatsView: React.FC<StatsViewProps> = ({ records, onBack }) => {
  
  const severityData = useMemo(() => {
    const counts = {
      [Severity.LOW]: 0,
      [Severity.MEDIUM]: 0,
      [Severity.HIGH]: 0,
      [Severity.CRITICAL]: 0,
    };
    records.forEach(r => {
      if (counts[r.severity] !== undefined) {
        counts[r.severity]++;
      }
    });
    return Object.keys(counts).map(key => ({
      name: key,
      value: counts[key as Severity],
    }));
  }, [records]);

  const sizeData = useMemo(() => {
    return records.map((r, i) => ({
      name: `P${i + 1}`,
      size: r.estimatedDiameterCm,
      severity: r.severity
    }));
  }, [records]);

  const downloadData = (format: 'json' | 'csv') => {
    if (records.length === 0) return;

    let content = '';
    let mimeType = '';
    let extension = '';

    if (format === 'json') {
      content = JSON.stringify(records, null, 2);
      mimeType = 'application/json';
      extension = 'json';
    } else {
      // CSV Header
      const headers = ['ID', 'Timestamp', 'Date', 'Time', 'Latitude', 'Longitude', 'Severity', 'Diameter(cm)', 'Description'];
      const rows = records.map(r => {
        const d = new Date(r.timestamp);
        return [
          r.id,
          r.timestamp,
          d.toLocaleDateString(),
          d.toLocaleTimeString(),
          r.latitude || '',
          r.longitude || '',
          r.severity,
          r.estimatedDiameterCm,
          `"${(r.description || '').replace(/"/g, '""')}"` // Escape quotes
        ].join(',');
      });
      content = [headers.join(','), ...rows].join('\n');
      mimeType = 'text/csv';
      extension = 'csv';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roadguard_export_${new Date().toISOString().slice(0,10)}.${extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 overflow-y-auto">
      {/* Header */}
      <div className="p-4 border-b border-slate-700 flex items-center justify-between sticky top-0 bg-slate-900/95 z-10 backdrop-blur">
        <h2 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
          Session Report
        </h2>
        <div className="flex gap-2">
          <button 
            onClick={() => downloadData('csv')}
            disabled={records.length === 0}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
          >
            Export CSV
          </button>
          <button 
            onClick={onBack}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm font-medium transition-colors border border-slate-600"
          >
            Close
          </button>
        </div>
      </div>

      <div className="p-4 space-y-6 max-w-4xl mx-auto w-full">
        
        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-slate-400 text-xs uppercase tracking-wider">Total Detected</p>
            <p className="text-3xl font-bold mt-1 text-white">{records.length}</p>
          </div>
           <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-slate-400 text-xs uppercase tracking-wider">Avg Size</p>
            <p className="text-3xl font-bold mt-1 text-blue-400">
              {records.length > 0 
                ? Math.round(records.reduce((a, b) => a + b.estimatedDiameterCm, 0) / records.length) 
                : 0} cm
            </p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
            <p className="text-slate-400 text-xs uppercase tracking-wider">High Risk</p>
            <p className="text-3xl font-bold mt-1 text-orange-400">
              {records.filter(r => r.severity === Severity.HIGH || r.severity === Severity.CRITICAL).length}
            </p>
          </div>
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
             <p className="text-slate-400 text-xs uppercase tracking-wider">Latest</p>
             <p className="text-sm font-medium mt-2 text-slate-300 truncate">
                {records.length > 0 ? new Date(records[records.length-1].timestamp).toLocaleTimeString() : '-'}
             </p>
          </div>
        </div>

        {/* Charts */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 min-h-[300px] flex flex-col">
            <h3 className="text-lg font-semibold mb-4 text-slate-200">Severity Distribution</h3>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={severityData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {severityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[entry.name as Severity]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                    itemStyle={{ color: '#f1f5f9' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-center gap-4 mt-2 text-xs">
              {Object.keys(SEVERITY_COLORS).map((sev) => (
                <div key={sev} className="flex items-center gap-1">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: SEVERITY_COLORS[sev as Severity] }} />
                  <span className="text-slate-400">{sev}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 min-h-[300px] flex flex-col">
            <h3 className="text-lg font-semibold mb-4 text-slate-200">Recent Detections Size (cm)</h3>
            <div className="flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sizeData.slice(-10)}> {/* Show last 10 */}
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} tick={false} />
                  <YAxis stroke="#64748b" fontSize={12} />
                  <Tooltip 
                    cursor={{fill: 'rgba(255,255,255,0.05)'}}
                    contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                    labelStyle={{ color: '#94a3b8' }}
                  />
                  <Bar dataKey="size" radius={[4, 4, 0, 0]}>
                    {sizeData.slice(-10).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[entry.severity]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* List of detections */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-slate-200">Detection Log</h3>
          {records.length === 0 ? (
            <div className="text-center py-10 text-slate-500 border border-dashed border-slate-700 rounded-xl">
              No potholes detected yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {[...records].reverse().map((record) => (
                <div key={record.id} className="bg-slate-800 rounded-lg p-3 flex gap-4 items-center border border-slate-700/50 hover:border-slate-600 transition-colors">
                  <div className="h-16 w-24 flex-shrink-0 bg-black rounded-md overflow-hidden relative border border-slate-700">
                    <img src={record.thumbnail} alt="Pothole" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 ring-1 ring-inset ring-black/10"></div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start">
                      <h4 className="font-semibold text-slate-200 text-sm truncate">{record.description || 'Unknown Pothole'}</h4>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wide
                        ${record.severity === Severity.CRITICAL ? 'bg-red-500/20 text-red-400' :
                          record.severity === Severity.HIGH ? 'bg-orange-500/20 text-orange-400' :
                          record.severity === Severity.MEDIUM ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-green-500/20 text-green-400'
                        }`}>
                        {record.severity}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 flex gap-3">
                      <span>Ø {record.estimatedDiameterCm}cm</span>
                      <span>•</span>
                      <span>{new Date(record.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1 font-mono truncate">
                      {record.latitude?.toFixed(5) ?? 'NO GPS'}, {record.longitude?.toFixed(5) ?? ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};