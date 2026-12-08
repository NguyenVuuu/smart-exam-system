FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY pyproject.toml ./
COPY src ./src
# Keep the source layout so the existing RAG cache path stays /app/.cache.
RUN pip install -e . \
    && useradd --uid 10001 --create-home agent \
    && mkdir -p /app/.cache && chown -R agent:agent /app/.cache
USER agent
EXPOSE 8001
CMD ["python", "-m", "uvicorn", "soes_agent.main:app", "--host", "0.0.0.0", "--port", "8001", "--workers", "1", "--no-access-log"]
