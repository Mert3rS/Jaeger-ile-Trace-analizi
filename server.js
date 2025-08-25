import express from 'express';
import { createClient } from 'redis';
import { trace, SpanStatusCode } from '@opentelemetry/api';

const app = express();
const port = process.env.PORT || 8081;

const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = process.env.REDIS_PORT || 6379;

const client = createClient({ url: `redis://${redisHost}:${redisPort}` });
client.on('error', (err) => console.error('Redis error', err));

await client.connect(); // Top-level await artık ES Module ile çalışır

// Anasayfa route'u
app.get('/', async (req, res) => {
    const tracer = trace.getTracer('counter-tracer');
    await tracer.startActiveSpan('business.increment', async (span) => {
        try {
            const value = await client.incr('visits'); // atomik artış
            span.setAttribute('app.counter.value', value);
            res.set('Content-Type', 'text/html; charset=utf-8');
            res.send(`<h1>Merhaba!</h1><p>Bu sayfa <b>${value}</b> kez ziyaret edildi.</p>`);
            span.setStatus({ code: SpanStatusCode.OK });
        } catch (err) {
            span.recordException(err);
            span.setStatus({ code: SpanStatusCode.ERROR, message: String(err) });
            res.status(500).send('Hata!');
        } finally {
            span.end();
        }
    });
});

// Bilinçli hata oluşturma endpoint'i
app.get('/error', (req, res) => {
    const tracer = trace.getTracer('counter-tracer');
    tracer.startActiveSpan('business.error-demo', (span) => {
        span.setAttribute('app.demo', true);
        try {
            throw new Error('Bilinçli hata örneği');
        } catch (err) {
            span.recordException(err);
            span.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
            res.status(500).send('Bilinçli hata oluşturuldu');
        } finally {
            span.end();
        }
    });
});

// Redis test için değer set/get
const testValue = await client.get('test');
console.log('Redis test value:', testValue);
await client.set('test', 'ok');

app.listen(port, () => {
    console.log(`Counter app listening on port ${port}`);
});
