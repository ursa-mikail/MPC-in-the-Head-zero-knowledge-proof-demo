package main

import (
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"time"
)

// Supported MQOM-2 parameter sets (matches liboqs build config).
var supportedAlgos = []string{
	"mqom2_cat1_gf16_fast_r3",
	"mqom2_cat1_gf16_short_r3",
	"mqom2_cat3_gf16_fast_r3",
	"mqom2_cat5_gf16_fast_r3",
}

var securityLevel = map[string]string{
	"mqom2_cat1_gf16_fast_r3":  "L1 (~AES-128)",
	"mqom2_cat1_gf16_short_r3": "L1 (~AES-128)",
	"mqom2_cat3_gf16_fast_r3":  "L3 (~AES-192)",
	"mqom2_cat5_gf16_fast_r3":  "L5 (~AES-256)",
}

type algoInfo struct {
	Name          string `json:"name"`
	PublicKeyLen  int    `json:"publicKeyLen"`
	SecretKeyLen  int    `json:"secretKeyLen"`
	MaxSigLen     int    `json:"maxSigLen"`
	SecurityLevel string `json:"securityLevel"`
}

func withCORS(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}
		h(w, r)
	}
}

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func handleAlgorithms(w http.ResponseWriter, r *http.Request) {
	out := make([]algoInfo, 0, len(supportedAlgos))
	for _, name := range supportedAlgos {
		info, err := oqsSigInfo(name)
		if err != nil {
			log.Printf("algo info error for %s: %v", name, err)
			continue
		}
		out = append(out, algoInfo{
			Name:          info.Name,
			PublicKeyLen:  info.PublicKeyLen,
			SecretKeyLen:  info.SecretKeyLen,
			MaxSigLen:     info.MaxSigLen,
			SecurityLevel: securityLevel[name],
		})
	}
	writeJSON(w, http.StatusOK, out)
}

type keygenResponse struct {
	Algorithm string `json:"algorithm"`
	PublicKey string `json:"publicKey"`
	SecretKey string `json:"secretKey"`
	Timing    string `json:"timingMs"`
}

func isValidAlgo(name string) bool {
	for _, a := range supportedAlgos {
		if a == name {
			return true
		}
	}
	return false
}

func handleKeygen(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST only")
		return
	}
	var req struct {
		Algorithm string `json:"algorithm"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if !isValidAlgo(req.Algorithm) {
		writeErr(w, http.StatusBadRequest, "unsupported algorithm: "+req.Algorithm)
		return
	}

	start := time.Now()
	pk, sk, err := oqsKeypair(req.Algorithm)
	elapsed := time.Since(start)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, keygenResponse{
		Algorithm: req.Algorithm,
		PublicKey: hex.EncodeToString(pk),
		SecretKey: hex.EncodeToString(sk),
		Timing:    elapsed.Round(time.Millisecond).String(),
	})
}

type signResponse struct {
	Algorithm string `json:"algorithm"`
	Signature string `json:"signature"`
	SigLen    int    `json:"sigLen"`
	Timing    string `json:"timingMs"`
}

func handleSign(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST only")
		return
	}
	var req struct {
		Algorithm string `json:"algorithm"`
		SecretKey string `json:"secretKey"`
		Message   string `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if !isValidAlgo(req.Algorithm) {
		writeErr(w, http.StatusBadRequest, "unsupported algorithm: "+req.Algorithm)
		return
	}
	sk, err := hex.DecodeString(req.SecretKey)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "secretKey must be hex")
		return
	}
	if req.Message == "" {
		writeErr(w, http.StatusBadRequest, "message must not be empty")
		return
	}

	start := time.Now()
	sig, err := oqsSign(req.Algorithm, sk, []byte(req.Message))
	elapsed := time.Since(start)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, signResponse{
		Algorithm: req.Algorithm,
		Signature: hex.EncodeToString(sig),
		SigLen:    len(sig),
		Timing:    elapsed.Round(time.Millisecond).String(),
	})
}

type verifyResponse struct {
	Algorithm string `json:"algorithm"`
	Valid     bool   `json:"valid"`
	Timing    string `json:"timingMs"`
}

func handleVerify(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST only")
		return
	}
	var req struct {
		Algorithm string `json:"algorithm"`
		PublicKey string `json:"publicKey"`
		Message   string `json:"message"`
		Signature string `json:"signature"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if !isValidAlgo(req.Algorithm) {
		writeErr(w, http.StatusBadRequest, "unsupported algorithm: "+req.Algorithm)
		return
	}
	pk, err := hex.DecodeString(req.PublicKey)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "publicKey must be hex")
		return
	}
	sig, err := hex.DecodeString(req.Signature)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "signature must be hex")
		return
	}

	start := time.Now()
	valid, err := oqsVerify(req.Algorithm, pk, []byte(req.Message), sig)
	elapsed := time.Since(start)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, verifyResponse{
		Algorithm: req.Algorithm,
		Valid:     valid,
		Timing:    elapsed.Round(time.Millisecond).String(),
	})
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/algorithms", withCORS(handleAlgorithms))
	mux.HandleFunc("/api/keygen", withCORS(handleKeygen))
	mux.HandleFunc("/api/sign", withCORS(handleSign))
	mux.HandleFunc("/api/verify", withCORS(handleVerify))
	mux.HandleFunc("/api/health", withCORS(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "engine": "liboqs (MQOM2 / MQ-on-my-Mind)"})
	}))

	addr := ":8080"
	log.Printf("MQOM backend (liboqs) listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}
