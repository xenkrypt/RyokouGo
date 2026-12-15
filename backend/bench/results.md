# Benchmark results

Date: 2026-12-15

## Machine

- Node: v22.14.0
- CPU: Intel(R) Core(TM) i5-10300H CPU @ 2.50GHz (8 logical cores)
- OS: Windows_NT 10.0.26300 (x64)
- Memory: 15.8 GB

## Setup

- Places: the real Kyoto and Tokyo places in the database.
- Travel times: the distance estimate, not OpenRouteService, so runs can be repeated.
- Every method gets the same places, the same travel times and the same rules. The request is a Wednesday start, 09:00 to 18:00, normal pace, interests temple_shrine, museum, landmark, no budget limit.
- A case with N places uses the N best scoring places for those interests.
- Score is the sum of popularity and interest bonuses of the visited places. Higher is better. Travel is not part of the score.
- random: places in a random order, each put at a random position where it fits. Average over 20 seeds.
- nearest neighbour: each day starts with the best scoring place that fits, then goes to the closest place that still fits.
- RyokouGo: greedy insertion and 2-opt, as used by the API.
- Runtime: median of 7 timed runs after one warm-up run (random: median over its 20 seed runs). It covers planning and building the itinerary, not loading data or building the travel table.
- Invalid outputs failed validateItinerary. They are left out of the averages.

## Averages over all cases

| Method | Score | Travel (min) | Stops | Travel per stop (min) | Runtime (ms) | Invalid outputs |
|---|---|---|---|---|---|---|
| random | 70.4 | 275.6 | 9.9 | 27.80 | 0.42 | 0 of 360 |
| nearest neighbour | 69.0 | 118.6 | 9.7 | 12.27 | 0.38 | 0 of 18 |
| RyokouGo | 76.1 | 138.1 | 10.6 | 13.01 | 2.43 | 0 of 18 |

## Score comparison

Against nearest neighbour: RyokouGo scored higher in 11 cases, equal in 6, lower in 1 of 18.
- kyoto, 3 day(s), 25 places: RyokouGo 123.0, nearest neighbour 130.0

Against random: RyokouGo scored higher in 14 cases, equal in 3, lower in 1 of 18.
- kyoto, 3 day(s), 25 places: RyokouGo 123.0, random 125.7

## All cases

| Case | Method | Score | Travel (min) | Stops | Runtime (ms) | Invalid outputs |
|---|---|---|---|---|---|---|
| kyoto, 1 day, 10 places | random | 40.6 | 98.5 | 5.5 | 0.22 | 0 of 20 |
| kyoto, 1 day, 10 places | nearest neighbour | 37.0 | 63.0 | 5.0 | 0.20 | 0 of 1 |
| kyoto, 1 day, 10 places | RyokouGo | 46.0 | 75.0 | 6.0 | 0.45 | 0 of 1 |
| kyoto, 2 days, 10 places | random | 73.6 | 178.5 | 9.9 | 0.22 | 0 of 20 |
| kyoto, 2 days, 10 places | nearest neighbour | 74.0 | 128.0 | 10.0 | 0.19 | 0 of 1 |
| kyoto, 2 days, 10 places | RyokouGo | 74.0 | 117.0 | 10.0 | 0.60 | 0 of 1 |
| kyoto, 3 days, 10 places | random | 74.0 | 168.1 | 10.0 | 0.14 | 0 of 20 |
| kyoto, 3 days, 10 places | nearest neighbour | 74.0 | 128.0 | 10.0 | 0.15 | 0 of 1 |
| kyoto, 3 days, 10 places | RyokouGo | 74.0 | 97.0 | 10.0 | 1.02 | 0 of 1 |
| kyoto, 1 day, 25 places | random | 41.9 | 144.1 | 5.9 | 0.32 | 0 of 20 |
| kyoto, 1 day, 25 places | nearest neighbour | 43.0 | 45.0 | 6.0 | 0.22 | 0 of 1 |
| kyoto, 1 day, 25 places | RyokouGo | 45.0 | 67.0 | 6.0 | 1.17 | 0 of 1 |
| kyoto, 2 days, 25 places | random | 83.0 | 282.4 | 11.7 | 0.31 | 0 of 20 |
| kyoto, 2 days, 25 places | nearest neighbour | 86.0 | 110.0 | 12.0 | 0.38 | 0 of 1 |
| kyoto, 2 days, 25 places | RyokouGo | 88.0 | 139.0 | 12.0 | 2.47 | 0 of 1 |
| kyoto, 3 days, 25 places | random | 125.7 | 421.2 | 17.6 | 0.40 | 0 of 20 |
| kyoto, 3 days, 25 places | nearest neighbour | 130.0 | 173.0 | 18.0 | 0.45 | 0 of 1 |
| kyoto, 3 days, 25 places | RyokouGo | 123.0 | 263.0 | 17.0 | 3.14 | 0 of 1 |
| kyoto, 1 day, 50 places | random | 41.9 | 147.7 | 5.9 | 0.28 | 0 of 20 |
| kyoto, 1 day, 50 places | nearest neighbour | 43.0 | 32.0 | 6.0 | 0.65 | 0 of 1 |
| kyoto, 1 day, 50 places | RyokouGo | 43.0 | 35.0 | 6.0 | 1.86 | 0 of 1 |
| kyoto, 2 days, 50 places | random | 81.4 | 270.1 | 11.5 | 0.60 | 0 of 20 |
| kyoto, 2 days, 50 places | nearest neighbour | 86.0 | 66.0 | 12.0 | 0.91 | 0 of 1 |
| kyoto, 2 days, 50 places | RyokouGo | 88.0 | 106.0 | 12.0 | 4.62 | 0 of 1 |
| kyoto, 3 days, 50 places | random | 124.0 | 417.6 | 17.5 | 1.16 | 0 of 20 |
| kyoto, 3 days, 50 places | nearest neighbour | 130.0 | 129.0 | 18.0 | 1.05 | 0 of 1 |
| kyoto, 3 days, 50 places | RyokouGo | 130.0 | 145.0 | 18.0 | 8.37 | 0 of 1 |
| tokyo, 1 day, 10 places | random | 39.2 | 183.6 | 5.6 | 0.05 | 0 of 20 |
| tokyo, 1 day, 10 places | nearest neighbour | 28.0 | 77.0 | 4.0 | 0.04 | 0 of 1 |
| tokyo, 1 day, 10 places | RyokouGo | 42.0 | 125.0 | 6.0 | 0.24 | 0 of 1 |
| tokyo, 2 days, 10 places | random | 70.0 | 347.7 | 10.0 | 0.08 | 0 of 20 |
| tokyo, 2 days, 10 places | nearest neighbour | 70.0 | 150.0 | 10.0 | 0.06 | 0 of 1 |
| tokyo, 2 days, 10 places | RyokouGo | 70.0 | 198.0 | 10.0 | 0.27 | 0 of 1 |
| tokyo, 3 days, 10 places | random | 70.0 | 296.1 | 10.0 | 0.08 | 0 of 20 |
| tokyo, 3 days, 10 places | nearest neighbour | 70.0 | 150.0 | 10.0 | 0.06 | 0 of 1 |
| tokyo, 3 days, 10 places | RyokouGo | 70.0 | 121.0 | 10.0 | 0.30 | 0 of 1 |
| tokyo, 1 day, 25 places | random | 35.4 | 189.6 | 5.0 | 0.19 | 0 of 20 |
| tokyo, 1 day, 25 places | nearest neighbour | 35.0 | 92.0 | 5.0 | 0.14 | 0 of 1 |
| tokyo, 1 day, 25 places | RyokouGo | 42.0 | 130.0 | 6.0 | 0.74 | 0 of 1 |
| tokyo, 2 days, 25 places | random | 69.0 | 364.9 | 9.8 | 0.38 | 0 of 20 |
| tokyo, 2 days, 25 places | nearest neighbour | 63.0 | 182.0 | 9.0 | 0.26 | 0 of 1 |
| tokyo, 2 days, 25 places | RyokouGo | 77.0 | 188.0 | 11.0 | 1.86 | 0 of 1 |
| tokyo, 3 days, 25 places | random | 102.5 | 500.1 | 14.7 | 0.56 | 0 of 20 |
| tokyo, 3 days, 25 places | nearest neighbour | 91.0 | 293.0 | 13.0 | 0.34 | 0 of 1 |
| tokyo, 3 days, 25 places | RyokouGo | 119.0 | 262.0 | 17.0 | 3.23 | 0 of 1 |
| tokyo, 1 day, 50 places | random | 34.6 | 163.7 | 5.0 | 0.46 | 0 of 20 |
| tokyo, 1 day, 50 places | nearest neighbour | 28.0 | 44.0 | 4.0 | 0.27 | 0 of 1 |
| tokyo, 1 day, 50 places | RyokouGo | 42.0 | 133.0 | 6.0 | 1.58 | 0 of 1 |
| tokyo, 2 days, 50 places | random | 64.4 | 327.4 | 9.2 | 0.81 | 0 of 20 |
| tokyo, 2 days, 50 places | nearest neighbour | 63.0 | 111.0 | 9.0 | 0.67 | 0 of 1 |
| tokyo, 2 days, 50 places | RyokouGo | 77.0 | 133.0 | 11.0 | 4.22 | 0 of 1 |
| tokyo, 3 days, 50 places | random | 96.6 | 460.6 | 13.8 | 1.25 | 0 of 20 |
| tokyo, 3 days, 50 places | nearest neighbour | 91.0 | 162.0 | 13.0 | 0.82 | 0 of 1 |
| tokyo, 3 days, 50 places | RyokouGo | 119.0 | 151.0 | 17.0 | 7.66 | 0 of 1 |
