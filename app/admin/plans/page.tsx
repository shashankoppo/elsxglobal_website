'use client';
import { useAdmin } from '../layout-client';
import { PlansDesk } from '../components/plans-desk';

export default function AdminPage() {
  const context = useAdmin();
  if (!context) return null;
  const { plans, actionLoading, deletePlan, showToast, fetchPlans } = context;
  return (
    <PlansDesk
      plans={plans}
      actionLoading={actionLoading}
      deletePlan={deletePlan}
      showToast={showToast}
      onRefresh={fetchPlans}
    />
  );
}
