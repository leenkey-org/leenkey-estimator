import { SiteMenu } from "@/components/shared/site-menu";
import { currentPath, getProfile } from "@/core/auth/session";
import { frNav } from "@/lib/i18n/sections/nav";
import { frSiteMenu } from "@/lib/i18n/sections/site/menu";
import { accountMenu, MENU_LINKS, ROUTES, sellCta, signInLink } from "../config";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { nav: frNav, site: { menu: frSiteMenu } } as const;

const t = fr.site.menu;

/**
 * Mobile header of the public pages (G1, docs/DESIGN.md 11), built from the
 * session: « Vendre mon bien » as in the TopNav, then the spaces of the
 * account once signed in, as in the account menu (« Mon espace vendeur »,
 * « Mon espace acquéreur », the « Back office » of an admin first),
 * « Mon compte » (the login page, back to this page) otherwise.
 */
export async function SiteMobileHeader({ tone = "light" }: { tone?: "light" | "night" } = {}) {
  const [profile, path] = await Promise.all([getProfile(), currentPath()]);
  const menu = profile ? accountMenu(profile) : null;
  const account = menu
    ? { href: menu.homeHref, label: menu.homeLabel }
    : { href: signInLink(path).href, label: t.signIn };
  return (
    <SiteMenu
      homeHref={ROUTES.home}
      label={fr.nav.label}
      links={MENU_LINKS}
      cta={sellCta()}
      account={account}
      spaces={menu?.spaces}
      texts={{ open: t.open, close: t.close }}
      tone={tone}
    />
  );
}
