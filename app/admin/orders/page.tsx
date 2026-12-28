'use client';
import { useEffect } from 'react';
import { useAdmin } from '../layout-client';
import { OrdersTab } from '../components/orders-tab';
import { deskQueryFromLocation } from '@/lib/admin/ops-search';

export default function AdminPage() {
  const context = useAdmin();
  useEffect(() => {
    if (!context) return;
    const { q } = deskQueryFromLocation();
    if (q) context.setSearchQuery(q);
    const status = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('status') : '';
    if (status) context.setStatusFilter(status);
  }, [context]);
  if (!context) return null;
  const { 
    admin, stats, orders, plans, addons, tickets, invoices, users, leads,
    searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoading,
    showToast, fetchStats, fetchOrders, fetchPlans, fetchAddons, fetchTickets,
    fetchInvoices, fetchLeads, fetchUsers, refreshAll, updateOrderStatus,
    refundOrder, togglePlanActive, deletePlan, toggleAddonActive, deleteAddon,
    updateTicketStatus, filteredOrders, statusColors, ordersError
  } = context;

  return <OrdersTab orders={filteredOrders} searchQuery={searchQuery} setSearchQuery={setSearchQuery} statusFilter={statusFilter} setStatusFilter={setStatusFilter} actionLoading={actionLoading} updateOrderStatus={updateOrderStatus} refundOrder={refundOrder} statusColors={statusColors} loadError={ordersError} onRefresh={fetchOrders} />;
}
