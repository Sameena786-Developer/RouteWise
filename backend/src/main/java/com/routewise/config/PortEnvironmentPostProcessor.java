package com.routewise.config;

import java.util.HashMap;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * Prevents a zero or blank PORT environment variable (common in local shells)
 * from forcing Spring Boot onto a random port. A valid nonzero PORT, such as
 * the one provided by Render, is still honored.
 */
public class PortEnvironmentPostProcessor implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String port = firstNonBlank(environment.getProperty("PORT"), environment.getProperty("SERVER_PORT"));
        Map<String, Object> values = new HashMap<>();
        if (port == null) {
            values.put("server.port", "8080");
        } else if ("0".equals(port.trim())) {
            values.put("server.port", "8080");
        } else {
            values.put("server.port", port.trim());
        }
        environment.getPropertySources().addFirst(new MapPropertySource("routewisePort", values));
    }

    private String firstNonBlank(String first, String second) {
        if (first != null && !first.trim().isEmpty()) {
            return first;
        }
        if (second != null && !second.trim().isEmpty()) {
            return second;
        }
        return null;
    }
}