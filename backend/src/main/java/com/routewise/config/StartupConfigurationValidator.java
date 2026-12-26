package com.routewise.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Validates required local configuration early so startup failures are explicit
 * instead of surfacing later as cryptic bean or connection errors.
 */
@Component
public class StartupConfigurationValidator implements ApplicationRunner {

    private final AppProperties appProperties;

    public StartupConfigurationValidator(AppProperties appProperties) {
        this.appProperties = appProperties;
    }

    @Override
    public void run(ApplicationArguments args) {
        String jwtSecret = appProperties.security() != null ? appProperties.security().jwtSecret() : null;
        if (!StringUtils.hasText(jwtSecret)) {
            throw new IllegalStateException("JWT_SECRET must be configured before starting RouteWise.");
        }

        String username = appProperties.database() != null ? appProperties.database().username() : null;
        if (!StringUtils.hasText(username)) {
            throw new IllegalStateException("MYSQL_USERNAME must be configured before starting RouteWise.");
        }
    }
}
