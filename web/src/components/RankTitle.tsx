import { FAN_PICK } from "../lib/community";

/** The top-bar title for an album or movie opened from a list: "No. 67 of 1000", or "Fan Pick" for a page
 * built from a listener's pick (community items aren't part of the ranked list). */
export function RankTitle({ item, total }: { item?: { rank?: number | null; community?: boolean }; total: number }) {
  if (item?.community) return <>{FAN_PICK}</>;
  return (
    <>
      No. {item?.rank} <span className="rank-of">of {total}</span>
    </>
  );
}
