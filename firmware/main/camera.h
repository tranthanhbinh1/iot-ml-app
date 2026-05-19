#pragma once

#include "esp_err.h"

esp_err_t camera_init();
void      camera_deinit();

// Returns a pointer to the latest JPEG frame buffer (caller must call camera_return_fb).
// Returns nullptr if capture fails.
struct camera_fb_t* camera_capture();
void                camera_return_fb(struct camera_fb_t* fb);
