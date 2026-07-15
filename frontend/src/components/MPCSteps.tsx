import type { RigPhase } from "./SharesRig";

interface StepDef {
  phase: RigPhase;
  title: string;
  formula: string;
  detail: string;
}

const STEPS: StepDef[] = [
  {
    phase: "splitting",
    title: "Split the secret",
    formula: "s = s\u2081 + s\u2082 + \u2026 + s\u2099",
    detail:
      "The prover additively splits s into n random shares, one per virtual party. Any single share looks uniformly random on its own.",
  },
  {
    phase: "committing",
    title: "Simulate the parties & commit",
    formula: "Com\u1d62 = H(view\u1d62)",
    detail:
      "The prover runs all n parties itself (\u2018in the head\u2019) through a small MPC protocol that jointly evaluates P(s\u2081,\u2026,s\u2099) = y, then hashes each party's full view: its share, random tape, and messages.",
  },
  {
    phase: "challenge",
    title: "Verifier challenges one party",
    formula: "i* \u2190 challenge",
    detail:
      "The verifier (or a Fiat\u2013Shamir hash of the commitments, for a non-interactive proof) picks one party index i* at random to keep hidden.",
  },
  {
    phase: "opening",
    title: "Open all but one view",
    formula: "reveal {view\u1d62 : i \u2260 i*}",
    detail:
      "The prover discloses every party's view except party i*'s. Because i*'s share is withheld, s can never be reconstructed from the opening \u2014 not even by summing all revealed shares.",
  },
  {
    phase: "checking",
    title: "Verifier checks consistency",
    formula: "recompute msgs \u21d2 y",
    detail:
      "The verifier recomputes the opened parties' protocol messages from their revealed views, checks they're mutually consistent, and that they combine to the claimed y \u2014 all without ever seeing party i*'s share.",
  },
  {
    phase: "done",
    title: "Repeat \u03c4 times",
    formula: "Pr[cheat] \u2264 (1 \u2212 1/n)^\u03c4",
    detail:
      "A cheating prover survives one round only if the verifier's hidden challenge happens to fall on a party they didn't fake. Repeating the whole round \u03c4 times with fresh randomness drives that probability to negligible.",
  },
];

function statusOf(stepPhase: RigPhase, current: RigPhase): "pending" | "active" | "done" {
  const order: RigPhase[] = ["splitting", "committing", "challenge", "opening", "checking", "done"];
  const curIdx = order.indexOf(current);
  const stepIdx = order.indexOf(stepPhase);
  if (curIdx < 0) return "pending"; // idle / keygen
  if (current === "done") return "done"; // whole round finished — every step settles
  if (stepIdx < curIdx) return "done";
  if (stepIdx === curIdx) return "active";
  return "pending";
}

export default function MPCSteps({ phase }: { phase: RigPhase }) {
  return (
    <ol className="mpc-steps">
      {STEPS.map((step, i) => {
        const status = statusOf(step.phase, phase);
        return (
          <li key={step.phase} className={`mpc-step mpc-step--${status}`}>
            <div className="mpc-step__marker">
              <span className="mpc-step__num">{status === "done" ? "\u2713" : i + 1}</span>
            </div>
            <div className="mpc-step__body">
              <div className="mpc-step__head">
                <h3>{step.title}</h3>
                <code className="mpc-step__formula">{step.formula}</code>
              </div>
              <p>{step.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
