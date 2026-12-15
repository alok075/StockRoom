import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, MapPin, ShieldCheck, Store, Users } from 'lucide-react';
import { companyApi, employeeApi, locationApi, roleApi, siteApi } from '../api/organisation.api';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { SiteTypeBadge, StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Site } from '../types/organisation';

export function DashboardPage() {
  const { user } = useAuth();
  const { showError } = useToast();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({
    companies: 0,
    sites: 0,
    locations: 0,
    employees: 0,
    roles: 0,
  });
  const [sites, setSites] = useState<Site[]>([]);

  useEffect(() => {
    let active = true;
    async function loadSummary() {
      setLoading(true);
      try {
        const [companiesRes, sitesRes, locationsRes, employeesRes, rolesRes] = await Promise.all([
          companyApi.list({ limit: 1 }),
          siteApi.list({ limit: 50 }),
          locationApi.list({ limit: 1 }),
          employeeApi.list({ limit: 1 }),
          roleApi.list({ limit: 1 }),
        ]);

        if (!active) return;
        setCounts({
          companies: companiesRes.meta.total,
          sites: sitesRes.meta.total,
          locations: locationsRes.meta.total,
          employees: employeesRes.meta.total,
          roles: rolesRes.meta.total,
        });
        setSites(sitesRes.data);
      } catch (err) {
        if (active) {
          showError(err instanceof Error ? err.message : 'Failed to load dashboard summary');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSummary();
    return () => {
      active = false;
    };
  }, [showError]);

  if (loading) {
    return <LoadingSpinner label="Loading StockRoom dashboard..." />;
  }

  const cards = [
    {
      label: 'Companies',
      value: counts.companies,
      to: '/organisation/companies',
      icon: <Building2 className="h-5 w-5 text-indigo-600" />,
      bg: 'bg-indigo-50',
    },
    {
      label: 'Sites (Stores / Outlet / Godown)',
      value: counts.sites,
      to: '/organisation/sites',
      icon: <Store className="h-5 w-5 text-cyan-600" />,
      bg: 'bg-cyan-50',
    },
    {
      label: 'Stock Locations',
      value: counts.locations,
      to: '/organisation/locations',
      icon: <MapPin className="h-5 w-5 text-amber-600" />,
      bg: 'bg-amber-50',
    },
    {
      label: 'Employees',
      value: counts.employees,
      to: '/organisation/employees',
      icon: <Users className="h-5 w-5 text-emerald-600" />,
      bg: 'bg-emerald-50',
    },
    {
      label: 'Roles & Permissions',
      value: counts.roles,
      to: '/organisation/roles',
      icon: <ShieldCheck className="h-5 w-5 text-violet-600" />,
      bg: 'bg-violet-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Organisation Overview</h1>
        <p className="mt-1 text-sm text-slate-600">
          Welcome back, <span className="font-medium text-slate-900">{user?.fullName}</span>. You are
          viewing <span className="font-medium text-slate-900">{user?.company.name}</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow"
          >
            <div className="flex items-center justify-between">
              <span className={`rounded-lg p-2.5 ${card.bg}`}>{card.icon}</span>
              <span className="text-2xl font-bold text-slate-900">{card.value}</span>
            </div>
            <div className="mt-3 text-sm font-medium text-slate-600">{card.label}</div>
          </Link>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Sites Network</h2>
            <p className="text-xs text-slate-500">Active stores, outlet, and godown in your company</p>
          </div>
          <Link
            to="/organisation/sites"
            className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            Manage Sites →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Code</th>
                <th className="px-6 py-3">Site Name</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Locations</th>
                <th className="px-6 py-3">Staff</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {sites.map((site) => (
                <tr key={site.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-700">
                    {site.code}
                  </td>
                  <td className="px-6 py-3.5 font-medium text-slate-900">{site.name}</td>
                  <td className="px-6 py-3.5">
                    <SiteTypeBadge type={site.type} />
                  </td>
                  <td className="px-6 py-3.5 text-slate-600">{site._count?.locations ?? 0}</td>
                  <td className="px-6 py-3.5 text-slate-600">{site._count?.employeeSites ?? 0}</td>
                  <td className="px-6 py-3.5">
                    <StatusBadge status={site.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
