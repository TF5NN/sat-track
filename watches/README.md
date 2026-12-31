# Northbound on the wrist (test builds)

Early test builds of a Garmin Connect IQ companion app for [Northbound](https://tf5nn.github.io/sat-track/). It fetches Northbound's compact daily orbit & frequency file (`data/watch.json`, ~9 KB) through Garmin Connect on your phone, then calculates satellite passes right on the watch from its own GPS position — working offline for up to 7 days.

> **Status: early test build (simulator-tested only).** Not yet tested on physical watches. Feedback on compass feel, text sizes, buzz timing, and real-pass usability is very welcome.

## Which file to download

Pick the `.prg` file matching your exact watch model:

| Watch | File |
|---|---|
| **Garmin Instinct 3 Solar** (45 mm / 50 mm / Tactical) | `northbound-instinct3solar45mm.prg` |
| **Garmin fēnix 6X Pro / 6X Sapphire / 6X Pro Solar** *(also tactix Delta / quatix 6X)* | `northbound-fenix6xpro.prg` |
| **Garmin Venu Sq 2** *(non-Music)* | `northbound-venusq2.prg` |
| **Garmin Venu Sq 2 Music** | `northbound-venusq2m.prg` |

*(Click a file above, then click the **Download raw file** button on GitHub.)*

## How to install (USB)

1. Connect your watch to a computer with its Garmin USB cable.
   - **Windows / Linux:** the watch mounts as a device/drive (MTP).
   - **macOS:** use [OpenMTP](https://openmtp.ganeshrvel.com/) or Android File Transfer to browse the watch's storage.
2. Open the watch's `GARMIN/APPS/` folder.
3. Copy your `.prg` file into `GARMIN/APPS/`.
4. Safely disconnect the watch. The watch will automatically absorb the app into its app list (don't be surprised if the `.prg` disappears from `GARMIN/APPS/` next time you plug in — Garmin moves sideloaded apps internally).

## First run

1. Make sure **Garmin Connect** is open/connected on your phone via Bluetooth so the watch can download Northbound's daily `watch.json` (at most once per day).
2. Open **Northbound** from your watch's apps/activities list.
3. Step outside briefly (or let it pick up a recent GPS fix) so it gets your location. After the first fix, your last location is saved so planning indoors works immediately.

## Controls

### Button watches (Instinct 3 Solar, fēnix 6X)
- **UP / DOWN** on Pass List: flip through upcoming passes.
- **START / ENTER:** open Briefing (for multi-mode satellites like ISS, a mode picker pops up first for FM / APRS / SSTV). Press **START** again to enter the Live Pass screen.
- **BACK** on the Pass List after "See passes" for one satellite: return to the full list.
- **UP / DOWN** on Live Pass: toggle between **Live Pass** (bearing + turning arrow, filled circle within 15°) and **Sky Plot** (North up). Your choice is remembered. When the pass ends, the app returns to the Pass List.
- **Hold MENU** on Pass List: Filters (`Good now`, `Favourites`, `ISS only`, `Everything`, `Custom`), Satellite list (star / hide / see passes; TEVEL2 grouped on one line), Buzzes on/off, Refresh data, and **Compass test**.

### Touchscreen watch (Venu Sq 2 / Venu Sq 2 Music)
- **Swipe up / down:** flip through passes, or toggle **Live Pass ↔ Sky Plot**.
- **Tap screen** (or press the top-right button): select / open.
- **Hold bottom-right button:** open Menu (Filters, Satellites, Buzzes, Refresh, Compass test).
- **Swipe right** (or short-press bottom-right button): go back.

## What the filters show
- **Good now:** FM and APRS satellites above 20° in the next 12 hours that were heard recently: at least 3 AMSAT reports in the past week, and at least half of them heard the satellite. Satellites you star are included without reports.
- **Everything:** all satellites above 5°. The list holds the 60 soonest passes (shown as `1/60+`) and refills as passes finish.

## Doppler (off by default)
For radios that do not correct Doppler themselves. Hold **MENU** on the Pass List and choose **Doppler**:
- **Show changes:** on or off.
- **Radio step:** 2.5, 5, 6.25, 10, 12.5 or 25 kHz. The watch picks as few frequencies as possible that your radio can be set to.
- **On change:** nothing, buzz (three quick pulses), beep, or both. Beep is only offered on watches that can make sounds.

On the Briefing, **UP / DOWN** (or swipe) shows all the changes, timed from the start of the pass. During the pass the frequencies change by themselves, the new one lights up for a few seconds, and you see the time to the next change. Linear transponders are not included.

## Buzz cues (can be turned off in Menu)
- **Two short:** pass starts (AOS).
- **One short:** peak elevation, or satellite moved ~30° across the sky.
- **One long:** 1 minute left before LOS.

## Changes
- **0.1.2** (31 Dec 2026): Doppler frequencies. The app checks that the phone is connected before downloading, waits a few seconds first, and calculates in smaller steps so the buttons respond better.
- **0.1.1** (31 Dec 2026): "Everything" no longer runs out of memory and crashes. "Good now" leaves out satellites with too few reports. The app looks for a fresh GPS position instead of trusting an old one, tries a failed download again after an hour, and returns to the list when a pass ends.

## Updating or uninstalling

- **Update:** copy a newer `.prg` into `GARMIN/APPS/` over USB.
- **Uninstall:** remove **Northbound** via the **Connect IQ** phone app (My Device → My Device Apps) or **Garmin Express** on a computer.
