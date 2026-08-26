/**
 * Verification harness for the Meet DOM probes and the cue extractor.
 *
 * A real Google Meet call cannot be joined from CI, and this is the most
 * fragile code in the extension, so the fixture in ./meet-fixture.ts replays a
 * structurally faithful caption DOM instead.
 */

import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();

const { describe, expect, test, beforeEach } = await import("bun:test");
const {
  captionsEnabled,
  findCaptionContainer,
  isInCall,
  parseCaptionRows,
  readChatMessageCount,
  readRaisedHands,
  readRoster,
} = await import("../src/content/meet-dom");
const { extractCues, extractDueDate, splitSentences } = await import("../src/lib/extract");
const { buildMeetFixture } = await import("./meet-fixture");
const { liveWeights, scoreLiveSession, createSession, reconcileRoster, upsertSegment } =
  await import("../src/lib/live-session");

type Fixture = ReturnType<typeof buildMeetFixture>;
let fx: Fixture;

beforeEach(() => {
  fx = buildMeetFixture(document);
});

describe("caption parsing", () => {
  test("locates the caption region without relying on class names", () => {
    expect(findCaptionContainer()).not.toBeNull();
    expect(captionsEnabled()).toBe(true);
    expect(isInCall()).toBe(true);
  });

  test("separates the speaker name from the utterance in sibling wrappers", () => {
    fx.addRow("Priya Raman", "Does the new cache survive a node restart?");
    const rows = parseCaptionRows(fx.container);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.speaker).toBe("Priya Raman");
    expect(rows[0]?.text).toBe("Does the new cache survive a node restart?");
  });

  test("does not mistake a long name for the utterance on short replies", () => {
    fx.addRow("Bartholomew Fitzgerald-Smythe", "Yes.");
    const rows = parseCaptionRows(fx.container);
    expect(rows[0]?.speaker).toBe("Bartholomew Fitzgerald-Smythe");
    expect(rows[0]?.text).toBe("Yes.");
  });

  test("tracks the same row element as Meet revises a partial caption", () => {
    const update = fx.addRow("Dan Okafor", "I'll send");
    const first = parseCaptionRows(fx.container)[0];
    update("I'll send the revised migration quote by Thursday.");
    const second = parseCaptionRows(fx.container)[0];

    // Same element identity is what lets the observer replace rather than append.
    expect(second?.element).toBe(first?.element);
    expect(second?.text).toBe("I'll send the revised migration quote by Thursday.");
  });

  test("handles several concurrent speakers", () => {
    fx.addRow("Priya Raman", "Build times dropped to four minutes.");
    fx.addRow("Dan Okafor", "The rollback path isn't covered by tests yet.");
    const rows = parseCaptionRows(fx.container);
    expect(rows.map((r) => r.speaker)).toEqual(["Priya Raman", "Dan Okafor"]);
  });
});

describe("roster, chat and hands", () => {
  test("reports roster as unobservable when no tiles are rendered", () => {
    expect(readRoster()).toEqual({ entries: [], observable: false });
  });

  test("reads participants from tile ids and names", () => {
    fx.addTile("p1", "Priya Raman");
    fx.addTile("p2", "Dan Okafor");
    const roster = readRoster();
    expect(roster.observable).toBe(true);
    expect(roster.entries.map((e) => e.name).sort()).toEqual(["Dan Okafor", "Priya Raman"]);
  });

  test("distinguishes a closed chat panel from an empty one", () => {
    expect(readChatMessageCount()).toEqual({ count: 0, observable: false });
    fx.openChatWith(0);
    expect(readChatMessageCount()).toEqual({ count: 0, observable: true });
    fx.openChatWith(3);
    expect(readChatMessageCount()).toEqual({ count: 3, observable: true });
  });

  test("extracts the name of a participant raising a hand", () => {
    expect(readRaisedHands().names).toHaveLength(0);
    fx.raiseHand("Priya Raman");
    const hands = readRaisedHands();
    expect(hands.observable).toBe(true);
    expect(hands.names).toContain("Priya Raman");
  });
});

describe("cue extraction", () => {
  const seg = (text: string, speaker = "Dan Okafor") => ({
    id: "seg1",
    speaker,
    text,
    startMs: 1000,
    endMs: 4000,
    final: true as const,
    source: "meet_captions" as const,
  });

  test("assigns the speaker as owner for a first-person commitment", () => {
    const cues = extractCues(seg("I'll send the revised migration quote by Thursday."));
    const action = cues.find((c) => c.kind === "action_item");
    expect(action).toBeDefined();
    expect(action?.owner).toBe("Dan Okafor");
    expect(action?.dueDate).toBe("Thursday");
  });

  test("resolves a named owner from the roster for a delegated request", () => {
    const cues = extractCues(seg("Can you document the volume layout, Priya?"), [
      "Priya Raman",
      "Dan Okafor",
    ]);
    const action = cues.find((c) => c.kind === "action_item");
    expect(action?.owner).toBe("Priya Raman");
  });

  test("detects questions and does not double-classify them as commitments", () => {
    const cues = extractCues(seg("Does the cache survive a node restart?"));
    expect(cues.map((c) => c.kind)).toEqual(["question"]);
  });

  test("discounts hypotheticals rather than reporting them as decisions", () => {
    const firm = extractCues(seg("We decided to ship the cache change."));
    const maybe = extractCues(seg("If we decided to ship it, we would need more tests."));
    const firmScore = firm.find((c) => c.kind === "decision")?.confidence ?? 0;
    const maybeScore = maybe.find((c) => c.kind === "decision")?.confidence ?? 0;
    expect(firmScore).toBeGreaterThan(maybeScore);
  });

  test("flags risks and topic shifts", () => {
    expect(
      extractCues(seg("My concern is the rollback path.")).some((c) => c.kind === "risk"),
    ).toBe(true);
    const topic = extractCues(seg("Let's move on to pricing and packaging."));
    expect(topic.find((c) => c.kind === "topic_shift")?.title.toLowerCase()).toContain("pricing");
  });

  test("ignores partial segments so growing captions do not spam cues", () => {
    expect(extractCues({ ...seg("I'll send the quote."), final: false })).toHaveLength(0);
  });

  test("parses common due-date phrasings", () => {
    expect(extractDueDate("by Friday please")).toBe("Friday");
    expect(extractDueDate("get it done tomorrow")).toBe("Tomorrow");
    expect(extractDueDate("end of week")).toBe("End of week");
    expect(extractDueDate("no date mentioned")).toBeUndefined();
  });

  test("splits a multi-sentence caption blob", () => {
    expect(splitSentences("First point. Second point? Third!")).toHaveLength(3);
  });
});

describe("engagement scoring for live sessions", () => {
  test("renormalizes weights to exclude components Meet cannot observe", () => {
    const w = liveWeights();
    expect(w.resourceEngagement).toBe(0);
    expect(w.activeViewing).toBe(0);
    const total = w.attendanceRetention + w.explicitInteraction + w.technicalQuality;
    expect(total).toBeCloseTo(1, 6);
  });

  test("a fully-attended interactive meeting scores near the top of the range", () => {
    const start = Date.now() - 10 * 60_000;
    let session = createSession({ tabId: 1, meetingCode: "abc-defg-hij", title: "Fixture" });
    session = { ...session, startedAtMs: start, startedAtIso: new Date(start).toISOString() };

    const reconciled = reconcileRoster(
      session,
      [
        { id: "p1", name: "Priya Raman" },
        { id: "p2", name: "Dan Okafor" },
      ],
      0,
    );
    session = reconciled.session;

    for (let i = 0; i < 8; i += 1) {
      session = {
        ...session,
        events: [...session.events, { id: `c${i}`, type: "chat_sent", atMs: i * 1000 }],
      };
    }

    const score = scoreLiveSession(session, Date.now());
    expect(score.score).toBeGreaterThan(70);
  });

  test("replacing a partial segment does not duplicate the transcript", () => {
    let session = createSession({ tabId: 1, meetingCode: "abc", title: "Fixture" });
    const base = {
      id: "seg1",
      speaker: "Dan",
      startMs: 0,
      endMs: 1000,
      source: "meet_captions" as const,
    };
    session = upsertSegment(session, { ...base, text: "I'll send", final: false });
    session = upsertSegment(session, { ...base, text: "I'll send the quote", final: true });
    expect(session.segments).toHaveLength(1);
    expect(session.segments[0]?.text).toBe("I'll send the quote");
  });
});

describe("handoff into the web app", () => {
  test("a captured session survives the JSON round-trip into a meeting report", async () => {
    const { parseLiveSessionJson, toKivoraMeeting } = await import("@/lib/kivora/live-import");

    const start = Date.now() - 12 * 60_000;
    let session = createSession({
      tabId: 7,
      meetingCode: "abc-defg-hij",
      title: "Sprint 42 review",
    });
    session = {
      ...session,
      startedAtMs: start,
      startedAtIso: new Date(start).toISOString(),
      capabilities: {
        captionsEnabled: true,
        rosterObservable: true,
        chatObservable: false,
        handRaiseObservable: true,
        transcriptSource: "meet_captions",
      },
    };
    session = reconcileRoster(
      session,
      [
        { id: "p1", name: "Priya Raman" },
        { id: "p2", name: "Dan Okafor" },
      ],
      0,
    ).session;
    session = upsertSegment(session, {
      id: "seg1",
      speaker: "Dan Okafor",
      text: "I'll send the revised migration quote by Thursday.",
      startMs: 5_000,
      endMs: 9_000,
      final: true,
      source: "meet_captions",
    });
    session = {
      ...session,
      cues: extractCues(session.segments[0]!, ["Priya Raman", "Dan Okafor"]),
    };

    // Exactly what the panel puts on the clipboard.
    const parsed = parseLiveSessionJson(JSON.stringify(session));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const report = toKivoraMeeting(parsed.payload);
    expect(report.meeting.title).toBe("Sprint 42 review");
    expect(report.meeting.sourcePlatform).toBe("Google Meet (live)");
    expect(report.participants).toHaveLength(2);
    expect(report.transcript).toHaveLength(1);

    // Caption text has no confidence value, so the report must say so rather
    // than implying a measured 100%.
    expect(report.transcript[0]?.confidenceReported).toBe(false);
    expect(report.meeting.transcriptionModel).toContain("cloud ASR");

    const action = report.insights.find((i) => i.kind === "action_item");
    expect(action?.owner).toBe("Dan Okafor");
    expect(action?.dueDate).toBe("Thursday");
    expect(action?.needsReview).toBe(true);
    expect(action?.evidence[0]?.quote).toContain("migration quote");

    // The summary must disclose that chat was not observable.
    expect(report.meeting.summary).toContain("chat was not open");
  });

  test("rejects untrusted JSON that is not a live session", async () => {
    const { parseLiveSessionJson } = await import("@/lib/kivora/live-import");
    expect(parseLiveSessionJson("not json").ok).toBe(false);
    expect(parseLiveSessionJson('{"hello":"world"}').ok).toBe(false);
    expect(parseLiveSessionJson('{"id":"x","segments":"nope"}').ok).toBe(false);
  });
});
