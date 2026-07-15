package main

/*
#cgo CFLAGS: -I${SRCDIR}/liboqs-include
#cgo LDFLAGS: -L${SRCDIR}/liboqs-lib -loqs -Wl,-rpath,${SRCDIR}/liboqs-lib
#include <oqs/oqs.h>
#include <stdlib.h>
*/
import "C"
import (
	"fmt"
	"unsafe"
)

// SigAlgo mirrors metadata about a liboqs signature algorithm.
type SigAlgo struct {
	Name          string
	PublicKeyLen  int
	SecretKeyLen  int
	MaxSigLen     int
}

// oqsSigInfo opens the algorithm and returns its parameter sizes.
func oqsSigInfo(algName string) (*SigAlgo, error) {
	cName := C.CString(algName)
	defer C.free(unsafe.Pointer(cName))

	sig := C.OQS_SIG_new(cName)
	if sig == nil {
		return nil, fmt.Errorf("algorithm %q not enabled/available in liboqs build", algName)
	}
	defer C.OQS_SIG_free(sig)

	return &SigAlgo{
		Name:         algName,
		PublicKeyLen: int(sig.length_public_key),
		SecretKeyLen: int(sig.length_secret_key),
		MaxSigLen:    int(sig.length_signature),
	}, nil
}

// oqsKeypair generates a fresh MQOM keypair for the given algorithm name.
func oqsKeypair(algName string) (pk []byte, sk []byte, err error) {
	cName := C.CString(algName)
	defer C.free(unsafe.Pointer(cName))

	sig := C.OQS_SIG_new(cName)
	if sig == nil {
		return nil, nil, fmt.Errorf("algorithm %q not available", algName)
	}
	defer C.OQS_SIG_free(sig)

	pkLen := int(sig.length_public_key)
	skLen := int(sig.length_secret_key)

	pkBuf := C.malloc(C.size_t(pkLen))
	skBuf := C.malloc(C.size_t(skLen))
	defer C.free(pkBuf)
	defer C.free(skBuf)

	rc := C.OQS_SIG_keypair(sig, (*C.uint8_t)(pkBuf), (*C.uint8_t)(skBuf))
	if rc != C.OQS_SUCCESS {
		return nil, nil, fmt.Errorf("OQS_SIG_keypair failed (rc=%d)", int(rc))
	}

	pk = C.GoBytes(pkBuf, C.int(pkLen))
	sk = C.GoBytes(skBuf, C.int(skLen))
	return pk, sk, nil
}

// oqsSign signs a message with the given secret key.
func oqsSign(algName string, sk []byte, msg []byte) ([]byte, error) {
	cName := C.CString(algName)
	defer C.free(unsafe.Pointer(cName))

	sig := C.OQS_SIG_new(cName)
	if sig == nil {
		return nil, fmt.Errorf("algorithm %q not available", algName)
	}
	defer C.OQS_SIG_free(sig)

	if len(sk) != int(sig.length_secret_key) {
		return nil, fmt.Errorf("secret key length mismatch: got %d, want %d", len(sk), int(sig.length_secret_key))
	}

	maxSigLen := int(sig.length_signature)
	sigBuf := C.malloc(C.size_t(maxSigLen))
	defer C.free(sigBuf)
	var sigLen C.size_t

	var msgPtr *C.uint8_t
	if len(msg) > 0 {
		msgPtr = (*C.uint8_t)(unsafe.Pointer(&msg[0]))
	} else {
		empty := C.malloc(1)
		defer C.free(empty)
		msgPtr = (*C.uint8_t)(empty)
	}

	skPtr := (*C.uint8_t)(unsafe.Pointer(&sk[0]))

	rc := C.OQS_SIG_sign(sig, (*C.uint8_t)(sigBuf), &sigLen, msgPtr, C.size_t(len(msg)), skPtr)
	if rc != C.OQS_SUCCESS {
		return nil, fmt.Errorf("OQS_SIG_sign failed (rc=%d)", int(rc))
	}

	return C.GoBytes(sigBuf, C.int(sigLen)), nil
}

// oqsVerify verifies a signature against a message and public key.
func oqsVerify(algName string, pk []byte, msg []byte, signature []byte) (bool, error) {
	cName := C.CString(algName)
	defer C.free(unsafe.Pointer(cName))

	sig := C.OQS_SIG_new(cName)
	if sig == nil {
		return false, fmt.Errorf("algorithm %q not available", algName)
	}
	defer C.OQS_SIG_free(sig)

	if len(pk) != int(sig.length_public_key) {
		return false, fmt.Errorf("public key length mismatch: got %d, want %d", len(pk), int(sig.length_public_key))
	}
	if len(signature) == 0 {
		return false, fmt.Errorf("empty signature")
	}

	var msgPtr *C.uint8_t
	if len(msg) > 0 {
		msgPtr = (*C.uint8_t)(unsafe.Pointer(&msg[0]))
	} else {
		empty := C.malloc(1)
		defer C.free(empty)
		msgPtr = (*C.uint8_t)(empty)
	}

	pkPtr := (*C.uint8_t)(unsafe.Pointer(&pk[0]))
	sigPtr := (*C.uint8_t)(unsafe.Pointer(&signature[0]))

	rc := C.OQS_SIG_verify(sig, msgPtr, C.size_t(len(msg)), sigPtr, C.size_t(len(signature)), pkPtr)
	return rc == C.OQS_SUCCESS, nil
}
