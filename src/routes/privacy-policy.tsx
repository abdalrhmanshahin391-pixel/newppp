import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { PRIVACY_EN } from "@/lib/legal-content";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({ meta: [
    { title: "Privacy Policy — Uzywa" },
    { name: "description", content: "How Uzywa collects, protects and uses account and study data." },
    { property: "og:title", content: "Privacy Policy — Uzywa" },
    { property: "og:description", content: "How Uzywa collects, protects and uses account and study data." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <LegalPage title="Privacy Policy" content={PRIVACY_EN} />,
});