import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth/AuthPage";

export const Route = createFileRoute("/start")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Welcome to Uzywa" },
      {
        name: "description",
        content: "Create your Uzywa account or sign in to talk with Uzywa and study your way.",
      },
      { property: "og:title", content: "Welcome to Uzywa" },
      {
        property: "og:description",
        content: "Talk with Uzywa, learn from your own material, improve every day.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next:
      typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//")
        ? s.next
        : undefined,
  }),
  component: StartPage,
});

function StartPage() {
  const { next } = Route.useSearch();
  return <AuthPage mode="welcome" next={next || undefined} />;
}
