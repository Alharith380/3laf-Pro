export type AccountStatus = "PENDING" | "ACTIVE" | "FROZEN" | "REJECTED";

export type LoginUser = {
  id: string;
  fullName: string;
  role: string;
  status: AccountStatus;
  phone?: string;
  companyName?: string;
  rejectionReason?: string | null;
};

export type LoginResponse = {
  user: LoginUser;
  token: string;
};

export type RegisterResponse = {
  userId: string;
  status: "PENDING";
  message: string;
};

/** GET /auth/me — the current user including moderation metadata. */
export type MeResponse = LoginUser & { status: AccountStatus };

/** POST /auth/resubmit — identity data only; never password or role. */
export type ResubmitResponse = {
  status: "PENDING";
  rejectionReason: string | null;
  message: string;
};
