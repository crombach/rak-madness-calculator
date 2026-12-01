import "./MustWinBadge.scss";

export const MUST_WIN_WORD = "must win";

/** Badge shown next to a PickBadge when the active user must win the pick to avoid a knockout */
export default function MustWinBadge() {
  return <span className="must-win-badge">{MUST_WIN_WORD}</span>;
}
