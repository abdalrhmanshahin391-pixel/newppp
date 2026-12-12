import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/study/RequireAuth";
import { PathWordsPage } from "@/components/rita-lessons/words-page/PathWordsPage";

// The words of a path «كلمات» stop (vocabulary with voice), on a page of its own.
export const Route = createFileRoute("/path-words/$itemId")({
  head: () => ({
    meta: [{ title: "كلمات — Uzywa" }, { name: "robots", content: "noindex" }],
  }),
  component: WordsRoute,
});

function WordsRoute() {
  const { itemId } = Route.useParams();
  return (
    <RequireAuth what="these words">
      <PathWordsPage itemId={itemId} />
    </RequireAuth>
  );
}
