# Multi-stage production container for Mochi Dedicated 60 Hz Rust Game Server
# Deploy to Fly.io (sin/nrt), Railway, or any regional VPS:
#   docker build -f crates/mochi-game-server/Dockerfile -t mochi-game-server .
#   docker run -p 7777:7777 -p 7778:7778/udp -e MOCHI_SERVER_REGION=sg mochi-game-server

FROM rust:1.86-slim AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY crates/mochi-kernel ./crates/mochi-kernel
COPY crates/mochi-game-server ./crates/mochi-game-server
COPY mochi-physics-wasm/Cargo.toml ./mochi-physics-wasm/Cargo.toml
COPY mochi-native/src-tauri/Cargo.toml ./mochi-native/src-tauri/Cargo.toml
RUN mkdir -p mochi-physics-wasm/src mochi-native/src-tauri/src \
  && echo "pub fn _stub() {}" > mochi-physics-wasm/src/lib.rs \
  && echo "fn main() {}" > mochi-native/src-tauri/src/main.rs \
  && cargo build --release -p mochi-game-server

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/mochi-game-server /usr/local/bin/mochi-game-server
ENV MOCHI_SERVER_BIND=0.0.0.0:7777
ENV MOCHI_UDP_BIND=0.0.0.0:7778
ENV MOCHI_SERVER_REGION=sg
EXPOSE 7777/tcp
EXPOSE 7778/udp
CMD ["/usr/local/bin/mochi-game-server"]
