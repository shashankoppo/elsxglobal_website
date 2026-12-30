export type AlertConditionKind = 'metric' | 'notification';
export type AlertComparator = 'gte' | 'gt' | 'lte' | 'lt' | 'eq';
export type AlertChannel = 'in_app' | 'email';
export type AlertMetricField = 'amount_paise' | 'quantity';

export type AlertRuleRow = {
  id: string;
  user_id: string;
  name: string;
  enabled: boolean;
  condition_kind: AlertConditionKind;
  metric_product: string | null;
  metric_field: AlertMetricField | null;
  metric_window_days: number;
  notification_type: string | null;
  notification_severity: string | null;
  notification_unread_only: boolean;
  comparator: AlertComparator;
  threshold: number;
  channel: AlertChannel;
  cooldown_seconds: number;
  last_fired_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AlertRuleInput = {
  name: string;
  condition_kind: AlertConditionKind;
  metric_product?: string | null;
  metric_field?: AlertMetricField | null;
  metric_window_days?: number;
  notification_type?: string | null;
  notification_severity?: string | null;
  notification_unread_only?: boolean;
  comparator?: AlertComparator;
  threshold: number;
  channel: AlertChannel;
  cooldown_seconds?: number;
};

export type UsageSample = {
  product_type: string;
  quantity: number;
  amount_paise: number;
  created_at: string;
};

export type NotificationSample = {
  type: string;
  severity: string;
  read: boolean;
  created_at: string;
};

export type EvaluationContext = {
  usage: UsageSample[] | null;
  notifications: NotificationSample[] | null;
  usageError: string | null;
  notificationsError: string | null;
};

export type RuleEvaluation =
  | { ran: false; reason: string }
  | { ran: true; matched: boolean; observed: number };
