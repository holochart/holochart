<!-- holochart-performance-report -->

### SwiftShader performance

Commit: working-tree. Samples exclude two warmups; values are medians in ms.

| Case                  | Base | Head | Change | Status                                                             |
| --------------------- | ---: | ---: | -----: | ------------------------------------------------------------------ |
| scatter.calc.100k     | 0.20 | 0.30 |  50.0% | warn: Over 10%, but below the 1 ms noise floor; flagged for review |
| histogram2d.calc.100k | 1.90 | 2.10 |  10.5% | warn: Over 10%, but below the 1 ms noise floor; flagged for review |
| scatter.calc.1m       | 1.80 | 1.90 |   5.6% | pass: Within regression budget                                     |
| scatter.pan.1m        | 0.30 | 0.30 |   0.0% | pass: Within regression budget                                     |
| cartesian.layout.1m   | 1.40 | 1.20 | -14.3% | pass: Within regression budget                                     |

This CPU/SwiftShader subset does not establish hardware FPS, B2 input latency, or pixel parity.
