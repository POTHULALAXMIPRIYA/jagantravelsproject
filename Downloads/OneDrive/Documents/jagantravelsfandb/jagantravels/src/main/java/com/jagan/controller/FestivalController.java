package com.jagan.controller;

import com.jagan.dto.FestivalResponse;
import com.jagan.service.FestivalService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/festival")
@CrossOrigin(origins = "*")
public class FestivalController {

    @Autowired
    private FestivalService festivalService;

    @GetMapping
    public FestivalResponse getFestivalDetails(

            @RequestParam String fromCity,

            @RequestParam String toCity,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate travelDate) {

        return festivalService.getFestivalDetails(
                fromCity,
                toCity,
                travelDate
        );
    }
}