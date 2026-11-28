export type AccountStatus = 'PENDING' | 'ACTIVE' | 'FROZEN' | 'REJECTED';
export type Role = 'OWNER' | 'OFFICE_MANAGER' | 'FINANCE_MANAGER' | 'TRADER' | 'CRUSHER' | 'FARMER' | 'MILK_COLLECTOR' | 'INVESTOR';

export interface User {
  id: string;
  fullName: string;
  phone?: string;
  companyName?: string;
  role: Role;
  status: AccountStatus;
  rejectionReason?: string | null;
}

export interface LoginData { user: User; token: string; }
export interface RegisterData { userId: string; status: AccountStatus; message: string; }
export interface ResubmitData { status: AccountStatus; rejectionReason?: string; message: string; }
