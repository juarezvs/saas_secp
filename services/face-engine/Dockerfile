FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
WORKDIR /app
COPY requirements.lock ./
RUN pip install --no-cache-dir -r requirements.lock && useradd --uid 10001 --create-home secp
COPY engine ./engine
USER 10001
EXPOSE 8042
CMD ["uvicorn", "engine.api:factory", "--factory", "--host", "0.0.0.0", "--port", "8042", "--workers", "1", "--no-access-log"]
