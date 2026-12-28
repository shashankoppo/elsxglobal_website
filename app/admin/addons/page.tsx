'use client';
import { useAdmin } from '../layout-client';
import { AddonsTab } from '../components/plans-addons-tab';

export default function AdminPage() {
  const context = useAdmin();
  if (!context) return null;
  const { 
    admin, stats, orders, plans, addons, tickets, invoices, users, leads,
    searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading,
    showToast, fetchStats, fetchOrders, fetchPlans, fetchAddons, fetchTickets,
    fetchInvoices, fetchLeads, fetchUsers, refreshAll, updateOrderStatus,
    refundOrder, togglePlanActive, deletePlan, toggleAddonActive, deleteAddon,
    updateTicketStatus, filteredOrders, statusColors, addonsError
  } = context;

  return (
    <div className="space-y-3">
      {addonsError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
          <span>{addonsError}</span>
          <button type="button" className="underline" onClick={() => void fetchAddons()}>Retry</button>
        </div>
      ) : null}
      <AddonsTab addons={addons} actionLoading={actionLoading} toggleAddonActive={toggleAddonActive} deleteAddon={deleteAddon} showToast={showToast} onRefresh={fetchAddons} />
    </div>
  );
}
