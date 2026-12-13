FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends iverilog && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY boardrun /app/boardrun
COPY examples /app/examples
COPY tests /app/tests
USER 65532:65532
ENTRYPOINT ["python", "-m", "boardrun.simulate"]
