import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  PlusCircle,
  Send,
  ShieldCheck,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const orgLinks: NavItem[] = [
    { to: '/organisation/companies', label: 'Companies', icon: <Building2 className="h-4 w-4" /> },
    { to: '/organisation/sites', label: 'Sites', icon: <Store className="h-4 w-4" /> },
    { to: '/organisation/locations', label: 'Locations', icon: <MapPin className="h-4 w-4" /> },
    { to: '/organisation/employees', label: 'Employees', icon: <Users className="h-4 w-4" /> },
    {
      to: '/organisation/roles',
      label: 'Roles and Permissions',
      icon: <ShieldCheck className="h-4 w-4" />,
    },
  ];

  const transferLinks: NavItem[] = [
    { to: '/transfers', label: 'All Transfers', icon: <ClipboardList className="h-4 w-4" />, end: true },
    { to: '/transfers/new', label: 'Create Transfer', icon: <PlusCircle className="h-4 w-4" /> },
    { to: '/transfers/pending-dispatch', label: 'Pending Dispatch', icon: <Send className="h-4 w-4" /> },
    { to: '/transfers/incoming', label: 'Incoming Transfers', icon: <PackageCheck className="h-4 w-4" /> },
    { to: '/transfers/history', label: 'Transfer History', icon: <History className="h-4 w-4" /> },
  ];

  const dataLinks: NavItem[] = [
    { to: '/data-load', label: 'Stock Data Load', icon: <FileSpreadsheet className="h-4 w-4" /> },
  ];

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">StockRoom</div>
            <div className="text-[11px] font-medium text-slate-500">Inventory Core</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <div>
          <NavLink
            to="/"
            end
            onClick={() => setSidebarOpen(false)}
            className={linkClass}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </NavLink>
        </div>

        <div>
          <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Organisation
          </div>
          <div className="space-y-0.5">
            {orgLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={linkClass}
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Transfers
          </div>
          <div className="space-y-0.5">
            {transferLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={linkClass}
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Data & Ledger
          </div>
          <div className="space-y-0.5">
            {dataLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={linkClass}
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-50 p-3 text-xs">
          <div className="font-semibold text-slate-800">{user?.company.name}</div>
          <div className="mt-0.5 text-slate-500">
            Code: {user?.company.code} · {user?.sites.length ?? 0} assigned site(s)
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                {user?.company.name}
              </span>
              {user?.sites && user.sites.length > 0 && (
                <span className="text-xs text-slate-500">
                  Sites: {user.sites.map((s) => s.code).join(', ')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium text-slate-900">{user?.fullName}</div>
              <div className="text-xs text-slate-500">{user?.role.name}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
