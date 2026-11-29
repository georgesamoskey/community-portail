/** Droits sur les prêts ASCA, repris de `AscaFundCard.kt`. */

export type AscaLoan = {
  id?: string;
  status?: string;
  principal?: number;
  amountOwed?: number;
  penaltyAccrued?: number;
  borrowerUserId?: string;
  payoutId?: string | null;
};

const ACTIVE = ["requested", "approved", "disbursed", "repaying"];

export function isOpenLoan(loan: AscaLoan): boolean {
  return ACTIVE.includes(loan.status?.toLowerCase() ?? "");
}

export function loanActions(loan: AscaLoan, isAdmin: boolean, userId: string) {
  const status = loan.status?.toLowerCase() ?? "";
  const repayable = status === "disbursed" || status === "repaying";
  return {
    decide: isAdmin && status === "requested",
    // Un décaissement Mobile Money déjà lancé ne se relance pas.
    disburse: isAdmin && status === "approved" && !loan.payoutId,
    repay: repayable && (isAdmin || (!!userId && loan.borrowerUserId === userId)),
    markDefault: isAdmin && (repayable || status === "approved"),
  };
}
