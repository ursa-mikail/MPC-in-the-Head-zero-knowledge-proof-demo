# ---- Stage 1: build liboqs, MQOM2 signature algorithms only ----
FROM ubuntu:24.04 AS liboqs-builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    git cmake ninja-build gcc g++ libssl-dev ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone --depth 1 https://github.com/open-quantum-safe/liboqs.git
RUN cmake -S liboqs -B liboqs/build -GNinja \
    -DCMAKE_BUILD_TYPE=Release \
    -DBUILD_SHARED_LIBS=ON \
    -DOQS_BUILD_ONLY_LIB=ON \
    -DOQS_MINIMAL_BUILD="SIG_mqom_mqom2_cat1_gf16_fast_r3;SIG_mqom_mqom2_cat1_gf16_short_r3;SIG_mqom_mqom2_cat3_gf16_fast_r3;SIG_mqom_mqom2_cat5_gf16_fast_r3" \
    && ninja -C liboqs/build

# ---- Stage 2: build the Go backend, linked against liboqs via cgo ----
FROM golang:1.22-bookworm AS go-builder
WORKDIR /app
COPY --from=liboqs-builder /src/liboqs/build/include/oqs ./liboqs-include/oqs
COPY --from=liboqs-builder /src/liboqs/build/lib/liboqs.so* ./liboqs-lib/
COPY go.mod ./
COPY *.go ./
ENV CGO_ENABLED=1
RUN go build -o mqom-backend .

# ---- Stage 3: slim runtime image ----
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libssl3 wget \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --no-create-home mqom
WORKDIR /app
COPY --from=go-builder /app/mqom-backend ./
COPY --from=liboqs-builder /src/liboqs/build/lib/liboqs.so* ./liboqs-lib/
ENV LD_LIBRARY_PATH=/app/liboqs-lib
USER mqom
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s \
    CMD ["/bin/sh", "-c", "wget -qO- http://127.0.0.1:8080/api/health || exit 1"]
CMD ["./mqom-backend"]
