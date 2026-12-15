import { BottomNavigationBar } from "@/components/layout/bottom-navigation-bar";
import { getCurrentSessionUser } from "@/lib/auth/session";

export async function AppBottomNavigation() {
  const sessionUser = await getCurrentSessionUser();
  const profileHref = sessionUser
    ? sessionUser.onboardingCompleted
      ? "/profil"
      : "/onboarding"
    : "/giris";

  return (
    <BottomNavigationBar
      isAuthenticated={Boolean(sessionUser)}
      profileHref={profileHref}
    />
  );
}
