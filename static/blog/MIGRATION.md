---
title: "FibreSense Refactor Migration Guide"
date: "2026-02-13"
author: "ampCode deep"
excerpt: "Refactoring FibreSense to a reusable SDK"
readTime: 10
---

# FibreSense Refactor Migration Guide

## Goals And Constraints

- Target hardware: Raspberry Pi 3 A+ with 512 MB RAM, 64 GB micro SD.
- Runtime: Bun + TypeScript.
- Storage: local Qdrant with persistent storage on micro SD.
- No web server: routes become SDK functions.
- A TypeScript client will depend on the SDK module output from this refactor.

## What Can Be Reused

### Qdrant Data Access Layer

- Reuse: core Qdrant operations in [app/utils/qdrant.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/qdrant.server.js).
- Candidates for extraction:
- `create_coll`, `delete_coll`, `get_collections`, `get_coll_details`, `get_all_details`, `get_vector_size`.
- `search_points`, `search_batch`, `get_points`, `getManyPoints`, `get_a_point`, `add_points`, `add_pointsPlus2D`.
- `delete_points`, `delete_device`, `search_device`, `getMatrixPairs`, `get_pointsByMaterial`.
- Helpers: `hasValueDeep`, `truncateVector`, `truncatePoint`, `stringToVector`, `validateNVPT`.
- Notes: current file hard-codes environment-based server selection, a Koshatrace 2D derivative API, and a global `db.USER` config. These should become injectable options and typed configuration to reduce memory usage and make the SDK reusable.

@TODO: review helpers - some are ineffient. - explore _lodaash module for `hasValueDeep` `stringToVector`
@TODO: evaluate some of the candidates for extraction - some are ineffient some may not be needed based on the SDK use cases
@TODO: evaluate local qdrant - without docker is this even possible? 
@TODO: How about in memory quadrant? what is the memory footprint? How can we manage persistence?


### Preprocessing And Math

- Reuse: SNV preprocessing in [app/utils/preprocess.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/preprocess.server.js).
- Reuse: AOI utilities in [app/utils/aoi.js](file:///Users/ugmurthy/jsfibresense/app/utils/aoi.js).
- Reuse: stats utilities in [app/utils/stats.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/stats.server.js).
- Notes: `simple-statistics` can be replaced with lightweight inlined math if needed for memory.

@TODO evaluate the need for `simple-statistics`
@TODO `aoi.js` may not be needed for the SDK
@TODO optimise SNV preprocessing - it is inefficient 

### Prediction And ERP Integration

- Reuse: prediction client in [app/utils/predict.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/predict.server.js).
- Reuse: ERP payload assembly in [app/utils/erp.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/erp.server.js).
- Notes: prediction and Koshatrace services remain local; keep configurable base URLs for future portability.

@TODO: reconfirm/reshape ERP payload assembly and the `erp.server.js` from a batch transfer point of view

### Data Import Tools

- Reuse: streaming import logic in [app/utils/js2points.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/js2points.server.js).
- Notes: JSONStream and streaming pipeline are aligned with constrained memory; keep this pattern for SD-card data ingestion.

@TODO: this was needed for upload in the earlier version - may not be needed for the SDK
@TODO: above has bearing on how references will be preloaded into qdrant db

### Device Data Helpers

- Reuse: sensor correction logic in [app/utils/device.client.js](file:///Users/ugmurthy/jsfibresense/app/utils/device.client.js) for raw to actual reflectance conversion.
- Notes: the rest of `serial.client.js` and `usb.client.js` are browser-only and should not be used in the Bun SDK.

@TODO: This requires a rethink - how to handle device data in the SDK
@TODO: C, RUST are alternative but complexity increases

### Web-Only Code (Not Reused)

- Remix routes in `app/routes/*` (API handlers) and UI components in `app/components/*`.
- Client-side hooks and UI assets.
- These can be translated into SDK functions as described below.

## SDK Module Extraction Map

### 1) `sdk/config`

- New: Type definitions for config, Qdrant connection, collection naming, device settings, prediction features.
- Input source: `db.USER`, environment variables, and settings objects used in routes like [app/routes/vdb.upsert.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/vdb.upsert.jsx).

@TODO: Getting this right is key to success

### 2) `sdk/qdrant`

- Extract a typed Qdrant client from [app/utils/qdrant.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/qdrant.server.js).
- Remove global mutable state (`db.USER`, `db.SERVER`), replace with a `createQdrantClient(config)` factory.
- Add a small fetch wrapper that handles errors consistently and supports Bun.

@TODO: Exploit factory approach
@TODO: Decide on logging - this will be key to debugging - approach is from an agent and human perspective

### 3) `sdk/preprocess`

- Move SNV and AOI logic to TS modules from [app/utils/preprocess.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/preprocess.server.js) and [app/utils/aoi.js](file:///Users/ugmurthy/jsfibresense/app/utils/aoi.js).
- Add types for `MeasurementVector`, `Segment`, `Range`.

@TODO: Focus on SNV only

### 4) `sdk/prediction`

- Move prediction client from [app/utils/predict.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/predict.server.js).
- Add request/response types and a configurable base URL.
- Optional feature flag for offline mode.

@TODO: Good idea - explore - local, local.inmemory option and if Pi can manage with limited ram!

### 5) `sdk/erp`

- Extract ERP assembly/sending from [app/utils/erp.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/erp.server.js).
- Make headers an explicit parameter so the SDK can be used without cookies or server session state.

@TODO: this will be a batch process, tracking needed : whats sent, whats not etc


### 6) `sdk/ingest`

- Convert [app/utils/js2points.server.js](file:///Users/ugmurthy/jsfibresense/app/utils/js2points.server.js) into a streaming importer.
- Ensure it supports Bun streams and batches.

@TODO: Ignore

### 7) `sdk/measurements`

- Extract core algorithms from API routes.
- `upsertMeasurement`: derived from [app/routes/vdb.upsert.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/vdb.upsert.jsx).
- `deleteMeasurement`: derived from [app/routes/vdb.delete.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/vdb.delete.jsx).
- `searchMeasurement`: derived from [app/routes/api.search.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/api.search.jsx) and [app/routes/vdb.search.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/vdb.search.jsx).
- `getMatrixPairs`: derived from [app/routes/api.matrixpairs.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/api.matrixpairs.jsx).
- `filterMaterials`: derived from [app/routes/api.filtermaterial.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/api.filtermaterial.jsx).
- `materialPairs`: derived from [app/routes/api.materialpairs.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/api.materialpairs.jsx).

@TODO: core of the system: testing rigour needed
@TODO: review last 3 methods - may not be needed.


### 8) `sdk/device`

- `createDeviceCollection`, `addDevice`, `fetchDeviceCalibration` based on [app/routes/vdb.device-add.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/vdb.device-add.jsx) and [app/routes/vdb.device.jsx](file:///Users/ugmurthy/jsfibresense/app/routes/vdb.device.jsx).
- Use the shared `stringToVector` helper from the Qdrant module.

@TODO: review - I don't recall what this was for? and if it was and experimental API - investigate

## Migration Path

### Phase 1: Inventory And Configuration

- Freeze current env variable usage and document required keys: `VDB_URL`, `VDB_SERVER`, `VDB_API_KEY`, `KOSHATRACE_*`, `ERP_API_URL`.
- Confirm local service endpoints for prediction and Koshatrace on the Pi.
- Decide on Qdrant storage location on the SD card, with a documented path.

### Phase 2: SDK Foundation

- Implement `sdk/config` and `sdk/qdrant` in TypeScript.
- Build minimal tests for Qdrant interactions (create collection, add, search, delete).
- Validate with a local Qdrant instance and small sample vectors.


@TODO: Basic Qdrant setup, factory function
@TODO: Configuration and environment variables


### Phase 3: Measurement Pipeline

- Port preprocessing (`SNV`, AOI) to `sdk/preprocess`.
- Port prediction + ERP to `sdk/prediction` and `sdk/erp`, adding feature flags.
- Build `sdk/measurements/upsertMeasurement` to cover:
- Vector validation and optional truncation.
- SNV pipeline and 2D derivative retrieval.
- Upsert vector + 2D vector + optional L2 processing.
- Search against reference and assemble prediction results.
- ERP assembly and optional submission.

@TODO: Do Phase 4 and then 3
@TODO: core of the system 
@TODO: Explore serial port solution before progressing with SDK - this will make or break the project.

### Phase 4: Device And Ingest

- Port `sdk/device` and `sdk/ingest`.
- Ensure ingestion is streaming and batch-safe on low memory hardware.

### Phase 5: Client Integration

- Replace API calls with direct SDK method calls in the TypeScript client.
- Ensure all SDK methods return typed results with stable error handling.

## Hardware Fit Considerations

- Use streaming for any large inputs and avoid in-memory JSON parsing for big datasets.
- Keep dependency count small and avoid large UI or server frameworks.
- Precompute and cache constant reference data (like calibration vectors) on disk.
- Batch Qdrant writes with small batch size to avoid memory spikes.

## Serial/USB Sample Code

### Serialport Example (`/dev/ttyUSB*` or `/dev/ttyACM*`)

```ts
import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";

const port = new SerialPort({ path: "/dev/ttyUSB0", baudRate: 115200 });
const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));

parser.on("data", (line) => {
  // Each line could be CSV or JSON from the device
  console.log("RX", line);
});

port.on("open", () => {
  // Example command write
  port.write("MEASURE\n");
});

port.on("error", (err) => {
  console.error("Serial error", err);
});
```

### Tiny Rust Sidecar Over Stdio

```rust
use std::io::{self, Read, Write};
use std::time::Duration;

fn main() -> io::Result<()> {
    // Example: open a serial device and proxy stdin->serial, serial->stdout.
    // Build with: cargo build --release
    let port_name = std::env::var("FS_SERIAL").unwrap_or("/dev/ttyUSB0".into());
    let mut port = serialport::new(port_name, 115_200)
        .timeout(Duration::from_millis(50))
        .open()
        .expect("Failed to open port");

    let mut stdin = io::stdin();
    let mut stdout = io::stdout();

    let mut buf = [0u8; 1024];
    loop {
        // Read from stdin and forward to serial
        if let Ok(n) = stdin.read(&mut buf) {
            if n > 0 {
                let _ = port.write_all(&buf[..n]);
            }
        }

        // Read from serial and forward to stdout
        match port.read(&mut buf) {
            Ok(n) if n > 0 => {
                let _ = stdout.write_all(&buf[..n]);
                let _ = stdout.flush();
            }
            _ => {}
        }
    }
}
```

```ts
// Bun caller for the Rust sidecar
const proc = Bun.spawn(["./serial-bridge"], {
  env: { ...process.env, FS_SERIAL: "/dev/ttyUSB0" },
  stdin: "pipe",
  stdout: "pipe",
  stderr: "inherit",
});

proc.stdin.write("MEASURE\n");
for await (const chunk of proc.stdout) {
  console.log("RX", new TextDecoder().decode(chunk));
}
```

## Proposed SDK Surface (TypeScript)

- `createQdrantClient(config)`
- `upsertMeasurement(input, deps)`
- `searchMeasurement(input, deps)`
- `deleteMeasurement(input, deps)`
- `getMatrixPairs(input, deps)`
- `filterMaterials(input, deps)`
- `materialPairs(input, deps)`
- `createDeviceCollection(input, deps)`
- `addDevice(input, deps)`
- `fetchDeviceCalibration(input, deps)`
- `ingestPointsFromJsonStream(input, deps)`
- `predictComposition(input, deps)`
- `sendToERP(input, deps)`

## Items To Rebuild Instead Of Reuse

- Remix route handlers and UI components.
- Browser-only serial/USB workflows.
- Any usage of global mutable configuration or `process.env` inside core SDK methods.

