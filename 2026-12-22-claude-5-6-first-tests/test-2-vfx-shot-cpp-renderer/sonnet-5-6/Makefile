NVCC ?= nvcc
NVFLAGS = -O3 --use_fast_math -arch=sm_86 -std=c++17 -Xcompiler -O3 -Xcompiler -fopenmp

all: build/render build/audio

build/render: src/render.cu src/post.cuh src/particles.cuh src/volumes.cuh src/surface.cuh src/clouds.cuh src/gpu_base.cuh src/common.h src/scene.h src/ocean.h
	@mkdir -p build
	$(NVCC) $(NVFLAGS) -o $@ src/render.cu -lgomp

build/audio: src/audio.cpp src/common.h src/scene.h
	@mkdir -p build
	$(CXX) -O2 -std=c++17 -o $@ src/audio.cpp

clean:
	rm -rf build
