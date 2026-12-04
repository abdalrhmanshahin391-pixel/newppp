import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listEmithPacks } from "@/lib/emith-packs.functions";
import { mainPack, topUpHref, type EmithPack } from "@/lib/emith-packs";

/**
 * The Emith top-up on sale (emith_packs), for the top-up buttons. Nothing until it is read, and
 * nothing when none is on sale (before 20261204100000_emith_topups_board_requests.sql, say): the
 * buttons then stay hidden.
 */
export function useEmithPack(): { pack: EmithPack | null; href: string | null } {
  const fn = useServerFn(listEmithPacks);
  const { data } = useQuery({
    queryKey: ["emith-packs"],
    queryFn: () => fn(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const pack = mainPack(data);
  return { pack, href: pack ? topUpHref(pack) : null };
}
