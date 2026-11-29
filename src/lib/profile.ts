import { bffFetch, BffError } from "@/lib/bff-fetch";

export type MemberProfile = {
  id?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  phoneNumber?: string;
  avatar?: string | null;
  kycStatus?: string;
  isPhoneVerified?: boolean;
  bio?: string;
  location?: string;
  profile?: {
    firstName?: string;
    lastName?: string;
    avatar?: string | null;
    bio?: string;
    location?: string;
    isPhoneVerified?: boolean;
  };
};

const PROFILE_PATHS = ["/users/me", "/users/profile", "/auth/me"];

/** Compte courant ; les anciens serveurs n'exposent pas toutes les routes. */
export async function loadMemberProfile(): Promise<MemberProfile> {
  let last: unknown;
  for (const path of PROFILE_PATHS) {
    try {
      return await bffFetch<MemberProfile>(path);
    } catch (e) {
      last = e;
      if (!(e instanceof BffError) || (e.status !== 404 && e.status !== 403)) {
        throw e;
      }
    }
  }
  throw last;
}

export function isPhoneVerified(me: MemberProfile | null): boolean {
  return (me?.profile?.isPhoneVerified ?? me?.isPhoneVerified) === true;
}
