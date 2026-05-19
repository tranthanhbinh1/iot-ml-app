#include "mqtt_client.h"
#include "mqtt_client.h"  // ESP-IDF header (same name, resolved by IDF include path)
#include "esp_log.h"
#include "esp_mqtt_client.h"
#include <cstdio>
#include <ctime>

static const char *TAG = "mqtt";

// Loaded from NVS / sdkconfig at runtime
#define MQTT_BROKER_URI  CONFIG_MQTT_BROKER_URI
#define DEVICE_ID        CONFIG_DEVICE_ID

static esp_mqtt_client_handle_t s_client = nullptr;

static void mqtt_event_handler(void* arg, esp_event_base_t base,
                                int32_t event_id, void* event_data) {
    auto* event = static_cast<esp_mqtt_event_handle_t>(event_data);
    switch (event->event_id) {
        case MQTT_EVENT_CONNECTED:
            ESP_LOGI(TAG, "Connected to broker");
            mqtt_publish_status("IDLE");
            break;
        case MQTT_EVENT_DISCONNECTED:
            ESP_LOGW(TAG, "Disconnected from broker");
            break;
        case MQTT_EVENT_ERROR:
            ESP_LOGE(TAG, "MQTT error");
            break;
        default:
            break;
    }
}

esp_err_t mqtt_client_start() {
    esp_mqtt_client_config_t cfg = {};
    cfg.broker.address.uri = MQTT_BROKER_URI;
    // TLS certs loaded from embedded files — see sdkconfig.defaults
    // cfg.broker.verification.certificate = (const char*)client_cert_pem_start;
    // cfg.credentials.authentication.certificate = (const char*)client_cert_pem_start;
    // cfg.credentials.authentication.key = (const char*)client_key_pem_start;

    s_client = esp_mqtt_client_init(&cfg);
    if (!s_client) {
        ESP_LOGE(TAG, "Failed to init MQTT client");
        return ESP_FAIL;
    }

    esp_mqtt_client_register_event(s_client, MQTT_EVENT_ANY,
                                   mqtt_event_handler, nullptr);
    return esp_mqtt_client_start(s_client);
}

void mqtt_client_stop() {
    if (s_client) {
        esp_mqtt_client_stop(s_client);
        esp_mqtt_client_destroy(s_client);
        s_client = nullptr;
    }
}

void mqtt_publish_alert(float confidence, uint32_t inference_ms) {
    if (!s_client) return;

    char topic[64];
    snprintf(topic, sizeof(topic), "rescue/node/%s/alert", DEVICE_ID);

    // ISO-8601 timestamp (approximate — RTC sync recommended)
    char timestamp[32];
    time_t now = time(nullptr);
    strftime(timestamp, sizeof(timestamp), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));

    char payload[256];
    snprintf(payload, sizeof(payload),
        "{\"deviceId\":\"%s\","
        "\"event\":\"human_detected\","
        "\"timestamp\":\"%s\","
        "\"confidence\":%.2f,"
        "\"inferenceMs\":%lu,"
        "\"snapshotUri\":\"\"}",
        DEVICE_ID, timestamp, confidence, (unsigned long)inference_ms);

    int msg_id = esp_mqtt_client_publish(s_client, topic, payload, 0, /*qos=*/1, 0);
    ESP_LOGI(TAG, "Alert published (msg_id=%d): %s", msg_id, payload);
}

void mqtt_publish_status(const char* state_str) {
    if (!s_client) return;

    char topic[64];
    snprintf(topic, sizeof(topic), "rescue/node/%s/status", DEVICE_ID);

    char payload[128];
    snprintf(payload, sizeof(payload),
        "{\"deviceId\":\"%s\",\"state\":\"%s\"}", DEVICE_ID, state_str);

    esp_mqtt_client_publish(s_client, topic, payload, 0, /*qos=*/0, 0);
}
