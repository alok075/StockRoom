import { RecordStatus } from '../../types/organisation';

export function StatusBadge({ status }: { status: RecordStatus | string }) {
  const isActive = status === 'ACTIVE';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        isActive
          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
          : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/20'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
      />
      {status}
    </span>
  );
}

export function SiteTypeBadge({ type }: { type: string }) {
  const styles: Record<string, string> = {
    STORE: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    OUTLET: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    GODOWN: 'bg-cyan-50 text-cyan-700 ring-cyan-600/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        styles[type] ?? 'bg-slate-50 text-slate-700 ring-slate-600/20'
      }`}
    >
      {type}
    </span>
  );
}
