# TASK-047 pipeline sizes

| File                                                                 |        Before |         After |    Change |
| -------------------------------------------------------------------- | ------------: | ------------: | --------: |
| `assets/optimized/models/props/bench.glb`                            |       21.4 KB |        7.0 KB |    -67.4% |
| `assets/optimized/models/props/circular-flower-bed.glb`              |       41.1 KB |       29.9 KB |    -27.1% |
| `assets/optimized/models/props/park-lamp-post.glb`                   |       10.6 KB |        5.8 KB |    -45.1% |
| `assets/optimized/models/props/park-seesaw.glb`                      |       16.8 KB |       11.9 KB |    -29.2% |
| `assets/optimized/models/props/park-swing-set.glb`                   |       17.3 KB |       11.9 KB |    -31.3% |
| `assets/optimized/textures/grass/grass_ground_albedo_2048.ktx2`      |     1061.0 KB |      625.8 KB |    -41.0% |
| `assets/optimized/textures/grass/grass_ground_albedo_512.ktx2`       |       55.0 KB |       45.9 KB |    -16.5% |
| `assets/optimized/textures/grass/grass_ground_diff_1k.ktx2`          |      856.0 KB |      156.7 KB |    -81.7% |
| `assets/optimized/textures/grass/grass_ground_nor_gl_1k.ktx2`        |     1279.8 KB |     1241.3 KB |     -3.0% |
| `assets/optimized/textures/grass/grass_ground_normal_1024.ktx2`      |      580.3 KB |     1244.6 KB |    114.5% |
| `assets/optimized/textures/grass/grass_ground_normal_512.ktx2`       |      138.0 KB |      310.6 KB |    125.0% |
| `assets/optimized/textures/grass/grass_ground_rough_1k.ktx2`         |      320.5 KB |       83.5 KB |    -74.0% |
| `assets/optimized/textures/grass/grass_ground_roughness_1024.ktx2`   |        6.6 KB |       22.3 KB |    238.8% |
| `assets/optimized/textures/grass/grass_ground_roughness_512.ktx2`    |        1.7 KB |        5.9 KB |    241.0% |
| `assets/optimized/textures/mall/marble_01_albedo_1024.ktx2`          |       64.4 KB |      109.7 KB |     70.4% |
| `assets/optimized/textures/mall/marble_01_albedo_2048.ktx2`          |      292.8 KB |      431.7 KB |     47.4% |
| `assets/optimized/textures/mall/marble_01_albedo_512.ktx2`           |       14.3 KB |       32.4 KB |    126.2% |
| `assets/optimized/textures/mall/marble_01_normal_1024.ktx2`          |       13.0 KB |      141.4 KB |    991.9% |
| `assets/optimized/textures/mall/marble_01_normal_512.ktx2`           |        3.2 KB |       33.1 KB |    918.9% |
| `assets/optimized/textures/mall/marble_01_roughness_1024.ktx2`       |       21.4 KB |       62.6 KB |    192.1% |
| `assets/optimized/textures/mall/marble_01_roughness_512.ktx2`        |        8.1 KB |       23.8 KB |    193.8% |
| `assets/optimized/textures/mall/oak_wood_planks_albedo_1024.ktx2`    |      132.9 KB |      154.5 KB |     16.2% |
| `assets/optimized/textures/mall/oak_wood_planks_albedo_2048.ktx2`    |      514.6 KB |      606.3 KB |     17.8% |
| `assets/optimized/textures/mall/oak_wood_planks_albedo_512.ktx2`     |       31.1 KB |       43.5 KB |     39.9% |
| `assets/optimized/textures/mall/oak_wood_planks_normal_1024.ktx2`    |       12.4 KB |      127.5 KB |    930.0% |
| `assets/optimized/textures/mall/oak_wood_planks_normal_512.ktx2`     |        1.2 KB |        6.2 KB |    412.2% |
| `assets/optimized/textures/mall/oak_wood_planks_roughness_1024.ktx2` |      350.7 KB |      159.0 KB |    -54.7% |
| `assets/optimized/textures/mall/oak_wood_planks_roughness_512.ktx2`  |       75.1 KB |       45.7 KB |    -39.1% |
| **Total**                                                            | **5941.5 KB** | **5780.4 KB** | **-2.7%** |

Self-hosted decoders: `libs/basis/basis_transcoder.js`, `libs/basis/basis_transcoder.wasm`, `libs/meshopt/meshopt_decoder.module.js`.
