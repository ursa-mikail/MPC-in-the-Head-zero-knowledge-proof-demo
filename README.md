# MQOM — MQ on my Mind

A working demo of **MQOM2**, a post-quantum digital signature scheme built on
MPC-in-the-Head zero-knowledge proofs of a multivariate quadratic (MQ)
system. MQOM is a NIST PQC "Additional Signatures" Round 2 candidate.

- **Backend**: Go, calling the real reference implementation via
  [liboqs](https://github.com/open-quantum-safe/liboqs) through cgo — the
  same C code NIST is evaluating. No cryptography is reimplemented here.
- **Frontend**: React + TypeScript (Vite), a dark, technical UI that walks
  through keygen → sign → verify. Signing plays out the actual
  MPC-in-the-Head protocol step by step — secret splitting, committing,
  verifier challenge, opening, consistency check — rather than a vague
  animation, so you can see *how* the zero-knowledge proof is derived, not
  just that one exists.

## How it's "correctly implemented"

Rather than reimplementing MQOM's multivariate-quadratic MPC-in-the-head
math from scratch (which would be extremely easy to get subtly, dangerously
wrong), the Go backend links against liboqs's own C implementation of MQOM2
via `cgo`. `backend/oqs.go` is a thin wrapper around `OQS_SIG_keypair`,
`OQS_SIG_sign`, and `OQS_SIG_verify` — the exact same API used in the
liboqs-based demo this project was built to follow. The key/signature sizes
served by `/api/algorithms` come directly from the compiled library, not
from a hardcoded table.

A prebuilt `liboqs.so` (Linux x86-64) is vendored under
`backend/liboqs-lib/` and `backend/liboqs-include/` so you can build and run
immediately. If you're on a different OS/architecture, run
`./build-liboqs.sh` to rebuild it for your machine.

## The MPC-in-the-Head visualization

Clicking **Sign message** doesn't just show a spinner — it plays the actual
sequence of an MPC-in-the-Head round, one phase at a time, with both the
`SharesRig` diagram and the `MPCSteps` list staying in sync:

1. **Splitting** — `s = s₁ + s₂ + … + sₙ`. The secret is additively split
   into one share per virtual party.
2. **Committing** — `Comᵢ = H(viewᵢ)`. The prover simulates all *n* parties
   itself ("in the head") jointly evaluating `P(s₁,…,sₙ) = y`, then commits
   to each party's full view.
3. **Challenge** — a random party `i*` is picked (visually highlighted) to
   stay hidden; this stands in for the verifier's query, or a Fiat–Shamir
   hash of the commitments in the non-interactive version.
4. **Opening** — every party except `i*` reveals its view. Because one
   share is always withheld, `s` can never be reconstructed from what's
   opened — not even by summing every revealed share.
5. **Checking** — the verifier recomputes the opened parties' messages,
   checks they're mutually consistent, and that they reconstruct `y`.
6. **Repeat τ times** — a cheating prover only survives a round if the
   hidden challenge happens to land on the one party it didn't fake;
   repeating with fresh randomness drives that probability to negligible.

Keygen is deliberately kept separate from this (it's just sampling `s` and
computing `y = P(s)` — no MPC involved), so the diagram doesn't conflate the
two. Each signing round also picks a fresh random hidden party, so re-signing
shows a different `i*` each time.

## Project layout

```
mqom-app/
├── up.sh / down.sh / clean.sh / logs.sh   # Docker lifecycle scripts
├── scripts/lib.sh          # shared helpers (compose detection, port checks)
├── docker-compose.yml
├── build-liboqs.sh          # (re)builds liboqs and vendors it into backend/
├── backend/
│   ├── Dockerfile            # multi-stage: builds liboqs, then the Go binary
│   ├── main.go                # HTTP API (keygen / sign / verify / algorithms)
│   ├── oqs.go                  # cgo bindings into liboqs
│   ├── liboqs-include/          # vendored liboqs headers (for non-Docker use)
│   └── liboqs-lib/              # vendored liboqs.so (for non-Docker use)
└── frontend/
    ├── Dockerfile             # builds static assets, serves via nginx
    ├── src/App.tsx             # main workflow UI, drives the protocol phase sequence
    ├── src/components/
    │   ├── SharesRig.tsx         # animated MPC-in-the-Head diagram (parties, shares, badges)
    │   ├── MPCSteps.tsx           # step-by-step protocol breakdown with formulas, synced to SharesRig
    │   └── DataField.tsx           # copyable hex field (keys/signatures)
    └── src/api.ts                # typed API client
```

## Running it with Docker (recommended)

Requires Docker with Compose v2 (`docker compose ...`; `docker-compose` also
works as a fallback). Nothing else needs to be installed — liboqs is
compiled from source inside the backend image, so this works on any
architecture, including Apple Silicon.

```bash
./up.sh      # builds images and starts both containers, detached
./logs.sh    # tail logs (optionally: ./logs.sh backend)
./down.sh    # stop containers, keep images/build cache for a fast restart
./clean.sh   # full teardown: containers, volumes, built images, AND
             # any stray host process still squatting 8080/5173
```

- `./up.sh` refuses to start if `8080` or `5173` are already bound, and
  tells you whether to run `./down.sh`/`./clean.sh` or pick different ports.
- Ports are configurable: `BACKEND_PORT=9000 FRONTEND_PORT=4000 ./up.sh`.
- `./clean.sh` is the one to reach for if ports are stuck — besides tearing
  down the compose stack, it kills any leftover *host* process (e.g. a
  `go run` or `vite` dev server you started manually and forgot about)
  still listening on those ports.
- First build compiles liboqs from source, so it takes a few minutes;
  rebuilds after that are cached and fast.

Once up: frontend at `http://localhost:5173`, backend at
`http://localhost:8080/api/health`.

## Running it without Docker

### 1. Backend (Go + liboqs)

Requires Go 1.21+, a C compiler (gcc/clang), and `CGO_ENABLED=1` (default
on most systems).

```bash
cd backend
CGO_ENABLED=1 go build -o mqom-backend .
LD_LIBRARY_PATH=./liboqs-lib ./mqom-backend
# → listening on :8080
```

If the vendored `.so` doesn't match your OS/arch, rebuild it first:

```bash
./build-liboqs.sh    # requires git, cmake, ninja, a C compiler, libssl-dev
```

### 2. Frontend (React + TypeScript)

Requires Node 18+.

```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

The frontend reads the API base URL from `VITE_API_BASE` (see
`frontend/.env`, defaults to `http://localhost:8080`).

## API

| Method | Path              | Body                                                | Returns                                  |
|--------|-------------------|------------------------------------------------------|-------------------------------------------|
| GET    | `/api/algorithms` | —                                                      | list of MQOM2 parameter sets + sizes      |
| POST   | `/api/keygen`     | `{ algorithm }`                                        | `{ publicKey, secretKey, timingMs }`      |
| POST   | `/api/sign`       | `{ algorithm, secretKey, message }`                     | `{ signature, sigLen, timingMs }`         |
| POST   | `/api/verify`     | `{ algorithm, publicKey, message, signature }`          | `{ valid, timingMs }`                     |

Keys and signatures are hex-encoded strings.

## Supported parameter sets

| Algorithm                  | Security  | Public key | Secret key | Signature |
|-----------------------------|-----------|------------|------------|-----------|
| `mqom2_cat1_gf16_fast_r3`   | L1 (~AES-128) | 60 B   | 88 B       | 3484 B    |
| `mqom2_cat1_gf16_short_r3`  | L1 (~AES-128) | 60 B   | 88 B       | 3060 B    |
| `mqom2_cat3_gf16_fast_r3`   | L3 (~AES-192) | 90 B   | 132 B      | 8224 B    |
| `mqom2_cat5_gf16_fast_r3`   | L5 (~AES-256) | 122 B  | 180 B      | 14708 B   |

("fast" variants favor signing/verification speed; "short" variants favor
smaller signatures at the cost of more rounds.)

## Security note

This is a demo for learning/prototyping. MQOM2 is still under NIST
evaluation and hasn't been standardized — don't use it for anything that
needs a finalized, audited signature scheme yet. Secret keys are also
transmitted in plaintext hex between frontend and backend for demo
purposes; a production deployment would keep signing operations
server-side or in a proper key-management layer.
