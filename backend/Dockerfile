# ============================================================
# Generic FastAPI production image
# Python + uv + FastAPI CLI
# ============================================================

ARG PYTHON_IMAGE=python:3.14-slim
ARG UV_IMAGE=ghcr.io/astral-sh/uv:0.13.12

# 获取 uv
FROM ${UV_IMAGE} AS uv

# Python 官方基础镜像
FROM ${PYTHON_IMAGE}

# 安装 uv
COPY --from=uv /uv /uvx /bin/

# Python / uv 环境
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/app/.venv \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

# 先复制依赖文件，充分利用 Docker 缓存
COPY pyproject.toml uv.lock ./

# 安装生产依赖，不安装开发依赖和项目本身
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project

# 最后复制应用代码
COPY . .

# 容器内部监听端口
EXPOSE 80

# FastAPI 官方 CLI 启动方式
# Exec 形式，PID 1 直接运行 FastAPI
CMD ["fastapi", "run", "main.py", "--host", "0.0.0.0", "--port", "80", "--proxy-headers"]