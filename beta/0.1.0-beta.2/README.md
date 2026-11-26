# B4-mATX Fan Control 0.1.0-beta.2

In the Airflow Workbench, open **Benchmark**, select **Room warming and dust**, and set the starting room temperature and dust level. Use **Compare betas** for beta.2 and beta.1 or **All** to include the other curves. The setup, live run, and exported report show the effective conditions for each stage. [Benchmark results](../../testing/0.1.0-beta.2/results.md)

## Controller changes

Beta.2 advances selected radiator, bottom intake, and pump curves as the room warms above 25 °C or the configured dust estimate increases. The workbench supplies the current conditions at each controller update. The extra duty comes in through the normal temperature ramps and hysteresis, with more airflow directed through the filtered intakes. The radiator also has a faster response to high CPU temperature, and the top and bottom fan ramps use less duty at moderate GPU temperatures.

The CPU and GPU high-temperature holds, sensor-loss fallbacks, and calibrated startup floors carry over from beta.1. The GPU fans use the existing Adrenalin curve. [Adrenalin setup](../0.1.0-beta.1/rx-9070-gre-adrenalin.md)

## Fan Control V286

The [desktop profile](fancontrol-b4-matx.json) uses the 25 °C, clean-filter setting. To generate a desktop preset for a known room temperature and estimated dust percentage, run the builder from the repository root. The resulting JSON uses the entered conditions for its fixed curves. The workbench applies the same compensation live.

```powershell
node testing/0.1.0-beta.2/build-profile.mjs 30 55 "$env:TEMP\fancontrol-beta2-30c-55pct.json"
```
