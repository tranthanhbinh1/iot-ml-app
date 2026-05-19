# Hardware — BOM, GPIO Map, Enclosure

## Bill of Materials

| Item | Specification | Est. Cost (VND) | Source |
|------|---------------|-----------------|--------|
| MCU | ESP32-S3-WROOM-1-N16R8 (Cam Kit) | 280,000–380,000 | TuHu / Linh Kiện 3M |
| Camera | OV2640 2MP (included in kit) | — | — |
| Ultrasonic | HC-SR04 | 20,000 | Any electronics shop |
| Power | 5 V 2 A USB power bank or Li-Po | 100,000 | — |
| Housing | 3D printed (FabLab USTH / Phenikaa) | ~50,000 (filament) | — |
| **Total** | | **~500,000 VND (~$20)** | |

Order 2 kits as spares (ESD / DOA risk).

## GPIO Map

Confirm on your board schematic before soldering. Update this table after brings-up.

| Signal | GPIO | Notes |
|--------|------|-------|
| HC-SR04 TRIG | TBD (CONFIG_HC_SR04_TRIG_GPIO) | 3.3 V output |
| HC-SR04 ECHO | TBD (CONFIG_HC_SR04_ECHO_GPIO) | Level-shift from 5 V if needed |
| Status LED | TBD | Active-high |
| Camera (OV2640) | Kit default | See `firmware/main/camera.cpp` |

## Enclosure Requirements

- Camera FOV: ≥ 60° horizontal, unobstructed
- USB-C power port accessible from outside
- Ventilation slots for Wi-Fi antenna clearance
- Ultrasonic sensor facing forward, mount angle avoids floor echoes
- Target size: printable on a standard 200×200 mm bed

STL files go in `hardware/enclosure/`.
Wiring diagrams go in `hardware/wiring/`.

## Power Notes

- Stable 5 V ≥ 2 A required; voltage drop on long USB cables causes brown-out during Wi-Fi + camera peak
- Confirm power bank doesn't cut off at low-current draw (some banks auto-shutoff)
