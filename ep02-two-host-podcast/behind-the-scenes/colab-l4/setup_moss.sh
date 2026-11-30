#!/bin/bash
# MOSS-TTSD v1.0 environment on a Colab VM, as the maker's README installs it
# (MOSS-TTS repo, its torch-runtime extra: torch 2.9.1+cu128, transformers 5.0.0), plus gradio for its app module.
set -x
export UV_CACHE_DIR=/content/uvcache
unset UV_SYSTEM_PYTHON UV_BREAK_SYSTEM_PACKAGES UV_CONSTRAINT UV_BUILD_CONSTRAINT  # Colab sets these; they send installs to the system Python
cd /content
[ -d MOSS-TTS ] || git clone -q --depth 1 https://github.com/OpenMOSS/MOSS-TTS.git
git -C MOSS-TTS rev-parse HEAD > /content/out/moss-tts.commit
uv venv -q /content/moss-venv -p 3.12
. /content/moss-venv/bin/activate
cd MOSS-TTS
uv pip install --python /content/moss-venv/bin/python --index-strategy unsafe-best-match --extra-index-url https://download.pytorch.org/whl/cu128 -e ".[torch-runtime]" soundfile
python -c "import torch, transformers; print('MOSS-ENV-OK', torch.__version__, transformers.__version__)"
