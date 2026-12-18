import { render } from "@react-email/components";
import { describe, expect, it } from "vitest";
import { EMAIL_PLAIN_TEXT } from "@/emails/components/email-layout";
import { TwoFactorChangedEmail, twoFactorChangedSubject } from "@/emails/two-factor-changed";

// The security notice of the two-factor authentication (DECISIONS.md
// 2026-12-18): switched on, switched off by the holder, removed by the team.

const props = {
  firstName: "Alice",
  contactEmail: "contact@leenkey.test",
  siteUrl: "https://leenkey.test",
} as const;

describe("email of a change of the two-factor authentication", () => {
  it("says what changed, in the subject and in the text", async () => {
    expect(twoFactorChangedSubject("enabled")).toContain("activée");
    expect(twoFactorChangedSubject("disabled")).toContain("désactivée");
    expect(twoFactorChangedSubject("removed")).toContain("retirée");
    const enabled = await render(
      TwoFactorChangedEmail({ ...props, change: "enabled" }),
      EMAIL_PLAIN_TEXT,
    );
    expect(enabled).toContain("Bonjour Alice");
    expect(enabled).toContain("un code de votre application d'authentification");
    const removed = await render(
      TwoFactorChangedEmail({ ...props, change: "removed" }),
      EMAIL_PLAIN_TEXT,
    );
    expect(removed).toContain("l'équipe Leenkey a retiré la double authentification");
  });

  it("tells what to do when the holder did not ask for it, and leads to the account", async () => {
    for (const change of ["enabled", "disabled", "removed"] as const) {
      const html = await render(TwoFactorChangedEmail({ ...props, change }));
      expect(html).toContain("Changez votre mot de passe sans attendre");
      expect(html).toContain("mailto:contact@leenkey.test");
      expect(html).toContain("https://leenkey.test/compte");
      // A security notice does not depend on the email preferences.
      expect(html).not.toContain("Gérer mes notifications");
    }
  });
});
