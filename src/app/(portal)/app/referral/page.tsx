"use client";

import Link from "next/link";
import { ViralGrowthCard } from "@/components/viral-growth-card";
import { useI18n } from "@/lib/i18n/context";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { useBff } from "@/lib/use-bff";
import { Panel } from "@/lib/ui";

export default function ReferralPage() {
  const { t } = useI18n();
  const engagement = useBff("/engagement/me");
  return (
    <div className="space-y-6">
      <TopAppBar
        title={t("m.profile_menu_referral_title")}
        back="/app/profile"
      />
      <Panel>
        <ViralGrowthCard engagement={engagement.data as never} />
      </Panel>
    </div>
  );
}
