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
    updateTicketStatus, filteredOrders, statusColors
  } = context;

  return (
    <UsersTab
      users={users}
      showToast={showToast}
      onRefresh={fetchUsers}
      canSuspend={Boolean(admin?.permissions?.includes('admin.users.suspend') || admin?.role === 'master')}
      canCreate={Boolean(admin?.permissions?.includes('admin.users.write') || admin?.role === 'master')}
      canWrite={Boolean(admin?.permissions?.includes('admin.users.write') || admin?.role === 'master')}
    />
  );
}
