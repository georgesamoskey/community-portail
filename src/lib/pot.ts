/**
 * Droits sur une cagnotte : disposition de `ContributionDetailScreen` (app
 * Android), limitée à ce que le serveur autorise.
 */

type Pot = {
  status?: string;
  deadline?: string;
  totalCollected?: number | string;
  creator?: { id?: string };
  creatorId?: string;
  participants?: { userId?: string; role?: string; user?: { id?: string } }[];
};

const lower = (v?: string) => v?.toLowerCase() ?? "";

export function potPermissions(pot: Pot, userId: string, now = Date.now()) {
  const status = lower(pot.status);
  const mine = pot.participants?.find(
    (p) => (p.userId ?? p.user?.id) === userId,
  );
  const isCreator =
    !!userId && (pot.creator?.id === userId || pot.creatorId === userId);
  const role = lower(mine?.role);
  const isAdmin = isCreator || role === "admin";
  // Tant que le compte ou la liste ne sont pas connus, rien n'est bloqué.
  const membershipKnown = !!userId && pot.participants != null;
  const isMember = !membershipKnown || isCreator || !!mine;
  const expired = !!pot.deadline && new Date(pot.deadline).getTime() < now;
  const active = status === "active";

  const managesPayouts = isAdmin || role === "moderator";

  return {
    isCreator,
    isMember,
    canJoin: membershipKnown && !isMember && active && !expired,
    canDonate: active && !expired,
    canSocial: active || status === "draft",
    /** Valider une cotisation : créateur ou administrateur de la cagnotte. */
    canConfirm: isAdmin,
    // Refus, remboursements, modification et cycle de vie : créateur seul.
    canEdit: isCreator && (active || status === "draft"),
    canActivate: isCreator && status === "draft",
    canClose: isCreator && active,
    canArchive: isCreator && (active || status === "closed"),
    canReopen: isCreator && status === "closed",
    canDelete: isCreator,
    managesPayouts,
    /** Le serveur n'accepte une demande qu'après clôture. */
    canRequestPayout:
      managesPayouts && (status === "closed" || status === "archived"),
  };
}

/** Actions proposées sur un décaissement, selon son état et le demandeur. */
export function payoutActions(
  payout: { status?: string; method?: string; requestedById?: string },
  userId: string,
  isAdmin: boolean,
) {
  const status = lower(payout.status);
  const own = payout.requestedById === userId;
  const mobile = lower(payout.method) === "mobile_money";
  const decide = status === "requested" && isAdmin && !own;
  return {
    approve: decide,
    reject: decide,
    cancel: status === "requested" && own,
    ownPending: status === "requested" && own,
    execute: status === "approved" && isAdmin,
    markDone: status === "approved" && isAdmin && !mobile,
    confirmTransfer: status === "processing" && isAdmin && !mobile,
    sync: status === "processing" && isAdmin && mobile,
  };
}
