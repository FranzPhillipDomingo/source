# SP850 V2 power supply fan

The front-mounted **Lian Li SP850 V2** SFX PSU (`125 × 100 × 63.5 mm`, oriented `63.5 (X) × 100 (Y) × 125 (Z)` in the upper front cage) houses a **92 mm Fluid Dynamic Bearing (FDB)** fan (`up to 3,000 RPM`, `Zero RPM` semi-passive below `~40%` load / thermal threshold). [Lian Li SP V2](https://lian-li.com/product/sp-v2/)

In this build, the 92 mm fan draws ambient air from the **front mesh (`+X`)** and exhausts **upward (`+Y`)** through the perforated inner steel deck and top roof mesh. Its internal firmware operates independently without a Fan Control sensor or PWM wire. Because PSU exhaust contributes passive top exit flow only during heavy system power (`>340 W` DC), `0.1.0-beta.1` maintains active low-duty top exhaust (`28–30.5%`) during warm idle and light work when the PSU fan is stopped.
