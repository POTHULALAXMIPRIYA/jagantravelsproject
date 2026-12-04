package com.jagan;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class JagantravelsApplication {

    public static void main(String[] args) {
        SpringApplication.run(JagantravelsApplication.class, args);
    }
}