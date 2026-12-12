import Trip from "../models/Trip.js";
import Bus from "../models/Bus.js";
import { clearSpeedCache, processLocation } from "../services/location.js";

const driverRateMap = new Map();
const MIN_LOCATION_INTERVAL_MS = 800;
const MAX_BATCH_SIZE = 200;

function isRateLimited(driverId) {
  const key = String(driverId);
  const now = Date.now();
  const prev = driverRateMap.get(key) || 0;
  if (now - prev < MIN_LOCATION_INTERVAL_MS) return true;
  driverRateMap.set(key, now);
  return false;
}
export async function start(req, res, next) {
  try {
    if (req.user?.role !== "driver") {
      return res.status(403).json({ message: "Only drivers can start trips." });
    }
    const driverId = req.user.id;
    const bus = await Bus.findOne({ driverId });
    if (!bus) {
      return res.status(409).json({
        message:
          "No bus is assigned to your driver account. Contact an administrator.",
      });
    }
    if (!bus.routeId)
      return res.status(409).json({
        message:
          "Your assigned bus does not have a route configured. Contact an administrator.",
      });
    const active = await Trip.findOne({ busId: bus._id, status: "active" });
    if (active)
      return res
        .status(409)
        .json({ message: "Bus already has an active trip" });
    const shift = req.body?.shift || (new Date().getHours() >= 13 ? "evening" : "morning");
    const trip = await Trip.create({
      busId: bus._id,
      driverId,
      routeId: bus.routeId,
      shift,
    });
    bus.status = "active";
    bus.currentLocation = undefined;
    bus.lastUpdated = new Date();
    await bus.save();
    clearSpeedCache(String(bus._id));
    req.app
      .get("io")
      ?.to(`bus:${bus._id}`)
      .emit("trip:started", {
        tripId: trip._id,
        busId: bus._id,
        shift: trip.shift,
        startedAt: trip.startedAt,
      });
    res.status(201).json({ trip });
  } catch (e) {
    next(e);
  }
}
export async function stop(req, res, next) {
  try {
    const trip = await Trip.findOne({
      _id: req.body.tripId,
      driverId: req.user._id,
      status: "active",
    });
    if (!trip)
      return res.status(404).json({ message: "Active trip not found" });
    trip.status = "ended";
    trip.endedAt = new Date();
    await trip.save();
    await Bus.findByIdAndUpdate(
      trip.busId,
      {
        $set: { status: "offline" },
        $unset: { currentLocation: 1, lastUpdated: 1 },
      },
      { runValidators: true },
    );
    req.app
      .get("io")
      ?.to(`bus:${trip.busId}`)
      .emit("trip:ended", {
        tripId: trip._id,
        busId: trip.busId,
        status: "ended",
        shift: trip.shift,
        startedAt: trip.startedAt,
        endedAt: trip.endedAt,
        stopArrivals: trip.stopArrivals || [],
      });
    clearSpeedCache(String(trip.busId), String(trip._id));
    res.json({ trip });
  } catch (e) {
    next(e);
  }
}
export async function active(req, res, next) {
  try {
    const trips = await Trip.find({ status: "active" })
      .populate("busId", "busNumber currentLocation status lastUpdated")
      .populate("routeId", "name")
      .populate("driverId", "name");
    res.json({ trips });
  } catch (e) {
    next(e);
  }
}
export async function get(req, res, next) {
  try {
    const trip = await Trip.findById(req.params.id).populate(
      "busId routeId driverId",
    );
    if (!trip) return res.status(404).json({ message: "Trip not found" });
    res.json({ trip });
  } catch (e) {
    next(e);
  }
}

export async function recordLocation(req, res, next) {
  try {
    if (req.user?.role !== "driver") {
      return res.status(403).json({ message: "Only drivers can record locations." });
    }
    if (isRateLimited(req.user._id)) {
      return res.status(429).json({ message: "Location updates are too frequent. Please slow down." });
    }
    const trip = await Trip.findOne({
      _id: req.params.id,
      driverId: req.user._id,
      status: "active",
    });
    if (!trip) {
      return res.status(404).json({ message: "Active trip not found for driver" });
    }
    const bus = await Bus.findOne({ _id: trip.busId, driverId: req.user._id });
    if (!bus) {
      return res.status(403).json({ message: "Driver not assigned to this bus" });
    }

    const { latitude, longitude, speed, heading, accuracy, timestamp } = req.body;
    const payload = {
      busId: String(bus._id),
      tripId: String(trip._id),
      latitude: Number(latitude),
      longitude: Number(longitude),
      speed: speed != null ? Number(speed) : null,
      heading: heading != null ? Number(heading) : null,
      accuracy: accuracy != null ? Number(accuracy) : null,
      timestamp: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString(),
    };

    const data = await processLocation(payload);
    req.app.get("io")?.to(`bus:${bus._id}`).emit("bus:location", data);
    res.json({ ok: true, timestamp: data.timestamp });
  } catch (e) {
    next(e);
  }
}

export async function recordLocationBatch(req, res, next) {
  try {
    if (req.user?.role !== "driver") {
      return res.status(403).json({ message: "Only drivers can record locations." });
    }
    if (isRateLimited(req.user._id)) {
      return res.status(429).json({ message: "Location updates are too frequent. Please slow down." });
    }
    const trip = await Trip.findOne({
      _id: req.params.id,
      driverId: req.user._id,
      status: "active",
    });
    if (!trip) {
      return res.status(404).json({ message: "Active trip not found for driver" });
    }
    const bus = await Bus.findOne({ _id: trip.busId, driverId: req.user._id });
    if (!bus) {
      return res.status(403).json({ message: "Driver not assigned to this bus" });
    }

    const rawList = Array.isArray(req.body.locations) ? req.body.locations : [];
    if (!rawList.length) {
      return res.json({ ok: true, processed: 0 });
    }
    if (rawList.length > MAX_BATCH_SIZE) {
      return res.status(400).json({
        message: `Batch exceeds maximum allowed size (${MAX_BATCH_SIZE}).`,
      });
    }

    const sorted = [...rawList].sort((a, b) => {
      const ta = new Date(a.timestamp || 0).getTime();
      const tb = new Date(b.timestamp || 0).getTime();
      return ta - tb;
    });

    const seenTimestamps = new Set();
    let lastData = null;
    let processedCount = 0;
    for (const item of sorted) {
      if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
      const isoTs = item.timestamp ? new Date(item.timestamp).toISOString() : new Date().toISOString();
      if (seenTimestamps.has(isoTs)) continue;
      seenTimestamps.add(isoTs);
      const payload = {
        busId: String(bus._id),
        tripId: String(trip._id),
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        speed: item.speed != null ? Number(item.speed) : null,
        heading: item.heading != null ? Number(item.heading) : null,
        accuracy: item.accuracy != null ? Number(item.accuracy) : null,
        timestamp: isoTs,
      };
      try {
        lastData = await processLocation(payload);
        processedCount++;
      } catch (err) {
        if (err.status !== 409) {
          console.warn("[Trips] Batch point skipped:", err.message);
        }
      }
    }

    if (lastData) {
      req.app.get("io")?.to(`bus:${bus._id}`).emit("bus:location", lastData);
    }

    res.json({ ok: true, processed: processedCount, latestTimestamp: lastData?.timestamp });
  } catch (e) {
    next(e);
  }
}
