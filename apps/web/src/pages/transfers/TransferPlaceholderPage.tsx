import { ArrowLeftRight } from 'lucide-react';

export function TransferPlaceholderPage({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <div className="rounded-full bg-indigo-50 p-3 text-indigo-600">
        <ArrowLeftRight className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-lg font-semibold text-slate-900">{title}</h1>
      <p className="mt-1 max-w-md text-sm text-slate-600">
        Module 5 (Stock Transfers) is scheduled for Phases 5–7 after Organisation (Module 1) is
        verified.
      </p>
    </div>
  );
}
