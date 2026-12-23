import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const COLORS = ['#2563eb', '#0ea5e9', '#059669', '#d97706', '#7c3aed', '#dc2626'];

export function SubjectVolumeChart({ data = [] }) {
  return (
    <div style={{ width: '100%', height: 290 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="subject_name" tick={{ fontSize: 12, fill: '#334155' }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#334155' }} />
          <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0' }} />
          <Legend />
          <Bar dataKey="pending_doubts" name="Pending Doubts" fill="#f59e0b" radius={[6, 6, 0, 0]} />
          <Bar dataKey="ai_answered" name="AI Answered" fill="#2563eb" radius={[6, 6, 0, 0]} />
          <Bar dataKey="teacher_answered" name="Teacher Answered" fill="#059669" radius={[6, 6, 0, 0]} />
          <Bar dataKey="resolved" name="Resolved" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DailyTrendChart({ data = [] }) {
  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
          <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0' }} />
          <Line
            type="monotone"
            dataKey="doubts"
            name="Doubts Submitted"
            stroke="#2563eb"
            strokeWidth={3}
            dot={{ r: 4, fill: '#2563eb' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DistributionPieChart({ data = [], nameKey = 'status', valueKey = 'count' }) {
  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={data}
            dataKey={valueKey}
            nameKey={nameKey}
            cx="50%"
            cy="50%"
            innerRadius={56}
            outerRadius={92}
            paddingAngle={3}
          >
            {data.map((entry, idx) => (
              <Cell key={entry[nameKey] || idx} fill={COLORS[idx % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0' }} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
