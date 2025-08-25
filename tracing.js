'use strict';


const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { Resource } = require('@opentelemetry/resources');
const { SemanticResourceAttributes } = require('@opentelemetry/semantic-conventions');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-grpc');


const exporter = new OTLPTraceExporter({
// App konteyneri açısından Collector host adı: otel-collector
url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://otel-collector:4317'
});


const sdk = new NodeSDK({
resource: new Resource({
[SemanticResourceAttributes.SERVICE_NAME]: process.env.OTEL_SERVICE_NAME || 'counter-service',
'service.environment': process.env.OTEL_SERVICE_ENV || 'local'
}),
traceExporter: exporter,
instrumentations: [getNodeAutoInstrumentations()]
});


sdk.start();


process.on('SIGTERM', () => {
sdk.shutdown()
.finally(() => process.exit(0));
});