import { redirect } from "next/navigation";
import { portalPathFromAppLink } from "@/lib/deep-links";

/** Point d'entrée des liens `web+akiba:` (voir `protocol_handlers`). */
export default async function OpenAppLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ uri?: string }>;
}) {
  const { uri } = await searchParams;
  redirect(portalPathFromAppLink(uri ?? ""));
}
