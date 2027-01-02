'use client';
import { useAdmin } from '../layout-client';
import { UsersTab } from '../components/tickets-users-tab';

export default function AdminPage() {
  const context = useAdmin();
  if (!context) return null;
  const { 
    admin, stats, orders, plans, addons, tickets, invoices, users, leads,
    searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading,
    showToast, fetchStats, fetchOrders, fetchPlans, fetchAddons, fetchTickets,
    fetchInvoices, fetchLeads, fetchUsers, refreshAll, updateOrderStatus,
    refundOrder, togglePlanActive, deletePlan, toggleAddonActive, deleteAddon,
    updateTicketStatus, filteredOrders, statusColors, usersError
  } = context;

  return (
    <div className="space-y-3">
      {usersError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
          <span>{usersError}</span>
          <button type="button" className="underline" onClick={() => void fetchUsers()}>Retry</button>
        </div>
      ) : null}
    <UsersTab
      users={users}
      showToast={showToast}
      onRefresh={fetchUsers}
      canSuspend={Boolean(admin?.permissions?.includes('admin.users.suspend') || admin?.role === 'master')}
      canCreate={Boolean(admin?.permissions?.includes('admin.users.write') || admin?.role === 'master')}
      canWrite={Boolean(admin?.permissions?.includes('admin.users.write') || admin?.role === 'master')}
      canReset={Boolean(admin?.permissions?.includes('admin.users.reset') || admin?.role === 'master')}
    />
    </div>
  );
}
