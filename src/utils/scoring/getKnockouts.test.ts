import { League } from "../../types/League";
import { PickResult, PlayerScore } from "../../types/RakMadnessScores";
import { PlayerAnalysis } from "../../types/PlayerAnalysis";
import getPlayerAnalysis, { MAX_SEARCHED_GAMES } from "./getPlayerAnalysis";
import getKnockouts, { KnockoutGames } from "./getKnockouts";
import parsePick from "./parsePick";
import { finalGame, liveGame, upcomingGame } from "./leagueResultFixtures";
import applyKnockouts from "./applyKnockouts";
import comparePlayerScores from "./comparePlayerScores";
import { pick, player, week } from "./scoringTestFixtures";

/** A finished week, knocked out as the scoring pass would. */
function settled(players: Array<PlayerScore>, tiebreaker: number) {
  return week(
    applyKnockouts([...players].sort(comparePlayerScores), tiebreaker),
    tiebreaker,
  );
}

describe("getKnockouts", () => {
  it("groups the players who need the same side of a game", () => {
    // KC ties all three, and a tie is a win for each. DEN puts Carol two clear.
    const scores = week([
      player({ name: "Carol", total: 5, pro: [pick("DEN")] }),
      player({ name: "Alice", total: 4, pro: [pick("KC")] }),
      player({ name: "Bob", total: 4, pro: [pick("KC")] }),
    ]);
    scores.games = [{ label: "P1", league: League.PRO, name: "KC at DEN" }];

    expect(getKnockouts(scores)).toEqual({
      games: [
        {
          label: "P1",
          name: "KC at DEN",
          isFinal: false,
          sides: [{ team: "KC", pick: "KC", players: ["Alice", "Bob"] }],
        },
      ],
    });
  });

  it("names both sides of a game each side needs", () => {
    const scores = week([
      player({ name: "Alice", total: 5, pro: [pick("KC -3")] }),
      player({ name: "Bob", total: 5, pro: [pick("DEN 3")] }),
    ]);

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P1",
        name: "P1",
        isFinal: false,
        sides: [
          { team: "KC", pick: "KC -3", players: ["Alice"] },
          { team: "DEN", pick: "DEN +3", players: ["Bob"] },
        ],
      },
    ]);
  });

  it("puts the away side first, as the game is named, even where home holds more", () => {
    const scores = week([
      player({ name: "Alice", total: 5, pro: [pick("KC -3")] }),
      player({ name: "Bob", total: 5, pro: [pick("DEN 3")] }),
      player({ name: "Carol", total: 5, pro: [pick("DEN 3")] }),
    ]);
    scores.games = [
      {
        label: "P1",
        league: League.PRO,
        name: "KC at DEN",
        result: upcomingGame({ home: "DEN", away: "KC" }),
      },
    ];

    expect(getKnockouts(scores).games[0].sides).toEqual([
      { team: "KC", pick: "KC -3", players: ["Alice"] },
      { team: "DEN", pick: "DEN +3", players: ["Bob", "Carol"] },
    ]);
  });

  it("leaves out knocked out, clinched, and repeated-name players", () => {
    // Alice holds the week on DEN too, level with Bob. Dan would need DEN if the
    // knockouts had left him in, and so would either Rip.
    const scores = week([
      player({ name: "Alice", total: 5, pro: [pick("KC")] }),
      player({ name: "Rip", total: 5, pro: [pick("DEN")] }),
      player({ name: "Rip", total: 5, pro: [pick("DEN")] }),
      player({ name: "Bob", total: 4, pro: [pick("DEN")] }),
      player({
        name: "Dan",
        total: 4,
        pro: [pick("DEN")],
        isKnockedOut: true,
      }),
    ]);

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P1",
        name: "P1",
        isFinal: false,
        sides: [{ team: "DEN", pick: "DEN", players: ["Bob"] }],
      },
    ]);
  });

  it("names who each game of a decided week knocked out", () => {
    const scores = week(
      [
        player({ name: "Alice", total: 5, pro: [pick("KC -3", "yes")] }),
        player({
          name: "Bob",
          total: 4,
          pro: [pick("DEN +3", "no")],
          isKnockedOut: true,
        }),
      ],
      41,
    );

    expect(getKnockouts(scores)).toEqual({
      games: [
        {
          label: "P1",
          name: "P1",
          isFinal: true,
          sides: [{ team: "DEN", pick: "DEN +3", players: ["Bob"] }],
        },
      ],
    });
  });

  it("shows a final side's pick as an open side's, with its spread signed", () => {
    const scores = week(
      [
        player({ name: "Alice", total: 5, pro: [pick("KC -3", "yes")] }),
        player({
          name: "Bob",
          total: 4,
          pro: [pick("DEN 3", "no")],
          isKnockedOut: true,
        }),
      ],
      41,
    );

    expect(getKnockouts(scores).games[0].sides).toEqual([
      { team: "DEN", pick: "DEN +3", players: ["Bob"] },
    ]);
  });

  it("names who a won week's final games knocked out, and no open game", () => {
    // KC left Bob unable to pass Alice, which won her the week with P2 to come.
    const scores = week([
      player({
        name: "Alice",
        total: 5,
        pro: [pick("KC", "yes"), pick("SF")],
      }),
      player({
        name: "Bob",
        total: 3,
        pro: [pick("DEN", "no"), pick("LAR")],
        isKnockedOut: true,
      }),
    ]);

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P1",
        name: "P1",
        isFinal: true,
        sides: [{ team: "DEN", pick: "DEN", players: ["Bob"] }],
      },
    ]);
  });

  it("answers nothing for a week the knockouts leave to one player", () => {
    const scores = week([
      player({ name: "Alice", total: 5, pro: [pick("KC -3"), pick("SF")] }),
      player({
        name: "Bob",
        total: 1,
        pro: [pick("DEN +3"), pick("LAR")],
        isKnockedOut: true,
      }),
    ]);

    expect(getKnockouts(scores)).toEqual({ games: [] });
  });

  it("puts a spread written with and without a space on one side", () => {
    const scores = week([
      player({ name: "Carol", total: 6, pro: [pick("MIA +7")] }),
      player({ name: "Alice", total: 5, pro: [pick("BUF -7")] }),
      player({ name: "Bob", total: 5, pro: [pick("BUF-7")] }),
    ]);

    expect(getKnockouts(scores).games[0].sides).toEqual([
      { team: "BUF", pick: "BUF -7", players: ["Alice", "Bob"] },
      { team: "MIA", pick: "MIA +7", players: ["Carol"] },
    ]);
  });

  it("leaves out the open games nobody must win", () => {
    // P2 is picked one way by all, and P3 is Carol's alone to lose.
    const scores = week([
      player({
        name: "Carol",
        total: 6,
        pro: [pick("DEN +3"), pick("SF -1"), pick("NYJ +2")],
      }),
      player({
        name: "Alice",
        total: 5,
        pro: [pick("KC -3"), pick("SF -1"), pick("NYJ +2")],
      }),
    ]);

    expect(getKnockouts(scores).games.map((game) => game.label)).toEqual([
      "P1",
    ]);
  });

  it("keeps the games in column order, even where a later one knocks out more", () => {
    const scores = week([
      player({
        name: "Carol",
        total: 5,
        college: [pick("OSU")],
        pro: [pick("DEN"), pick("SF")],
      }),
      player({
        name: "Dan",
        total: 5,
        college: [pick("OSU")],
        pro: [pick("DEN"), pick("LAR")],
      }),
      player({
        name: "Alice",
        total: 4,
        college: [pick("OSU")],
        pro: [pick("KC"), pick("SF")],
      }),
      player({
        name: "Bob",
        total: 4,
        college: [pick("OSU")],
        pro: [pick("KC"), pick("SF")],
      }),
    ]);

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P1",
        name: "P1",
        isFinal: false,
        sides: [{ team: "KC", pick: "KC", players: ["Alice", "Bob"] }],
      },
      {
        label: "P2",
        name: "P2",
        isFinal: false,
        sides: [
          { team: "SF", pick: "SF", players: ["Carol", "Alice", "Bob"] },
          { team: "LAR", pick: "LAR", players: ["Dan"] },
        ],
      },
    ]);
  });

  it("names who a final game knocked out", () => {
    // Before P1 all three stood on 4. KC put Alice and Carol on 5, and Bob, level
    // with Alice on every game left, can no longer pass her.
    const scores = week([
      player({
        name: "Alice",
        total: 5,
        pro: [pick("KC", "yes"), pick("SF"), pick("MIA")],
      }),
      player({
        name: "Carol",
        total: 5,
        pro: [pick("KC", "yes"), pick("LAR"), pick("NYJ")],
      }),
      player({
        name: "Bob",
        total: 4,
        pro: [pick("DEN", "no"), pick("SF"), pick("MIA")],
        isKnockedOut: true,
      }),
    ]);

    expect(getKnockouts(scores).games[0]).toEqual({
      label: "P1",
      name: "P1",
      isFinal: true,
      sides: [{ team: "DEN", pick: "DEN", players: ["Bob"] }],
    });
  });

  it("lists the players who need MNF Points under the Points game, by range", () => {
    // P2 is the sheet's last column and so the Points game. Everyone picked alike,
    // so only the MNF Points split them.
    const players = (name: string, tiebreakerPick: number) =>
      player({
        name,
        total: 5,
        pro: [pick("KC"), pick("SF")],
        tiebreakerPick,
      });
    const scores = week([
      players("Alice", 40),
      players("Bob", 49),
      players("Carol", 49),
    ]);

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P2",
        name: "P2",
        isFinal: false,
        sides: [],
        mondayNight: [
          { points: { kind: "range", max: 44 }, players: ["Alice"] },
          { points: { kind: "range", min: 45 }, players: ["Bob", "Carol"] },
        ],
      },
    ]);
  });

  it("sorts the MNF Points ranges lowest first, whatever the ranking order", () => {
    const players = (name: string, tiebreakerPick: number) =>
      player({ name, total: 5, pro: [pick("KC")], tiebreakerPick });
    const scores = week([
      players("Carol", 60),
      players("Bob", 49),
      players("Alice", 40),
    ]);

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", max: 44 }, players: ["Alice"] },
      { points: { kind: "range", min: 45, max: 54 }, players: ["Bob"] },
      { points: { kind: "range", min: 55 }, players: ["Carol"] },
    ]);
  });

  it("keeps the MNF Points range the live Points total has already reached", () => {
    // Alice needs at least 43 and Bob at most 42. 46 points read so far are past
    // the top of Bob's range and cannot come back down, so only Alice is named.
    const players = (name: string, tiebreakerPick: number) =>
      player({ name, total: 5, pro: [pick("KC")], tiebreakerPick });
    const scores = week([players("Alice", 45), players("Bob", 40)]);
    scores.games = [pointsGame(24, 22)];

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", min: 43 }, players: ["Alice"] },
    ]);
  });

  it("names every MNF Points range while the live Points total reaches none", () => {
    // Alice needs at least 43 and Bob at most 42, and 20 points read so far rule
    // out neither of them.
    const players = (name: string, tiebreakerPick: number) =>
      player({ name, total: 5, pro: [pick("KC")], tiebreakerPick });
    const scores = week([players("Alice", 45), players("Bob", 40)]);
    scores.games = [pointsGame(10, 10)];

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", max: 42 }, players: ["Bob"] },
      { points: { kind: "range", min: 43 }, players: ["Alice"] },
    ]);
  });

  it("keeps a MNF Points range whose top the live Points total reaches exactly", () => {
    // 42 points read so far sit on the top of Bob's range, not above it, so both
    // ranges can still land.
    const players = (name: string, tiebreakerPick: number) =>
      player({ name, total: 5, pro: [pick("KC")], tiebreakerPick });
    const scores = week([players("Alice", 45), players("Bob", 40)]);
    scores.games = [pointsGame(42, 0)];

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", max: 42 }, players: ["Bob"] },
      { points: { kind: "range", min: 43 }, players: ["Alice"] },
    ]);
  });

  it("names every MNF Points range before the Points game has a result", () => {
    // With no points read at all, nothing is ruled out.
    const players = (name: string, tiebreakerPick: number) =>
      player({ name, total: 5, pro: [pick("KC")], tiebreakerPick });
    const scores = week([players("Alice", 45), players("Bob", 40)]);
    scores.games = [unplayedPointsGame()];

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", max: 42 }, players: ["Bob"] },
      { points: { kind: "range", min: 43 }, players: ["Alice"] },
    ]);
  });

  it("drops the MNF Points ranges the live Points total has passed the top of", () => {
    // Carol needs at least 55, Bob the 45 to 54 band, Alice at most 44. 56 points
    // read so far are out of Bob's and Alice's reach, so only Carol is named.
    const players = (name: string, tiebreakerPick: number) =>
      player({ name, total: 5, pro: [pick("KC")], tiebreakerPick });
    const scores = week([
      players("Carol", 60),
      players("Bob", 49),
      players("Alice", 40),
    ]);
    scores.games = [pointsGame(30, 26)];

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", min: 55 }, players: ["Carol"] },
    ]);
  });

  it("keeps a MNF Points range still within reach of the live Points total", () => {
    // Dan needs at least 52, which 47 points read so far leaves open, so it shares
    // the row with Carol's already reached 45 and Bob's still live at most 51. Only
    // Alice's at most 44 is out of reach.
    const players = (name: string, tiebreakerPick: number, side: string) =>
      player({ name, total: 5, pro: [pick(side)], tiebreakerPick });
    const scores = week([
      players("Alice", 40, "KC"),
      players("Bob", 45, "CIN"),
      players("Carol", 49, "KC"),
      players("Dan", 58, "CIN"),
    ]);
    scores.games = [pointsGame(24, 23)];

    expect(getKnockouts(scores).games[0].mondayNight).toEqual([
      { points: { kind: "range", max: 51 }, players: ["Bob"] },
      { points: { kind: "range", min: 45 }, players: ["Carol"] },
      { points: { kind: "range", min: 52 }, players: ["Dan"] },
    ]);
  });

  it("names no MNF Points range once the Points game is final, nor on another game", () => {
    // P2, the Points game, is in with no total read yet, so the ranges still stand,
    // but P1 is the only open game left.
    const players = (name: string, tiebreakerPick: number) =>
      player({
        name,
        total: 5,
        pro: [pick("KC"), pick("SF", "yes")],
        tiebreakerPick,
      });
    const scores = week([players("Alice", 40), players("Bob", 49)]);

    expect(getKnockouts(scores).games).toEqual([]);
  });

  it("names no MNF Points range in a won week", () => {
    const scores = week([
      player({
        name: "Alice",
        total: 5,
        pro: [pick("KC")],
        tiebreakerPick: 40,
      }),
      player({
        name: "Bob",
        total: 5,
        pro: [pick("KC")],
        tiebreakerPick: 49,
        isKnockedOut: true,
      }),
    ]);

    expect(getKnockouts(scores).games).toEqual([]);
  });

  it("puts everyone the MNF Points knocked out under one tier side, whatever their pick did", () => {
    // 2016 week 1, P14 DEN at KC, 41 points. All three end level on total, so the
    // MNF Points settle it whether the pick scored or not.
    const scores = settled(
      [
        player({
          name: "Rival",
          total: 5,
          pro: [pick("KC", "yes")],
          tiebreakerPick: 41,
          distance: 0,
        }),
        player({
          name: "Will Ferguson",
          total: 5,
          pro: [pick("KC", "yes")],
          tiebreakerPick: 43,
          distance: 2,
        }),
        player({
          name: "RunningBach",
          total: 5,
          pro: [pick("DEN", "no")],
          tiebreakerPick: 49,
          distance: 8,
        }),
      ],
      41,
    );

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P1",
        name: "P1",
        isFinal: true,
        sides: [],
        tiebreakers: [
          {
            tiebreaker: "mnfPoints",
            players: ["Will Ferguson", "RunningBach"],
          },
        ],
      },
    ]);
  });

  it("credits an MNF Points knockout to the tiebreaker game, wherever it kicks off", () => {
    // A Monday doubleheader. P2, the sheet's last column and so the Points game,
    // kicks off before P1. Both players picked alike, so only the Points split them.
    const scores = settled(
      [
        player({
          name: "Alice",
          total: 5,
          pro: [pick("KC", "yes"), pick("SF", "yes")],
          tiebreakerPick: 41,
          distance: 0,
        }),
        player({
          name: "Bob",
          total: 5,
          pro: [pick("KC", "yes"), pick("SF", "yes")],
          tiebreakerPick: 49,
          distance: 8,
        }),
      ],
      41,
    );
    const kickedOffAt = (game: ReturnType<typeof finalGame>, at: string) => ({
      ...game,
      date: new Date(at),
    });
    scores.games = [
      {
        label: "P1",
        league: League.PRO,
        name: "KC at DEN",
        result: kickedOffAt(
          finalGame({ home: "DEN", away: "KC", homeScore: 10, awayScore: 20 }),
          "2024-10-08T02:15:00Z",
        ),
      },
      {
        label: "P2",
        league: League.PRO,
        name: "SF at LAR",
        result: kickedOffAt(
          finalGame({ home: "LAR", away: "SF", homeScore: 20, awayScore: 21 }),
          "2024-10-07T23:15:00Z",
        ),
      },
    ];

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P2",
        name: "SF at LAR",
        isFinal: true,
        sides: [],
        tiebreakers: [{ tiebreaker: "mnfPoints", players: ["Bob"] }],
      },
    ]);
  });

  it("keeps a pick side for a player behind on total", () => {
    const scores = settled(
      [
        player({
          name: "Alice",
          total: 2,
          pro: [pick("KC", "yes")],
          tiebreakerPick: 40,
          distance: 1,
        }),
        player({
          name: "Bob",
          total: 1,
          pro: [pick("DEN", "no")],
          tiebreakerPick: 41,
          distance: 0,
        }),
      ],
      41,
    );

    expect(getKnockouts(scores).games).toEqual([
      expect.objectContaining({
        sides: [{ team: "DEN", pick: "DEN", players: ["Bob"] }],
      }),
    ]);
  });

  it("puts a player the College Score knocked out under its tier, not their pick", () => {
    // Level on total and MNF Points, Bob is a college game behind.
    const scores = settled(
      [
        player({
          name: "Alice",
          total: 1,
          collegeScore: 1,
          college: [pick("UGA", "yes")],
          pro: [pick("KC", "no")],
          tiebreakerPick: 40,
          distance: 1,
        }),
        player({
          name: "Bob",
          total: 1,
          college: [pick("BAMA", "no")],
          pro: [pick("DEN", "yes")],
          tiebreakerPick: 40,
          distance: 1,
        }),
      ],
      41,
    );

    expect(getKnockouts(scores).games[0]).toEqual(
      expect.objectContaining({
        sides: [],
        tiebreakers: [{ tiebreaker: "college", players: ["Bob"] }],
      }),
    );
  });

  it("puts a player the Pro Score ATS knocked out under its tier, whatever their pick did", () => {
    // Level on total, MNF Points, and college. Alice's DEN missed and Bob's KC
    // scored, but only Alice covered a spread, on SF.
    const scores = settled(
      [
        player({
          name: "Alice",
          total: 1,
          proAgainstTheSpread: 1,
          pro: [pick("DEN", "no"), pick("SF -3", "yes")],
          tiebreakerPick: 40,
          distance: 1,
        }),
        player({
          name: "Bob",
          total: 1,
          pro: [pick("KC", "yes"), pick("LAR +3", "no")],
          tiebreakerPick: 40,
          distance: 1,
        }),
      ],
      41,
    );

    expect(getKnockouts(scores).games).toEqual([
      expect.objectContaining({
        label: "P2",
        sides: [],
        tiebreakers: [{ tiebreaker: "proAgainstTheSpread", players: ["Bob"] }],
      }),
    ]);
  });

  it("credits a player two final games knocked out to the one that ended first", () => {
    // Bob needed both P1 and P2, which kicked off together. P2 ended first.
    const scores = bobNeedsBoth([pick("MIA"), pick("MIA"), pick("NYJ")]);
    scores.games = [
      bothGame("P1", "DEN", "KC", "2024-10-06T20:25:00Z"),
      bothGame("P2", "LAR", "SF", "2024-10-06T20:05:00Z"),
    ];

    expect(knockoutPicks(getKnockouts(scores), "Bob")).toEqual(["P2 LAR"]);
  });

  it("credits a game with a finish before one ESPN gave none for", () => {
    const scores = bobNeedsBoth([pick("MIA"), pick("MIA"), pick("NYJ")]);
    scores.games = [
      bothGame("P1", "DEN", "KC"),
      bothGame("P2", "LAR", "SF", "2024-10-06T20:25:00Z"),
    ];

    expect(knockoutPicks(getKnockouts(scores), "Bob")).toEqual(["P2 LAR"]);
  });

  it("credits a player two final games knocked out to the first in table order, where ESPN listed neither", () => {
    const scores = bobNeedsBoth([pick("MIA"), pick("MIA"), pick("NYJ")]);

    expect(knockoutPicks(getKnockouts(scores), "Bob")).toEqual(["P1 DEN"]);
  });

  it("keeps a knockout's game once a later game ends", () => {
    const live = bobNeedsBoth([pick("MIA"), pick("MIA"), pick("NYJ")]);
    live.games = [
      bothGame("P1", "DEN", "KC", "2024-10-06T20:25:00Z"),
      bothGame("P2", "LAR", "SF", "2024-10-06T20:05:00Z"),
    ];
    const ended = bobNeedsBoth([
      pick("MIA", "yes"),
      pick("MIA", "yes"),
      pick("NYJ", "no"),
    ]);
    ended.games = [
      ...live.games,
      bothGame("P3", "MIA", "NYJ", "2024-10-07T03:10:00Z"),
    ];

    expect(knockoutPicks(getKnockouts(live), "Bob")).toEqual(["P2 LAR"]);
    expect(knockoutPicks(getKnockouts(ended), "Bob")).toEqual(["P2 LAR"]);
  });

  it("credits a player two final games knocked out to the one that kicked off first, where neither has a finish", () => {
    // Bob, a point behind Alice, needed both P1 and P2. P2 kicked off first, and
    // once it was lost P1 could no longer knock him out.
    const scores = week([
      player({
        name: "Alice",
        total: 6,
        pro: [pick("KC", "yes"), pick("SF", "yes"), pick("MIA")],
      }),
      player({
        name: "Carol",
        total: 6,
        pro: [pick("KC", "yes"), pick("SF", "yes"), pick("NYJ")],
      }),
      player({
        name: "Bob",
        total: 3,
        pro: [pick("DEN", "no"), pick("LAR", "no"), pick("MIA")],
        isKnockedOut: true,
      }),
    ]);
    const kickedOffAt = (game: ReturnType<typeof finalGame>, at: string) => ({
      ...game,
      date: new Date(at),
    });
    scores.games = [
      {
        label: "P1",
        league: League.PRO,
        name: "KC at DEN",
        result: kickedOffAt(
          finalGame({ home: "DEN", away: "KC", homeScore: 10, awayScore: 20 }),
          "2024-10-06T20:25:00Z",
        ),
      },
      {
        label: "P2",
        league: League.PRO,
        name: "SF at LAR",
        result: kickedOffAt(
          finalGame({ home: "LAR", away: "SF", homeScore: 10, awayScore: 20 }),
          "2024-10-06T17:00:00Z",
        ),
      },
    ];

    expect(knockoutPicks(getKnockouts(scores), "Bob")).toEqual(["P2 LAR"]);
  });

  it("leaves out a game the search names only among the ways that tie on points", () => {
    // Alice's routes that need the total all hold P3, but P1 and P2 together win
    // her the week outright. So P3 is no must-win of hers, and Carol needs all three.
    const scores = week([
      player({
        name: "Bob",
        total: 1,
        proAgainstTheSpread: 3,
        pro: [pick("KC"), pick("KC"), pick("KC")],
        tiebreakerPick: 30,
      }),
      player({
        name: "Alice",
        total: 2,
        proAgainstTheSpread: 2,
        pro: [pick("DEN"), pick("DEN"), pick("DEN +3")],
        tiebreakerPick: 30,
      }),
      player({
        name: "Carol",
        total: 0,
        pro: [pick("KC"), pick("KC -3"), pick("DEN +3")],
        tiebreakerPick: 31,
      }),
    ]);
    const analysis = getPlayerAnalysis(scores, "Alice");
    expect(analysis?.kind === "paths" && analysis.outright).toBeTruthy();

    expect(getKnockouts(scores).games).toEqual([
      {
        label: "P1",
        name: "P1",
        isFinal: false,
        sides: [{ team: "KC", pick: "KC", players: ["Carol"] }],
      },
      {
        label: "P2",
        name: "P2",
        isFinal: false,
        sides: [{ team: "KC", pick: "KC -3", players: ["Carol"] }],
      },
      {
        label: "P3",
        name: "P3",
        isFinal: false,
        sides: [{ team: "DEN", pick: "DEN +3", players: ["Carol"] }],
        // Level with Bob on total even then, so the MNF Points split them.
        mondayNight: [
          { points: { kind: "range", min: 31 }, players: ["Carol"] },
        ],
      },
    ]);
  });
});

/** A fixed pseudo-random week, so a run can be compared with the one before. */
function generatedWeek(gameCount: number, seed: number) {
  let state = seed;
  const next = (bound: number) => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return (state >>> 16) % bound;
  };
  const players: Array<PlayerScore> = Array.from({ length: 6 }, (_, index) =>
    player({
      name: `Player ${index}`,
      total: next(3),
      tiebreakerPick: 30 + next(20),
      pro: Array.from({ length: gameCount }, (_unused, game) =>
        pick(next(2) === 0 ? `H${game} -3` : `A${game} +3`),
      ),
    }),
  );
  return week(players);
}

/** The labels and teams of an answer's must-win games, sorted. */
function mustWinPicks(analysis: PlayerAnalysis | undefined): Array<string> {
  if (analysis?.kind !== "paths" && analysis?.kind !== "headline") return [];
  return analysis.mustWin
    .map((game) => `${game.label} ${parsePick(game.pick).teamAbbreviation}`)
    .sort();
}

function knockoutPicks(knockouts: KnockoutGames, name: string): Array<string> {
  return knockouts.games
    .flatMap((game) =>
      game.sides
        .filter((side) => side.players.includes(name))
        .map((side) => `${game.label} ${side.team}`),
    )
    .sort();
}

describe("getKnockouts, against getPlayerAnalysis", () => {
  it.each([
    [5, 101],
    [6, 202],
  ])("names the must-win games of %i open games", (gameCount, seed) => {
    const scores = generatedWeek(gameCount, seed);
    const knockouts = getKnockouts(scores);
    let compared = 0;

    for (const { name } of scores.scores) {
      const analysis = getPlayerAnalysis(scores, name);
      // The one answer whose must-win games the check is not held to.
      if (analysis?.kind === "paths" && analysis.outright != null) continue;
      const expected = mustWinPicks(analysis);
      expect(knockoutPicks(knockouts, name)).toEqual(expected);
      compared += expected.length;
    }
    expect(compared).toBeGreaterThan(0);
  });

  it("names the must-win games above the search limit", () => {
    // Alice needs all three of P1 to P3 to pass Bob. The rest are picked alike.
    const alike = Array.from({ length: MAX_SEARCHED_GAMES - 2 }, () =>
      pick("SF"),
    );
    const scores = week([
      player({
        name: "Bob",
        total: 6,
        pro: [pick("KC"), pick("KC"), pick("KC"), ...alike],
      }),
      player({
        name: "Alice",
        total: 4,
        pro: [pick("DEN"), pick("DEN"), pick("DEN"), ...alike],
      }),
    ]);
    const knockouts = getKnockouts(scores);

    expect(getPlayerAnalysis(scores, "Alice")?.kind).toBe("headline");
    for (const name of ["Alice", "Bob"]) {
      expect(knockoutPicks(knockouts, name)).toEqual(
        mustWinPicks(getPlayerAnalysis(scores, name)),
      );
    }
    expect(knockoutPicks(knockouts, "Alice")).toEqual([
      "P1 DEN",
      "P2 DEN",
      "P3 DEN",
    ]);
  });
});

/**
 * Bob, a point behind Alice and Carol, needs both P1 and P2. `third` is each
 * player's pick on P3, in that order.
 */
function bobNeedsBoth(third: Array<PickResult>) {
  const bonus = (cell: PickResult) => (cell.status === "yes" ? 1 : 0);
  return week([
    player({
      name: "Alice",
      total: 6 + bonus(third[0]),
      pro: [pick("KC", "yes"), pick("SF", "yes"), third[0]],
    }),
    player({
      name: "Carol",
      total: 6 + bonus(third[2]),
      pro: [pick("KC", "yes"), pick("SF", "yes"), third[2]],
    }),
    player({
      name: "Bob",
      total: 3 + bonus(third[1]),
      pro: [pick("DEN", "no"), pick("LAR", "no"), third[1]],
      isKnockedOut: true,
    }),
  ]);
}

/**
 * A final game the road side won, kicked off with the rest, ended at `finishedAt`
 * where it is given.
 */
function bothGame(
  label: string,
  home: string,
  away: string,
  finishedAt?: string,
) {
  return {
    label,
    league: League.PRO,
    name: `${away} at ${home}`,
    result: {
      ...finalGame({ home, away, homeScore: 10, awayScore: 20 }),
      date: new Date("2024-10-06T17:00:00Z"),
      ...(finishedAt != null && { finishedAt: new Date(finishedAt) }),
    },
  };
}

/** The Points game as it is played, with the points its sides hold so far. */
function pointsGame(homeScore: number, awayScore: number) {
  return {
    label: "P1",
    league: League.PRO,
    name: "CIN at KC",
    result: liveGame({ home: "KC", away: "CIN", homeScore, awayScore }),
  };
}

/** The Points game before kickoff, when ESPN has no result for it. */
function unplayedPointsGame() {
  return {
    label: "P1",
    league: League.PRO,
    name: "CIN at KC",
    result: upcomingGame({ home: "KC", away: "CIN" }),
  };
}
