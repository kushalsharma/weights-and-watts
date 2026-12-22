SCR ?= build
$(SCR)/render: src/*.cu src/*.h
	mkdir -p $(SCR)
	nvcc -O3 -std=c++17 --use_fast_math -extra-device-vectorization -Xcompiler -O3,-march=native -Wno-deprecated-declarations src/main.cu -o $@.new && mv $@.new $@
