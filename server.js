import express from 'express';
import { createClient } from 'redis';
import { trace, SpanStatusCode, context } from '@opentelemetry/api';

const app = express();
const port = process.env.PORT || 8081;

const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = process.env.REDIS_PORT || 6379;

const client = createClient({ url: `redis://${redisHost}:${redisPort}` });
client.on('error', (err) => console.error('Redis error', err));

await client.connect(); // Top-level await ES Module ile uyumlu

// --- Middleware: trace-id header ekleme ---
app.use((req, res, next) => {
    const span = trace.getSpan(context.active());
    if (span) {
        res.setHeader('trace-id', span.spanContext().traceId);
    }
    next();
});

// --- Anasayfa route'u ---
app.get('/', async (req, res, next) => {
    const tracer = trace.getTracer('counter-tracer');
    try {
        await tracer.startActiveSpan('business.increment', async (span) => {
            const value = await client.incr('visits'); // atomik artış
            span.setAttribute('app.counter.value', value);

            res.set('Content-Type', 'text/html; charset=utf-8');
            res.send(`<h1>Merhaba!</h1><p>Bu sayfa <b>${value}</b> kez ziyaret edildi.</p>`);

            span.setStatus({ code: SpanStatusCode.OK });
            span.end();
        });
    } catch (err) {
        next(err); // Middleware otomatik yakalar
    }
});

// --- Bilinçli hata oluşturma endpoint'i ---
app.get('/error', (req, res) => {
    // Direkt hata fırlatıyoruz, middleware yakalayacak
    throw new Error('Bilinçli hata örneği');
});

// --- Redis test ---
const testValue = await client.get('test');
console.log('Redis test value:', testValue);
await client.set('test', 'ok');

// --- Otomatik Error Middleware ---
app.use((err, req, res, next) => {
    const span = trace.getSpan(context.active());
    if (span) {
        span.recordException(err);
        span.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    }
    console.error(err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
});

// --- Sunucu Başlat ---
app.listen(port, () => {
    console.log(`Counter app listening on port ${port}`);
});
