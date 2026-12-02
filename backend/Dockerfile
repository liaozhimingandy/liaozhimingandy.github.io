# tools backend 运行时镜像：FastAPI + uvicorn + psycopg3。
# 按 FastAPI 官方文档（https://fastapi.tiangolo.com/zh/deployment/docker/）推荐方式构建：
#   - 官方 python 镜像从头构建，不用已弃用的 tiangolo/uvicorn-gunicorn-fastapi；
#   - 先 COPY requirements.txt 安装依赖、最后才 COPY 代码（最大化利用 Docker 缓存，
#     代码改动不重装依赖）；
#   - CMD 用 exec 形式的 `fastapi run`（官方推荐启动命令，PID 1 直接是主进程，
#     保证 SIGTERM 优雅停机并触发 lifespan 关停事件；fastapi run 自带
#     --proxy-headers 支持，容器在 Traefik 等 TLS 终止代理后运行时还原真实协议）。
#   - 健康检查不放镜像里，统一放 docker-compose.yml 的 healthcheck 块
#     （编排层可按部署形态调整间隔/阈值，镜像保持通用）。
# 基础镜像可覆盖，便于国内云主机走镜像加速：
#   docker build --build-arg PYTHON_IMAGE=docker.m.daocloud.io/library/python:3.14-slim .
ARG PYTHON_IMAGE=python:3.14-slim
FROM ${PYTHON_IMAGE}

# 运行时：非 root 用户，缩小攻击面
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# 仅装生产依赖（dev/langchain 调试扩展不进镜像；fastapi-cli 提供 `fastapi run`）
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# 应用入口与代码、SQL 迁移脚本（迁移由 compose 的 init 服务或运维手动执行）
# 标准 src layout：包在 src/app，PYTHONPATH 指向 src（镜像内不做 editable install）
COPY main.py /app/main.py
COPY src/ /app/src/
COPY sql/ /app/sql/
ENV PYTHONPATH=/app/src

RUN useradd --system --create-home --shell /usr/sbin/nologin toolsapp \
    && chown -R toolsapp:toolsapp /app
USER toolsapp

# 容器必须监听 0.0.0.0 才能被外部访问；端口与 CMD 中的 --port 保持一致
ENV AP_HOST=0.0.0.0 \
    AP_PORT=8080

EXPOSE 8080

# 官方推荐：exec 形式的 fastapi run（勿改 shell 形式，否则收不到信号、优雅停机失效）；
# 单容器单进程（官方建议：复制副本交给编排层，不在容器内堆 workers，
# lifespan 内的调度器/任务恢复也不允许多进程重复执行）。
CMD ["fastapi", "run", "main.py", "--host", "0.0.0.0", "--port", "8080", "--proxy-headers"]
