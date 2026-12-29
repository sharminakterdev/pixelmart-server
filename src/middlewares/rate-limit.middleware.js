
/**
 * Minimal in-memory fixed-window rate limiter.
 * Suitable for a single-process deployment (the way this server runs
 * via `npm start` / `npm run dev`). No external dependencies.
 */
export const createRateLimiter = ({
  windowMs = 60_000,
  max = 10,
  message = "Too many requests. Please wait a moment and try again.",
} = {}) => {
  const hits = new Map();

  const prune = (now) => {
    for (const [key, entry] of hits) {
      if (now >= entry.resetAt) hits.delete(key);
    }
  };

  return (req, res, next) => {
    const now = Date.now();

    if (hits.size > 1000) prune(now);

    const key = req.ip || req.socket?.remoteAddress || "unknown";
    let entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000)
      );
      res.set("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        message,
      });
    }

    return next();
  };
};

export default createRateLimiter;
