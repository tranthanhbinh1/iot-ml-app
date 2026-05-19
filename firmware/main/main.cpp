#include <cstring>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "nvs_flash.h"
#include "esp_log.h"
#include "camera.h"
#include "ultrasonic.h"
#include "mqtt_client.h"

static const char *TAG = "main";

// Device state machine
enum class DeviceState { IDLE, ARMED, DETECTED, ERROR };
static DeviceState g_state = DeviceState::IDLE;

extern "C" void app_main() {
    // Init NVS (needed for Wi-Fi and device config)
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);

    ESP_LOGI(TAG, "Rescue Node starting up");

    camera_init();
    ultrasonic_init();
    mqtt_client_start();

    while (true) {
        float distance_cm = ultrasonic_measure_cm();

        switch (g_state) {
            case DeviceState::IDLE:
                if (distance_cm < CONFIG_ULTRASONIC_TRIGGER_CM) {
                    ESP_LOGI(TAG, "Proximity detected (%.1f cm), arming camera", distance_cm);
                    g_state = DeviceState::ARMED;
                }
                break;

            case DeviceState::ARMED: {
                // TODO: run ESP-DL inference on camera frame
                // float confidence = run_inference();
                float confidence = 0.0f; // replace with real inference call
                if (confidence >= CONFIG_DETECTION_THRESHOLD) {
                    ESP_LOGI(TAG, "Human detected (conf=%.2f)", confidence);
                    mqtt_publish_alert(confidence, 0 /* inferenceMs placeholder */);
                    g_state = DeviceState::DETECTED;
                } else {
                    g_state = DeviceState::IDLE;
                }
                break;
            }

            case DeviceState::DETECTED:
                // Hold for debounce window, then return to IDLE
                vTaskDelay(pdMS_TO_TICKS(CONFIG_DETECTION_HOLD_MS));
                g_state = DeviceState::IDLE;
                break;

            case DeviceState::ERROR:
                ESP_LOGE(TAG, "Device in ERROR state — check logs");
                vTaskDelay(pdMS_TO_TICKS(5000));
                break;
        }

        vTaskDelay(pdMS_TO_TICKS(100));
    }
}
