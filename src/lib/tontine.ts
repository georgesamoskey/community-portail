/** Droits et libellés des tontines, repris de `TontinePermissions.kt`. */

export type TontineRules = {
  status?: string;
  orderStrategy?: string;
  creatorId?: string;
  seats?: number;
  chatRoomId?: string | null;
};

export type TontineMember = {
  userId?: string;
  role?: string;
  status?: string;
  user?: { id?: string };
};

export type OpenRound = { collectedAmount?: number | string } | null;

const lower = (v?: string) => v?.toLowerCase() ?? "";

export function memberUserId(m: TontineMember): string {
  return m.userId ?? m.user?.id ?? "";
}

export function tontinePermissions(
  tontine: TontineRules,
  members: TontineMember[],
  openRound: OpenRound,
  userId: string,
) {
  const status = lower(tontine.status);
  const seats = tontine.seats ?? 0;
  const count = (...states: string[]) =>
    members.filter((m) => states.includes(lower(m.status))).length;
  const mine = userId
    ? members.find((m) => memberUserId(m) === userId)
    : undefined;
  const isMember = !!mine;
  const isCreator = !!userId && tontine.creatorId === userId;
  const isAdmin = isCreator || lower(mine?.role) === "admin";
  const recruiting = status === "recruiting" || status === "draft";
  const acceptedCount = count("accepted", "active");
  const rosterComplete = seats > 0 && acceptedCount === seats;
  const active = status === "active";

  return {
    acceptedCount,
    rosterComplete,
    isCreator,
    isAdmin,
    isMember,
    isInvited: lower(mine?.status) === "invited",
    canPay: !!openRound && isMember && lower(mine?.status) !== "invited",
    canStart: isCreator && recruiting,
    canVote:
      isMember &&
      lower(tontine.orderStrategy) === "vote" &&
      recruiting &&
      rosterComplete,
    canDisburse:
      isAdmin && active && Number(openRound?.collectedAmount ?? 0) > 0,
    // Une invitation en attente occupe déjà une place.
    canInvite:
      isAdmin && recruiting && count("invited", "accepted", "active") < seats,
    canOpenChat:
      !!tontine.chatRoomId && isMember && lower(mine?.status) !== "invited",
    canManageRound: isAdmin && active && !!openRound,
    canLeave: isMember && !isCreator && recruiting,
    canCancel: isCreator && status !== "completed" && status !== "cancelled",
  };
}

export type TontinePermissionSet = ReturnType<typeof tontinePermissions>;

/** Alphabet des codes d'invitation (sans 0, 1, I, O). */
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;

export function normalizeJoinCode(raw: string): string {
  return [...raw.toUpperCase()]
    .filter((c) => CODE_CHARS.includes(c))
    .join("")
    .slice(0, CODE_LENGTH);
}

export const FREQUENCIES = ["weekly", "biweekly", "monthly", "quarterly"];

export function createTontineError(input: {
  title: string;
  amount: number;
  seats: number;
}): "tontine_title_required" | "declare_amount_invalid" | "tontine_seats_invalid" | null {
  if (!input.title.trim()) return "tontine_title_required";
  if (!(input.amount > 0)) return "declare_amount_invalid";
  if (!Number.isInteger(input.seats) || input.seats < 2 || input.seats > 50) {
    return "tontine_seats_invalid";
  }
  return null;
}
