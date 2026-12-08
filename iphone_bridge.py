# SPDX-License-Identifier: GPL-3.0-or-later
"""A local stdio bridge for a trusted, USB-connected development iPhone."""

import asyncio
import json
import math
import sys
from contextlib import AsyncExitStack

from pymobiledevice3 import usbmux
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.remote.rsd_tunnel import PreferredRsdTunnel
from pymobiledevice3.services.dvt.instruments.dvt_provider import DvtProvider
from pymobiledevice3.services.dvt.instruments.location_simulation import LocationSimulation


def send(**data):
    print(json.dumps(data), flush=True)


class Phone:
    def __init__(self):
        self.stack = None
        self.location = None
        self.serial = None
        self.changed = False
        self.lock = asyncio.Lock()

    async def connect(self):
        if self.location:
            return {"state": "connected"}
        devices = [device for device in await usbmux.list_devices() if device.is_usb]
        if len(devices) != 1:
            raise ValueError("Connect exactly one iPhone by USB and unlock it.")
        serial = devices[0].serial
        if self.changed and self.serial != serial:
            raise ValueError("Reconnect the same iPhone to restore its location.")
        self.serial = serial
        async with await create_using_usbmux(serial=self.serial, autopair=False) as phone:
            if not phone.paired:
                raise ValueError("Unlock the iPhone and trust this PC in Apple Devices.")
            if not await phone.get_developer_mode_status():
                raise ValueError("Turn on Developer Mode on the iPhone and reconnect.")
            version = phone.product_version
            if tuple(map(int, version.split(".")[:2])) < (17, 4):
                raise ValueError("This Windows USB workflow requires iOS 17.4 or later.")
        async with AsyncExitStack() as stack:
            rsd = await stack.enter_async_context(PreferredRsdTunnel(serial=self.serial, autopair=False))
            dvt = await stack.enter_async_context(DvtProvider(rsd))
            self.location = await stack.enter_async_context(LocationSimulation(dvt))
            self.stack = stack.pop_all()
        return {"state": "connected", "ios": version}

    async def disconnect(self):
        self.location = None
        stack, self.stack = self.stack, None
        if stack:
            try:
                await asyncio.wait_for(stack.aclose(), 3)
            except Exception:
                pass

    async def set_point(self, request):
        if not self.location:
            raise ValueError("Connect the iPhone before sending a location.")
        lat, lon = request.get("lat"), request.get("lon")
        if (not isinstance(lat, (int, float)) or not isinstance(lon, (int, float))
                or not math.isfinite(lat) or not math.isfinite(lon)
                or not -90 <= lat <= 90 or not -180 <= lon <= 180):
            raise ValueError("The coordinates are out of range.")
        self.changed = True
        await self.location.set(lat, lon)
        return {"state": "applied"}

    async def restore(self):
        if not self.location:
            raise ValueError("Reconnect the iPhone to restore its location.")
        await self.location.clear()
        self.changed = False
        return {"state": "restore-sent"}

    async def monitor(self):
        while True:
            await asyncio.sleep(0.75)
            if not self.location:
                continue
            async with self.lock:
                try:
                    devices = await asyncio.wait_for(usbmux.list_devices(), 2)
                    if any(device.is_usb and device.serial == self.serial for device in devices):
                        continue
                except Exception:
                    pass
                send(event="disconnected", restoration_unknown=self.changed)
                await self.disconnect()


async def main():
    phone = Phone()
    monitor = asyncio.create_task(phone.monitor())
    try:
        while line := await asyncio.to_thread(sys.stdin.readline):
            request = json.loads(line)
            request_id = request.get("id")
            action = request.get("action")
            async with phone.lock:
                try:
                    if action == "connect":
                        result = await asyncio.wait_for(phone.connect(), 15)
                    elif action == "set":
                        result = await asyncio.wait_for(phone.set_point(request), 4)
                    elif action == "restore":
                        result = await asyncio.wait_for(phone.restore(), 4)
                    else:
                        continue
                    send(id=request_id, ok=True, **result)
                except ValueError as error:
                    send(id=request_id, ok=False, message=str(error), restoration_unknown=phone.changed)
                except Exception as error:
                    send(id=request_id, ok=False, message="iPhone connection failed (" + type(error).__name__ + ").",
                         lost=True, restoration_unknown=phone.changed)
                    await phone.disconnect()
    finally:
        monitor.cancel()
        await asyncio.gather(monitor, return_exceptions=True)
        if phone.changed and phone.location:
            try:
                await asyncio.wait_for(phone.restore(), 4)
            except Exception:
                pass
        await phone.disconnect()


asyncio.run(main())
