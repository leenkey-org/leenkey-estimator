import { redirect } from "next/navigation";
import { ROUTES } from "@/leenkey/navigation/spaces";

// « Dossier » (L1-14) is part of « Mon espace vendeur » now (avenant n° 2,
// DECISIONS.md 2026-12-08): the address stays for the links already sent.
export default function SellerFilePage() {
  redirect(ROUTES.seller);
}
