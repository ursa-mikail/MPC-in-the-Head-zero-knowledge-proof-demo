import { useEffect, useState } from "react";
import { api, type AlgoInfo, type KeygenResult, type SignResult } from "./api";
import SharesRig, { type RigPhase } from "./components/SharesRig";
import MPCSteps from "./components/MPCSteps";
import DataField from "./components/DataField";
import "./index.css";

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** Plays the five real MPC-in-the-Head sub-phases in order, one at a time. */
async function playProtocolSequence(setPhase: (p: RigPhase) => void, stepMs = 750) {
  const sequence: RigPhase[] = ["splitting", "committing", "challenge", "opening", "checking"];
  for (const step of sequence) {
    setPhase(step);
    await delay(stepMs);
  }
}

type StepStatus = "pending" | "active" | "done";

function useAsync<T extends unknown[]>(fn: (...args: T) => Promise<void>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (...args: T) => {
    setError(null);
    setPending(true);
    try {
      await fn(...args);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  };
  return { run, pending, error, setError };
}

export default function App() {
  const [algos, setAlgos] = useState<AlgoInfo[]>([]);
  const [algo, setAlgo] = useState<string>("");
  const [backendUp, setBackendUp] = useState<boolean | null>(null);

  const [keypair, setKeypair] = useState<KeygenResult | null>(null);
  const [message, setMessage] = useState("The quick brown fox jumps over MQ(16)");
  const [sig, setSig] = useState<SignResult | null>(null);

  const [verifyPk, setVerifyPk] = useState("");
  const [verifyMsg, setVerifyMsg] = useState("");
  const [verifySig, setVerifySig] = useState("");
  const [verdict, setVerdict] = useState<{ valid: boolean; timingMs: string } | null>(null);

  const [rigPhase, setRigPhase] = useState<RigPhase>("idle");
  const [roundKey, setRoundKey] = useState(0);

  useEffect(() => {
    api
      .algorithms()
      .then((list) => {
        setAlgos(list);
        setAlgo(list[0]?.name ?? "");
        setBackendUp(true);
      })
      .catch(() => setBackendUp(false));
  }, []);

  const selectedAlgo = algos.find((a) => a.name === algo);

  const keygen = useAsync(async () => {
    setKeypair(null);
    setSig(null);
    setVerdict(null);
    setRigPhase("keygen");
    const res = await api.keygen(algo);
    setKeypair(res);
    setVerifyPk(res.publicKey);
    setRigPhase("idle");
  });

  const signMsg = useAsync(async () => {
    if (!keypair) throw new Error("generate a keypair first");
    setRoundKey((k) => k + 1);
    const [, res] = await Promise.all([playProtocolSequence(setRigPhase), api.sign(algo, keypair.secretKey, message)]);
    setSig(res);
    setVerifyMsg(message);
    setVerifySig(res.signature);
    setVerdict(null);
    setRigPhase("done");
  });

  const verify = useAsync(async () => {
    if (!verifyPk || !verifySig) throw new Error("public key and signature are required");
    const res = await api.verify(algo, verifyPk, verifyMsg, verifySig);
    setVerdict(res);
  });

  const stepStatus = (n: 1 | 2 | 3): StepStatus => {
    if (n === 1) return keypair ? "done" : "active";
    if (n === 2) return !keypair ? "pending" : sig ? "done" : "active";
    return !sig ? "pending" : "active";
  };

  return (
    <div className="app">
      <div className="bg-grid" aria-hidden="true" />

      <header className="header">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M6 24 L16 6 L26 24 Z" fill="none" stroke="var(--accent-teal)" strokeWidth="2" />
            <circle cx="16" cy="6" r="2.4" fill="var(--accent-amber)" />
            <circle cx="6" cy="24" r="2.4" fill="var(--accent-teal)" />
            <circle cx="26" cy="24" r="2.4" fill="var(--accent-teal)" />
          </svg>
          <div>
            <h1>MQOM</h1>
            <p className="brand-sub">MQ on my Mind — MPC-in-the-Head post-quantum signatures</p>
          </div>
        </div>

        <div className="backend-pill" data-up={backendUp === true} data-down={backendUp === false}>
          <span className="dot" />
          {backendUp === null && "checking backend…"}
          {backendUp === true && "liboqs backend online"}
          {backendUp === false && "backend unreachable — start the Go server on :8080"}
        </div>
      </header>

      <section className="algo-select" aria-label="algorithm selection">
        {algos.map((a) => (
          <button
            key={a.name}
            className={`algo-chip ${a.name === algo ? "algo-chip--active" : ""}`}
            onClick={() => {
              setAlgo(a.name);
              setKeypair(null);
              setSig(null);
              setVerdict(null);
              setVerifyPk("");
              setVerifyMsg("");
              setVerifySig("");
              setRigPhase("idle");
            }}
          >
            <span className="algo-chip__level">{a.securityLevel.split(" ")[0]}</span>
            <span className="algo-chip__name">{a.name}</span>
          </button>
        ))}
      </section>

      <main className="layout">
        <div className="rig-panel">
          <SharesRig phase={rigPhase} parties={5} roundKey={roundKey} />
          {selectedAlgo && (
            <dl className="rig-specs">
              <div>
                <dt>security level</dt>
                <dd>{selectedAlgo.securityLevel}</dd>
              </div>
              <div>
                <dt>public key</dt>
                <dd>{selectedAlgo.publicKeyLen} B</dd>
              </div>
              <div>
                <dt>secret key</dt>
                <dd>{selectedAlgo.secretKeyLen} B</dd>
              </div>
              <div>
                <dt>signature (max)</dt>
                <dd>{selectedAlgo.maxSigLen} B</dd>
              </div>
            </dl>
          )}
        </div>

        <div className="workflow">
          {/* Step 1: Keygen */}
          <section className={`card step step--${stepStatus(1)}`}>
            <header className="step__head">
              <span className="step__num">01</span>
              <div>
                <h2>Generate keypair</h2>
                <p>Sample a random secret s and public map P, then compute y = P(s).</p>
              </div>
            </header>

            <button className="btn btn--primary" onClick={() => keygen.run()} disabled={keygen.pending || !algo}>
              {keygen.pending ? "generating…" : "Generate keypair"}
            </button>
            {keygen.error && <p className="error-text">{keygen.error}</p>}

            {keypair && (
              <div className="field-grid">
                <DataField label="public key (pk)" value={keypair.publicKey} byteLen={keypair.publicKey.length / 2} accent="teal" />
                <DataField label="secret key (sk)" value={keypair.secretKey} byteLen={keypair.secretKey.length / 2} accent="amber" />
                <p className="timing">generated in {keypair.timingMs}</p>
              </div>
            )}
          </section>

          {/* Step 2: Sign */}
          <section className={`card step step--${stepStatus(2)}`}>
            <header className="step__head">
              <span className="step__num">02</span>
              <div>
                <h2>Sign a message</h2>
                <p>
                  The prover alone simulates n virtual parties running MPC-in-the-Head to prove knowledge of s such
                  that P(s) = y, bound to your message — no real parties or network involved.
                </p>
              </div>
            </header>

            <label className="field-label" htmlFor="msg">
              message
            </label>
            <textarea
              id="msg"
              className="message-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              spellCheck={false}
            />

            <button
              className="btn btn--primary"
              onClick={() => signMsg.run()}
              disabled={signMsg.pending || !keypair || !message}
            >
              {signMsg.pending ? "proving…" : "Sign message"}
            </button>
            {signMsg.error && <p className="error-text">{signMsg.error}</p>}

            {(signMsg.pending || sig) && (
              <div className="mpc-steps-wrap">
                <MPCSteps phase={rigPhase} />
              </div>
            )}

            {sig && (
              <div className="field-grid">
                <DataField label="signature" value={sig.signature} byteLen={sig.sigLen} accent="teal" />
                <p className="timing">signed in {sig.timingMs}</p>
              </div>
            )}
          </section>

          {/* Step 3: Verify */}
          <section className={`card step step--${stepStatus(3)}`}>
            <header className="step__head">
              <span className="step__num">03</span>
              <div>
                <h2>Verify</h2>
                <p>Re-check the proof against pk and the message. Edit any field to see verification fail.</p>
              </div>
            </header>

            <DataField label="public key (pk)" value={verifyPk} editable onChange={setVerifyPk} placeholder="hex-encoded public key" />
            <DataField label="message" value={verifyMsg} editable onChange={setVerifyMsg} placeholder="message that was signed" />
            <DataField label="signature" value={verifySig} editable onChange={setVerifySig} placeholder="hex-encoded signature" />

            <button className="btn btn--primary" onClick={() => verify.run()} disabled={verify.pending || !verifyPk || !verifySig}>
              {verify.pending ? "verifying…" : "Verify signature"}
            </button>
            {verify.error && <p className="error-text">{verify.error}</p>}

            {verdict && (
              <div className={`verdict verdict--${verdict.valid ? "valid" : "invalid"}`}>
                <span className="verdict__icon">{verdict.valid ? "✓" : "✕"}</span>
                <span>{verdict.valid ? "Signature valid" : "Signature invalid"}</span>
                <span className="timing timing--inline">{verdict.timingMs}</span>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="footer">
        <h3>Parameter sets (live from liboqs)</h3>
        <table className="sizes-table">
          <thead>
            <tr>
              <th>method</th>
              <th>security</th>
              <th>public key</th>
              <th>private key</th>
              <th>signature</th>
            </tr>
          </thead>
          <tbody>
            {algos.map((a) => (
              <tr key={a.name} className={a.name === algo ? "row--active" : ""}>
                <td className="mono">{a.name}</td>
                <td>{a.securityLevel}</td>
                <td>{a.publicKeyLen} B</td>
                <td>{a.secretKeyLen} B</td>
                <td>{a.maxSigLen} B</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="footnote">
          Cryptographic operations run through liboqs's reference MQOM2 implementation via a Go/cgo bridge — nothing
          here is reimplemented from scratch. NIST PQC Additional Signatures, Round 2 candidate.
        </p>
      </footer>
    </div>
  );
}
