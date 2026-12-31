import type { PaginatedData } from "../../common/response/response.js";

export interface BranchResponse {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  district: string | null;
  postalCode: string | null;
  status: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BranchListData extends PaginatedData<BranchResponse> {}

export interface BranchTotals {
  orders: number;
  revenue: string;
  cancelledOrders: number;
  customers: number;
  activeWarehouses: number;
  openCashSessions: number;
}

export interface BranchStatisticsResponse {
  branch: BranchResponse;
  totals: BranchTotals;
}