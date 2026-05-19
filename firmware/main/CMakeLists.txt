idf_component_register(
    SRCS
        "main.cpp"
        "camera.cpp"
        "ultrasonic.cpp"
        "mqtt_client.cpp"
    INCLUDE_DIRS "."
    REQUIRES
        esp_camera
        driver
        nvs_flash
        mqtt
        esp_wifi
        esp_netif
        esp_event
        freertos
        esp_log
)
