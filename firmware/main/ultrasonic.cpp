#include "ultrasonic.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static const char *TAG = "ultrasonic";

// TODO: confirm GPIO numbers from schematic and update sdkconfig.defaults
#define TRIG_PIN static_cast<gpio_num_t>(CONFIG_HC_SR04_TRIG_GPIO)
#define ECHO_PIN static_cast<gpio_num_t>(CONFIG_HC_SR04_ECHO_GPIO)

// HC-SR04 pulse timeout = 38 ms (max range ~650 cm)
#define TIMEOUT_US 38000

esp_err_t ultrasonic_init() {
    gpio_config_t trig_conf = {
        .pin_bit_mask = (1ULL << TRIG_PIN),
        .mode         = GPIO_MODE_OUTPUT,
        .pull_up_en   = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    gpio_config(&trig_conf);

    gpio_config_t echo_conf = {
        .pin_bit_mask = (1ULL << ECHO_PIN),
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_ENABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    gpio_config(&echo_conf);

    gpio_set_level(TRIG_PIN, 0);
    ESP_LOGI(TAG, "HC-SR04 initialized on TRIG=%d ECHO=%d", TRIG_PIN, ECHO_PIN);
    return ESP_OK;
}

float ultrasonic_measure_cm() {
    // 10 µs trigger pulse
    gpio_set_level(TRIG_PIN, 1);
    esp_rom_delay_us(10);
    gpio_set_level(TRIG_PIN, 0);

    // Wait for ECHO high
    int64_t start = esp_timer_get_time();
    while (gpio_get_level(ECHO_PIN) == 0) {
        if (esp_timer_get_time() - start > TIMEOUT_US) {
            ESP_LOGW(TAG, "Timeout waiting for ECHO high");
            return -1.0f;
        }
    }

    int64_t echo_start = esp_timer_get_time();
    while (gpio_get_level(ECHO_PIN) == 1) {
        if (esp_timer_get_time() - echo_start > TIMEOUT_US) {
            ESP_LOGW(TAG, "Timeout waiting for ECHO low");
            return -1.0f;
        }
    }

    int64_t duration_us = esp_timer_get_time() - echo_start;
    // Speed of sound ~0.0343 cm/µs; divide by 2 for round-trip
    return static_cast<float>(duration_us) * 0.01715f;
}
