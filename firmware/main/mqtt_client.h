#pragma once

#include "esp_err.h"

esp_err_t mqtt_client_start();
void      mqtt_client_stop();

// Publishes a human-detected alert to the agreed MQTT topic.
// confidence: 0.0–1.0, inference_ms: time spent in ESP-DL inference.
void mqtt_publish_alert(float confidence, uint32_t inference_ms);

// Publishes a heartbeat status message.
void mqtt_publish_status(const char* state_str);
