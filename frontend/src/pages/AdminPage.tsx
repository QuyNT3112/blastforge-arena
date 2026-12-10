import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { apiFetch } from '../api/client';

interface Props {
  token: string;
}

export const AdminPage: React.FC<Props> = ({ token }) => {
  const [overview, setOverview] = useState<{
    totalUsers: number;
    totalMatches: number;
    openReports: number;
    recentAuditLogs: Array<{ id: string; actionType: string; targetResource: string; createdAt: string }>;
  } | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; username: string; role: string; accountStatus: string; wallets: { COINS: number; GEMS: number } }>>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [ov, us] = await Promise.all([
      apiFetch<typeof overview>('/admin/overview', {}, token),
      apiFetch<{ users: typeof users }>('/admin/users', {}, token),
    ]);
    setOverview(ov);
    setUsers(us.users);
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleStatus = async (userId: string, current: string) => {
    const next = current === 'active' ? 'suspended' : 'active';
    await apiFetch(`/admin/users/${userId}/status`, { method: 'POST', body: JSON.stringify({ status: next }) }, token);
    setMsg(`Updated user status to ${next}`);
    await load();
  };

  const compensate = async (userId: string) => {
    await apiFetch(
      `/admin/users/${userId}/compensate`,
      { method: 'POST', body: JSON.stringify({ currencyCode: 'COINS', amount: 250, reason: 'LiveOps Support Grant' }) },
      token,
    );
    setMsg('Granted 250 Coins compensation');
    await load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <ShieldAlert className="w-6 h-6 text-rose-400" /> Administration & LiveOps
      </h1>
      {msg && <div className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-sm">{msg}</div>}

      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Total Users</div>
            <div className="text-2xl font-bold">{overview.totalUsers}</div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Recorded Matches</div>
            <div className="text-2xl font-bold">{overview.totalMatches}</div>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-400">Open Reports</div>
            <div className="text-2xl font-bold text-rose-400">{overview.openReports}</div>
          </div>
        </div>
      )}

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="font-bold">Player Management</h2>
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 px-3 py-2 rounded-xl text-sm">
              <div>
                <span className="font-semibold">{u.username}</span>{' '}
                <span className="text-xs text-slate-400">({u.role}) • {u.accountStatus}</span>
                <div className="text-xs text-amber-400">{u.wallets?.COINS ?? 0} Coins • {u.wallets?.GEMS ?? 0} Gems</div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => compensate(u.id)} className="px-3 py-1 rounded bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                  +250 Coins
                </button>
                <button onClick={() => toggleStatus(u.id, u.accountStatus)} className="px-3 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-bold">
                  {u.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {overview && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-2">
          <h2 className="font-bold">Recent Audit Logs</h2>
          {overview.recentAuditLogs.length === 0 && <div className="text-xs text-slate-500">No admin actions logged yet.</div>}
          {overview.recentAuditLogs.map((log) => (
            <div key={log.id} className="text-xs bg-slate-950/60 px-3 py-2 rounded-lg flex justify-between">
              <span className="font-mono text-sky-300">{log.actionType} → {log.targetResource}</span>
              <span className="text-slate-500">{new Date(log.createdAt).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
