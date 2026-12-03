package com.jagan.controller;

import com.jagan.service.CityService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class CityController {

    @Autowired
    private CityService cityService;

    @GetMapping("/cities")
    public List<String> getCities() {
        return cityService.getAllCities();
    }
}