#pragma once

#include "esp_err.h"

esp_err_t ultrasonic_init();

// Triggers a measurement and returns distance in cm.
// Returns -1.0f on timeout or error.
float ultrasonic_measure_cm();
