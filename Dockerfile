# Multi-stage Dockerfile for OS-level sandboxed FxckMcp v2.0.0 (Rust Core + Node.js 22)
FROM rust:1-bookworm AS rust-builder
WORKDIR /build
COPY rust-core ./rust-core
RUN cargo build --release --manifest-path rust-core/Cargo.toml

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 10001 fxckmcp
WORKDIR /app
COPY package.json fxckmcp.js server.js dashboard.js ./
COPY lib ./lib
COPY --from=rust-builder /build/rust-core/target/release/fxckmcp-core /app/bin/fxckmcp-core
RUN mkdir -p /workspace /home/fxckmcp/.fxckmcp /app/logs && chown -R fxckmcp:fxckmcp /app /workspace /home/fxckmcp/.fxckmcp

USER fxckmcp
ENV FXCKMCP_HOME=/home/fxckmcp/.fxckmcp \
    FXCKMCP_HOST=0.0.0.0 \
    FXCKMCP_TUNNEL=none
EXPOSE 9494
VOLUME ["/workspace"]
ENTRYPOINT ["node", "/app/server.js"]
CMD ["/workspace", "--port", "9494"]
