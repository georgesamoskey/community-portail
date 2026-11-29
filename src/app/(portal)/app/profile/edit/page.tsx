"use client";

/** `EditProfileScreen` (app Android). */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/context";
import { bffApi } from "@/lib/bff";
import { useAction } from "@/lib/use-action";
import { useProfile } from "@/lib/use-profile";
import { captureMyPlace } from "@/lib/save-my-place";
import { copyToClipboard } from "@/lib/africa-share";
import { pushToast } from "@/components/native-ux";
import { MemberAvatar } from "@/components/member-avatar";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons, SectionHeader } from "@/components/mobile/material";
import { MButton, MField, buttonClass } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

/** Anciennes ancres de cet écran, devenues des écrans à part. */
const MOVED: Record<string, string> = {
  "#phone": "/app/profile/phone",
  "#kyc": "/app/profile/kyc",
  "#alerts": "/app/profile/alerts",
};

export default function EditProfilePage() {
  const { t } = useI18n();
  const router = useRouter();
  const { profile, loading, error, reload } = useProfile();
  const action = useAction();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const filled = useRef(false);

  useEffect(() => {
    const moved = MOVED[window.location.hash];
    if (moved) router.replace(moved);
  }, [router]);

  // Rempli une seule fois : un rechargement ne doit pas effacer la saisie.
  useEffect(() => {
    if (!profile || filled.current) return;
    filled.current = true;
    setFirstName(profile.firstName ?? profile.profile?.firstName ?? "");
    setLastName(profile.lastName ?? profile.profile?.lastName ?? "");
    setEmail(profile.email ?? "");
    setBio(profile.profile?.bio ?? profile.bio ?? "");
    setLocation(profile.profile?.location ?? profile.location ?? "");
  }, [profile]);

  const save = () =>
    void action.mutate(
      "/users/profile",
      {
        method: "PUT",
        body: JSON.stringify({
          firstName: firstName.trim() || undefined,
          lastName: lastName.trim() || undefined,
          email: email.trim() || undefined,
          profile: {
            bio: bio.trim() || undefined,
            location: location.trim() || undefined,
            country: country || undefined,
          },
        }),
      },
      { success: t("profile.updated"), onDone: () => void reload() },
    );

  const locate = () =>
    void action.run(
      async () => {
        const place = await captureMyPlace();
        if (!place?.city) throw new Error(t("m.parity_d_geo_denied"));
        setLocation(place.city);
        if (place.country) setCountry(place.country);
      },
      { success: t("m.parity_d_geo_ok") },
    );

  const uploadAvatar = (file: File) => {
    const form = new FormData();
    form.append("avatar", file);
    void action.run(
      async () => {
        const res = await fetch(bffApi("/users/profile/avatar"), {
          method: "POST",
          credentials: "include",
          body: form,
        });
        if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
      },
      { success: t("profile.avatarOk"), onDone: () => void reload() },
    );
  };

  const copyId = async (id: string) => {
    if (await copyToClipboard(id)) pushToast(t("m.profile_user_id_copied"), "ok");
  };

  const name = `${firstName} ${lastName}`.trim();
  const phone = profile?.phone ?? profile?.phoneNumber ?? "";

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={t("m.profile_edit_title")} back="/app/profile" />

      {loading ? <CardSkeletons /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {profile ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="flex flex-col items-center gap-2 pt-2">
            <MemberAvatar
              name={name || "?"}
              avatarUrl={profile.avatar ?? profile.profile?.avatar}
              size="lg"
              className="!h-24 !w-24 !text-2xl"
            />
            <label className={`${buttonClass("text")} cursor-pointer`}>
              {t("m.profile_edit_change_photo")}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={action.busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadAvatar(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          <SectionHeader title={t("m.profile_edit_section_personal")} />
          <MField label={t("m.profile_edit_first_name")}>
            <input className="m-input" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </MField>
          <MField label={t("m.profile_edit_last_name")}>
            <input className="m-input" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </MField>

          <SectionHeader title={t("m.profile_edit_section_contact")} />
          <MField label={t("m.profile_edit_email")} hint={t("m.profile_edit_email_optional")}>
            <input className="m-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </MField>
          <MField label={t("m.profile_edit_phone_label")} hint={t("m.profile_edit_phone_hint")}>
            <input className="m-input opacity-70" readOnly value={phone} />
          </MField>

          <SectionHeader title={t("m.profile_edit_section_about")} />
          <MField label={t("m.profile_edit_bio")}>
            <textarea className="m-input min-h-24" placeholder={t("m.profile_edit_bio_hint")} value={bio} onChange={(e) => setBio(e.target.value)} />
          </MField>
          <MField label={t("m.profile_edit_location")}>
            <input className="m-input" value={location} onChange={(e) => setLocation(e.target.value)} />
          </MField>
          <MButton variant="text" disabled={action.busy} onClick={locate}>
            {t("m.parity_d_use_my_location")}
          </MButton>

          {profile.id ? (
            <>
              <SectionHeader title={t("m.profile_edit_section_account_id")} />
              <div className="m-card flex items-center gap-2 py-2 pl-4 pr-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-sm text-ink">{profile.id}</span>
                  <span className="block text-xs text-ink-mute">{t("m.profile_user_id_hint")}</span>
                </span>
                <MButton variant="text" onClick={() => void copyId(profile.id!)}>
                  {t("m.invitation_action_copy")}
                </MButton>
              </div>
            </>
          ) : null}

          {action.error ? <Notice tone="error">{action.error}</Notice> : null}
          {action.success && action.success !== "OK" ? <Notice tone="ok">{action.success}</Notice> : null}
          <MButton type="submit" className="w-full" disabled={action.busy}>
            {t("m.profile_save_button")}
          </MButton>
        </form>
      ) : null}
    </div>
  );
}
