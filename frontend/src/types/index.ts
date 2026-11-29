export type Language = 'en' | 'hi';

export type ProductUnit = 'kg' | 'gram' | 'litre' | 'ml' | 'piece' | 'packet' | 'dozen';

export type PaymentStatus = 'paid' | 'unpaid' | 'partial';

export type EmployeeRole = 'owner' | 'manager' | 'cashier';

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  shop_id: number;
  shop_name: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface TransactionItem {
  id?: number;
  product_id?: number | null;
  product_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
}

export interface Transaction {
  id: number;
  shop_id?: number;
  customer_id?: number | null;
  customer_name: string;
  items: TransactionItem[];
  total_amount: number;
  amount_paid: number;
  amount_due: number;
  payment_status: PaymentStatus | string;
  voice_record_id?: number | null;
  notes?: string | null;
  status?: string;
  reversed_at?: string | null;
  recorded_by_name?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Customer {
  id: number;
  name: string;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  total_purchases: number;
  total_paid: number;
  outstanding_balance: number;
  loyalty_points?: number;
  purchase_count?: number;
  created_at?: string;
  transactions?: Transaction[];
  payments?: Payment[];
}

export interface Product {
  id: number;
  name: string;
  category?: string | null;
  unit: ProductUnit;
  price: number;
  cost_price?: number | null;
  stock_quantity?: number | null;
  low_stock_threshold?: number | null;
  created_at?: string;
}

export interface StockMovement {
  id: number;
  product_id: number;
  product_name?: string;
  movement_type: 'in' | 'out' | 'sale' | 'reversal' | 'adjustment';
  quantity: number;
  unit_cost?: number | null;
  notes?: string | null;
  reference_transaction_id?: number | null;
  user_name?: string | null;
  created_at: string;
}

export interface Payment {
  id: number;
  customer_id: number;
  customer_name?: string;
  amount: number;
  payment_method: string;
  notes?: string | null;
  recorded_by_name?: string | null;
  created_at: string;
}

export interface CustomerMatchCandidate {
  id: number;
  name: string;
  phone?: string | null;
  outstanding_balance: number;
  match_reason: string;
}

export interface VoiceExtracted {
  customer_name: string;
  customer_id?: number | null;
  customer_matches?: CustomerMatchCandidate[];
  items: TransactionItem[];
  total: number;
  amount_paid: number;
  amount_due: number;
  payment_status: PaymentStatus;
  needs_clarification: boolean;
  clarification_message?: string | null;
}

export interface VoiceCommandResult {
  command_type:
    | 'customer_balance'
    | 'record_payment'
    | 'today_sales'
    | 'undo_last'
    | 'pending_customers';
  requires_confirmation?: boolean;
  message: string;
  data?: Record<string, unknown>;
}

export interface VoiceProcessResponse {
  demo_mode: boolean;
  transcription: string;
  voice_record_id: number;
  extracted: VoiceExtracted;
  extracted_customers?: VoiceExtracted[];
  command_result?: VoiceCommandResult | null;
  warnings: string[];
}

export interface VoiceRecord {
  id: number;
  transcription: string;
  language?: string;
  demo_mode?: boolean;
  extracted_json?: string | null;
  created_at: string;
}

export interface SalesChartPoint {
  date: string;
  label?: string;
  sales: number;
  collected?: number;
}

export interface DashboardSummary {
  today_sales: number;
  today_transactions: number;
  total_outstanding_udhaar: number;
  total_customers: number;
  recent_transactions: Transaction[];
  recent_customers: Customer[];
  sales_chart: SalesChartPoint[];
  credit_overview: {
    total_credit?: number;
    total_collected?: number;
    total_outstanding?: number;
    paid_count?: number;
    unpaid_count?: number;
    partial_count?: number;
  };
}

export interface UdhaarSummary {
  total_outstanding: number;
  customers_with_udhaar: number;
  customers: Customer[];
}

export interface ReportsAnalytics {
  period: string;
  total_sales: number;
  total_credit: number;
  total_collected: number;
  transaction_count: number;
  sales_trends: Array<{ label: string; sales: number; credit?: number }>;
  payment_trends: Array<{ label: string; collected: number; credit?: number }>;
  top_customers: Array<{
    id: number;
    name: string;
    total_purchases: number;
    total_paid: number;
    outstanding_balance: number;
  }>;
  top_products: Array<{ product_name: string; total_quantity: number; total_revenue: number; unit?: string }>;
}

export interface BusinessInsights {
  estimated_profit:
    | number
    | {
        total_revenue: number;
        total_cost: number;
        estimated_profit: number;
        margin_percent: number;
      };
  daily_vs_monthly: {
    today_sales?: number;
    today_transactions?: number;
    month_sales?: number;
    month_transactions?: number;
    daily_sales?: number;
    monthly_sales?: number;
    daily_avg?: number;
  };
  best_selling_products: Array<{
    product_id?: number | null;
    product_name: string;
    total_quantity: number;
    total_revenue: number;
    unit?: string;
  }>;
  highest_outstanding_customers: Array<{
    id: number;
    name: string;
    phone?: string | null;
    outstanding_balance: number;
    loyalty_points?: number;
  }>;
  restocking_suggestions: Array<{
    product_id: number;
    product_name: string;
    current_stock: number;
    low_stock_threshold: number;
    unit: string;
    suggested_restock_qty?: number;
    suggested_restock?: number;
    daily_velocity?: number;
    days_remaining?: number | null;
    reason?: string;
  }>;
}

export interface Employee {
  id: number;
  name: string;
  email: string;
  role: EmployeeRole | string;
  is_active: boolean;
  created_at?: string;
}

export interface WhatsAppStatus {
  configured: boolean;
  message?: string;
}

export interface WhatsAppLog {
  id: number;
  customer_id?: number | null;
  message_type: 'receipt' | 'reminder' | 'balance';
  phone: string;
  status: 'sent' | 'failed' | 'not_configured';
  error_message?: string | null;
  created_at: string;
}

export interface ShopSettings {
  id?: number;
  name: string;
  owner_name?: string;
  phone?: string;
  address?: string;
  gst_number?: string;
  language?: string;
}

export interface AuditLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id?: number | null;
  details?: string | null;
  user_name?: string | null;
  created_at: string;
}

export interface QueuedTransactionPayload {
  idempotency_key: string;
  customer_name: string;
  customer_id: number | null;
  items: TransactionItem[];
  total: number;
  amount_paid: number;
  payment_status: PaymentStatus;
  voice_record_id: number | null;
  notes: string;
  queued_at: string;
}
