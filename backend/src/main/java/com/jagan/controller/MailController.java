package com.jagan.controller;

import com.jagan.service.MailService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/mail")
@CrossOrigin(origins = "*")
public class MailController {

    @Autowired
    private MailService mailService;

    @GetMapping("/test")
    public String testMailController() {
        return "Mail Controller Working";
    }

}