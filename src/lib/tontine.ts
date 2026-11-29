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
    canAssignOrder: isAdmin && recruiting,
    canSeeVotes:
      (isMember || isAdmin) && lower(tontine.orderStrategy) === "vote",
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

/** Membres qui doivent encore verser pour le tour (le bénéficiaire ne paie pas). */
export function pendingPayers(
  members: TontineMember[],
  contributions: { payerUserId?: string; status?: string }[],
  beneficiaryUserId?: string,
): string[] {
  const paid = new Set(
    contributions
      .filter((c) => lower(c.status) === "paid")
      .map((c) => c.payerUserId),
  );
  return members
    .filter((m) => ["accepted", "active"].includes(lower(m.status)))
    .map(memberUserId)
    .filter((id) => id && id !== beneficiaryUserId && !paid.has(id));
}

/** Échange un élément avec son voisin ; sans effet au bord de la liste. */
export function moveItem<T>(list: T[], index: number, step: -1 | 1): T[] {
  const other = index + step;
  if (index < 0 || other < 0 || index >= list.length || other >= list.length) {
    return list;
  }
  const next = [...list];
  [next[index], next[other]] = [next[other]!, next[index]!];
  return next;
}

export type DisburseInput = {
  method: "cash" | "mobile_money";
  handlerName: string;
  provider: string;
  phone: string;
  reason: string;
};

/** Corps de la demande de décaissement, ou `null` tant qu'il manque un champ. */
export function disburseBody(input: DisburseInput) {
  const reason = input.reason.trim() || undefined;
  if (input.method === "cash") {
    const handlerName = input.handlerName.trim();
    return handlerName
      ? { method: input.method, destination: { handlerName }, reason }
      : null;
  }
  return input.provider && /^\+\d{8,15}$/.test(input.phone)
    ? {
        method: input.method,
        destination: { provider: input.provider, phone: input.phone },
        reason,
      }
    : null;
}
