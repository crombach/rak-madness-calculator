import { ReactNode, memo, useMemo, useRef, useState } from "react";
import { useShowGameStatus } from "../../context/GameStatusContext";
import { useShowPlayerAnalysis } from "../../context/PlayerAnalysisContext";
import { isMyPlayer, useSetting } from "../../context/SettingsContext";
import { GameStatus } from "../../types/ESPN";
import { WeekGame } from "../../types/WeekGame";
import getClasses from "../../utils/getClasses";
import mondayNightPoints from "../../utils/mondayNightPoints";
import plural, { verbFor } from "../../utils/plural";
import { Tiebreaker } from "../../types/RakMadnessScores";
import { KnockoutGame } from "../../utils/scoring/knockoutTypes";
import Button from "../button/Button";
import CountBadge from "../countBadge/CountBadge";
import GameId from "../gameId/GameId";
import { MUST_WIN_WORD } from "../mustWinBadge/MustWinBadge";
import useMyMustWinLabels from "../../hooks/useMyMustWinLabels";
import GameMark, {
  PlayerCountMark,
  gameMarkLabel,
} from "../gameStatus/GameMark";
import PickBadge from "../pickBadge/PickBadge";
import useGridColumns from "./useGridColumns";
import "./Knockouts.scss";

const KNOCKED_OUT = "knocked out on";

/** Each tier as the Scoreboard heads its column. */
const TIEBREAKER_NAMES: Record<Tiebreaker, string> = {
  mnfPoints: "MNF Points",
  college: "College Score",
  proAgainstTheSpread: "Pro Score ATS",
};

/** How many rows of names a folded side shows. */
const FOLDED_ROWS = 3;

/** The columns `.knockouts__players` lays out at the narrowest supported width. */
const BASE_COLUMNS = 2;

/**
 * A side's players, the reader first so a fold never hides them. Each is filled
 * with the tables' name-cell hue for whether they can still win. Only an open
 * game's names open Player Analysis.
 */
function Side({
  heading,
  sideName,
  players: ranked,
  isFinal,
  knockedOut,
}: {
  heading: ReactNode;
  /** The pick or tier the side is under, as its fold toggle names it. */
  sideName: string;
  players: Array<string>;
  isFinal: boolean;
  knockedOut: ReadonlySet<string>;
}) {
  const showPlayerAnalysis = useShowPlayerAnalysis();
  const playerName = useSetting("playerName");
  const [isExpanded, setIsExpanded] = useState(false);
  const players = useMemo(() => {
    const mine = new Set(
      ranked.filter((player) => isMyPlayer(player, playerName)),
    );
    return [...mine, ...ranked.filter((player) => !mine.has(player))];
  }, [ranked, playerName]);
  const grid = useRef<HTMLUListElement>(null);
  const limit = FOLDED_ROWS * useGridColumns(grid, BASE_COLUMNS);
  const folded = players.length - limit;
  const shown = isExpanded ? players : players.slice(0, limit);

  return (
    <div className="knockouts__side">
      <h4 className="knockouts__must-win">
        <CountBadge>{ranked.length}</CountBadge> {heading}
      </h4>
      <ul ref={grid} className="knockouts__players">
        {shown.map((name) => {
          const className = getClasses("knockouts__player", {
            "--mine": isMyPlayer(name, playerName),
            "--knocked-out": knockedOut.has(name),
          });
          const label = <span className="knockouts__player-name">{name}</span>;
          return (
            <li key={name}>
              {isFinal ? (
                <div className={className}>{label}</div>
              ) : (
                <button
                  type="button"
                  className={className}
                  onClick={() => showPlayerAnalysis(name)}
                >
                  {label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {folded > 0 && (
        <Button
          className="knockouts__more"
          variant="soft"
          size="sm"
          ariaExpanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? "Show Fewer" : "Show More"}
          <span className="knockouts__sr-only">, {sideName}</span>
        </Button>
      )}
    </div>
  );
}

/**
 * One knockout game as a card: its band, then a side per team, tier or MNF Points
 * range.
 */
function KnockoutCard({
  game,
  weekGame,
  status,
  knockedOut,
}: {
  game: KnockoutGame;
  weekGame?: WeekGame;
  /** The freshest status known, which for a polled game is not the scoring pass's. */
  status?: GameStatus;
  knockedOut: ReadonlySet<string>;
}) {
  const showGameStatus = useShowGameStatus();
  const isMyMustWin = useMyMustWinLabels().has(game.label);
  const tiers = game.tiebreakers ?? [];
  const ranges = game.mondayNight ?? [];
  // A player can need a side of the Points game and a range of its total both.
  const count = new Set(
    [...game.sides, ...tiers, ...ranges].flatMap((side) => side.players),
  ).size;
  const players = plural(count, "player");
  const gameName = `${game.label} ${game.name}`;
  const markLabel = weekGame && gameMarkLabel(weekGame, status);

  return (
    <li className="knockouts__group">
      <h3 className="knockouts__title">
        {/* The whole band opens Game Status, as the picks table's own column
            heading does. The count and the mark sit at its end, where Games
            has the mark. */}
        <button
          type="button"
          className="knockouts__game"
          aria-label={[
            `Game Status for ${gameName}`,
            isMyMustWin ? MUST_WIN_WORD : undefined,
            players,
            markLabel,
          ]
            .filter((part) => part != null)
            .join(", ")}
          onClick={() => showGameStatus(game.label)}
        >
          <GameId label={game.label} className="knockouts__game-label" />{" "}
          <span className="knockouts__game-matchup">{game.name}</span>
          <span className="knockouts__marks">
            <PlayerCountMark count={count} />
            {weekGame && <GameMark game={weekGame} status={status} />}
          </span>
        </button>
      </h3>
      <div className="knockouts__sides">
        {game.sides.map((side) => (
          <Side
            key={side.team}
            heading={
              <>
                {game.isFinal ? KNOCKED_OUT : MUST_WIN_WORD}{" "}
                <PickBadge
                  pick={side.pick}
                  outcome={game.isFinal ? "missed" : undefined}
                />
              </>
            }
            sideName={side.pick}
            players={side.players}
            isFinal={game.isFinal}
            knockedOut={knockedOut}
          />
        ))}
        {tiers.map((tier) => (
          <Side
            key={tier.tiebreaker}
            heading={`${KNOCKED_OUT} ${TIEBREAKER_NAMES[tier.tiebreaker]}`}
            sideName={TIEBREAKER_NAMES[tier.tiebreaker]}
            players={tier.players}
            isFinal
            knockedOut={knockedOut}
          />
        ))}
      </div>
      {ranges.length > 0 && (
        <div className="knockouts__ranges">
          {ranges.map((range) => {
            const points = mondayNightPoints(range.points);
            return (
              <Side
                key={points}
                heading={
                  <>
                    {verbFor(range.players.length, "need")}{" "}
                    <span className="knockouts__mnf-points">{points}</span>
                  </>
                }
                sideName={points}
                players={range.players}
                isFinal={false}
                knockedOut={knockedOut}
              />
            );
          })}
        </div>
      )}
    </li>
  );
}

// A poll toggles the page's busy bar twice, with no card's props changed.
export default memo(KnockoutCard);
