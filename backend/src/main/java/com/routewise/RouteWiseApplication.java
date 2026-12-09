package com.routewise;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class RouteWiseApplication {

    public static void main(String[] args) {
        SpringApplication.run(RouteWiseApplication.class, args);
    }
}
