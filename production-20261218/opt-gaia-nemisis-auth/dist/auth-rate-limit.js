export function authRateLimit(max, windowMs) {
    const buckets = new Map();
    const maxBuckets = 10000;
    return (req, res, next) => {
        const now = Date.now();
        const key = req.socket.remoteAddress || 'unknown';
        let bucket = buckets.get(key);
        if (!bucket || bucket.expires <= now) {
            if (buckets.size >= maxBuckets) {
                buckets.forEach((entry, id) => { if (entry.expires <= now)
                    buckets.delete(id); });
                if (buckets.size >= maxBuckets && !buckets.has(key)) {
                    res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
                    return res.status(429).json({ success: false, message: 'Limite de tentativas atingido' });
                }
            }
            bucket = { count: 0, expires: now + windowMs };
            buckets.set(key, bucket);
        }
        if (bucket.count >= max) {
            res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.expires - now) / 1000))));
            return res.status(429).json({ success: false, message: 'Limite de tentativas atingido' });
        }
        bucket.count++;
        next();
    };
}
//# sourceMappingURL=auth-rate-limit.js.map