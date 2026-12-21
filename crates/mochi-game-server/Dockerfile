# Multi-stage production container for Mochi Dedicated 60 Hz Rust Game Server
# Deploy to Fly.io (sin/nrt), Railway, or any regional VPS:
#   docker build -f crates/mochi-game-server/Dockerfile -t mochi-game-server .
#   docker run -p 7777:7777 -p 7778:7778/udp -e MOCHI_SERVER_REGION=sg mochi-game-server

FROM rust:slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends g++ && rm -rf /var/lib/apt/lists/*
RUN printf '[workspace]\nresolver = "2"\nmembers = ["crates/mochi-kernel", "crates/mochi-game-server"]\n\n[profile.release]\nopt-level = 3\nlto = true\ncodegen-units = 1\npanic = "abort"\nstrip = true\n' > Cargo.toml
COPY crates/mochi-kernel ./crates/mochi-kernel
COPY crates/mochi-game-server ./crates/mochi-game-server
RUN cargo build --release -p mochi-game-server

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/mochi-game-server /usr/local/bin/mochi-game-server
ENV MOCHI_SERVER_BIND=0.0.0.0:7777
ENV MOCHI_UDP_BIND=0.0.0.0:7778
ENV MOCHI_SERVER_REGION=sin
EXPOSE 7777/tcp
EXPOSE 7778/udp
CMD ["/usr/local/bin/mochi-game-server"]
