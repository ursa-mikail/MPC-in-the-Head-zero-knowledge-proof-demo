import { useEffect, useMemo, useState } from "react";

/**
 * The six real sub-phases of one MPC-in-the-Head round, in order.
 * "idle"/"keygen" are display-only states outside the protocol itself.
 */
export type RigPhase =
  | "idle"
  | "keygen"
  | "splitting"
  | "committing"
  | "challenge"
  | "opening"
  | "checking"
  | "done";

interface Props {
  phase: RigPhase;
  parties?: number;
  /** bump this to force a fresh random hidden-party index for a new round */
  roundKey?: number;
}

const PROTOCOL_PHASES: RigPhase[] = [
  "splitting",
  "committing",
  "challenge",
  "opening",
  "checking",
];

/**
 * Visualizes MPC-in-the-Head, step by step:
 *
 * 1. splitting   — the prover splits secret s into shares s1..sn, one per
 *                   *virtual* party, such that s = s1 + s2 + ... + sn.
 * 2. committing   — the prover simulates all n parties running a small MPC
 *                   protocol that jointly evaluates P(s1,...,sn) = y, then
 *                   commits (hashes) each party's full view (share + tapes
 *                   + messages) — Com_i = H(view_i).
 * 3. challenge    — the verifier (or a Fiat-Shamir hash of the commitments)
 *                   picks ONE party index i* at random to keep hidden.
 * 4. opening      — the prover reveals the views of every party except i*.
 *                   i*'s share is never disclosed, so s is never disclosed.
 * 5. checking     — the verifier recomputes the opened parties' messages
 *                   from their revealed views and checks they're mutually
 *                   consistent and reconstruct y — without touching s.
 *
 * This whole round is repeated tau times (fresh randomness, fresh i* each
 * time) so a cheating prover's chance of never being caught becomes
 * negligible. Only one round is animated here.
 */
export default function SharesRig({ phase, parties = 5, roundKey = 0 }: Props) {
  const [hiddenIndex, setHiddenIndex] = useState(0);

  // Pick a fresh "hidden party" whenever a new round's challenge phase starts.
  useEffect(() => {
    if (phase === "challenge") {
      setHiddenIndex(Math.floor(Math.random() * parties));
    }
  }, [phase === "challenge" ? roundKey : null, parties]); // eslint-disable-line react-hooks/exhaustive-deps

  const nodes = useMemo(() => {
    const radius = 108;
    const cx = 160;
    const cy = 132;
    return Array.from({ length: parties }, (_, i) => {
      const angle = (i / parties) * Math.PI * 2 - Math.PI / 2;
      return {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
        id: `s${i + 1}`,
        idx: i,
      };
    });
  }, [parties]);

  const cx = 160;
  const cy = 132;

  const protocolStepIndex = PROTOCOL_PHASES.indexOf(phase);
  const isProtocolActive = protocolStepIndex >= 0;
  const isPastOrAt = (p: RigPhase) => {
    const target = PROTOCOL_PHASES.indexOf(p);
    return isProtocolActive && protocolStepIndex >= target;
  };
  const isDone = phase === "done";

  const captions: Record<RigPhase, string> = {
    idle: "y = P(s) — s known only to the prover",
    keygen: "sampling s, computing y = P(s)…",
    splitting: "s = s\u2081 + s\u2082 + \u2026 + s\u2099  (secret split across n virtual parties)",
    committing: "prover simulates the n parties, commits to each view: Comᵢ = H(viewᵢ)",
    challenge: `verifier challenge: hide party P${hiddenIndex + 1} — every other view will be opened`,
    opening: `opening views of all parties except P${hiddenIndex + 1} (its share stays secret)`,
    checking: "verifier recomputes opened views, checks consistency and that they reconstruct y",
    done: "round accepted — s never reconstructed, repeat τ times for full soundness",
  };

  return (
    <svg
      className={`rig rig--${phase}`}
      viewBox="0 0 320 280"
      role="img"
      aria-label="MPC-in-the-head, step by step"
    >
      <defs>
        <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#5EEAD4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* connecting lines: party <-> secret core */}
      {nodes.map((n) => (
        <line key={`line-${n.id}`} className="rig-line" x1={cx} y1={cy} x2={n.x} y2={n.y} />
      ))}

      {/* ambient glow behind the core */}
      <circle className="rig-glow" cx={cx} cy={cy} r="46" fill="url(#coreGlow)" />

      {/* the secret s, at the center, never revealed */}
      <g className="rig-core">
        <circle cx={cx} cy={cy} r="22" />
        <text x={cx} y={cy + 5} textAnchor="middle" className="rig-core-label">
          s
        </text>
      </g>

      {/* party nodes each holding one share */}
      {nodes.map((n, i) => {
        const hidden = phase !== "idle" && phase !== "keygen" && i === hiddenIndex;
        const opened = isPastOrAt("opening") && !hidden;
        const committed = isPastOrAt("committing");
        return (
          <g
            key={n.id}
            className={[
              "rig-party",
              hidden && (phase === "challenge" || phase === "opening" || phase === "checking" || isDone)
                ? "rig-party--hidden"
                : "",
              opened ? "rig-party--opened" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={{ ["--delay" as string]: `${i * 70}ms` }}
          >
            <circle cx={n.x} cy={n.y} r="16" />
            <text x={n.x} y={n.y + 4} textAnchor="middle" className="rig-party-label">
              s{i + 1}
            </text>
            <text x={n.x} y={n.y - 24} textAnchor="middle" className="rig-party-tag">
              P{i + 1}
            </text>

            {/* lock badge once committed, still locked while hidden */}
            {committed && (hidden || !opened) && phase !== "checking" && !isDone && (
              <g className="rig-badge rig-badge--lock" transform={`translate(${n.x + 10}, ${n.y - 12})`}>
                <rect x="-6" y="-3" width="12" height="9" rx="1.5" />
                <path d="M -4 -3 V -6 A 4 4 0 0 1 4 -6 V -3" fill="none" />
              </g>
            )}

            {/* open checkmark once a party's view is revealed & consistent */}
            {opened && (phase === "opening" || phase === "checking" || isDone) && (
              <g className="rig-badge rig-badge--check" transform={`translate(${n.x + 10}, ${n.y - 12})`}>
                <circle r="6.5" />
                <path d="M -3 0 L -1 2.4 L 3.4 -2.6" fill="none" />
              </g>
            )}

            {/* still-hidden lock persists through checking + done */}
            {hidden && (phase === "checking" || isDone) && (
              <g className="rig-badge rig-badge--lock rig-badge--final" transform={`translate(${n.x + 10}, ${n.y - 12})`}>
                <rect x="-6" y="-3" width="12" height="9" rx="1.5" />
                <path d="M -4 -3 V -6 A 4 4 0 0 1 4 -6 V -3" fill="none" />
              </g>
            )}
          </g>
        );
      })}

      {/* verdict caption, two lines: state + formula/detail */}
      <text x="160" y="256" textAnchor="middle" className="rig-caption">
        {captions[phase]}
      </text>
      {isDone && (
        <text x="160" y="270" textAnchor="middle" className="rig-caption rig-caption--sub">
          only P{hiddenIndex + 1}'s share was withheld — zero knowledge of s leaked
        </text>
      )}
    </svg>
  );
}
