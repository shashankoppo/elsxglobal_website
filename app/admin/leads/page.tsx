'use client';
import { useAdmin } from '../layout-client';
import { LeadsTab } from '../components/payments-settings-tab';

export default function AdminPage() {
  const context = useAdmin();
  if (!context) return null;
  const { 
    admin, stats, orders, plans, addons, tickets, invoices, users, leads,
    searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading,
    showToast, fetchStats, fetchOrders, fetchPlans, fetchAddons, fetchTickets,
    fetchInvoices, fetchLeads, fetchUsers, refreshAll, updateOrderStatus,
    refundOrder, togglePlanActive, deletePlan, toggleAddonActive, deleteAddon,
    updateTicketStatus, filteredOrders, statusColors, leadsError
  } = context;

  return <LeadsTab leads={leads} onRefresh={fetchLeads} statusColors={statusColors} loadError={leadsError} />;
}
