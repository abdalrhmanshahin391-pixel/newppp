import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { NotebookPage } from "@/components/books/NotebookPage";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/books_/notebook")({
  head: () => ({
    meta: [{ title: "Notebook — Uzyra" }, { name: "robots", content: "noindex" }],
  }),
  component: NotebookRoute,
});

/** «دفتري»: the reader's highlights and notes in every book (signed-in readers only). */
function NotebookRoute() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/login" });
  }, [loading, navigate, user]);
  return <NotebookPage enabled={Boolean(user)} />;
}
