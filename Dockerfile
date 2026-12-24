FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export PIP_CERT=/run/secrets/ca; fi; pip install --no-cache-dir -r requirements.txt
COPY app.py news.json .
COPY static static
RUN chmod -R a+rX /app
USER 10001
CMD ["gunicorn","--no-control-socket","--bind","0.0.0.0:8000","--threads","8","app:app"]
