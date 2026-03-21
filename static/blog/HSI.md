---
title: Converyor Belt Fabric Waste Sorting
date: 2026-03-20
author: desi
excerpt: Hyperspectral imaging (HSI) for detecting fabric waste on a conveyor belt
readTime: 5
---

### Processing Load and Architectural Best Practices for Conveyor Belt Fabric Waste Sorting

#### Overview of Use Case Challenges

Hyperspectral imaging (HSI) for detecting fabric waste on a conveyor belt involves capturing "data cubes" (2D spatial × 1D spectral dimensions, e.g., 1024×1024×256 bands at 10-bit depth) at high frame rates (30–100 FPS) to handle moving targets (small pieces ~1–10 cm, multi-colored textiles). Key challenges:

- **Data Volume**: A single frame can exceed 250 MB uncompressed; at 60 FPS, this yields ~15 GB/s raw throughput.
- **Motion Blur and Variability**: Conveyor speeds (0.5–2 m/s) require short exposure times (<1 ms), triggering noise amplification.
- **Multi-Class Complexity**: Fabrics (cotton, polyester, blends) have overlapping spectral signatures influenced by dyes, blends, and soiling.
- **Real-Time Requirement**: <50 ms latency end-to-end for sorting actuators.

Processing load is **extremely high** (10–100x higher than RGB due to spectral bands), dominated by I/O, matrix operations, and ML inference. CPU-only setups fail for real-time; GPU/TPU acceleration is mandatory.

#### Typical HSI Processing Pipeline for Real-Time Conveyor Sorting

The pipeline processes frames in a streaming fashion, optimized for throughput via parallelism. Stages (with compute estimates for a 512×512×150 cube on NVIDIA RTX 4090):

1. **Acquisition & Calibration (5–10 ms/frame)**:
   - Raw capture via USB3/10GigE/Camera Link interfaces.
   - Radiometric (flat-field, dark current subtraction) and spectral calibration (wavelength mapping).
   - **Bottleneck**: Sensor readout (e.g., Resonon Pika L: 100 FPS max). Use FPGA-based onboard calibration.
   - Load: Low (vector ops); ~10% GPU utilization.

2. **Pre-Processing (10–20 ms/frame)**:
   - Noise reduction (Savitzky-Golay smoothing, temporal averaging over 3–5 frames).
   - Bad band removal, atmospheric correction (empirical line method for factory lighting).
   - Spatial cropping to ROI (e.g., conveyor belt mask via edge detection).
   - **Bottleneck**: Memory bandwidth for cube loading. Multi-colored scraps require adaptive masking.
   - Load: Medium (filtering kernels); Sharp/ImageJS viable for JS prototypes, but C++/CUDA for prod.

3. **Dimensionality Reduction (10–15 ms/frame)**:
   - PCA/MNF (Minimum Noise Fraction) or band selection (e.g., reduce 150→10 bands).
   - For moving targets: Sliding window analysis (e.g., 10×10 pixel patches).
   - **Bottleneck**: Eigen-decomposition (O(n³) for full cube). Use randomized SVD for speed.
   - Load: High (matrix ops); GPU-parallelize via cuBLAS/cuSOLVER. Python (SPyPy) or JS via TensorFlow.js/WASM.

4. **Classification & Segmentation (15–30 ms/frame)**:
   - Spectral unmixing (N-FINDR) + ML (SVM/RF for 10–20 fabric classes; CNNs like 1D-ResNet for end-to-end).
   - Output: Pixel-wise labels → bounding boxes → sort decisions.
   - **Bottleneck**: Inference on high-dim data. Multi-color scraps need ensemble models.
   - Load: Highest (FLOPs: 10¹⁰–10¹²/frame); Quantized INT8 models on GPU/Edge TPU.

**Total Latency**: 40–75 ms/frame at 60 FPS with GPU. Without optimization: >500 ms (unusable).

#### Processing Load Breakdown

| Stage          | CPU (i9-13900K) | GPU (RTX 4090) | Memory (per frame) | Bottlenecks   |
| -------------- | --------------- | -------------- | ------------------ | ------------- |
| Calibration    | 2 ms            | 0.5 ms         | 50 MB              | I/O           |
| Pre-Proc       | 50 ms           | 5 ms           | 200 MB             | Bandwidth     |
| Dim. Red.      | 200 ms          | 10 ms          | 500 MB             | Compute (SVD) |
| Classification | 300 ms          | 15 ms          | 1 GB (batched)     | FLOPs/ML      |
| **Total**      | **552 ms**      | **30.5 ms**    | **1.75 GB**        | Data transfer |

- **Throughput Scaling**: Batch 4–8 frames for 2–5x speedup.
- **Power/Heat**: Edge devices (Jetson AGX Orin): 60W, 200 FPS possible post-optimization.

#### Hardware Requirements for Real-Time Inference

- **Edge (Preferred for Conveyor)**: NVIDIA Jetson AGX Orin (275 TOPS INT8, $2000) or Xeon w/ A100. Handles 60 FPS with <100 ms latency.
- **Cloud/Hybrid**: AWS Inferentia/G5 instances for training; edge for inference.
- **Storage**: NVMe SSD (5 GB/s) for buffering; 10GigE for multi-camera sync.
- **Avoid**: Pure CPU or low-end GPU (e.g., GTX 1650: <10 FPS).

#### Architectural Best Practices

1. **Edge Computing Pipeline**:
   - **Stream Processing**: Kafka/RabbitMQ for frame queuing; GStreamer for acquisition.
   - **ROI-First**: Detect scraps via RGB proxy (faster) → HSI only on ROIs (90% compute savings).
   - **Dataflow**: FPGA/ASIC for acquisition → GPU for compute → PLC for actuators.

2. **Parallelism Patterns**:
   - **Pipeline Parallelism**: Overlap stages (e.g., NVIDIA Triton: async inference).
   - **Model Parallelism**: Split cube across GPUs (spatial/spectral).
   - **Temporal Fusion**: Average spectra over conveyor motion trajectory.

3. **Optimization Strategies**:
   - **Quantization/Pruning**: Reduce model to 10–20 MB, 4x speedup.
   - **Band Selection**: Pre-train on fabric library (e.g., 20 key bands for textiles).
   - **Software Stack** (Linux/TS):
     | Tool | Use | TS Integration |
     |------|-----|---------------|
     | GStreamer + OpenCV | Acquisition/Preproc | node-gyp bindings |
     | TensorFlow.js/ONNX.js | Inference | Native TS, WASM accel |
     | Sharp/ImageJS | Prototyping | npm; hyperspectral via custom shaders |
     | Python Bridge (SPy) | Heavy lifting | child_process or pyodide |
   - **Fault Tolerance**: Redundant cameras, fallback RGB sorting.

4. **Scalability**:
   - Multi-camera: Synchronize via PTP; federated learning for factory-wide models.
   - Monitoring: Prometheus for FPS/latency; auto-scale on belt speed.

This architecture enables 95%+ accuracy for fabric sorting (per NV5/ENVI benchmarks), with prototypes testable via Yale HSI ecosystem tools. For TS/Linux dev: Start with ImageJS + TF.js on Jetson for PoC.
