export type UserRole = 'admin' | 'engineer' | 'unassigned';

export type DutyType = 'Day' | 'Night';

export interface Site {
  id: string;
  name: string;
  location: string;
  code: string;
  status: 'active' | 'completed';
  blocks: string[];
  assignedEmails: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Contractor {
  id: string;
  name: string;
  trade: string;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContractorRate {
  contractorId: string;
  contractorName: string;
  phone: string;
  skilledDayRate: number;
  skilledNightRate: number;
  helperDayRate: number;
  helperNightRate: number;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface OpeningBalance {
  id: string;
  siteId: string;
  contractorId: string;
  amount: number;
  asOfMonth: string; // YYYY-MM
  note: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface LabourEntry {
  id: string;
  siteId: string;
  siteName: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  contractorId: string;
  contractorName: string;
  duty: DutyType;
  skilledCount: number;
  helperCount: number;
  block: string;
  floor: string;
  workType: string;
  debitTo?: string; // 'HI', 'Client', or another agency/contractor name
  tiffinCount: number;
  paymentAmount: number;
  remark: string;
  entryLocked: boolean;
  editedByAdmin: boolean;
  createdBy: string;
  createdByEmail: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ManagerInvite {
  id: string;
  email: string;
  name: string;
  addedBy: string;
  createdAt?: unknown;
}

export type StaffRole = 'engineer' | 'manager';

export interface StaffAccount {
  uid: string;
  loginId: string;
  email: string;
  name: string;
  role: StaffRole;
  assignedSiteIds: string[];
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerDayRow {
  isoDate: string;
  displayDate: string;
  skilledDay: number;
  skilledNight: number;
  helperDay: number;
  helperNight: number;
  advance: number;
  remarks: string[];
}

export interface ContractorLedgerData {
  siteName: string;
  contractorName: string;
  monthKey: string;
  monthLabel: string;
  rows: LedgerDayRow[];
  totalDays: {
    skilledDay: number;
    skilledNight: number;
    helperDay: number;
    helperNight: number;
    advance: number;
  };
  rates: {
    skilledDay: number;
    skilledNight: number;
    helperDay: number;
    helperNight: number;
  };
  totalAmounts: {
    skilledDay: number;
    skilledNight: number;
    helperDay: number;
    helperNight: number;
  };
  openingBalance: number;
  monthBill: number;
  totalAdvance: number;
  totalBill: number;
  closingBalance: number;
}
