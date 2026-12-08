# Route Simulator

## Run on Windows

1. Extract `Route-Simulator-Windows-x64.zip`.
2. Open `Route Simulator.exe` from the extracted folder. Keep its configuration file, DLLs and `assets` folder together.
3. Allow Windows location access to center the map on your position. To try playback immediately, select **Golden Gate Park** under **Sample routes**, then select **Start drive**.

The portable build targets Windows x64 with .NET Framework 4.8 or later and the Microsoft Edge WebView2 Evergreen Runtime. It was tested on Windows 11 x64. If the app reports a missing runtime, install the [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Per-monitor DPI awareness is set in the adjacent executable configuration file. At display scaling above 100%, the map renders higher-density tiles automatically.

## Simulate on your iPhone from Windows

1. On a fresh install, run `./Setup-iPhone.ps1` in PowerShell from the extracted app folder. It uses the Windows Python launcher to install the pinned `pymobiledevice3` dependency into a local virtual environment. Python 3.14 was used in the hardware test.
2. Install Apple Devices for Windows if your PC needs the Apple USB driver. Plug in the iPhone, unlock it, and trust the PC. Turn on **Developer Mode** on the iPhone. This build uses a Windows userspace tunnel on iOS 17.4 or later. The physical test used iOS 27.2.1.
3. Open Route Simulator and select **Connect iPhone**. When the header shows **iPhone USB**, use **Fixed location → Set Location on iPhone**, or open a route and choose **Start drive**. Both the moving map pin and the USB updates use the same Turf.js route sampler. The app sends a current sample up to four times per second.
4. **Pause** holds the last simulated point. **Resume** continues from the paused time. **Stop** requests restoration after a USB drive. **Restore Real Location** also works independently for a fixed point or drive. The device service does not return an acknowledgment for clearing, so **Restore sent** means the command was transmitted. Check the blue dot in Apple Maps on the iPhone to confirm the real location.
5. If USB disconnects during playback, the app pauses and indicates when restoration could not be confirmed. Reconnect the same iPhone and choose **Restore Real Location** before starting another device session.

This Windows workflow uses an open-source implementation of the paired developer service. Xcode remains available as a separate Apple-supported handoff. [pymobiledevice3 location service](https://doronz88.github.io/pymobiledevice3/latest/api/dvt/) · [Apple Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device)

## Plan and replay a drive

- Search for a place with Enter or the magnifying glass, then choose a result. **Drop pins** walks through empty waypoint fields. Each waypoint’s menu can place its pin individually.
- **Add stop** inserts a stop before the destination. Use each stop’s menu to move it up, move it down or remove it.
- **Get driving route** shows the provider’s road geometry, total distance and estimated driving time. Open **Directions** to see maneuvers.
- Use **Start drive**, **Pause**, **Resume**, **Restart** or **Stop**. The slider seeks through route time. The 1×, 2× and 5× controls change how quickly that time elapses. Choose **Driving speed** to enter a custom speed in mph at 1×. Leave the field blank to use OSRM’s road timing. The speed readout reflects the playback rate, and the map arrow points along the current road segment.
- Star a waypoint or route to save it. The **Favorites** tab reopens routes and applies saved places to the waypoint field you last selected. Favorites live in the Windows profile under `%LOCALAPPDATA%\Route Simulator\WebView2`.

### Simulate one fixed location

1. Open **Fixed location**. Search by name or address, enter a latitude and longitude, or choose **Drop a pin** and click the map.
2. Check the pin and its coordinates on the map. Click the star to save the place to Favorites.
3. Select **Export GPX for Xcode** and use the Mac steps below. The file contains one untimed waypoint for a stationary location.

Coordinates, map pins and bundled or saved places work without a Geoapify key. Entering fixed-location mode pauses an active drive. Return to **Route planner** to resume it.

### Start from your iPhone’s current location

1. If a simulation is running on the phone, turn it off in Xcode first. Enable location access for Apple Maps on your phone.
2. On your iPhone, touch and hold the **Maps** icon on the Home Screen and select **Send My Location**. Transfer the link to your PC using a method you already use.
3. Click **iPhone location** in Route Simulator and paste the link. If it’s a short link, use **Mark My Location** in Maps instead. Open the pin, swipe to its coordinates, then touch and hold to copy them. Paste the latitude and longitude in the same field.
4. Select **Set starting point**. The app centers on the phone’s one-time reading and retains your destination and stops. Refresh the start by repeating the import whenever you need a newer reading.

The importer parses the pin locally. Panning the map requests tiles for that area. **Get driving route** sends the selected coordinates to OSRM. The iPhone location workflow uses a one-time Maps snapshot. The USB developer service writes simulated positions and sends a clear command. Reading a current physical GPS fix still uses the Maps snapshot. [Apple Devices on Windows](https://support.apple.com/guide/devices-windows/sync-your-content-between-devices-mchlde9a31f1/windows) · [Apple Maps sharing](https://support.apple.com/en-us/105104) · [Apple Maps pin coordinates](https://support.apple.com/guide/iphone/mark-a-location-with-a-pin-iphfa7286b57/ios)

### Map, search and routing costs

| Feature | Provider | Account and billing |
| --- | --- | --- |
| Street map | Leaflet and OpenStreetMap standard raster tiles | No key or billing for this tile service. Internet access is required for new tiles. OpenStreetMap’s public service limits apply. |
| Address search | Geoapify Geocoding | Create a project and enter its key in **Settings**. The free plan lists 3,000 credits per day and up to 5 requests per second, with no credit card required. Paid plans require an upgrade. |
| New driving routes | FOSSGIS public OSRM service | No API key. The public service permits at most one request per second and is intended for light interactive use. |
| Bundled sample drives | OSRM using OpenStreetMap road data | Geometry and route timing ship with the app. Samples, favorites, playback and export work without a key, and the sample route line still appears if the basemap is offline. |

Settings stores your key in this local WebView2 profile. The portable package and source contain no keys. The Windows app calls Geoapify over HTTPS from its native process. If you restrict the key, choose restrictions compatible with a native client. The public tile URL can be replaced with an HTTPS OpenStreetMap-compatible template in **Settings**. [Geoapify project setup](https://www.geoapify.com/get-started-with-maps-api/) · [Geoapify pricing](https://www.geoapify.com/pricing/) · [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/) · [OSRM sample provider](https://routing.openstreetmap.de/about.html)

## Play the route on a physical iPhone with Xcode

1. Install Xcode on a Mac, choosing the release that supports your Mac’s macOS and your iPhone’s iOS. For example, Apple lists Xcode 27.2 with macOS Tahoe 26.6 or later and iOS 27.2 SDK support. Xcode 16.4 is an example for iOS 18.5 on macOS Sequoia 15.3 or later within Apple’s listed macOS range.
2. Connect your iPhone to the Mac with a data cable, trust the computer and complete pairing in Xcode. On iOS 16 and later, enable **Settings → Privacy & Security → Developer Mode** when prompted, restart and confirm on the phone.
3. Open your development app’s Xcode project. Set its signing team in **Signing & Capabilities**, select the physical phone as the run destination and run a debug build.
4. Export GPX from Route Simulator and transfer it to the Mac. In Xcode’s debug area, open **Simulate Location**, use **Add GPX File to Project**, and select the imported file. To restore the real location, choose **Don’t Simulate Location** in Xcode.

A drive file contains ordered GPX 1.1 waypoints with timestamps based on route timing at 1×. A fixed-location file contains one waypoint. Xcode owns the phone session and its playback. The Windows app’s 2× and 5× controls affect map preview. [Apple’s Xcode compatibility table](https://developer.apple.com/xcode/system-requirements/) · [Physical-device pairing](https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub) · [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) · [Signing and running on a device](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) · [Xcode GPX and clearing a location](https://help.apple.com/xcode/mac/current/en.lproj/dev1b4074150.html)

## Location simulation options

| Workflow | Scope and programmatic control |
| --- | --- |
| Physical iPhone with Xcode debugger | Xcode on macOS runs the signed development app on the paired phone. Use the debugger’s location menu for presets or GPX. Apple also documents on-device simulation through Core Location’s `isSimulatedBySoftware` indicator. |
| Xcode test-plan location | A Mac can run the configured test plan from Xcode or with `xcodebuild test`. The selected test-plan location or route is scoped to code in the test bundle. |
| Physical iPhone UI tests | In a signed XCUITest run targeting the iPhone, set `XCUIDevice.shared.location` to an `XCUILocation`, or set it to `nil` to remove the override. Apple introduced real-time UI-test location control with Xcode 14.3 and iOS 16.4. Your test can set successive coordinates. |
| iOS Simulator on a Mac | Xcode Simulator can simulate a route. Xcode 14 introduced the `xcrun simctl location` command for programmatic simulator location control. |
| Route Simulator on Windows | **Map preview** animates positions inside the desktop app. **Connect iPhone** enables a paired developer session through pymobiledevice3. **iPhone location** imports a real-location snapshot for the start pin. GPX exports transfer a route or a fixed point to Xcode. |

Apple’s command-line reference describes `devicectl` as an Xcode tool for managing connected devices. Route Simulator’s Windows USB session uses the third-party pymobiledevice3 implementation. Follow the debugger steps above to clear a session started in Xcode. [Apple’s test workflows](https://developer.apple.com/documentation/xcode/simulating-location-in-tests) · [Xcode 14.3 UI testing](https://developer.apple.com/documentation/xcode-release-notes/xcode-14_3-release-notes/) · [UI-test location property](https://developer.apple.com/documentation/xcuiautomation/xcuidevice/location) · [Xcode 14 Simulator location CLI](https://developer.apple.com/documentation/xcode-release-notes/xcode-14-release-notes/) · [Xcode CLI tool reference](https://developer.apple.com/documentation/xcode/xcode-command-line-tool-reference)

### LocaChange and AnyGo

Both vendors document Windows workflows for changing iPhone location and importing GPX. Their guides describe vendor-specific device setup, including mode and iOS version dependencies. I found no public control API in those guides. Compatibility with this app’s Xcode-style waypoint GPX and live device control through either vendor remain unverified. No proprietary binaries were reverse-engineered. [LocaChange desktop guide](https://www.locachange.com/guide/) · [LocaChange iOS guide](https://www.locachange.com/guide-ios/) · [AnyGo desktop guide](https://itoolab.com/guide/how-to-use-anygo/)

## Verification record

- Ran the native desktop app on Windows 11 x64. Checked map rendering with real OpenStreetMap tiles, route geometry, keyless sample search, pin placement, stop reordering, favorite persistence, slider seeking, restart, stop, pause and resume, and all three playback speeds.
- On a physical iPhone running iOS 27.2.1, verified USB detection, trust, Developer Mode, the developer connection, fixed-position updates and route-position updates from the Windows app. Exercised pause, resume, 2× playback, and sending clear both with the dedicated button and by stopping the drive. The actual GPS fix after clearing was not independently observed.
- In the Windows preview, confirmed a live two-leg OSRM drive with timed road segments and directions. Tested the disconnected state with a simulated USB-loss event. The iPhone-location dialog set the start pin from an Apple Maps test URL and retained the destination.
- Confirmed the native window uses Windows Per-Monitor V2 DPI awareness at 200% display scaling. Also ran the renderer at an emulated 150% scale and checked its device pixel ratio and higher-density map tiles. Windows monitor-to-monitor transitions were not exercised on physical displays.
- Passed ten engine tests covering interpolation through a turn, headings, timing, playback controls, samples, GPX and location import. Tested the fixed-location tab on Windows with a map pin, coordinates, keyless search, and live Geoapify search. The export button sent one untimed waypoint to the desktop save handler.
- Validated the fixed-location file and the 417-waypoint Golden Gate Park file against the GPX 1.1 schema. The Windows GPX save dialog opened during testing. Desktop automation could observe the dialog, but could not activate it to finish that click-through. Apple documentation confirms the waypoint format and handoff. Import and playback on a physical iPhone were not tested. [GPX 1.1 schema](https://www.topografix.com/GPX/1/1/) · [Apple GPX debugger format](https://help.apple.com/xcode/mac/current/en.lproj/dev1b4074150.html)

## Rebuild from source

Extract `Route-Simulator-Source.zip`. Open PowerShell in the source folder and run `./Build.ps1`. The build downloads the pinned WebView2 SDK from NuGet and uses the Windows .NET Framework compiler. The app builds into `dist`. To run the engine checks, install Node.js and run `node --test core.test.cjs`. Node.js is only needed for the tests.

Turf.js is MIT-licensed and its notice is bundled with the browser assets. OSRM’s BSD-2-Clause server is called over HTTP(S). The optional GPL-3.0-or-later Python bridge runs in a separate process and communicates with the desktop app over standard input and output. Its source and GPL notice are supplied. The setup script installs pymobiledevice3 separately. [Turf license](https://github.com/Turfjs/turf/blob/master/LICENSE) · [OSRM license](https://github.com/Project-OSRM/osrm-backend/blob/master/LICENSE.TXT) · [pymobiledevice3 license](https://github.com/doronz88/pymobiledevice3/blob/master/LICENSE)
