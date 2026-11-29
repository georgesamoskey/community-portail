"use client";

import { useEffect, useState } from "react";
import { isValidPhone, splitPhone } from "@/lib/cotisation-form";
import {
  marketDial,
  providerOptionKey,
  providersPath,
  type MmProvider,
} from "@/lib/mm-market";
import { normalizeList } from "@/lib/portal-api";
import { useBff } from "@/lib/use-bff";

/** Opérateurs du pays et numéro payeur, prérempli depuis le profil. */
export function useMmForm(country: string) {
  const me = useBff<{ id?: string; phone?: string; phoneNumber?: string }>(
    "/users/me",
  );
  const providersRes = useBff<unknown>(
    country ? providersPath(country, "collection") : null,
  );
  const providers = normalizeList<MmProvider>(providersRes.data, [
    "items",
    "providers",
    "data",
  ]);
  const [providerKey, setProviderKey] = useState("");
  const [dialState, setDial] = useState("");
  const [local, setLocal] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const dial =
    dialState || (country ? `+${marketDial(country).replace("+", "")}` : "+");
  const profilePhone = me.data?.phone ?? me.data?.phoneNumber ?? "";

  useEffect(() => {
    if (!profilePhone || local) return;
    const next = splitPhone(profilePhone, dial);
    setDial(next.dial);
    setLocal(next.local);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profilePhone]);

  return {
    me,
    providers,
    providersRes,
    provider:
      providers.find((p) => providerOptionKey(p) === providerKey) ??
      providers[0],
    setProviderKey,
    dial,
    local,
    phone: `${dial}${local}`,
    phoneValid: isValidPhone(dial, local),
    phoneError,
    setPhoneError,
    setPhone: (next: { dial: string; local: string }) => {
      setDial(next.dial);
      setLocal(next.local);
      setPhoneError(null);
    },
  };
}
